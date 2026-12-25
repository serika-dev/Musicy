"use client";

import type { Session } from "next-auth";
import { SessionProvider } from "next-auth/react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { MusicPlayerProvider } from "@/contexts/music-player-context";
import { SingProvider } from "@/contexts/sing-context";
import { QueryProvider } from "./query-provider";

export function Providers({
  children,
  session,
}: {
  children: React.ReactNode;
  /** From the server, so useSession() isn't "loading" on first render. */
  session?: Session | null;
}) {
  return (
    <SessionProvider session={session} refetchOnWindowFocus={false}>
      <QueryProvider>
        <MusicPlayerProvider>
          <SingProvider>
            <TooltipProvider delayDuration={200}>{children}</TooltipProvider>
          </SingProvider>
        </MusicPlayerProvider>
      </QueryProvider>
    </SessionProvider>
  );
}
