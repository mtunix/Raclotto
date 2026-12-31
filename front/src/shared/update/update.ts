import { useEffect, useSyncExternalStore } from "react";
import { useLocation } from "react-router";
import { useAppStore } from "../../AppSlice";
import { newBuild, onBuild } from "../../lib/api/appBuild";
import { changesUnderway } from "../../lib/api/transport";

/*
 * Loads the app anew once the server has another build of it (ADR 0036): with the next page somebody opens, at once
 * where a page failed or nobody has anything to lose, and otherwise when they say so (`UpdateNotice`).
 */
const LOADED_FOR_KEY = "update_loaded_for";
const AGAIN_MS = 5_000;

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

/**
 * Loads the new build if there is one and nothing gets lost by it: neither a change on its way nor XP being told.
 * Once for each build, or a page that a cache keeps giving out would be loaded for ever.
 */
export function loadUpdate(): void {
  const build = newBuild();
  if (build === null || loadedFor(build) || changesUnderway() || useAppStore.getState().xpNotification.visible) return;
  try {
    window.sessionStorage.setItem(LOADED_FOR_KEY, build);
  } catch {
    return;
  }
  page.reload();
}

/** Turning to another page loads the update: what was typed on the last one is given up by then. */
export function useUpdateWithNextPage(): void {
  const { pathname } = useLocation();
  useEffect(() => loadUpdate(), [pathname]);
}

/** Loads an update as soon as it is known. In fullscreen it waits, as a page can't go back there by itself. */
export function useUpdateAtOnce(): void {
  const update = useUpdate();
  useEffect(() => {
    if (!update) return;
    const load = () => {
      if (!document.fullscreenElement) loadUpdate();
    };
    load();
    const again = window.setInterval(load, AGAIN_MS);
    return () => window.clearInterval(again);
  }, [update]);
}
