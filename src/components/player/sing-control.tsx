"use client";

import * as SliderPrimitive from "@radix-ui/react-slider";
import { Loader2, MicVocal } from "lucide-react";
import { useState } from "react";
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
import { cn } from "@/lib/utils";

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
  variant?: "bar" | "immersive";
  className?: string;
}) {
  const sing = useSing();
  const isSong = useIsSong();
  const [open, setOpen] = useState(false);
  if (!isSong) return null;
  const { status, on } = sing;
  const immersive = variant === "immersive";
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
            immersive
              ? "rounded-full text-white hover:bg-white/10"
              : "text-muted-foreground hover:bg-transparent hover:text-foreground",
            singing &&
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
                {sing.blend
                  ? `${Math.round(sing.vocals * 100)}%`
                  : sing.vocals >= 0.5
                    ? "On"
                    : "Off"}
              </span>
            </div>
            <Slider
              value={[level(sing.vocals, sing.blend)]}
              onValueChange={([v]) => sing.setVocals(v / 100)}
              max={100}
              step={sing.blend ? 1 : 100}
              thumbLabelledBy="sing-vocals"
              thumbClassName="opacity-100"
              className="cursor-pointer"
            />
            {!sing.blend && (
              <p className="text-xs text-muted-foreground">
                This instrumental is a different recording, so the vocals can
                only be on or off.
              </p>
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

const level = (vocals: number, blend: boolean) =>
  Math.round((blend ? vocals : Math.round(vocals)) * 100);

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
  const value = level(sing.vocals, sing.blend);
  return (
    <div className={cn("flex flex-col items-center gap-2", className)}>
      <SliderPrimitive.Root
        orientation="vertical"
        value={[value]}
        onValueChange={([v]) => sing.setVocals(v / 100)}
        max={100}
        step={sing.blend ? 1 : 100}
        className="relative h-40 w-12 cursor-pointer touch-none select-none overflow-hidden rounded-full bg-white/15 backdrop-blur-md focus-within:ring-2 focus-within:ring-white [@media(max-height:520px)]:h-24"
      >
        <SliderPrimitive.Track className="absolute inset-0">
          <SliderPrimitive.Range className="absolute inset-x-0 bg-white" />
        </SliderPrimitive.Track>
        <SliderPrimitive.Thumb
          aria-label="Vocals"
          aria-valuetext={
            sing.blend ? `${value}%` : value ? "Vocals on" : "Vocals off"
          }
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
