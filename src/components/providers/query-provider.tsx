"use client"

import { createSyncStoragePersister } from "@tanstack/query-sync-storage-persister"
import { type Query, QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client"
import { useSession } from "next-auth/react"
import { useEffect, useMemo, useRef, useState } from "react"

const PREFIX = "musicy:rq:"
const DAY = 24 * 60 * 60 * 1000
/** Bump when a persisted response's shape changes, to drop old copies. */
const BUSTER = "1"

/**
 * Small, per-account data that makes the app paint instantly on reload: the
 * home feed, library (sidebar), settings and profile. Shown from this copy
 * straight away, then refreshed in the background. Big or fast-changing
 * things (liked-songs lists, lyrics, admin data) are never saved.
 */
const PERSISTED_ROOTS = new Set([
  "user-feed",
  "playlists",
  "saved-albums",
  "dailyMixes",
  "followed-artists",
  "podcasts",
  "user",
  "profile",
  "artist-applications",
  "album",
  "artist",
  "playlist",
])

function shouldPersist(query: Query) {
  if (query.state.status !== "success") return false
  const root = query.queryKey[0]
  if (typeof root !== "string" || !PERSISTED_ROOTS.has(root)) return false
  // Podcast browse/search results can be large; the library is what matters.
  if (root === "podcasts" && query.queryKey[1] !== "library") return false
  return true
}

/** Forget every account's saved copy (sign-out, shared computers). */
function clearPersisted() {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX)) localStorage.removeItem(k)
  } catch {
    // Storage blocked: nothing was saved either.
  }
}

export function QueryProvider({ children }: { children: React.ReactNode }) {
  const { data: session, status } = useSession()
  const userId = session?.user?.id ?? null

  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 1000 * 60 * 5, // 5 minutes
            // Kept as long as the saved copy, so it can be restored.
            gcTime: DAY,
            refetchOnWindowFocus: false,
          },
        },
      }),
  )

  const persister = useMemo(() => {
    if (!userId || typeof window === "undefined") return null
    return createSyncStoragePersister({
      storage: window.localStorage,
      key: `${PREFIX}${userId}`,
      throttleTime: 2000,
    })
  }, [userId])

  // Signed out: drop the saved copy, and what is in memory if someone was signed
  // in here. Reset rather than clear: clearing also removes queries the open page
  // is waiting on, and it would then show its placeholder forever.
  const hadUser = useRef(false)
  useEffect(() => {
    if (status === "authenticated") hadUser.current = true
    if (status !== "unauthenticated") return
    clearPersisted()
    if (hadUser.current) {
      hadUser.current = false
      queryClient.resetQueries()
    }
  }, [status, queryClient])

  if (!persister) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister,
        maxAge: DAY,
        buster: BUSTER,
        dehydrateOptions: { shouldDehydrateQuery: shouldPersist },
      }}
    >
      {children}
    </PersistQueryClientProvider>
  )
}
