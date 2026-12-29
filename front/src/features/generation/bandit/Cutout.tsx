import type { CSSProperties } from "react";
import type { Job } from "./paintShop";
import { usePainted } from "./shopContext";

interface CutoutProps {
    job: Job;
    rank: number;
    /** Where its drawing's 0/0 is put, and what it turns around. */
    x?: number;
    y?: number;
    /** Shown so many times larger than it was painted. */
    scale?: number;
    className?: string;
    /** What a puppet's pictures are told apart by (`usePuppets`). */
    look?: string;
}

/** A painted piece of the machine, as decoration; nothing until it is painted. */
export function Cutout({ job, rank, x = 0, y = 0, scale = 1, className = "", look }: CutoutProps) {
    const painted = usePainted(job, rank);
    if (!painted) return null;
    const style: CSSProperties = {
        left: x + painted.x * scale,
        top: y + painted.y * scale,
        width: painted.width * scale,
        height: painted.height * scale,
        transformOrigin: `${-painted.x * scale}px ${-painted.y * scale}px`,
    };
    return <img src={painted.url} alt="" draggable={false} className={`bandit-cutout ${className}`} style={style} data-look={look} />;
}
