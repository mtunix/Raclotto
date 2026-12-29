import { noise, scatter } from "./cut";
import type { Paper } from "./drawing";

/** What paper looks like up close: small tiles, each made when it is first needed and repeated ever after. */

export interface Tile {
    image: HTMLCanvasElement;
    /** How many units of a drawing's grid one of its pixels covers, each way. */
    acrossX: number;
    acrossY: number;
}

export function easel(width: number, height: number) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width));
    canvas.height = Math.max(1, Math.round(height));
    const brush = canvas.getContext("2d");
    return brush && { canvas, brush };
}

/** Paints a tile of so many units with `fineness` pixels each. */
function printed(width: number, height: number, fineness: number, paint: (brush: CanvasRenderingContext2D, luck: (key: number) => number) => void): Tile | null {
    const made = easel(width * fineness, height * fineness);
    if (!made) return null;
    made.brush.scale(fineness, fineness);
    paint(made.brush, (key) => (scatter(key, 11, 3) + 1) / 2);
    return { image: made.canvas, acrossX: 1 / fineness, acrossY: 1 / fineness };
}

/** Tones a tile pixel by pixel, some rows at each step: on a phone all of them are felt. */
function* toned(width: number, height: number, tone: (x: number, y: number, set: (red: number, green: number, blue: number, alpha: number) => void) => void): Generator<void, ReturnType<typeof easel>> {
    const made = easel(width, height);
    if (!made) return null;
    const image = made.brush.createImageData(width, height);
    let at = 0;
    const set = (red: number, green: number, blue: number, alpha: number) => {
        image.data[at] = red;
        image.data[at + 1] = green;
        image.data[at + 2] = blue;
        image.data[at + 3] = alpha;
    };
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++, at += 4) tone(x, y, set);
        if (y % ROWS === ROWS - 1) yield;
    }
    made.brush.putImageData(image, 0, 0);
    return made;
}

const ROWS = 12;
const TOOTH = 288;

/** The tooth of the paper and the fibres in it, as light and dark to lay over a colour; one of its pixels is one of the screen. */
function* tooth(): Generator<void, Tile | null> {
    const rough = (x: number, y: number) => scatter(x % TOOTH, y % TOOTH, 8);
    const made = yield* toned(TOOTH, TOOTH, (x, y, set) => {
        const relief = rough(x, y) + rough(x + 1, y) + rough(x, y + 1) - rough(x + 2, y + 2) - rough(x + 3, y + 2) - rough(x + 2, y + 3);
        const tone = relief > 0 ? 255 : 30;
        set(tone, tone, tone, Math.min(44, Math.abs(relief) * 8.5));
    });
    if (!made) return null;
    const { canvas, brush } = made;
    brush.lineCap = "round";
    for (let i = 0; i < 90; i++) {
        const luck = (key: number) => scatter(i, key, 21);
        const [x, y, turn] = [((luck(1) + 1) / 2) * TOOTH, ((luck(2) + 1) / 2) * TOOTH, luck(3) * Math.PI];
        const [dx, dy, bend] = [Math.cos(turn) * (8 + 5 * luck(4)), Math.sin(turn) * (8 + 5 * luck(4)), luck(5) * 4];
        brush.strokeStyle = luck(6) < 0.1 ? "#ffffff38" : "#321e0a29";
        brush.lineWidth = 1 + 0.3 * luck(7);
        brush.beginPath();
        brush.moveTo(x, y);
        brush.quadraticCurveTo(x + dx / 2 - (bend * dy) / 8, y + dy / 2 + (bend * dx) / 8, x + dx, y + dy);
        brush.stroke();
    }
    return { image: canvas, acrossX: 1, acrossY: 1 };
}

const PLANK = 215;

