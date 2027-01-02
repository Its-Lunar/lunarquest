import { useEffect, useState } from "react";

export interface ReleaseMeta {
  version: string;
  generatedAt: string;
  source: "github" | "local" | "unavailable";
  tag?: string;
  assets: Record<string, number>;
}

let cachedPromise: Promise<ReleaseMeta | null> | null = null;

export function formatBytes(bytes?: number | null): string | null {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return null;
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
}

export function useReleaseMeta(): ReleaseMeta | null {
  const [meta, setMeta] = useState<ReleaseMeta | null>(null);

  useEffect(() => {
    let active = true;
    if (!cachedPromise) {
      cachedPromise = fetch("/release-meta.json", { cache: "no-store" })
        .then((resp) => (resp.ok ? (resp.json() as Promise<ReleaseMeta>) : null))
        .catch(() => null);
    }
    void cachedPromise.then((data) => {
      if (active) setMeta(data);
    });
    return () => {
      active = false;
    };
  }, []);

  return meta;
}
