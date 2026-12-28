"use client";

import { Sparkles } from "lucide-react";
import { MixCard } from "@/components/home/mix-card";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { useDailyMixes } from "@/hooks/useDailyMixes";

const GRID =
  "grid grid-cols-1 gap-4 min-[26rem]:grid-cols-2 lg:grid-cols-3 lg:gap-6 xl:grid-cols-4 2xl:grid-cols-5";

export default function DailyMixesPage() {
  const { data: mixes, isLoading, error, refetch } = useDailyMixes();
  return (
    <div className="space-y-6 pb-6 lg:space-y-8">
      <PageHeader
        title="Daily mixes"
        description="New every day, from what you play and like."
      />
      {isLoading ? (
        <div className={GRID} aria-busy="true">
          {["a", "b", "c", "d"].map((k) => (
            <div
              key={k}
              className="aspect-[4/5] animate-pulse rounded-[1.75rem] bg-foreground/[0.07]"
            />
          ))}
        </div>
      ) : error ? (
        <EmptyState
          icon={<Sparkles />}
          title="Couldn't load your mixes"
          description="Check your connection and try again."
          action={<Button onClick={() => refetch()}>Try again</Button>}
        />
      ) : mixes?.length ? (
        <div className={GRID}>
          {mixes.map((mix) => (
            <MixCard key={mix.id} mix={mix} />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={<Sparkles />}
          title="No mixes yet"
          description="Play or like a few songs and they'll turn up here."
        />
      )}
    </div>
  );
}
