import { serverNow } from "./serverClock";
import { axiosTransport, changesUnderway, setAuthHooks } from "./transport";

const { request } = vi.hoisted(() => ({
  request: vi.fn(() => Promise.resolve({ data: { ok: true }, headers: { date: "Thu, 24 Dec 2099 19:00:00 GMT" } })),
}));
vi.mock("axios", () => ({ __esModule: true, default: { request, isAxiosError: () => false } }));

describe("axiosTransport", () => {
  it("learns the server's time from the answers", async () => {
    expect(Math.abs(serverNow() - Date.now())).toBeLessThan(1000);

    await axiosTransport.request("GET", "/things");

    expect(new Date(serverNow()).toISOString()).toMatch(/^2099-12-24T19:0/);
  });

  it("knows of a change until it has its answer, and of a read never", async () => {
    let answer = () => {};
    const asked = () => new Promise<never>((resolve) => (answer = () => resolve({ data: "", headers: {} } as never)));
    request.mockImplementationOnce(asked);
    const read = axiosTransport.request("GET", "/things");
    expect(changesUnderway()).toBe(false);
    answer();
    await read;

    request.mockImplementationOnce(asked);
    const change = axiosTransport.request("POST", "/things");
    expect(changesUnderway()).toBe(true);
    answer();
    await change;
    expect(changesUnderway()).toBe(false);
  });

  it("says that it knows greetings, which the server keeps from pages that don't", async () => {
    await axiosTransport.request("GET", "/things");

    const headers: unknown = expect.objectContaining({ "X-Raclotto-Knows": "cheer" });
    expect(request).toHaveBeenLastCalledWith(expect.objectContaining({ headers }));
  });

  it("gives up on a read that nobody answers, but on nothing that may have changed something", async () => {
    await axiosTransport.request("GET", "/things");
    expect(request).toHaveBeenLastCalledWith(expect.objectContaining({ timeout: 15_000 }));

    await axiosTransport.request("POST", "/things");
    expect(request).toHaveBeenLastCalledWith(expect.objectContaining({ timeout: 0 }));
  });

  it("drops empty query values and repeats keys for arrays", async () => {
    const body = await axiosTransport.request("GET", "/things", {
      query: { tags: ["a", null, "b"], limit: undefined, session_key: "s", flag: false },
    });

    expect(body).toEqual({ ok: true });
    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({
        method: "GET",
        url: "/api/things",
        params: { tags: ["a", "b"], session_key: "s", flag: false },
        paramsSerializer: { indexes: null },
      }),
    );
  });

  it("aborts by the caller's signal, which is neither logged nor a sign-out", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const onUnauthorized = vi.fn();
    setAuthHooks({ token: () => "token", userId: () => null, onUnauthorized });
    const controller = new AbortController();
    const canceled = new Error("canceled");
    request.mockImplementationOnce(() => {
      controller.abort();
      return Promise.reject(canceled);
    });

    await expect(axiosTransport.request("GET", "/things", { signal: controller.signal })).rejects.toBe(canceled);

    expect(request).toHaveBeenLastCalledWith(expect.objectContaining({ signal: controller.signal }));
    expect(log).not.toHaveBeenCalled();
    expect(onUnauthorized).not.toHaveBeenCalled();
    setAuthHooks({ token: () => null, userId: () => null, onUnauthorized: () => {} });
  });
});
