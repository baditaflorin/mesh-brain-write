import type * as Y from "yjs";

/** The question and the clock of a room. */
export type Round = {
  prompt: string;
  startedAt: number;
  durationMs: number;
  /** The phone that started the round. Everybody counts down on its clock. */
  clockOf: number;
};

/** One entry per phone that opened a round, so no phone can write over the round of another. */
export const roundsOf = (doc: Y.Doc) => doc.getMap<Round>("rounds");

/**
 * The round of the room is the one that started first. Two phones that did not see each other in
 * time can both open one; the later one is ignored, on every phone.
 */
export function roomRound(doc: Y.Doc): Round | null {
  const all = [...roundsOf(doc).entries()];
  all.sort(([a, x], [b, y]) => x.startedAt - y.startedAt || (a < b ? -1 : 1));
  return all[0]?.[1] ?? null;
}
