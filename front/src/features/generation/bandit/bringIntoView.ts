// What the slip below the machine takes for an ordinary pan.
const SLIP_PX = 340;

const behavior = () => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth");

/** Scrolls so that `machine` stands at the top, if it or the slip it is about to print would be cut off otherwise. */
export function bringIntoView(machine: HTMLElement | null) {
    if (!machine) return;
    const { top, bottom } = machine.getBoundingClientRect();
    const { scrollMarginTop, scrollMarginBottom } = getComputedStyle(machine);
    const slot = machine.querySelector(".bandit-slot");
    const reel = machine.querySelector(".bandit-reel");
    // Whoever pulls again from the slip has the button under the finger: it stays there while the reels can be seen.
    if (slot && reel && slot.getBoundingClientRect().height > 0 && reel.getBoundingClientRect().top >= parseFloat(scrollMarginTop)) return;
    const fits = top >= parseFloat(scrollMarginTop) && bottom + SLIP_PX <= window.innerHeight - parseFloat(scrollMarginBottom);
    if (fits) return;
    machine.scrollIntoView?.({ behavior: behavior(), block: "start" });
}

/** Scrolls on as far as it takes to show the slip that came out of `machine` down to its stars, but not past its title. */
export function bringSlipIntoView(machine: HTMLElement | null) {
    const slot = machine?.querySelector(".bandit-slot");
    const slip = slot?.querySelector(".bandit-slip");
    const stars = slip?.querySelector(".bandit-stars");
    if (!machine || !slot || !slip || !stars) return;
    const { scrollMarginTop, scrollMarginBottom } = getComputedStyle(machine);
    // Out all the way, which it may not be yet, its title is at the slot.
    const title = slot.getBoundingClientRect().top;
    const down = stars.getBoundingClientRect().bottom - slip.getBoundingClientRect().top;
    const below = title + down + parseFloat(scrollMarginBottom) - window.innerHeight;
    const above = title - parseFloat(scrollMarginTop);
    const top = Math.min(below, above);
    if (top > 0) window.scrollBy?.({ behavior: behavior(), top });
}
