import { createContext, use, useEffect, useSyncExternalStore } from "react";
import type { Job, PaintShop } from "./paintShop";
import type { Pictures } from "./pictures";

interface Painting {
    /** Who paints for the machine; null as long as it isn't laid out, so there is nothing to paint yet. */
    shop: PaintShop | null;
    pictures: Pictures;
    /** How wide the machine is, in pixels. */
    width: number;
}

export const PaintingContext = createContext<Painting | null>(null);

function usePainting(): Painting {
    const painting = use(PaintingContext);
    if (!painting) throw new Error("only within the slot machine");
    return painting;
}

/** What the machine's pieces look like in its plan and light. */
export const usePictures = (): Pictures => usePainting().pictures;

/** How wide the machine is, in pixels. */
export const useMachineWidth = (): number => usePainting().width;

const nothing = () => () => {};

/** The job's picture, ordered as soon as somebody shows it: the lower the `rank`, the earlier. */
export function usePainted(job: Job, rank: number) {
    const { shop } = usePainting();
    useEffect(() => shop?.order(job, rank), [shop, job, rank]);
    return useSyncExternalStore(shop?.subscribe ?? nothing, () => shop?.painted(job.key));
}
