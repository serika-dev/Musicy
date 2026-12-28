import type { FeedAlbum } from "@/hooks/useUserFeed";

export interface Feature {
  album: FeedAlbum;
  /** Why it is up here: "New from an artist you follow". */
  reason: string;
}

const FEATURES = 5;
const NEW_FOR_DAYS = 60;

const isNew = (album: FeedAlbum) =>
  !!album.releaseDate &&
  Date.now() - new Date(album.releaseDate).getTime() <
    NEW_FOR_DAYS * 24 * 60 * 60 * 1000;

/**
 * What can lead the page: records by artists this listener follows, then the
 * newest in the catalogue, one per artist so a bulk upload can't take over.
 */
export function pickFeatures(
  followed: FeedAlbum[],
  newest: FeedAlbum[],
): Feature[] {
  const artists = new Set<string>();
  const picked: Feature[] = [];
  const add = (album: FeedAlbum, reason: string) => {
    if (!album.coverImageUrl || artists.has(album.artist.id)) return false;
    artists.add(album.artist.id);
    picked.push({ album, reason });
    return true;
  };
  let mine = 0;
  for (const album of followed) {
    if (mine >= 3) break;
    if (
      add(
        album,
        isNew(album)
          ? "New from an artist you follow"
          : "From an artist you follow",
      )
    )
      mine++;
  }
  for (const album of newest) {
    if (picked.length >= FEATURES) break;
    add(album, isNew(album) ? "New release" : "In the spotlight");
  }
  return picked;
}
