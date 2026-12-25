# Privacy threat model — mesh-brain-write

## What other peers in the same room can see

- **Released ideas** (`Y.Array<{ id, text }>`): no peer ID, no slot
  origin, no submission order. See [ADR 0002](adr/0002-phased-privacy-boundary.md).
- **Session state** (`{ phase, releaseSeed }`) and the **round**
  (`Y.Map<peerId, { prompt, startedAt, durationMs, clockOf }>("rounds")`):
  the round that started first is the round of the room.
- **Wall scans** (`Y.Map<tagId, { at, clockOf }>("scans")`, ArUco mode only):
  which card the display has just seen, not what is written on it.
- **Votes** (`Y.Map<ideaId, Y.Map<peerId, true>>`): voting is correlatable
  to peer UUIDs (used to enforce 3 dots per peer).

## What stays local

- Your room ID, mode, prompt, write duration, and tag bindings live in
  `localStorage`.
- Your peer UUID (`mesh-brain-write:peerId`) is generated on first load
  and persists.
- Your typed-but-not-yet-released ideas are in `localStorage` (keys
  `mesh-brain-write:pending1/2/3`) so a reload during the timer doesn't
  lose them. They are not sent to anyone until you release them.
- Camera frames on the wall are processed locally; only marker IDs are
  written into Yjs.

## What the signaling server sees

`signaling-server` sees the room name (`mesh-brain-write:<roomId>`),
encrypted SDP exchanges, and the connecting peer's IP. It does not see
ideas, votes, or camera frames.

## What the TURN server sees

`coturn-hetzner` relays encrypted WebRTC bytes when peers can't connect
directly. It sees IPs and encrypted payloads it cannot decrypt.

## Permissions asked

- **Camera (`getUserMedia`)** — only on the wall display, only in ArUco
  mode, only during the release phase.

## Known leaks

- **Who released an idea.** The page shows no names, but the shared Yjs
  document records which connection wrote each entry. Somebody who inspects
  it during the session can see which released ideas came from the same
  phone.
- **Release ordering on the wire.** While the rendered list uses a
  deterministic shuffle, peers' CRDT update messages still arrive in some
  order. A network observer with packet timing could correlate a release
  to a peer's IP. The shuffle defeats UI-level correlation, not
  network-level.
