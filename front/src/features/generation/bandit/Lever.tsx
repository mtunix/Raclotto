import { type PointerEvent, useRef } from "react";

interface LeverProps {
    /** Swings it down and back up. */
    pulled: boolean;
    disabled: boolean;
    onPull: () => void;
}

// How far a finger drags it all the way down, from where letting go still pulls it, and what is only a tap.
const FULL_PX = 90;
const ENOUGH = 0.5;
const TAP_PX = 6;

/** The bandit's arm, to drag down or tap. The button below does the same for keys and screen readers. */
export function Lever({ pulled, disabled, onPull }: LeverProps) {
    const grabbedAtRef = useRef<number | undefined>(undefined);

    const follow = (event: PointerEvent<HTMLButtonElement>, pull: number) => event.currentTarget.style.setProperty("--pull", String(pull));
    const pullOf = (event: PointerEvent, from: number) => Math.min(1, Math.max(0, (event.clientY - from) / FULL_PX));

    function letGo(event: PointerEvent<HTMLButtonElement>) {
        const from = grabbedAtRef.current;
        if (from === undefined) return;
        grabbedAtRef.current = undefined;
        follow(event, 0);
        const tapped = Math.abs(event.clientY - from) < TAP_PX;
        if (event.type === "pointerup" && (tapped || pullOf(event, from) >= ENOUGH)) onPull();
    }

    return (
        <button
            type="button"
            tabIndex={-1}
            disabled={disabled}
            className="bandit-lever"
            data-pulled={pulled || undefined}
            onClick={(event) => event.stopPropagation()}
            onPointerDown={(event) => {
                event.currentTarget.setPointerCapture(event.pointerId);
                grabbedAtRef.current = event.clientY;
            }}
            onPointerMove={(event) => {
                if (grabbedAtRef.current !== undefined) follow(event, pullOf(event, grabbedAtRef.current));
            }}
            onPointerUp={letGo}
            onPointerCancel={letGo}
        >
            <span className="bandit-lever-arm" />
            <span className="bandit-lever-knob" />
            <span className="bandit-lever-socket" />
        </button>
    );
}
