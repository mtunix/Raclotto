import { askOnce } from "./askOnce";

const lost = () => Promise.reject(new Error("Network Error"));
const refused = () => Promise.reject(Object.assign(new Error("409"), { response: { status: 409, data: { errors: [{ code: "api_error_code.session_closed" }] } } }));

/** Asks, and returns the id it asked with. */
async function ask(question: unknown, answer: () => Promise<unknown> = () => Promise.resolve()) {
    let used = "";
    await askOnce(question, (id) => {
        used = id;
        return answer();
    }).catch(() => {});
    return used;
}

afterEach(() => {
    vi.useRealTimers();
});

it("asks again with the same id until an answer comes, then with another", async () => {
    const first = await ask(["roll", 3], lost);
    expect(first.length).toBeGreaterThanOrEqual(16);

    expect(await ask(["roll", 3], lost)).toBe(first);
    expect(await ask(["roll", 3])).toBe(first);
    expect(await ask(["roll", 3])).not.toBe(first);
});

it("takes a refusal for an answer", async () => {
    const first = await ask(["roll", 4], refused);

    expect(await ask(["roll", 4])).not.toBe(first);
});

it("asks something else with another id", async () => {
    const first = await ask(["roll", 5], lost);

    expect(await ask(["roll", 6])).not.toBe(first);
    expect(await ask(["roll", 5])).toBe(first);
});

it("no longer means the lost one after ten minutes", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const first = await ask(["roll", 7], lost);
    vi.setSystemTime(Date.now() + 11 * 60_000);

    expect(await ask(["roll", 7])).not.toBe(first);
});

it("passes on what the request came to", async () => {
    await expect(askOnce("a", () => Promise.resolve(5))).resolves.toBe(5);
    await expect(askOnce("b", lost)).rejects.toThrow("Network Error");
});
