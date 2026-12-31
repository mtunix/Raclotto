/** What the recap's button leaves in the history, for closing to go back to the very recap it came from. */
export const FROM_RECAP = { fromRecap: true };

export const cameFromRecap = (state: unknown): boolean =>
    typeof state === "object" && state !== null && "fromRecap" in state && state.fromRecap === true;
