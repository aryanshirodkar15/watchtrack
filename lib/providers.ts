import { db } from "@/db";
import { providerCache } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { getWatchProviders, type TmdbProvider } from "@/lib/tmdb";

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export type TitleRef = { tmdbId: number; mediaType: "movie" | "tv" };

// US streaming providers for a batch of titles, backed by the provider_cache
// table so repeated page loads don't re-hit TMDB. Keys in the returned map
// are `${mediaType}-${tmdbId}`.
export async function getProvidersForTitles(titles: TitleRef[]) {
  const result: Record<string, TmdbProvider[]> = {};

  await Promise.all(
    titles.map(async ({ tmdbId, mediaType }) => {
      const key = `${mediaType}-${tmdbId}`;

      const cached = await db
        .select()
        .from(providerCache)
        .where(
          and(eq(providerCache.tmdbId, tmdbId), eq(providerCache.mediaType, mediaType))
        )
        .get();
      if (
        cached?.fetchedAt &&
        Date.now() - Date.parse(cached.fetchedAt) < CACHE_TTL_MS
      ) {
        result[key] = JSON.parse(cached.providers);
        return;
      }

      let providers: TmdbProvider[];
      try {
        providers = await getWatchProviders(tmdbId, mediaType);
      } catch {
        // TMDB hiccup: serve stale data if we have it, and don't cache the
        // failure so the next load retries.
        result[key] = cached ? JSON.parse(cached.providers) : [];
        return;
      }

      await db
        .insert(providerCache)
        .values({
          tmdbId,
          mediaType,
          providers: JSON.stringify(providers),
          fetchedAt: new Date().toISOString(),
        })
        .onConflictDoUpdate({
          target: [providerCache.tmdbId, providerCache.mediaType],
          set: {
            providers: JSON.stringify(providers),
            fetchedAt: new Date().toISOString(),
          },
        });
      result[key] = providers;
    })
  );

  return result;
}
