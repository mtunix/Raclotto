import { useEffect, useState, type RefObject } from "react";

/** Whether `element` fills the screen, and a toggle; for the TV at the table. */
export function useFullscreen(element: RefObject<HTMLDivElement | null>) {
    const [fullscreen, setFullscreen] = useState(false);
    useEffect(() => {
        const onChange = () => setFullscreen(document.fullscreenElement === element.current);
        document.addEventListener("fullscreenchange", onChange);
        return () => document.removeEventListener("fullscreenchange", onChange);
    }, [element]);
    const supported = typeof document.documentElement.requestFullscreen === "function";
    const toggle = () => {
        const request = fullscreen ? document.exitFullscreen() : element.current?.requestFullscreen();
        void request?.catch((e: unknown) => console.error("Fullscreen failed:", e));
    };
    return { fullscreen, supported, toggle };
}
