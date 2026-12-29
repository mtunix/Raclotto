import { useLayoutEffect, useRef } from "react";
import type { Drawing } from "./drawing";
import styles from "./PaperPicture.module.css";
import { hang } from "./pictures";

/** A drawing on the page as decoration: what it shows has to be said beside it. Square, as wide as its place unless a class sizes it. */
export function PaperPicture({ drawing, className = "" }: { drawing: Drawing; className?: string }) {
    const placeRef = useRef<HTMLCanvasElement>(null);
    useLayoutEffect(() => (placeRef.current ? hang(placeRef.current, drawing) : undefined), [drawing]);
    return <canvas ref={placeRef} width={1} height={1} className={`${styles.picture} ${className}`} aria-hidden />;
}
