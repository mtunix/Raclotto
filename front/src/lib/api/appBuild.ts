/*
 * Whether the server has another build of the app than this page runs (ADR 0036). A build is named by its main script,
 * which the server says with every answer. Vite's development server has none, so there it never has another.
 */
let served: string | null = null;
const listeners = new Set<() => void>();

function ownBuild(): string | null {
  const script = document.querySelector('script[type="module"][src^="/assets/"]');
  return script?.getAttribute("src") ?? null;
}

/** Learns the server's build from a response's `X-Raclotto-Build`. */
export function learnBuild(name: unknown): void {
  if (typeof name !== "string" || name === served) return;
  served = name;
  listeners.forEach((listener) => listener());
}

/** The build the server has in place of this page's; null while it is the same, or unknown. */
export function newBuild(): string | null {
  const own = ownBuild();
  return own === null || served === own ? null : served;
}

/** Calls `listener` whenever `newBuild` may have changed; returns the stop. */
export function onBuild(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
