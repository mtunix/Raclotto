import { act, renderHook } from "@testing-library/react";
import { useWakeLock } from "./useWakeLock";

const flush = () => act(() => Promise.resolve());

function installWakeLock() {
  const locks: { release: ReturnType<typeof vi.fn> }[] = [];
  const request = vi.fn(() => {
    const lock = { release: vi.fn(() => Promise.resolve()) };
    locks.push(lock);
    return Promise.resolve(lock);
  });
  Object.defineProperty(navigator, "wakeLock", { configurable: true, value: { request } });
  return { locks, request };
}

function showTab(state: "visible" | "hidden") {
  vi.spyOn(document, "visibilityState", "get").mockReturnValue(state);
  document.dispatchEvent(new Event("visibilitychange"));
}

afterEach(() => {
  Reflect.deleteProperty(navigator, "wakeLock");
  vi.restoreAllMocks();
});

it("keeps the screen on only while active", async () => {
  const { locks, request } = installWakeLock();
  const { rerender } = renderHook(({ active }) => useWakeLock(active), { initialProps: { active: false } });
  await flush();
  expect(request).not.toHaveBeenCalled();

  rerender({ active: true });
  await flush();
  expect(request).toHaveBeenCalledExactlyOnceWith("screen");
  expect(locks[0].release).not.toHaveBeenCalled();

  rerender({ active: false });
  expect(locks[0].release).toHaveBeenCalledTimes(1);
  showTab("visible");
  expect(request).toHaveBeenCalledTimes(1);
});

it("asks again when the tab returns", async () => {
  const { request } = installWakeLock();
  renderHook(() => useWakeLock(true));
  await flush();

  showTab("hidden");
  expect(request).toHaveBeenCalledTimes(1);
  showTab("visible");
  await flush();

  expect(request).toHaveBeenCalledTimes(2);
});

it("lets go of a lock granted after leaving", async () => {
  const { locks } = installWakeLock();
  const { unmount } = renderHook(() => useWakeLock(true));

  unmount();
  await flush();

  expect(locks[0].release).toHaveBeenCalledTimes(1);
});

it("does without where the browser has none or refuses", async () => {
  const { unmount } = renderHook(() => useWakeLock(true));
  unmount();

  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  Object.defineProperty(navigator, "wakeLock", {
    configurable: true,
    value: { request: () => Promise.reject(new Error("low battery")) },
  });
  renderHook(() => useWakeLock(true));
  await flush();

  expect(warn).toHaveBeenCalledTimes(1);
});
