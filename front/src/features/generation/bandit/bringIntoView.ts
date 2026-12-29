// What the slip below the machine takes for an ordinary pan.
const SLIP_PX = 340;

/** Scrolls so that `machine` stands at the top, if it or the slip it is about to print would be cut off otherwise. */
export function bringIntoView(machine: HTMLElement | null) {
    if (!machine) return;
    const { top, bottom } = machine.getBoundingClientRect();
    const { scrollMarginTop, scrollMarginBottom } = getComputedStyle(machine);
    const fits = top >= parseFloat(scrollMarginTop) && bottom + SLIP_PX <= window.innerHeight - parseFloat(scrollMarginBottom);
    if (fits) return;
    const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
    machine.scrollIntoView?.({ behavior, block: "start" });
}
