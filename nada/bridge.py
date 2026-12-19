"""nāda on ekatva: the phone's nāda reaches this laptop's music, through
ekatva's encrypted link (nothing listens on the network here).

    nada bridge            run it (a user service does: systemd/nada-bridge.service)

It registers with ekatva's service as the app "nada" and drives MPD
directly, so it works with nāda's window closed. Without ekatva it says so
once and waits for it (nāda itself never needs ekatva). The first time it
asks to link: accept it in Darpaṇa's Apps page (or `ekatva apps accept
nada`), once, and your paired phones may reach it; Darpaṇa has a switch per
phone.

What the phone may ask (each answered from MPD, in words when it can't):
  status           what's playing, where, the volume              (not logged: polled)
  queue            the queue, from the current song               (not logged: polled)
  toggle play pause next previous
  seek {to}        seconds into the song
  volume {to | by}
  play_at {pos}    play the queue's song at this position
  search {q}       the library (title, artist, album), 30 at most (not logged)
  add {uri, next?, play?}
And the event `handoff` {title, artist, yt?, uri?, position}: carry on with
what the phone was playing, from where it was (the library's file when it
has the song, else streamed from YouTube: that video, else a search).
"""
import os
import re
import sys
import threading

from . import youtube
from .ekatva_app import App, EkatvaError
from .mpd import Client, MPDError

VERSION = "1"

MANIFEST = {
    "id": "nada",
    "name": "nāda",
    "version": VERSION,
    "methods": [
        {"name": "status", "why": "See what the laptop is playing", "log": False},
        {"name": "queue", "why": "See the laptop's queue", "log": False},
        {"name": "toggle", "why": "Play and pause the laptop's music"},
        {"name": "play", "why": "Play the laptop's music"},
        {"name": "pause", "why": "Pause the laptop's music"},
        {"name": "next", "why": "Skip to the next song"},
        {"name": "previous", "why": "Go back a song"},
        {"name": "seek", "why": "Jump within the song"},
        {"name": "volume", "why": "Change the laptop's music volume"},
        {"name": "play_at", "why": "Play a song from the queue"},
        {"name": "search", "why": "Search the laptop's music library", "log": False},
        {"name": "add", "why": "Add a song to the laptop's queue", "risk": "medium"},
    ],
    "events": [{"name": "handoff", "why": "Carry on with what the phone was playing"}],
    "rate": 240,
}

_lock = threading.Lock()
_mpd = None


def mpd():
    """One MPD connection, reconnected when it drops (Client.raw retries once)."""
    global _mpd
    with _lock:
        if _mpd is None:
            _mpd = Client(timeout=5)
        return _mpd


def _num(v, default=0.0):
    try:
        return float(v)
    except (TypeError, ValueError):
        return default


def song_of(s):
    return {"title": s.get("Title") or os.path.basename(s.get("file", "")), "artist": s.get("Artist", ""),
            "album": s.get("Album", ""), "duration": _num(s.get("duration") or s.get("Time")),
            "uri": s.get("file", ""), "pos": int(_num(s.get("Pos"), -1)), "yt": _yt_of(s)}


def status(_inp=None, _sender=None):
    c = mpd()
    st = c.status()
    song = c.dict("currentsong") if st.get("state") in ("play", "pause") else {}
    return {"state": st.get("state", "stop"), "song": song_of(song) if song else None,
            "elapsed": _num(st.get("elapsed")), "volume": int(_num(st.get("volume"), -1)),
            "queue": int(_num(st.get("playlistlength")))}


def queue(_inp=None, _sender=None):
    c = mpd()
    st = c.status()
    at = int(_num(st.get("song"), 0))
    items = c.items("playlistinfo")
    return {"current": at if st.get("state") in ("play", "pause") else None,
            "songs": [song_of(s) for s in items[max(0, at - 1):at + 99]]}


def toggle(_inp=None, _sender=None):
    c = mpd()
    state = c.status().get("state")
    if state == "play":
        c.run("pause", "1")
    elif state == "pause":
        c.run("pause", "0")
    else:
        c.run("play")
    return status()


def play(_inp=None, _sender=None):
    c = mpd()
    c.run("pause", "0") if c.status().get("state") == "pause" else c.run("play")
    return status()


def pause(_inp=None, _sender=None):
    mpd().run("pause", "1")
    return status()


def next_song(_inp=None, _sender=None):
    mpd().run("next")
    return status()


def previous(_inp=None, _sender=None):
    c = mpd()
    if _num(c.status().get("elapsed")) > 4:
        c.run("seekcur", "0")
    else:
        c.run("previous")
    return status()


def seek(inp, _sender=None):
    to = _num((inp or {}).get("to"), -1)
    if to < 0:
        raise ValueError("seek needs {to}: seconds into the song")
    mpd().run("seekcur", f"{to:.1f}")
    return status()


