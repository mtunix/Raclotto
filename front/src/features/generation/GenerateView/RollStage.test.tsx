import { act, fireEvent, render, screen } from "@testing-library/react";
import { ingredientsForUser, rollOutcome } from "../../../lib/api/__fixtures__/backendResponses";
import { type Drawing, GRID } from "../../../shared/ingredientArt/drawing";
import { boundsOf } from "../../../shared/ingredientArt/path";
import type { RollState } from "../rollSession";
import { RollStage } from "./RollStage";
import { useRollStage } from "./useRollStage";

const { theatre, open } = vi.hoisted(() => {
  const theatre = { canvas: null as HTMLCanvasElement | null, ready: true, rehearse: vi.fn(), work: vi.fn(() => false), play: vi.fn(), answer: vi.fn(), stop: vi.fn(), close: vi.fn() };
  return { theatre, open: vi.fn<(onLost: () => void, webgl: boolean) => Promise<typeof theatre | null>>(() => Promise.resolve(theatre)) };
});
vi.mock("../stage/theatre", () => ({ Theatre: { open } }));

// There is no canvas to paint on here: what counts is which drawing is asked for.
const { hang } = vi.hoisted(() => ({ hang: vi.fn((_place: HTMLCanvasElement, _drawing: Drawing) => () => {}) }));
vi.mock("../../../shared/ingredientArt/pictures", () => ({ hang }));
const pieces = () => hang.mock.lastCall?.[1].length ?? 0;

const idle: RollState = { phase: "idle" };
const rolling: RollState = { phase: "rolling", animationDone: false, before: idle };
const revealing: RollState = { phase: "revealing", pan: rollOutcome.pan, leveledUp: false };
const result: RollState = { phase: "result", pan: rollOutcome.pan, leveledUp: false };
const NOTHING = { x: 0, y: 0 };

const animationDone = vi.fn();

function Page({ state }: { state: RollState }) {
  const stage = useRollStage({ state, animationDone }, ingredientsForUser, false);
  return (
    <>
      <button type="button" onClick={() => stage.start(NOTHING)}>roll</button>
      <RollStage stage={stage} drawn={state.phase === "revealing" || state.phase === "result" ? state.pan.ingredients : []} />
    </>
  );
}

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const skipButton = () => screen.queryByRole("button", { name: "generate.skipScene" });

/** The page once its stage is ready. */
async function renderPage() {
  const page = render(<Page state={idle} />);
  await pass(3000);
  await act(() => vi.dynamicImportSettled());
  await pass(3000);
  return page;
}

