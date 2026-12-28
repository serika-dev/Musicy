"use client";

import * as SliderPrimitive from "@radix-ui/react-slider";
import { Loader2, MicVocal } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { useMusicPlayer } from "@/contexts/music-player-context";
import { type SingStatus, useSing } from "@/contexts/sing-context";
import { NO_BLEND_NOTE, percentLabel } from "@/lib/sing-level";
import { cn } from "@/lib/utils";
import { dockItem } from "./player-utils";

const NOTE: Record<SingStatus, string> = {
  checking: "Checking this song…",
  ready: "Turn the vocals down and sing along.",
  loading: "Getting the song ready…",
  singing: "",
  failed: "This song couldn't be loaded. Turn Sing off and on to try again.",
  elsewhere: "Sing works on the device and tab that plays the music.",
  preparing: "The vocals are being removed. This song can be sung soon.",
  missing: "There's no version without vocals yet.",
  unavailable: "Sing isn't available for this song.",
};

/** Songs only; podcasts have nothing to sing. */
function useIsSong() {
  const { currentTrack } = useMusicPlayer();
  return !!currentTrack && !currentTrack.podcast;
}

/** Opens everything about Sing: on or off, vocal volume, asking for a song. */
export function SingButton({
  variant = "bar",
  className,
}: {
  /** "dock" = icon with its name, in the phone player. */
  variant?: "bar" | "immersive" | "dock";
  className?: string;
}) {
  const sing = useSing();
  const isSong = useIsSong();
  const [open, setOpen] = useState(false);
  if (!isSong) return null;
  const { status, on } = sing;
  const immersive = variant === "immersive";
  const dock = variant === "dock";
  const singing = status === "singing";

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        // One tap is enough when the song can be sung.
        if (next && !on && status === "ready") sing.setOn(true);
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size={immersive ? "icon" : "icon-sm"}
          aria-label={singing ? "Sing, on" : "Sing"}
          title="Sing"
          className={cn(
            dock
              ? cn(dockItem, singing && "text-[var(--art-accent)]")
              : immersive
                ? "rounded-full text-white hover:bg-white/10"
                : "text-muted-foreground hover:bg-transparent hover:text-foreground",
            singing &&
              !dock &&
              (immersive
                ? "bg-white text-black hover:bg-white/90"
                : "text-primary hover:text-primary"),
            status === "unavailable" && "opacity-40",
            className,
          )}
        >
          {status === "loading" ? (
            <Loader2 className="animate-spin" />
          ) : (
            <MicVocal className={immersive ? "!size-5" : undefined} />
          )}
          {dock && "Sing"}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="end"
        sideOffset={12}
        collisionPadding={12}
        className="w-72 space-y-3"
      >
        <div className="flex items-center justify-between gap-4">
          <h3 className="text-sm font-semibold">Sing</h3>
          <Switch checked={on} onCheckedChange={sing.setOn} aria-label="Sing" />
        </div>
        {singing ? (
          <>
            <div className="flex items-center justify-between text-sm">
              <span id="sing-vocals">Vocals</span>
              <span className="tabular-nums text-muted-foreground">
                {percentLabel(sing.vocals)}
              </span>
            </div>
            <Slider
              value={[Math.round(sing.vocals * 100)]}
              onValueChange={([v]) => sing.setVocals(v / 100)}
              max={100}
              step={1}
              thumbLabelledBy="sing-vocals"
              thumbClassName="opacity-100"
              className="cursor-pointer"
            />
            {!sing.blend && (
              <p className="text-xs text-muted-foreground">{NO_BLEND_NOTE}</p>
            )}
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            {sing.instrumental
              ? "This song has no vocals, so just sing along."
              : NOTE[status]}
            {status === "missing" &&
              (sing.request === "premium"
                ? " Premium members can ask for one."
                : sing.request === "signin"
                  ? " Sign in with Premium to ask for one."
                  : "")}
          </p>
        )}
        {status === "missing" && sing.request === "yes" && (
          <Button
            size="sm"
            variant="secondary"
            disabled={sing.asking}
            onClick={sing.ask}
          >
            {sing.asking && <Loader2 className="animate-spin" />}
            Remove the vocals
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

/** Next to the lyrics: the mic, with the vocal volume standing on top of it. */
export function SingCapsule({ className }: { className?: string }) {
  const sing = useSing();
  const isSong = useIsSong();
  if (!isSong) return null;
  if (sing.status !== "singing")
    return (
      <div className={className}>
        <SingButton
          variant="immersive"
          className="h-12 w-12 bg-white/15 backdrop-blur-md hover:bg-white/25"
        />
      </div>
    );
  const label = percentLabel(sing.vocals);
  return (
    <div className={cn("relative flex flex-col items-center gap-2", className)}>
      {!sing.blend && <NoBlendBubble vocals={sing.vocals} />}
      <span
        aria-hidden="true"
        className="text-sm font-bold tabular-nums text-white [text-shadow:0_1px_6px_rgb(0_0_0/0.6)]"
      >
        {label}
      </span>
      <SliderPrimitive.Root
        orientation="vertical"
        value={[Math.round(sing.vocals * 100)]}
        onValueChange={([v]) => sing.setVocals(v / 100)}
        max={100}
        step={1}
        className="relative h-40 w-12 cursor-pointer touch-none select-none overflow-hidden rounded-full bg-white/15 backdrop-blur-md focus-within:ring-2 focus-within:ring-white [@media(max-height:520px)]:h-24"
      >
        <SliderPrimitive.Track className="absolute inset-0">
          <SliderPrimitive.Range className="absolute inset-x-0 bg-white" />
        </SliderPrimitive.Track>
        <SliderPrimitive.Thumb
          aria-label="Vocals"
          aria-valuetext={label}
          className="block h-0 w-12 outline-none"
        />
      </SliderPrimitive.Root>
      <Button
        variant="ghost"
        size="icon"
        onClick={() => sing.setOn(false)}
        aria-label="Turn Sing off"
        aria-pressed
        title="Turn Sing off"
        className="h-12 w-12 rounded-full bg-white text-black hover:bg-white/90"
      >
        <MicVocal className="!size-5" />
      </Button>
    </div>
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
