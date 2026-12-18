"use client";

export type HomeFilter = "all" | "music" | "podcasts";

const FILTERS: { id: HomeFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "music", label: "Music" },
  { id: "podcasts", label: "Podcasts" },
];

/** All / Music / Podcasts: picks which home sections are shown. */
export function HomeFilterChips({
  value,
  onChange,
}: {
  value: HomeFilter;
  onChange: (value: HomeFilter) => void;
}) {
  return (
    <fieldset
      className="m-0 flex min-w-0 items-center gap-2 border-0 p-0"
      aria-label="Show on home"
    >
      {FILTERS.map((f) => (
        <button
          key={f.id}
          type="button"
          className="chip"
          data-active={value === f.id}
          aria-pressed={value === f.id}
          // Picking the active chip again goes back to All, like Your Library.
          onClick={() =>
            onChange(value === f.id && f.id !== "all" ? "all" : f.id)
          }
        >
          {f.label}
        </button>
      ))}
    </fieldset>
  );
}