def volume(inp, _sender=None):
    inp = inp or {}
    c = mpd()
    now = int(_num(c.status().get("volume"), -1))
    if now < 0:
        raise ValueError("MPD has no volume control here (no mixer)")
    to = int(_num(inp["to"])) if "to" in inp else now + int(_num(inp.get("by")))
    c.run("setvol", str(max(0, min(100, to))))
    return status()


def play_at(inp, _sender=None):
    pos = int(_num((inp or {}).get("pos"), -1))
    if pos < 0:
        raise ValueError("play_at needs {pos}: a position in the queue")
    mpd().run("play", str(pos))
    return status()


def search(inp, _sender=None):
    q = str((inp or {}).get("q", "")).strip()
    if not q:
        return []
    return [song_of(s) for s in mpd().items("search", "any", q)[:30]]


def add(inp, _sender=None):
    inp = inp or {}
    uri = str(inp.get("uri", "")).strip()
    if not uri or uri.startswith("/") or ".." in uri.split("/"):
        raise ValueError("add needs {uri}: a song in the library")
    c = mpd()
    st = c.status()
    pos = int(_num(st.get("song"), -1)) + 1 if inp.get("next") and "song" in st else None
    sid = c.addid(uri, pos)
    if inp.get("play"):
        c.run("playid", sid)
    return status()


_yt_by_url = {}   # stream link -> its YouTube video, for the songs the bridge streamed


def _yt_of(s):
    """The YouTube video of a queue entry that streams one, or "" (the
    Comment tag nāda adds, when this MPD keeps it; else what the bridge added)."""
    m = re.match(r"nada:yt:([\w-]{11})", s.get("Comment", ""))
    return m.group(1) if m else _yt_by_url.get(s.get("file", ""), "")


def _from_youtube(data):
    """The phone's song on YouTube: its own video when the phone says which, else a search."""
    if not youtube.available():
        raise EkatvaError("the laptop needs yt-dlp to play YouTube songs")
    vid = youtube.video_id(data.get("yt") or "")
    if not vid:
        q = f"{data.get('title', '')} {data.get('artist', '')}".strip()
        found = youtube.search(q, 1) if q else []
        if not found:
            raise EkatvaError(f"nothing on YouTube for “{q}”")
        vid = found[0]["yt"]
    return youtube.resolve(vid)


def handoff(data, sender, _at):
    """Carry on with what the phone was playing, from where it was: the
    library's file when it has the song, else the song streamed from YouTube
    (tagged the way nāda tags its own, so nāda's window treats it as one)."""
    data = data or {}
    c = mpd()
    found = []
    if data.get("uri"):
        found = c.items("find", "file", data["uri"])
    if not found and data.get("title"):
        found = [s for s in c.items("search", "title", data["title"])
                 if not data.get("artist") or data["artist"].lower() in s.get("Artist", "").lower()]
    if found:
        uri, tags = found[0]["file"], None
    else:
        try:
            r = _from_youtube(data)
        except Exception as e:  # noqa: BLE001 -- said in the log, in words
            print(f"nada bridge: couldn't play “{data.get('title')}” from {sender.get('name')}: {e}",
                  file=sys.stderr, flush=True)
            return
        uri = r["url"]
        _yt_by_url[uri] = r["yt"]
        if len(_yt_by_url) > 500:
            _yt_by_url.pop(next(iter(_yt_by_url)))
        tags = {"Title": r["title"], "Artist": r["artist"], "Album": r["album"], "Comment": f"nada:yt:{r['yt']}"}
    sid = c.addid(uri, int(_num(c.status().get("song"), -1)) + 1, tags)
    at = _num(data.get("position"))
    if at > 1:
        # Start it there in one step: seeking a stream that hasn't opened yet fails.
        try:
            c.run("seekid", sid, f"{at:.1f}")
            if not c.status().get("error"):
                return
        except MPDError:
            pass
        c.run("clearerror")   # can't seek this one: it plays from the start
    c.run("playid", sid)


def app(path=None):
    a = App(MANIFEST, path=path,
            on_status=lambda s, why: print(f"nada bridge: {s}" + (f" ({why})" if why else ""), flush=True),
            on_error=lambda e: print(f"nada bridge: {e}", file=sys.stderr, flush=True))
    for name, fn in (("status", status), ("queue", queue), ("toggle", toggle), ("play", play),
                     ("pause", pause), ("next", next_song), ("previous", previous), ("seek", seek),
                     ("volume", volume), ("play_at", play_at), ("search", search), ("add", add)):
        a.on(name, _mpd_errors(fn))
    a.on_event("handoff", handoff)
    return a


def _mpd_errors(fn):
    """MPD's failures as words the phone shows."""
    def run(inp, sender):
        try:
            return fn(inp, sender)
        except MPDError as e:
            raise EkatvaError(f"MPD: {e}") from None
    return run


def run():
    import signal
    a = app().start()
    signal.signal(signal.SIGTERM, lambda *_: (a.close(), sys.exit(0)))
    try:
        signal.pause()
    except KeyboardInterrupt:
        pass
    a.close()
    return 0
