# 10. nāda on ekatva: the phone reaches the laptop's music through ekatva

**Status:** Accepted  
**Date:** 2026-11-23

## Context

nāda has two halves: the desktop player on MPD, and the phone app (YouTube
Music, no account). Each was on its own: the phone couldn't see or control
what the laptop plays, and a song couldn't move between them. Building a
connection into nāda would mean its own pairing, its own tunnel to reach
the laptop from another network, its own keys and its own permissions:
everything ekatva already does, for every Vayu app.

## Decision

- nāda talks across ekatva's link and never opens a connection itself.
  On the laptop, **`nada bridge`** (a user service,
  `systemd/nada-bridge.service`) registers with ekatva as the app `nada`
  and drives MPD directly, so it works with nāda's window closed. On the
  phone, nāda uses **`@ekatva/connect`**.
- The bridge answers `status`, `queue`, `toggle`, `play`, `pause`, `next`,
  `previous`, `seek`, `volume`, `play_at`, `search` and `add`, and takes
  the event `handoff`. Reads polled often (`status`, `queue`, `search`) are
  marked `log: false`, so ekatva's action log keeps the controls, not the
  polling.
- `add` takes only songs in MPD's library (no absolute paths, no `..`):
  the phone can't make MPD play an arbitrary file on the laptop.
- Moving a song: **Play here** asks the laptop what it plays, finds it on
  YouTube Music on the phone, plays it from the same second and pauses the
  laptop. **Play on the laptop** sends `handoff` (title, artist, position);
  the bridge plays the library's copy, or says it hasn't one. Songs move by
  name, not file: the two halves have different libraries.
- ekatva's Python client is vendored (`nada/ekatva_app.py`, by
  `scripts/vendor-ekatva.sh`): nāda must work without ekatva or Vayu, and
  without ekatva the bridge waits for it while the player is unaffected.

## Consequences

- Who may reach the laptop's music is ekatva's to decide: the phone app is
  allowed once in ekatva on the phone (pinned to how it's signed), and the
  laptop grants each phone `app:nada` (Darpaṇa's Apps page).
- A song the laptop's library doesn't have can't be handed to it; the phone
  says so. Playing YouTube songs on the laptop by handoff would need yt-dlp
  in the bridge: a later step if it's wanted.
