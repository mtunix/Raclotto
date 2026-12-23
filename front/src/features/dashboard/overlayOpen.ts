/** What antd opens over the page: modals and drawers, dropdowns, selects, tooltips and popovers. */
const OVERLAYS = ["dialog", "menu", "listbox", "tooltip"].map((role) => `body > :not(#root) [role="${role}"]`).join();

function visible(element: Element): boolean {
    for (let node: Element | null = element; node; node = node.parentElement) {
        if (getComputedStyle(node).display === "none") return false;
    }
    return true;
}

/**
 * Whether something is open over the page that Escape closes: antd renders it beside the app's root, and keeps
 * it hidden there once closed. In fullscreen nothing outside the fullscreen element shows.
 */
export function overlayOpen(): boolean {
    if (document.fullscreenElement) return false;
    return [...document.querySelectorAll(OVERLAYS)].some(visible);
}
