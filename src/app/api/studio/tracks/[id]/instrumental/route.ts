import { after, type NextRequest, NextResponse } from "next/server";
import { canManageArtist } from "@/lib/artist-studio";
import { prisma } from "@/lib/db";
import { instrumentalFailure, trackManager } from "@/lib/instrumental-access";
import {
  autoInstrumental,
  clearInstrumental,
  describeInstrumental,
  ensureInstrumentalRenditions,
  InstrumentalError,
  linkInstrumental,
  resolveSuggestion,
  setVocalType,
  uploadInstrumental,
} from "@/lib/instrumentals";
import { PRIORITY, queueSeparation, separationEnabled } from "@/lib/separation";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

const MAX_AUDIO_BYTES = 140 * 1024 * 1024; // under the 150mb proxy body cap
const MAX_OFFSET_MS = 60_000;

type Ctx = { params: Promise<{ id: string }> };

/** GET: what this track plays in Sing mode, and open suggestions. */
export async function GET(request: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    await trackManager(request, id);
    return NextResponse.json(await describeInstrumental(id));
  } catch (e) {
    return instrumentalFailure(e);
  }
}

/**
 * PATCH, any of:
 *   vocalType: "vocal" | "instrumental" | "auto"
 *   singDisabled: boolean
 *   linkedTrackId: string        use another library track
 *   offsetMs: number             nudge the current instrumental
 *   suggestionId + accept        answer a suggested pair
 *   removeVocals: true           queue it for vocal removal (or try again)
 */
export async function PATCH(request: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const { userId } = await trackManager(request, id);
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    let aligned: boolean | undefined;

    const offset = body.offsetMs;
    if (
      offset !== undefined &&
      (typeof offset !== "number" ||
        !Number.isFinite(offset) ||
        Math.abs(offset) > MAX_OFFSET_MS)
    )
      throw new InstrumentalError("offsetMs must be within a minute");

    if (body.vocalType !== undefined) {
      const t = body.vocalType;
      if (t !== "vocal" && t !== "instrumental" && t !== "auto")
        throw new InstrumentalError(
          "vocalType must be vocal, instrumental or auto",
        );
      await setVocalType(id, t);
    }
    if (typeof body.singDisabled === "boolean")
      await prisma.track.update({
        where: { id },
        data: { singDisabled: body.singDisabled },
      });
    if (typeof body.suggestionId === "string")
      await resolveSuggestion(id, body.suggestionId, body.accept === true);
    if (body.removeVocals === true) {
      if (!separationEnabled())
        throw new InstrumentalError("Vocal removal isn't set up yet", 409);
      if (!(await queueSeparation([id], PRIORITY.asked)))
        throw new InstrumentalError(
          "This track can't be queued: it already has an instrumental, Sing mode is off, or it's over 30 minutes long",
          409,
        );
    }
    if (typeof body.linkedTrackId === "string") {
      const linked = await prisma.track.findUnique({
        where: { id: body.linkedTrackId },
        select: { artistId: true },
      });
      if (!linked) throw new InstrumentalError("Track not found", 404);
      if (!(await canManageArtist(userId, linked.artistId)))
        throw new InstrumentalError("You can only link your own tracks", 403);
      ({ aligned } = await linkInstrumental(
        id,
        body.linkedTrackId,
        offset as number | undefined,
      ));
    } else if (offset !== undefined) {
      const { count } = await prisma.trackInstrumental.updateMany({
        where: { trackId: id },
        data: { offsetMs: Math.round(offset as number), manual: true },
      });
      if (!count)
        throw new InstrumentalError("This track has no instrumental yet", 409);
    }
    return NextResponse.json({ ...(await describeInstrumental(id)), aligned });
  } catch (e) {
    return instrumentalFailure(e);
  }
}

/** POST (multipart, audioFile): attach an instrumental file to this track. */
export async function POST(request: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    await trackManager(request, id);
    const form = await request.formData().catch(() => null);
    const audio = form?.get("audioFile");
    if (!(audio instanceof File))
      throw new InstrumentalError("audioFile is required");
    if (audio.size > MAX_AUDIO_BYTES)
      throw new InstrumentalError(`${audio.name} is over 140MB`, 413);
    const { instrumentalId, aligned } = await uploadInstrumental(
      id,
      Buffer.from(await audio.arrayBuffer()),
      audio.name,
    );
    after(() =>
      ensureInstrumentalRenditions(instrumentalId).catch((e) =>
        console.error(`[instrumentals] tiers failed for ${id}:`, e),
      ),
    );
    return NextResponse.json({ ...(await describeInstrumental(id)), aligned });
  } catch (e) {
    return instrumentalFailure(e);
  }
}

/** DELETE: drop the current choice and go back to automatic. */
export async function DELETE(request: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    await trackManager(request, id);
    await clearInstrumental(id);
    await autoInstrumental(id);
    return NextResponse.json(await describeInstrumental(id));
  } catch (e) {
    return instrumentalFailure(e);
  }
}
