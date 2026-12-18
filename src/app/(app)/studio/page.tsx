"use client";

import { Mic2 } from "lucide-react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { EmptyState } from "@/components/shared/empty-state";
import { ArtistStudio } from "@/components/studio/artist-studio";
import { Button } from "@/components/ui/button";

export default function StudioPage() {
  const { status } = useSession();
  if (status === "loading") return null;
  if (status !== "authenticated")
    return (
      <EmptyState
        icon={<Mic2 />}
        title="Artist Studio"
        description="Log in to manage your artist profile and releases."
        action={
          <Button asChild className="rounded-full">
            <Link href="/login">Log in</Link>
          </Button>
        }
      />
    );
  return <ArtistStudio />;
}
