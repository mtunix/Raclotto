import { act, renderHook, screen } from "@testing-library/react";
import { ApiErrorCode } from "../../api/generated/model";
import { UnauthorizedError } from "./transport";
import { useChange } from "./useChange";

const answered = (status: number, code: ApiErrorCode) =>
  Object.assign(new Error(`Request failed with status code ${status}`), {
    response: { status, data: { errors: [{ code, title: "English title", detail: "English detail" }] } },
  });

function deferred() {
  let settle: { resolve: () => void; reject: (error: unknown) => void } = { resolve: () => {}, reject: () => {} };
  const promise = new Promise<void>((resolve, reject) => {
    settle = { resolve, reject };
  });
  return { promise, ...settle };
}

it("is pending until every change run here has settled, and says it worked", async () => {
  const { result } = renderHook(() => useChange());
  const first = deferred();
  const second = deferred();

  let done: Promise<boolean[]> = Promise.resolve([]);
  act(() => {
    done = Promise.all([
      result.current.run(() => first.promise, { failed: "failed", succeeded: "saved" }),
      result.current.run(() => second.promise, { failed: "failed" }),
    ]);
  });
  expect(result.current.pending).toBe(true);

  await act(async () => {
    first.resolve();
    await first.promise;
  });
  expect(result.current.pending).toBe(true);

  await act(async () => {
    second.resolve();
    expect(await done).toEqual([true, true]);
  });
  expect(result.current.pending).toBe(false);
  expect(await screen.findByText("saved")).toBeInTheDocument();
});

it("replaces the last toast of the same name, but not one that says what failed", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const { result } = renderHook(() => useChange());
  const texts = { failed: "tapping failed", replaces: "taps" };

  await act(() => result.current.run(() => Promise.resolve(), { ...texts, succeeded: "first tap" }));
  await act(() => result.current.run(() => Promise.reject(new Error("no answer")), texts));
  expect(await screen.findByText("first tap")).toBeInTheDocument();
  await act(() => result.current.run(() => Promise.resolve(), { ...texts, succeeded: "second tap" }));

  expect(await screen.findByText("second tap")).toBeInTheDocument();
  expect(screen.queryByText("first tap")).not.toBeInTheDocument();
  expect(screen.getByText("tapping failed")).toBeInTheDocument();
});

it("shows a toast that replaces another for its whole time", async () => {
  vi.useFakeTimers();
  try {
    const { result } = renderHook(() => useChange());
    const tap = (succeeded: string) =>
      act(() => result.current.run(() => Promise.resolve(), { failed: "failed", succeeded, replaces: "timed" }));
    const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

    await tap("early");
    await wait(2_500);
    await tap("late");
    // The time of the first is over.
    await wait(2_000);
    expect(screen.queryByText("early")).not.toBeInTheDocument();
    expect(screen.getByText("late")).toBeInTheDocument();
    await wait(2_500);
    expect(screen.queryByText("late")).not.toBeInTheDocument();
  } finally {
    vi.useRealTimers();
  }
});

it("sends the change at once", async () => {
  const { result } = renderHook(() => useChange());
  const change = vi.fn(() => Promise.resolve());

  let done: Promise<boolean> = Promise.resolve(true);
  act(() => {
    done = result.current.run(change, { failed: "failed" });
  });

  expect(change).toHaveBeenCalledOnce();
  await act(() => done);
});

it("says what the backend's error code says, never the caller's fallback, and resolves to false", async () => {
  const { result } = renderHook(() => useChange());

  let worked: boolean | undefined;
  await act(async () => {
    worked = await result.current.run(() => Promise.reject(answered(409, ApiErrorCode.session_closed)), {
      failed: "failed",
      succeeded: "saved",
    });
  });

  expect(worked).toBe(false);
  expect(await screen.findByText("apiError.api_error_code.session_closed")).toBeInTheDocument();
  expect(screen.queryByText("saved")).not.toBeInTheDocument();
});

it("says the caller's text for a status that means more for this change than its code", async () => {
  const { result } = renderHook(() => useChange());
  const shown: string[] = [];

  await act(async () => {
    await result.current.run(() => Promise.reject(answered(400, ApiErrorCode.incorrect_parameters)), {
      failed: "failed",
      byStatus: { 400: "wrong password" },
      showFailure: (text) => shown.push(text),
    });
    await result.current.run(() => Promise.reject(new UnauthorizedError()), {
      failed: "failed",
      byStatus: { 401: "wrong credentials" },
      showFailure: (text) => shown.push(text),
    });
  });

  expect(shown).toEqual(["wrong password", "wrong credentials"]);
});

it("says the caller's text and logs the failure when no answer came", async () => {
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  const { result } = renderHook(() => useChange());
  const shown: string[] = [];

  await act(async () => {
    await result.current.run(
      () => {
        throw new Error("Network Error");
      },
      { failed: "failed", showFailure: (text) => shown.push(text) },
    );
  });

  expect(shown).toEqual(["failed"]);
  expect(logged).toHaveBeenCalledOnce();
});

it("leaves logging a request the backend answered to the transport", async () => {
  const logged = vi.spyOn(console, "error");
  const { result } = renderHook(() => useChange());

  await act(async () => {
    await result.current.run(() => Promise.reject(answered(500, ApiErrorCode.internal_error)), { failed: "failed" });
  });

  expect(logged).not.toHaveBeenCalled();
  expect(await screen.findByText("apiError.api_error_code.internal_error")).toBeInTheDocument();
});
