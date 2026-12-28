"use client";

import { useSession } from "next-auth/react";
import { HomeFeed } from "@/components/home/home-feed";
import { HomeSkeleton } from "@/components/home/home-skeleton";
import { LandingPage } from "@/components/landing/landing-page";

export default function Home() {
  const { data: session, status } = useSession();
  if (session) return <HomeFeed />;
  // While the session is still unknown, the signed-in home's shape, so
  // listeners never see the landing page flash by.
  if (status !== "unauthenticated") return <HomeSkeleton />;
  return <LandingPage />;
}
