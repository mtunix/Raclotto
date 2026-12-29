// What the slip below the machine takes for an ordinary pan.
const SLIP_PX = 340;

const behavior = () => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth");

/** Scrolls so that `machine` stands at the top, if it or the slip it is about to print would be cut off otherwise. */
export function bringIntoView(machine: HTMLElement | null) {
    if (!machine) return;
    const { top, bottom } = machine.getBoundingClientRect();
    const { scrollMarginTop, scrollMarginBottom } = getComputedStyle(machine);
    const fits = top >= parseFloat(scrollMarginTop) && bottom + SLIP_PX <= window.innerHeight - parseFloat(scrollMarginBottom);
    if (fits) return;
    machine.scrollIntoView?.({ behavior: behavior(), block: "start" });
}

/** Scrolls on as far as it takes to show the slip that came out of `machine` down to its stars, but not past its title. */
export function bringSlipIntoView(machine: HTMLElement | null) {
    const slip = machine?.querySelector(".bandit-slip");
    const stars = slip?.querySelector(".bandit-stars");
    if (!machine || !slip || !stars) return;
    const { scrollMarginTop, scrollMarginBottom } = getComputedStyle(machine);
    const below = stars.getBoundingClientRect().bottom + parseFloat(scrollMarginBottom) - window.innerHeight;
    const above = slip.getBoundingClientRect().top - parseFloat(scrollMarginTop);
    const top = Math.min(below, above);
    if (top > 0) window.scrollBy?.({ behavior: behavior(), top });
}
