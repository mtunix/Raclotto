import { type StrictBrush, StrictCanvas, stubCanvas } from "./__fixtures__/strictCanvas";
import type { Drawing } from "./drawing";
import { castShadow, paint, pasteUp } from "./paper";
import { cut, pen, pin, tape, tear, thread } from "./shapes";

beforeEach(stubCanvas);
afterEach(() => vi.unstubAllGlobals());

const DRAWING: Drawing = [
    cut("5,5! 90,8! 92,90! 6,88!", "#C93E2C", { paper: "check", print: "#2F3E55", holes: "M20 20H30V30H20Z" }),
    tear("20,20 60,24 50,70", "#F4E9D3", 2, { paper: "news" }),
    pen("20,20 40,50", 3),
    thread("50,50 80,80"),
    ...tape(50, 10),
    ...pin(50, 50),
];

function painted(drawing: Drawing, scale = 1) {
    const brush = new StrictCanvas().getContext("2d") as StrictBrush;
    paint(brush as unknown as CanvasRenderingContext2D, drawing, scale);
    return brush;
}

it("paints a drawing the same way every time", () => {
    expect(painted(DRAWING).fills).toEqual(painted(DRAWING).fills);
});

it("casts the pieces' shadows only on what is below them", () => {
    const shades = painted([cut("10,10 80,20 50,80", "#C93E2C"), cut("20,20 60,24 50,60", "#F6BE34")]).fills.filter((fill) => fill.endsWith("source-atop"));

    expect(shades.length).toBeGreaterThan(0);
    expect(new Set(painted([DRAWING[0]]).fills.map((fill) => fill.split(" | ").at(-1)))).toEqual(new Set(["source-over"]));
});

it("goes on piece by piece and leaves the brush as it was", () => {
    const brush = new StrictCanvas().getContext("2d") as StrictBrush;

    expect([...pasteUp(brush as unknown as CanvasRenderingContext2D, DRAWING, 2, 3, 4)]).toHaveLength(DRAWING.length);
    expect(brush.transform).toBe("1 0 0 1 0 0");
    expect(brush.globalAlpha).toBe(1);
    expect(brush.globalCompositeOperation).toBe("source-over");
});

it("leaves out the tooth where nobody would see it", () => {
    expect(painted([DRAWING[2], DRAWING[0]], 0.24).drawn).toBeLessThan(painted([DRAWING[2], DRAWING[0]], 2).drawn);
});

it("skips a path it can't read", () => {
    expect(painted([{ d: "drawn 3", fill: "#ffffff" }, { d: "m1 1a2 2", fill: "#ffffff" }]).drawn).toBe(0);
});

it("makes a shadow larger than what casts it, but no finer than needed", () => {
    const picture = new StrictCanvas();
    picture.width = picture.height = 300;
    const shadow = castShadow(picture as unknown as HTMLCanvasElement, 3);

    expect(shadow?.width).toBeLessThan(picture.width);
    expect(shadow!.width / picture.width).toBeGreaterThan(0.4 / 3);
});
