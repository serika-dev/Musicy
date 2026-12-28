"use client";

import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useEffect } from "react";
import { HomeSkeleton } from "@/components/home/home-skeleton";
import { useProfile } from "@/hooks/useProfile";

/** An old address: sends people on to where they belong. */
export default function DashboardPage() {
  const { status } = useSession();
  const { data: profile, isError } = useProfile();
  const router = useRouter();

  // Replaced rather than pushed, so Back doesn't land here and bounce again.
  useEffect(() => {
    if (status === "unauthenticated") router.replace("/login");
    else if (profile) router.replace(profile.role === "ADMIN" ? "/admin" : "/");
    else if (isError) router.replace("/");
  }, [status, profile, isError, router]);

  return <HomeSkeleton />;
}
