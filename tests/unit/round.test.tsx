import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as Y from "yjs";
import { Brain } from "../../src/features/brain/Brain";
import { roomRound, roundsOf } from "../../src/features/brain/round";

const room = vi.hoisted(() => ({ doc: null as unknown }));
vi.mock("../../src/features/sync/yjsRoom", () => ({
  createRoomSync: () => ({ doc: room.doc, provider: null, signalingUrl: "", peerId: "7" }),
}));

const offer = (startedAt: number, prompt: string) => ({
  prompt,
  startedAt,
  durationMs: 60_000,
  clockOf: 1,
});

function enter(doc: Y.Doc, tagBindings: Record<number, 1 | 2 | 3> = {}) {
  room.doc = doc;
  render(
    <Brain
      roomId="r"
      myPeerId="me"
      mode="tap"
      tagBindings={tagBindings}
      writeDurationMin={5}
      prompt="My own question"
      isWall={false}
      onOpenSettings={() => undefined}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: /join the brainstorm/i }));
}

describe("the round of a room", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it("is the one that started first, whichever phone hears of the other", () => {
    const first = new Y.Doc();
    const late = new Y.Doc();
    roundsOf(first).set("a", offer(1_000, "First question"));
    roundsOf(late).set("b", offer(31_000, "Late question"));
    Y.applyUpdate(first, Y.encodeStateAsUpdate(late));
    Y.applyUpdate(late, Y.encodeStateAsUpdate(first));
    expect(roomRound(first)?.prompt).toBe("First question");
    expect(roomRound(late)?.prompt).toBe("First question");
  });

  it("starts with my question when nobody else is there", () => {
    const doc = new Y.Doc();
    enter(doc);
    expect(screen.getByText(/looking for the room/i)).toBeInTheDocument();
    act(() => void vi.advanceTimersByTime(8_100));
    expect(screen.getByText("My own question")).toBeInTheDocument();
    expect(roomRound(doc)?.durationMs).toBe(300_000);
  });

  it("is taken over by a phone that comes late, with its clock", () => {
    const doc = new Y.Doc();
    enter(doc);
    act(() => void vi.advanceTimersByTime(4_000));
    act(() => void roundsOf(doc).set("a", offer(Date.now() - 45_000, "Question of the room")));
    act(() => void vi.advanceTimersByTime(8_100));
    expect(screen.getByText("Question of the room")).toBeInTheDocument();
    expect(roundsOf(doc).size).toBe(1);
    expect(doc.getMap("session").get("phase")).toBeUndefined();
    act(() => void vi.advanceTimersByTime(8_000));
    expect(doc.getMap("session").get("phase")).toBe("release");
  });

  it("keeps a draft out of the shared document until it is released", () => {
    const doc = new Y.Doc();
    const shared = () => new TextDecoder().decode(Y.encodeStateAsUpdate(doc));
    enter(doc);
    act(() => void vi.advanceTimersByTime(8_100));
    fireEvent.change(screen.getByRole("textbox", { name: "Idea 1" }), {
      target: { value: "a tent for the cat" },
    });
    act(() => void vi.advanceTimersByTime(2_000));
    fireEvent.click(screen.getByRole("button", { name: /go to release/i }));
    expect(shared()).not.toContain("tent");
    fireEvent.click(screen.getByRole("button", { name: /release my 1 idea/i }));
    expect(shared()).toContain("a tent for the cat");
  });

  it("releases only the draft whose card the display has just seen", () => {
    const doc = new Y.Doc();
    enter(doc, { 10: 1, 11: 2 });
    act(() => void vi.advanceTimersByTime(8_100));
    ["a kite", "a sword"].forEach((value, i) =>
      fireEvent.change(screen.getByRole("textbox", { name: `Idea ${i + 1}` }), {
        target: { value },
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: /go to release/i }));
    const ideas = () => doc.getArray<{ text: string }>("ideas").map((i) => i.text);
    const see = (tag: string, at: number) =>
      act(() => void doc.getMap("scans").set(tag, { at, clockOf: 1 }));
    see("11", Date.now() - 60_000);
    expect(ideas()).toEqual([]);
    see("10", Date.now());
    expect(ideas()).toEqual(["a kite"]);
  });
});
