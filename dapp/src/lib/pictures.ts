/** The same picture under a new address, so the browser really asks again. Null for pictures that aren't ours. */
export function retryUrl(src: string, attempt: number, origin: string): string | null {
  if (!URL.canParse(src)) return null;
  const url = new URL(src);
  if (url.origin !== origin) return null;
  url.searchParams.set("retry", String(attempt));
  return url.href;
}

const asked = new Set<string>();

/** Fetch pictures before they are needed, once each. */
export function preloadPictures(sources: readonly string[]): void {
  for (const src of sources) {
    if (asked.has(src)) continue;
    asked.add(src);
    const img = new Image();
    img.onerror = () => asked.delete(src);
    img.src = src;
  }
}
