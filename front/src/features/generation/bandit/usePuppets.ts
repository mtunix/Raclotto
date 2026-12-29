import { type RefObject, useEffect, useRef } from "react";
import { BEAT, type Idea, type Pose, nextIdea, poseAt, restingPose, stillPose } from "./acts";
import type { SpinClock } from "./useReels";

export type MachinePhase = "resting" | "spinning" | "won";

/** How far the cat pushes the cap before it falls, in pixels. */
export const PUSHED = 46;
/** So long after a win everybody sits still again. */
const SETTLED_MS = 4500;

/** The pictures of `puppet` lie on each other; shows the one with this look, once it is painted. */
function show(puppet: HTMLElement | null, look: string) {
    const pictures = [...(puppet?.children ?? [])] as HTMLElement[];
    if (!pictures.some(({ dataset }) => dataset.look === look)) return;
    for (const picture of pictures) picture.style.visibility = picture.dataset.look === look ? "visible" : "hidden";
}

function put(puppet: HTMLElement | null, transform: string, shown = true) {
    if (!puppet) return;
    puppet.style.transform = transform;
    puppet.style.visibility = shown ? "visible" : "hidden";
}

/** Puts everybody in `stage` into the pose; the parts say by `data-puppet` who they are, and by variables how far they reach. */
function strike(stage: HTMLElement, { cat, down, away, arm, dog, wag, long, cap, hat }: Pose) {
    const part = (name: string) => stage.querySelector<HTMLElement>(`[data-puppet=${name}]`);
    show(part("cat-looks"), cat);
    put(part("cat"), `translate(${away ? "var(--away)" : "0px"}, ${down}px)`);
    const seen = down < 20;
    put(part("paw-left"), away ? "translateX(var(--away))" : "", seen);
    put(part("paw-right"), away ? "translateX(var(--away))" : "", seen && arm === 0);
    put(part("arm"), `translateY(calc(var(--reach) * ${arm - 1}))`, arm !== 0);
    put(part("hat"), `translateY(${-70 * (hat ?? 0)}px)`, hat !== undefined);
    show(part("dog-looks"), dog);
    show(part("tail"), String(wag));
    put(part("folds"), `scaleX(${long})`);
    put(part("hips"), `translateX(calc(var(--folds) * ${long - 1}))`);
    put(part("caught"), "", cap === "caught");
    const flying = typeof cap === "object" ? cap : undefined;
    put(
        part("cap"),
        flying ? `translate(calc(${-PUSHED * flying.along}px - var(--throw) * ${Math.sqrt(flying.fallen)}), calc(var(--fall) * ${flying.fallen})) rotate(${flying.along * -40 - flying.fallen * 500}deg)` : "",
        flying !== undefined,
    );
}

/** Moves the cat and the dachshund in `stageRef` by hand, twelve times a second as long as there is something to see. */
export function usePuppets(stageRef: RefObject<HTMLElement | null>, phase: MachinePhase, low: boolean, clock: () => SpinClock | undefined) {
    const ideasRef = useRef<Idea[]>([]);
    const clockRef = useRef(clock);
    useEffect(() => {
        clockRef.current = clock;
    });
    useEffect(() => {
        const stage = stageRef.current;
        if (!stage) return;
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            strike(stage, stillPose(phase));
            // Pictures painted later have to be put in place too.
            const timer = setInterval(() => strike(stage, stillPose(phase)), 500);
            return () => clearInterval(timer);
        }
        if (phase === "spinning") ideasRef.current = [...ideasRef.current.slice(-9), nextIdea(ideasRef.current, low)];
        const idea = ideasRef.current.at(-1);
        const since = performance.now();
        const pose = () => {
            const time = performance.now() - since;
            if (phase === "won" && time < SETTLED_MS) return poseAt({ idea, pulled: Infinity, won: time, standing: 1 });
            if (phase === "won") return poseAt({ idea, pulled: Infinity, won: SETTLED_MS, standing: 1 });
            return phase === "spinning" ? poseAt({ idea, ...(clockRef.current() ?? { pulled: time, standing: 0 }) }) : restingPose(time);
        };
        const timer = setInterval(() => strike(stage, pose()), BEAT);
        strike(stage, pose());
        return () => clearInterval(timer);
    }, [stageRef, phase, low]);
}
