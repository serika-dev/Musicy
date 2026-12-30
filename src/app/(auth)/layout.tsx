import type { Metadata } from "next";

/** Sign-in pages have nothing to find in a search engine. */
export const metadata: Metadata = {
  robots: { index: false, follow: true },
};

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
