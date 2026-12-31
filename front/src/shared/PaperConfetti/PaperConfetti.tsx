import type { CSSProperties } from "react";
import "./PaperConfetti.css";

/** A bit from the hole punch, by CSS lengths: where it lies in the end, and from where and how high it was thrown there. */
export interface ConfettiBit {
    left: string;
    top: string;
    /** From where it lies. */
    fromX: string;
    fromY: string;
    high: string;
    /** When it is thrown; at once by default. */
    after?: string;
}

interface PaperConfettiProps {
    bits: ConfettiBit[];
    className: string;
    /** How many milliseconds ago it was thrown, where another page showed it before. */
    age?: number;
}

/** Paper confetti, thrown once and then lying where it fell; with reduced motion it just lies there. */
export function PaperConfetti({ bits, className, age = 0 }: PaperConfettiProps) {
    return (
        <span className={className} style={{ "--thrown": `${-age}ms` } as CSSProperties} aria-hidden>
            {bits.map(({ left, top, fromX, fromY, high, after = "0s" }, i) => (
                <span
                    // eslint-disable-next-line @eslint-react/no-array-index-key -- a bit is nothing but its place
                    key={i}
                    className="paper-confetti-bit"
                    style={{ left, top, "--from-x": fromX, "--from-y": fromY, "--high": high, "--after": after } as CSSProperties}
                />
            ))}
        </span>
    );
}