/** Two planks, their grain along y; stretched, as nothing in them is fine that way. */
function* wood(): Generator<void, Tile | null> {
    const [wide, high, stretch] = [PLANK * 2, 120, 5];
    const made = yield* toned(wide, high, (x, row, set) => {
        const plank = Math.floor(x / PLANK);
        const [across, y] = [x % PLANK, row * stretch];
        const seed = plank * 7 + 3;
        const over = high * stretch;
        const warp = noise(x / 80, y / 200, seed, 1e6, over / 200) * 23;
        const ring = Math.sin((x + warp * 2.1) / 5.5 + noise(x / 30, y / 300, seed, 1e6, over / 300) * 5) / 2 + 0.5;
        const grain = noise(x / 1.3, y / 50, seed + 9, 1e6, over / 50);
        const gap = across < 2 ? 0.44 : across < 3 ? 0.8 : 1;
        const light = (0.84 + 0.1 * ring + 0.08 * grain + (plank ? 0.04 : -0.03)) * gap;
        set(196 * light, 146 * light, 98 * light, 255);
    });
    return made && { image: made.canvas, acrossX: 1, acrossY: stretch };
}

const news = () =>
    printed(186, 204, 1.5, (brush, luck) => {
        brush.fillStyle = "#28231ebb";
        for (const [x, y, width] of [[3, 4, 44], [65, 88, 36], [127, 40, 50]]) brush.fillRect(x, y, width, 6);
        brush.fillStyle = "#322d2880";
        for (let column = 0; column < 3; column++) {
            for (let row = 0; row < 34; row++) {
                if ((row + column * 9) % 17 < 2 - (column % 2)) continue;
                for (let x = column * 62 + 3, word = 0; x < column * 62 + 54; word++) {
                    const long = 3 + luck(column * 997 + row * 31 + word) * 9;
                    brush.fillRect(x, row * 6, Math.min(long, column * 62 + 56 - x), 1.9);
                    x += long + 2;
                }
            }
        }
    });

const card = () =>
    printed(7, 7, 3, (brush) => {
        brush.fillStyle = "#46230a38";
        brush.fillRect(0, 0, 2.6, 7);
        brush.fillStyle = "#ffebc82e";
        brush.fillRect(3.4, 0, 1.7, 7);
    });

const squared = () =>
    printed(9, 9, 3, (brush) => {
        brush.fillStyle = "#46789673";
        brush.fillRect(0, 0, 0.8, 9);
        brush.fillRect(0, 0, 9, 0.8);
    });

const foil = () =>
    printed(150, 150, 1.5, (brush, luck) => {
        for (let i = 0; i < 60; i++) {
            const near = (key: number) => luck(i * 9 + key) * 56 - 28;
            const [x, y] = [28 + luck(i * 9) * 94, 28 + luck(i * 9 + 1) * 94];
            brush.fillStyle = i % 2 ? "#ffffff24" : "#281e1a1c";
            brush.beginPath();
            brush.moveTo(x, y);
            brush.lineTo(x + near(2), y + near(3));
            brush.lineTo(x + near(4), y + near(5));
            brush.fill();
        }
    });

const CHECK = 15;

const check = (color: string) =>
    printed(CHECK * 2, CHECK * 2, 2, (brush) => {
        brush.fillStyle = color;
        brush.globalAlpha = 0.42;
        brush.fillRect(0, 0, CHECK, CHECK * 2);
        brush.fillRect(0, 0, CHECK * 2, CHECK);
    });

function finished<Made>(work: Generator<void, Made>): Made {
    for (;;) {
        const step = work.next();
        if (step.done) return step.value;
    }
}

const MAKERS: Record<Exclude<Paper, "plain">, (color: string) => Tile | null> = { card, news, squared, check, foil, wood: () => finished(wood()) };
const tiles = new Map<string, Tile | null>();

function kept(key: string, make: () => Tile | null): Tile | null {
    let tile = tiles.get(key);
    if (tile === undefined) {
        tile = make();
        tiles.set(key, tile);
    }
    return tile;
}

export const printOf = (paper: Exclude<Paper, "plain">, color: string) => kept(paper === "check" ? paper + color : paper, () => MAKERS[paper](color));
export const toothOf = () => kept("tooth", () => finished(tooth()));

const SLOW = { tooth, wood };

/** Makes tiles that take long a little at each step, for whoever paints in slices; the others are made when asked for. */
export function* prepareTiles(...names: (keyof typeof SLOW)[]): Generator<void, void> {
    for (const name of names) if (!tiles.has(name)) tiles.set(name, yield* SLOW[name]());
}
