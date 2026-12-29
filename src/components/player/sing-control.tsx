"use client";

import * as SliderPrimitive from "@radix-ui/react-slider";
import { Loader2, MicVocal } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
} from "@/components/ui/popover";
import { useMusicPlayer } from "@/contexts/music-player-context";
import { type SingStatus, useSing } from "@/contexts/sing-context";
import { NO_BLEND_NOTE, percentLabel } from "@/lib/sing-level";
import { cn } from "@/lib/utils";
import { dockItem } from "./player-utils";

/** Why the mic can't be turned on; the others need no words. */
const PROBLEM: Partial<Record<SingStatus, string>> = {
  failed: "This song couldn't be loaded. Press the mic to try again.",
  elsewhere: "Sing works on the device and tab that plays the music.",
  preparing: "The vocals are being removed. This song can be sung soon.",
  missing: "There's no version without vocals yet.",
  unavailable: "Sing isn't available for this song.",
};

/** The slider folds back into the mic after this long. */
const LINGER_MS = 2800;

/**
 * The mic is the switch, and grows into the vocals slider while it's on.
 *
 * Pointing at it opens the slider again, so with a mouse a press always turns
 * Sing on or off. On a touch screen the first tap opens a folded slider.
 */
export function SingMic({
  look,
  stays = false,
  className,
}: {
  /** bar: the docked player. glass: over a cover. dock: with its name, on phones. */
  look: "bar" | "glass" | "dock";
  /** Keep the slider open for as long as Sing is on. */
  stays?: boolean;
  /** Its size as a circle; the slider grows up from there. */
  className?: string;
}) {
  const sing = useSing();
  const { currentTrack } = useMusicPlayer();
  const [pointed, setPointed] = useState(false);
  const [focused, setFocused] = useState(false);
  const [recent, setRecent] = useState(false);
  const [explaining, setExplaining] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const linger = useCallback(() => {
    setRecent(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setRecent(false), LINGER_MS);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);

  const { status, on, vocals, setOn, setVocals, warm } = sing;
  const problem = PROBLEM[status];
  // Nothing to wait for on screen: it's on from the press.
  const active = on && !problem;
  const open = active && (stays || pointed || focused || recent);
  const dock = look === "dock";
  const label = percentLabel(vocals);

  // Podcasts have nothing to sing.
  if (!currentTrack || currentTrack.podcast) return null;

  const press = () => {
    if (status === "failed") {
      setOn(false);
      setTimeout(() => setOn(true));
      return linger();
    }
    if (problem) return setExplaining((e) => !e);
    if (!on) {
      setOn(true);
      return linger();
    }
    if (!open) return linger();
    setOn(false);
    setRecent(false);
  };

  return (
    <Popover
      open={explaining && !!problem}
      onOpenChange={(next) => !next && setExplaining(false)}
    >
      <PopoverAnchor asChild>
        {/* biome-ignore lint/a11y/useSemanticElements: a mic and its slider, not a form */}
        <div
          role="group"
          aria-label="Sing"
          data-look={look}
          data-on={active}
          data-open={open}
          className={cn(
            "sing-mic relative shrink-0",
            dock && "min-w-0 flex-1",
            open && "z-20",
            className,
          )}
          onPointerEnter={(e) => {
            if (e.pointerType !== "mouse") return;
            setPointed(true);
            warm();
          }}
          onPointerLeave={() => setPointed(false)}
          onFocus={(e) => {
            warm();
            if (e.target.matches(":focus-visible")) setFocused(true);
          }}
          onBlur={() => setFocused(false)}
        >
          <div className="sing-body">
            <span
              aria-hidden="true"
              className="sing-fill"
              style={{ "--vocals": vocals } as React.CSSProperties}
            />
            <SliderPrimitive.Root
              orientation="vertical"
              value={[Math.round(vocals * 100)]}
              onValueChange={([v]) => {
                setVocals(v / 100);
                linger();
              }}
              max={100}
              step={1}
              inert={!open}
              className="sing-slider"
            >
              <SliderPrimitive.Track className="absolute inset-0">
                <SliderPrimitive.Range />
              </SliderPrimitive.Track>
              <SliderPrimitive.Thumb
                aria-label="Vocals"
                aria-valuetext={label}
                className="block h-0 w-full outline-none"
              />
              <span aria-hidden="true" className="sing-percent">
                {label}
              </span>
            </SliderPrimitive.Root>
            {!dock && <Mic press={press} warm={warm} active={active} />}
          </div>
          {dock && (
            <Button
              variant="ghost"
              onClick={press}
              onPointerDown={warm}
              aria-label="Sing"
              aria-pressed={active}
              className={cn(
                dockItem,
                "relative h-full w-full",
                active && "text-[var(--art-accent)]",
                status === "unavailable" && "opacity-40",
              )}
            >
              <MicVocal />
              Sing
            </Button>
          )}
          {active && !sing.blend && <NoBlendBubble vocals={vocals} />}
        </div>
      </PopoverAnchor>
      <PopoverContent
        side="top"
        align="end"
        sideOffset={12}
        collisionPadding={12}
        onOpenAutoFocus={(e) => e.preventDefault()}
        className="w-64 space-y-3 rounded-2xl"
      >
        <p className="text-sm">
          {sing.instrumental
            ? "This song has no vocals, so just sing along."
            : problem}
          {status === "missing" &&
            (sing.request === "premium"
              ? " Premium members can ask for one."
              : sing.request === "signin"
                ? " Sign in with Premium to ask for one."
                : "")}
        </p>
        {status === "missing" && sing.request === "yes" && (
          <Button
            size="sm"
            variant="secondary"
            className="rounded-full"
            disabled={sing.asking}
            onClick={sing.ask}
          >
            {sing.asking && <Loader2 className="animate-spin" />}
            Remove the vocals
          </Button>
        )}
        {on && (
          <Button
            size="sm"
            variant="ghost"
            className="rounded-full"
            onClick={() => {
              setOn(false);
              setExplaining(false);
            }}
          >
            Turn Sing off
          </Button>
        )}
        {sing.askError && (
          <p role="alert" className="text-sm text-destructive">
            {sing.askError}
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}

function Mic({
  press,
  warm,
  active,
}: {
  press: () => void;
  warm: () => void;
  active: boolean;
}) {
  const { status } = useSing();
  return (
    <button
      type="button"
      onClick={press}
      onPointerDown={warm}
      aria-label="Sing"
      aria-pressed={active}
      title={active ? "Turn Sing off" : "Sing"}
      className={cn(
        "sing-button",
        (status === "unavailable" || status === "missing") && "opacity-45",
      )}
    >
      <MicVocal aria-hidden="true" />
    </button>
  );
}

/**
 * Says why the slider jumps on this song: when it starts, and again whenever it
 * is moved. It leaves by itself so it doesn't sit on the lyrics.
 */
function NoBlendBubble({ vocals }: { vocals: number }) {
  const [shown, setShown] = useState(true);
  // biome-ignore lint/correctness/useExhaustiveDependencies: every move of the slider brings it back
  useEffect(() => {
    setShown(true);
    const timer = setTimeout(() => setShown(false), 6000);
    return () => clearTimeout(timer);
  }, [vocals]);
  return (
    <output
      className={cn(
        "pointer-events-none absolute bottom-14 right-full mr-3 block w-56 rounded-2xl bg-black/80 px-3.5 py-2.5 text-xs leading-snug text-white transition-opacity duration-300",
        !shown && "opacity-0",
      )}
    >
      {NO_BLEND_NOTE}
    </output>
  );
}
