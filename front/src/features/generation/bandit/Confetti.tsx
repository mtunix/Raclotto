import type { CSSProperties } from "react";
import type { BoxPlan } from "./boxPlan";

const IN = [0.1, 0.75, 0.9, 0.2, 0.35, 0.95, 0.6, 0.45, 0, 0.6, 0.8, 0, 0.25, 0.85, 1, 0.35, 0.5, 0.15];

/** Where the bits from the hole punch lie in the end: beside the slip, on both sides and never on it. */
const BITS = Array.from({ length: 18 }, (_, i) => ({
    side: i % 2,
    in: IN[i],
    down: (Math.floor(i / 2) + ((i * 0.618) % 1) * 0.8) / 9,
    from: ((i * 0.382) % 1),
    high: 60 + ((i * 47) % 70),
}));

/** What the machine pays out: somebody emptied the hole punch behind it. */
export function Confetti({ plan }: { plan: BoxPlan }) {
    const { width, height, lid, wide } = plan;
    const beside = wide ? 90 : 12;
    return (
        <span className="bandit-confetti" aria-hidden>
            {BITS.map((bit, i) => {
                const [x, y] = [bit.side ? width - 9 - bit.in * beside : 2 + bit.in * beside, height + 8 + bit.down * 190];
                const [fromX, fromY] = [18 + bit.from * (width - 44), lid + 4];
                return (
                    <span
                        // eslint-disable-next-line @eslint-react/no-array-index-key -- a bit is nothing but its place
                        key={i}
                        className="bandit-bit"
                        style={{ left: x, top: y, "--from-x": `${fromX - x}px`, "--from-y": `${fromY - y}px`, "--high": `${bit.high}px` } as CSSProperties}
                    />
                );
            })}
        </span>
    );
}
