import { serverNow } from "./serverClock";
import { axiosTransport } from "./transport";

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
});
