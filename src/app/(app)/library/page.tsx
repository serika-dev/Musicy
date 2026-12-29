"use client";

import { Library } from "lucide-react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { LibraryPage as YourLibrary } from "@/components/library/library-page";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";

/** Your Library as a full page (the mobile tab, and "Your Library" links). */
export default function LibraryPage() {
  const { status } = useSession();

  if (status === "loading") return null;
  if (status !== "authenticated") {
    return (
      <EmptyState
        icon={<Library />}
        title="Your Library"
        description="Log in to keep your playlists, saved albums, artists and shows in one place."
        action={
          <Button asChild className="rounded-full">
            <Link href="/login">Log in</Link>
          </Button>
        }
      />
    );
  }

  return <YourLibrary />;
}
