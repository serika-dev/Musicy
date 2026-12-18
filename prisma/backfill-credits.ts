// Implicit join tables: "_TrackFeatures".B is the track id (A = artist);
// "_AlbumFeatures".A is the album id (B = artist) — Prisma orders by model name.
/**
 * One-off: give every existing track and album ordered credits from its old
 * fields (artistId first, then featuredArtists by name, as "feat."). Rows
 * that already have credits are left alone, so it's safe to re-run.
 *
 *   set -a; . ./.env; set +a; bun prisma/backfill-credits.ts [--dry-run]
 *
 * Combined artists ("A & B") are NOT split here: review them with the MCP
 * find_combined_artists tool and fix each with split_artist.
 */
import { rebuildCreditsFromLegacy } from "@/lib/credits";
import { prisma } from "@/lib/db";

const dryRun = process.argv.includes("--dry-run");

async function main() {
  // Rows with only a lead artist: one primary credit each, in bulk.
  const [simpleTracks, simpleAlbums, featTracks, featAlbums] = await Promise.all([
    prisma.track.count({ where: { credits: { none: {} }, featuredArtists: { none: {} } } }),
    prisma.album.count({ where: { credits: { none: {} }, featuredArtists: { none: {} } } }),
    prisma.track.findMany({
      where: { credits: { none: {} }, featuredArtists: { some: {} } },
      select: { id: true },
    }),
    prisma.album.findMany({
      where: { credits: { none: {} }, featuredArtists: { some: {} } },
      select: { id: true },
    }),
  ]);
  console.log({
    simpleTracks,
    simpleAlbums,
    tracksWithFeatured: featTracks.length,
    albumsWithFeatured: featAlbums.length,
    dryRun,
  });
  if (dryRun) return;

  const t = await prisma.$executeRaw`
    INSERT INTO track_credits (id, "trackId", "artistId", position, role, "joinPhrase")
    SELECT 'tc' || md5(t.id || clock_timestamp()::text), t.id, t."artistId", 0, 'primary', ''
    FROM tracks t
    WHERE NOT EXISTS (SELECT 1 FROM track_credits c WHERE c."trackId" = t.id)
      AND NOT EXISTS (SELECT 1 FROM "_TrackFeatures" f WHERE f."B" = t.id)`;
  const td = await prisma.$executeRaw`
    UPDATE tracks t SET "artistDisplay" = a.name
    FROM artists a
    WHERE a.id = t."artistId" AND t."artistDisplay" IS NULL
      AND NOT EXISTS (SELECT 1 FROM "_TrackFeatures" f WHERE f."B" = t.id)`;
  const a = await prisma.$executeRaw`
    INSERT INTO album_credits (id, "albumId", "artistId", position, role, "joinPhrase")
    SELECT 'ac' || md5(al.id || clock_timestamp()::text), al.id, al."artistId", 0, 'primary', ''
    FROM albums al
    WHERE NOT EXISTS (SELECT 1 FROM album_credits c WHERE c."albumId" = al.id)
      AND NOT EXISTS (SELECT 1 FROM "_AlbumFeatures" f WHERE f."A" = al.id)`;
  const ad = await prisma.$executeRaw`
    UPDATE albums al SET "artistDisplay" = ar.name
    FROM artists ar
    WHERE ar.id = al."artistId" AND al."artistDisplay" IS NULL
      AND NOT EXISTS (SELECT 1 FROM "_AlbumFeatures" f WHERE f."A" = al.id)`;
  console.log(`simple: ${t} track credits, ${td} track displays, ${a} album credits, ${ad} album displays`);

  // Rows with featured artists: through the app code, one by one.
  const ft = await rebuildCreditsFromLegacy(prisma, "track", featTracks.map((r) => r.id));
  const fa = await rebuildCreditsFromLegacy(prisma, "album", featAlbums.map((r) => r.id));
  console.log(`with featured: ${ft} tracks, ${fa} albums`);

  const [left1, left2] = await Promise.all([
    prisma.track.count({ where: { credits: { none: {} } } }),
    prisma.album.count({ where: { credits: { none: {} } } }),
  ]);
  console.log(`still without credits: ${left1} tracks, ${left2} albums`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
