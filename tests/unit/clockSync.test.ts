import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WebrtcProvider } from "y-webrtc";
import { createClockSync } from "../../src/features/sync/clockSync";

/** A phone with id 9 that sees the given states of the others. */
function meet(states: Map<number, Record<string, unknown>>) {
  let changed = () => undefined as void;
  const awareness = {
    clientID: 9,
    setLocalStateField: () => undefined,
    getStates: () => states,
    on: (_: string, cb: () => void) => void (changed = cb),
    off: () => undefined,
  };
  const clock = createClockSync({ awareness } as unknown as WebrtcProvider);
  return { clock, changed: () => changed() };
}

describe("the clock of another phone", () => {
  beforeEach(() => void vi.useFakeTimers({ now: 1_000_000 }));
  afterEach(() => void vi.useRealTimers());

  it("is known from its own messages, also after it left", () => {
    const states = new Map([[1, { clock: { t: 1_420_000 } }]]);
    const { clock, changed } = meet(states);
    states.clear();
    changed();
    vi.advanceTimersByTime(5_000);
    expect(clock.nowOn(1)).toBe(1_425_000);
    clock.destroy();
  });

  it("is learned from the others when it left before we came", () => {
    // The last message of phone 1 is 20 s old; phone 2 knows that phone 1 is 60 s ahead of it.
    const { clock } = meet(
      new Map<number, Record<string, unknown>>([
        [1, { clock: { t: 1_040_000 } }],
        [2, { clock: { t: 1_000_000, knows: [[1, 60_000]] } }],
      ]),
    );
    expect(clock.nowOn(1)).toBe(1_060_000);
    clock.destroy();
  });
});
