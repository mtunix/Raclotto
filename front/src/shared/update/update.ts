import { useEffect, useSyncExternalStore } from "react";
import { useLocation } from "react-router";
import { getHealth } from "../../api/generated/endpoints/health/health";
import { useAppStore } from "../../AppSlice";
import { newBuild, onBuild } from "../../lib/api/appBuild";
import { changesUnderway } from "../../lib/api/transport";

/*
 * Loads the app anew once the server has another build of it (ADR 0036): with the next page somebody opens, at once
 * where a page failed or nobody has anything to lose, and otherwise when they say so (`UpdateNotice`).
 */
const LOADED_FOR_KEY = "update_loaded_for";
/** Later than that, whoever opened a page may be in the middle of something on it. */
const LATE_MS = 2_000;

/** What the tests replace, as jsdom can't load a page. */
export const page = { reload: () => window.location.reload() };

/** Whether the server has another build than this page runs. */
export function useUpdate(): boolean {
  return useSyncExternalStore(onBuild, newBuild) !== null;
}

function loadedFor(build: string): boolean {
  try {
    return window.sessionStorage.getItem(LOADED_FOR_KEY) === build;
  } catch {
    // Nothing to remember it in: then nothing is loaded without being asked.
    return true;
  }
}

/** Whether there is a new build this tab hasn't been loaded anew for yet. */
export function updateAwaits(): boolean {
  const build = newBuild();
  return build !== null && !loadedFor(build);
}

/** Remembers for which build this tab is loaded; false where it can't. */
function remember(build: string): boolean {
  try {
    window.sessionStorage.setItem(LOADED_FOR_KEY, build);
    return true;
  } catch {
    return false;
  }
}

/**
 * Loads the new build if there is one, the server answers, or the browser's own error page would take the app's place, and
 * nothing gets lost by it: neither a change on its way nor XP being told. Once for each build, or a page that a cache
 * keeps giving out would be loaded for ever; `byHand` as often as somebody asks. Returns whether it does.
 */
export async function loadUpdate(byHand = false): Promise<boolean> {
  const may = () => !changesUnderway() && (byHand ? newBuild() !== null : updateAwaits() && !useAppStore.getState().xpNotification.visible);
  if (!may()) return false;
  const asked = performance.now();
  try {
    await getHealth();
  } catch {
    return false;
  }
  const build = newBuild();
  if (build === null || !may() || (!byHand && performance.now() - asked > LATE_MS)) return false;
  if (!remember(build) && !byHand) return false;
  page.reload();
  return true;
}

/** Turning to another page loads the update: what was typed on the last one is given up by then. */
export function useUpdateWithNextPage(): void {
  const { pathname } = useLocation();
  useEffect(() => void loadUpdate(), [pathname]);
}

/** Tries to load the update until it does, while `wanted`. */
export function useLoadUpdate(wanted: boolean, { byHand = false, againMs }: { byHand?: boolean; againMs: number }): void {
  useEffect(() => {
    if (!wanted) return;
    let timer: number | undefined;
    let over = false;
    const load = async () => {
      // A page can't go back to fullscreen by itself.
      const loads = (byHand || !document.fullscreenElement) && (await loadUpdate(byHand));
      if (!loads && !over) timer = window.setTimeout(() => void load(), againMs);
    };
    void load();
    return () => {
      over = true;
      window.clearTimeout(timer);
    };
  }, [wanted, byHand, againMs]);
}

/** Loads an update as soon as it is known. In fullscreen it waits. */
export function useUpdateAtOnce(): void {
  useLoadUpdate(useUpdate(), { againMs: 5_000 });
}
