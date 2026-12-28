import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { default: "Categories", template: "%s | Serika Music" },
  description: "Browse the whole library by category.",
};

export default function GenresLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
