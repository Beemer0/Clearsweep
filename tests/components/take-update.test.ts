// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ANSWER_LIMIT_MS, HOLD_LIMIT_MS, holdPageStill, takeUpdate } from "@/lib/take-update";

type Post = (message: unknown, transfer?: readonly MessagePort[]) => void;

/** A worker as the page sees it; `post` stands in for what it does with a message. */
const fakeWorker = (post: Post = () => undefined) => {
  const postMessage = vi.fn<Post>(post);
  return { postMessage, worker: { postMessage } as unknown as ServiceWorker };
};

const held = () => document.documentElement.getAttribute("data-updating");
const SKIP_WAITING = { type: "SKIP_WAITING" };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});
afterEach(() => {
  vi.runAllTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("takeUpdate", () => {
  it("asks the worker in use for a quiet moment, and only then asks the update to take over", async () => {
    let answer = () => {};
    const inUse = fakeWorker((_, transfer) => {
      answer = () => transfer?.[0]?.postMessage("quiet");
    });
    const update = fakeWorker();

    const taken = takeUpdate(inUse.worker, update.worker);

    expect(inUse.postMessage.mock.calls[0]?.[0]).toEqual({ type: "WHEN_QUIET" });
    expect(update.postMessage).not.toHaveBeenCalled();

    answer();
    await taken;

    expect(update.postMessage.mock.calls).toEqual([[SKIP_WAITING]]);
  });

  it("does not wait forever for a worker that never answers", async () => {
    const update = fakeWorker();

    const taken = takeUpdate(fakeWorker().worker, update.worker);
    await vi.advanceTimersByTimeAsync(ANSWER_LIMIT_MS - 1);
    expect(update.postMessage).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await taken;

    expect(update.postMessage).toHaveBeenCalledWith(SKIP_WAITING);
  });

  it("asks the update straight away when no worker controls the page", async () => {
    const update = fakeWorker();

    await takeUpdate(null, update.worker);

    expect(update.postMessage).toHaveBeenCalledWith(SKIP_WAITING);
  });
});

describe("holdPageStill", () => {
  it.each([
    { scrollbar: "takes up room", clientWidth: 1009, expected: "scrollbar" },
    { scrollbar: "takes up none", clientWidth: 1024, expected: "" },
  ])("keeps the scrollbar's room only when it $scrollbar, so the page never shifts", ({ clientWidth, expected }) => {
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(1024);
    vi.spyOn(document.documentElement, "clientWidth", "get").mockReturnValue(clientWidth);

    holdPageStill(vi.fn());

    expect(held()).toBe(expected);
  });

  it("lets go of the page, and says so, if it has not reloaded after a few seconds", () => {
    const onLimit = vi.fn();
    holdPageStill(onLimit);

    vi.advanceTimersByTime(HOLD_LIMIT_MS - 1);
    expect(held()).not.toBeNull();
    expect(onLimit).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);

    expect(held()).toBeNull();
    expect(onLimit).toHaveBeenCalledTimes(1);
  });

  it("can be let go early, and then has no say over a later hold", () => {
    const onLimit = vi.fn();
    const letGo = holdPageStill(onLimit);
    vi.advanceTimersByTime(HOLD_LIMIT_MS - 1000);

    letGo();
    expect(held()).toBeNull();
    holdPageStill(vi.fn());
    vi.advanceTimersByTime(HOLD_LIMIT_MS - 1);

    expect(held()).not.toBeNull();
    expect(onLimit).not.toHaveBeenCalled();
  });
});
