/**
 * Room clock: each phone publishes its local time via Yjs awareness, so every
 * other phone knows how far its own clock is from that one.
 *
 *   1. Every PING_INTERVAL ms, each peer publishes { t: Date.now() } into its
 *      awareness state.
 *   2. For every remote peer we keep offset = peer.t - my.t. A sample can only
 *      be too old (the message was on its way), never too young, so the largest
 *      one is the best one.
 *   3. Each peer also passes on the offsets it knows, so a phone that comes after
 *      the starter has left still learns its clock from the others.
 *   4. `nowOn(id)` is the time on the clock of that peer. The countdown runs on
 *      the clock of the phone that started the round: a phone that joins with a
 *      wrong clock shows the right time and cannot move the time of the others.
 */

import type { WebrtcProvider } from "y-webrtc";

const PING_INTERVAL_MS = 1500;

export type ClockSync = {
  /** The time on the clock of peer `id`; also after it left, if we met it. */
  nowOn: (id: number) => number;
  destroy: () => void;
};

type Awareness = {
  clientID: number;
  setLocalStateField: (key: string, value: unknown) => void;
  getStates: () => Map<number, Record<string, unknown>>;
  on: (event: string, cb: () => void) => void;
  off: (event: string, cb: () => void) => void;
};

export function createClockSync(provider: WebrtcProvider | null): ClockSync {
  if (!provider) {
    return { nowOn: () => Date.now(), destroy: () => undefined };
  }

  const awareness = (provider as unknown as { awareness: Awareness }).awareness;
  const offsets = new Map<number, number>();

  const publish = () => {
    awareness.setLocalStateField("clock", { t: Date.now(), knows: [...offsets] });
  };

  const learn = (id: number, offset: number) => {
    if (id === awareness.clientID) return;
    offsets.set(id, Math.max(offsets.get(id) ?? -Infinity, offset));
  };

  const onChange = () => {
    const now = Date.now();
    awareness.getStates().forEach((state, id) => {
      if (id === awareness.clientID) return;
      const clock = state["clock"] as { t?: number; knows?: [number, number][] } | undefined;
      if (typeof clock?.t !== "number") return;
      const offset = clock.t - now;
      learn(id, offset);
      clock.knows?.forEach(([other, more]) => learn(other, offset + more));
    });
  };

  publish();
  onChange();

  const pingTimer = setInterval(publish, PING_INTERVAL_MS);
  awareness.on("change", onChange);

  return {
    nowOn: (id) => Date.now() + (offsets.get(id) ?? 0),
    destroy: () => {
      clearInterval(pingTimer);
      awareness.off("change", onChange);
    },
  };
}
