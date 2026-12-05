import { useEffect, useState } from "react";

import { api } from "@/lib/tauri";

/**
 * Local artwork URL resolution with an in-memory cache and in-flight
 * de-duplication, so the same image is only read from disk once per session.
 */

const artworkMemoryCache = new Map<string, string>();
const artworkInflight = new Map<string, Promise<string>>();

/**
 * Reads a local artwork path from Rust and returns a data URL.
 * Results (including misses) are cached for the session.
 */
export async function resolveArtworkSrc(localPath: string | null | undefined): Promise<string> {
  const key = (localPath ?? "").trim();
  if (!key) return "";
  const cached = artworkMemoryCache.get(key);
  if (cached !== undefined) return cached;

  let pending = artworkInflight.get(key);
  if (!pending) {
    pending = api
      .readArtworkDataUrl(key)
      .then((dataUrl) => {
        if (dataUrl) {
          artworkMemoryCache.set(key, dataUrl);
        }
        artworkInflight.delete(key);
        return dataUrl;
      })
      .catch(() => {
        artworkInflight.delete(key);
        return "";
      });
    artworkInflight.set(key, pending);
  }
  return pending;
}

/** React hook that resolves a local artwork path into a displayable data URL. */
export function useArtworkUrl(localPath: string | null | undefined): string {
  const key = (localPath ?? "").trim();
  const [url, setUrl] = useState<string>(() =>
    key ? artworkMemoryCache.get(key) ?? "" : ""
  );

  useEffect(() => {
    if (!key) {
      setUrl("");
      return;
    }
    const cached = artworkMemoryCache.get(key);
    if (cached !== undefined) {
      setUrl(cached);
      return;
    }
    let cancelled = false;
    void resolveArtworkSrc(key).then((resolved) => {
      if (!cancelled) {
        setUrl(resolved);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [key]);

  return url;
}