/** The same, and a roll that just started. */
async function roll() {
  const page = await renderPage();
  fireEvent.click(screen.getByText("roll"));
  const show = (state: RollState) => page.rerender(<Page state={state} />);
  show(rolling);
  return { ...page, show };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  theatre.canvas = document.createElement("canvas");
  theatre.ready = true;
  theatre.work.mockReturnValue(false);
  open.mockImplementation(() => Promise.resolve(theatre));
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it("rehearses while the page is idle", async () => {
  await renderPage();

  expect(theatre.rehearse).toHaveBeenCalledTimes(1);
  expect(theatre.work).toHaveBeenCalled();
  expect(skipButton()).not.toBeInTheDocument();
});

it("plays a scene from the tap, gives it the pan, and makes way for the result", async () => {
  const { show } = await roll();
  expect(theatre.play).toHaveBeenCalledTimes(1);
  expect(theatre.canvas).toBeInTheDocument();

  show(revealing);
  expect(theatre.answer).toHaveBeenCalledTimes(1);
  expect(theatre.answer.mock.calls[0][0]).toHaveLength(rollOutcome.pan.ingredients.length);
  expect(animationDone).not.toHaveBeenCalled();

  const onEnd = theatre.play.mock.calls[0][2] as () => void;
  onEnd();
  expect(animationDone).toHaveBeenCalledTimes(1);

  show(result);
  expect(theatre.canvas).toBeInTheDocument();
  await pass(400);
  expect(theatre.canvas).not.toBeInTheDocument();
  expect(theatre.stop).toHaveBeenCalled();
});

it("goes away too when the result is closed while the scene still fades", async () => {
  const { show } = await roll();
  show(revealing);
  show(result);
  await pass(100);

  show(idle);
  await pass(400);

  expect(skipButton()).not.toBeInTheDocument();
});

it("stays up for a roll that starts while the last scene still fades", async () => {
  const { show } = await roll();
  show(revealing);
  show(result);
  await pass(100);

  fireEvent.click(screen.getByText("roll"));
  show(rolling);
  await pass(1000);

  expect(theatre.canvas).toBeInTheDocument();
  expect(theatre.stop).not.toHaveBeenCalled();
});

it("keeps nobody longer than four and a half seconds after the answer, even if the scene stands still", async () => {
  const { show } = await roll();
  await pass(20_000);
  expect(animationDone).not.toHaveBeenCalled();
  show(revealing);

  await pass(4499);
  expect(animationDone).not.toHaveBeenCalled();
  await pass(1);

  expect(animationDone).toHaveBeenCalledTimes(1);
});

it.each(["Escape", "Enter", " "])("skips to the result with the key %j", async (key) => {
  await roll();
  await pass(500);

  fireEvent.keyDown(window, { key });

  expect(animationDone).toHaveBeenCalledTimes(1);
});

it("skips with a tap, but not with the second one of a double tap", async () => {
  await roll();
  fireEvent.click(skipButton()!);
  fireEvent.keyDown(window, { key: "Enter", repeat: true });
  expect(animationDone).not.toHaveBeenCalled();

  await pass(500);
  fireEvent.click(skipButton()!);

  expect(animationDone).toHaveBeenCalledTimes(1);
});

it("leaves keys alone when nothing plays", async () => {
  await renderPage();

  expect(fireEvent.keyDown(window, { key: "Enter" })).toBe(true);
  expect(animationDone).not.toHaveBeenCalled();
});

it("goes away when the roll failed, and gets the next scene ready", async () => {
  const { show } = await roll();
  show(idle);

  await pass(400);
  expect(skipButton()).not.toBeInTheDocument();
  await pass(5000);

  expect(theatre.rehearse).toHaveBeenCalledTimes(2);
});

describe("a still", () => {
  async function expectStill() {
    const { show } = await roll();
    expect(theatre.play).not.toHaveBeenCalled();
    expect(skipButton()).toBeInTheDocument();
    const empty = pieces();
    expect(empty).toBeGreaterThan(0);

    show(revealing);
    expect(pieces()).toBeGreaterThan(empty);
    // All of the pan is in the picture.
    const { left, top, right, bottom } = boundsOf(hang.mock.lastCall![1]);
    expect(Math.min(left, top)).toBeGreaterThanOrEqual(0);
    expect(Math.max(right, bottom)).toBeLessThanOrEqual(GRID);
    await pass(1000);
    expect(animationDone).toHaveBeenCalledTimes(1);
  }

  it("shows the drawn ingredients for a second to who asked for less motion", async () => {
    const matchMedia = window.matchMedia.bind(window);
    vi.spyOn(window, "matchMedia").mockImplementation((query) => ({ ...matchMedia(query), matches: query.includes("reduced-motion") }));

    await expectStill();
    expect(open).not.toHaveBeenCalled();
  });

  it("stands in where no scene can be shown", async () => {
    open.mockImplementation(() => Promise.resolve(null));

    await expectStill();
  });

  it("stands in until the stage is ready", async () => {
    theatre.ready = false;

    await expectStill();
  });
});

it("goes on with the still when the graphics context is lost, and opens another stage", async () => {
  await roll();
  const onLost = open.mock.calls[0][0];

  act(() => onLost());

  expect(theatre.canvas).not.toBeInTheDocument();
  expect(pieces()).toBeGreaterThan(0);
  expect(theatre.close).toHaveBeenCalledTimes(1);
  await pass(5000);
  expect(open).toHaveBeenCalledTimes(2);
});

it("does without WebGL once it was lost three times", async () => {
  await renderPage();

  for (let loss = 0; loss < 3; loss++) {
    act(() => open.mock.calls[loss][0]());
    await pass(5000);
  }

  expect(open.mock.calls.map(([, webgl]) => webgl)).toEqual([true, true, true, false]);
});

it("closes a stage that opens after the page is gone", async () => {
  let opened = (_: typeof theatre) => {};
  open.mockImplementation(() => new Promise((resolve) => { opened = resolve; }));
  const { unmount } = await renderPage();
  unmount();
  expect(theatre.close).not.toHaveBeenCalled();

  opened(theatre);
  await pass(0);

  expect(theatre.close).toHaveBeenCalledTimes(1);
});

it("closes the stage with the page", async () => {
  const { unmount } = await renderPage();

  unmount();

  expect(theatre.close).toHaveBeenCalledTimes(1);
});
