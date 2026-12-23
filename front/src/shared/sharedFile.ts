/** Hands a file made in the browser to the user: into their downloads, or to another app. */

// The browser may still be reading the address right after the click.
const REVOKE_AFTER_MS = 60_000;

export function saveFile(file: File): void {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), REVOKE_AFTER_MS);
}

/** Whether this browser can hand a file of this type to another app; most desktop ones can't. */
export function canShareFiles(type: string): boolean {
    if (typeof navigator.share !== "function" || typeof navigator.canShare !== "function") return false;
    try {
        return navigator.canShare({ files: [new File([""], "file", { type })] });
    } catch {
        return false;
    }
}

/**
 * Opens the share sheet. "cancelled" when the user closes it; "blocked" when the browser no longer counts
 * the tap that asked for it, as Safari does after a while: another tap works.
 */
export function shareFile(file: File): Promise<"shared" | "cancelled" | "blocked"> {
    return navigator.share({ files: [file] }).then(
        () => "shared",
        (error: unknown) => {
            const name = error instanceof DOMException ? error.name : "";
            if (name === "AbortError") return "cancelled";
            if (name === "NotAllowedError") return "blocked";
            throw error;
        },
    );
}
