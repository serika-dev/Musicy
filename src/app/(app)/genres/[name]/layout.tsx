import type { Metadata } from "next";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ name: string }>;
}): Promise<Metadata> {
  const name = decodeURIComponent((await params).name);
  return {
    title: name,
    description: `The most played ${name} songs and albums.`,
  };
}

export default function GenreLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
