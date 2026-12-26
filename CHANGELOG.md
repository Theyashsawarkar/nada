# Changelog

Newest first. Releases are tags (`vX.Y.Z`) with `VERSION` in `nada/__init__.py`.

## Unreleased

- YouTube links are renewed ahead only while music plays or is paused, or the window is open. Stopped, every login ran yt-dlp three times (~14 s of CPU). A song started from the bar after a long stop can take a few seconds more.

## v0.5.0 -- 2026-12-19

- Search finds what YouTube Music keeps as videos, not only as songs: uploads from channels like Coke Studio Pakistan ("Thagyan", Season 14) weren't on the phone's Songs list at all. The phone now searches both, tidies video titles ("Coke Studio | Season 14 | Thagyan | …" shows as "Thagyan"), and loads the next page as you scroll, until YouTube Music has no more.
- Search results hide nothing and are sorted most viewed first, on the phone and the laptop (live streams and videos with no length included). On the phone YouTube's best match stays as the top result, and the list can also be sorted by best match, A–Z, Z–A or length. Likes aren't in YouTube's search answers, so they can't be sorted by.
- **The phone app is true dark** (0.2.0): a pure black page with graphite panels, and a soft parchment light mode that follows the phone's setting (splash and status bar too). Colour now only means something: the near-white pill is where you are, green is kept on the phone or playing on the laptop, yellow is waiting, red is an error. Songs with no cover get generated art.
- Phone Home, redesigned: the playing song as a big card with its waveform, mood chips that change the quick picks (moods ask YouTube Music), quick picks three to a page, mixes as fanned decks, your week, the laptop with Play here, and the songs kept on the phone.
- Phone player, redesigned: swipe the covers (or tap the one peeking in) to change song, drag along the waveform to seek, a sleep timer (15 min, 30 min, end of song), send the song to the laptop and back, keep it on the phone, a lyrics card that opens full-screen lyrics, up next, and what you've played of it. Drag the top bar down to close.
- Phone Library: every list has a search (title or artist, any word order) and a sort (newest, oldest, A–Z, Z–A, longest).

- Fixed: songs whose YouTube title starts with the show, like "Coke Studio | Season 14 | Thagyan | Zain Zohaib x Quratulain Balouch", were all listed as "Coke Studio". nāda skips the parts that only name the channel's show or a season ("Coke Studio", "Season 14", "Coke Studio 14"), shows the song ("Thagyan"), and keeps the show and season as the album.
- The YouTube page is no longer cut off at 25 results: it fetches the next 25 as you reach the end (j, G or scrolling), up to 500, and says how many it has.
- The phone app connects to ekatva as it starts, so the laptop reaches it on any screen, not only Home.
- Fixed: songs wouldn't play on the phone. YouTube now cuts off the iPhone app's audio links after the first few hundred KB (403); nāda asks the way YouTube's Vision Pro app does (as yt-dlp does), with a visitor id, and gets whole songs in the same best quality.
- Fixed: the phone app froze (no tap did anything) once it included ekatva's client, which brought a second React Native into the app; one copy now (metro.config.js).
- **nāda on ekatva**: the phone's nāda reaches this laptop's music through
  ekatva's encrypted link (same Wi-Fi or from anywhere), with nothing
  listening on the network here (ADR 10).
  - `nada bridge` (a user service: `systemd/nada-bridge.service`) registers
    with ekatva as the app `nada` and drives MPD directly: what's playing,
    the queue, play / pause / next / previous / seek / volume, play a song
    from the queue, search the library, add a song. It takes only songs in
    the library, never a path. Without ekatva it waits for it; the player
    never needs it.
  - On the phone: a card on Home shows what the laptop plays; **On the
    laptop** has its controls, its queue, **Play here** (the laptop's song
    carries on on the phone from the same second, and the laptop pauses)
    and **Play on the laptop** (the library's copy plays there). When the
    laptop can't be reached it says why: ekatva not installed or not open,
    nāda not allowed in ekatva yet, the laptop not connected.
  - ekatva's Python client is vendored as `nada/ekatva_app.py`
    (`scripts/vendor-ekatva.sh`).
  - Tests: `tests/test_bridge.py` against a throwaway MPD (its own folder,
    a null output, two made-up songs).

## v0.4.0 -- 2026-11-17

- `:q` closes nāda instead of hiding it (MPD finishes the queue); `:hide` hides, and `q` / `Esc`
  still do. `nada close` is `nada quit`, and quit makes sure: a player that doesn't
  answer is stopped through its unit, else SIGTERM, then SIGKILL.
- The toggle (`nada`) on a window that's open but not focused (on another workspace,
  behind other windows) brings it here, focused: before, Wayland only marked it
  urgent, so the key seemed to do nothing. A quick second press closes what the
  first opened, even before the compositor's focus reaches GTK.
- SIGTERM (`systemctl --user stop`, logout) and Ctrl+C quit cleanly, as `:q` does;
  a key pressed while it's quitting no longer opens a window.

- The README and the website cover nāda for Android too: a Download section
  with the desktop app and the phone's APK (coming soon), and "On your phone"
  with the app's screens, its widgets and how it works (no account, history
  and a feed kept on the phone in SQLite, YouTube Music its only connection).
- "MPD isn't running" when it was: an `MPD_HOST` socket that doesn't exist no
  longer stops nāda trying `localhost`.
- Lighter: a closed window and the tabs you aren't looking at no longer rebuild on
  every MPD event (they catch up when you look); the clock stops while paused or
  closed, and redraws only when the second or a pixel of the timeline changes; the
  lyrics aren't laid out twice per song; `j` / `k` touch only the rows that change; a
  seek doesn't rebuild the queue; the waybar module asks MPD once a second, not at
  every frame of its animation.

## v0.3.0 -- 2026-11-09

- The tabs show just their name (they showed 0..4, which are counts now);
  their tooltip says which keys switch to them: `H` / `L`, `Space t`, `Ctrl+0..4`.
- **`Space` is the leader**, the same key grammar as every Vayu tool
  (ADR 9). One key for what you do all the time, everything else
  `Space`, a group, the thing: `Space t` tabs, `Space u` toggles, `Space y`
  copy, `Space f` search a scope, `Space d` delete, `Space o b` open in the
  browser, `Space g p` the playing song, `Space i` info, `Space p` playback (shuffle, repeat, autoplay, sleep), `Space l` lyrics, `Space x` downloads. Wait after
  `Space` (or `g`, `d`, `y`) and a strip shows what can come next; `Esc`
  cancels. `Space Space` is a palette of every action; `?` and `Space ?`
  show every key of the tab you're on, made from the keymap.
- Keys moved: play / pause is `p` (was `Space`; the mini player keeps `Space`); paste is `gp` /
  `gP`; tabs are `H` / `L` and `Space t` (`Ctrl+Tab`, `Ctrl+0..4` too);
  digits are only counts, no more waiting after a lone digit; `s` shuffle is `Space p s`; `r` repeat is `Space p r` and `r` refreshes; `L` lyrics is `Space u l` (`L` is the next tab); `i` info is `Space i`; `zz` is `Space g p`; `z` opens the mini player at once.
  An old key says where it went, for one release.
- Confirmations take `y` only (`Enter` no longer confirms).
- Switching tabs (`Ctrl+Tab`, a click) or hiding the window drops what was waiting: a
  half-typed key (`Space` …), an unanswered question (a `y` on the next tab no longer
  clears the queue), the palette and the key sheet of the old tab.
- Keys are data: `nada/keymap.py`, on Vyom's `keys.py` (vendored); the
  `# keybind:` lines and the README's key tables are generated from it
  (`scripts/keybinds.py`, checked by the tests). Every key is documented,
  the Playlists view and the `x` / `dG` aliases included.
- Every corner is rounded: the slim progress bar and the website's callouts.
- A logo and a shloka at the top of the README and the website: every Vayu tool has them now.

## v0.2.1 -- 2026-10-24

- A tab number followed by a key that takes no count (`V`, `Esc`, `/`…),
  or a lone `1`, goes to that tab first (it ran the key on the tab you
  were on).
- Switching the search panel to Commands clears the box and lists every
  command; its thumbnails appear as they load; toasts show above it.
- Tidied unused code the linter found (no change in behaviour).

## v0.2.0 -- 2026-10-24

- **Search from anywhere** (`/`): a floating panel over whatever you're on.
  Your library answers as you type, YouTube a moment later, the best match
  on top; `Tab` picks where to look (YouTube, library, playlists, commands,
  this list), `yt `, `lib `, `pl ` and `:` narrow it as you type. `Enter`
  plays, `Ctrl+Enter` plays next, `Shift+Enter` adds, `Ctrl+d` downloads,
  without leaving the box. Recent searches when it's empty. The YouTube
  tab is gone (its full results open from the panel); tabs are now Now ·
  Queue · Library · Playlists · Downloads (`0`–`4`).
- **Lyrics that show up.** They were found for few songs: nāda asked one
  source, LRCLIB, and a failed request (a timeout, a 503) was remembered
  as "no lyrics" for a day. Now: YouTube Music first, by the video itself
  (synced lyrics licensed from LyricFind, and the song's real name and
  artists), then LRCLIB and NetEase with those names. A source that can't
  be reached is asked again in 30 s and never cached; a real miss is kept
  6 hours. The next song's lyrics load while this one plays. Needs
  python-ytmusicapi (without it: LRCLIB and NetEase).
- **Hindi in Latin letters or Devanagari**: written as Hinglish ("Kadam
  badha le") by default when a source has them in Devanagari; `s` in the
  lyrics panel switches.
- **The lyrics panel** (`L` on Now): every version the sources have, with
  whether it's synced and fits the song's length; `Enter` uses one (kept),
  `[` `]` move the timing by a quarter second (kept per song).
- **Now** shows where the lyrics came from and plain words when there are
  none ("can't reach the sources · trying again in 30 s"), never a blank;
  the right side shows the song's real name, artists and album.
- **One-row player bar** under a thin timeline (thicker, with a knob, on
  hover): what's playing on the left, the controls in the middle, time and
  volume on the right.

## v0.1.6 -- 2026-10-24

- The empty queue's hint no longer points at raga's Super+Ctrl+Shift+Y
  (Vayu dropped that key: the YouTube tab, `3`, is the way in); it
  suggests `:yt <search>` instead.

## v0.1.5 -- 2026-10-24

- **Tabs like Vyom's**: `Ctrl+Tab` / `Ctrl+Shift+Tab` cycle them and
  `Ctrl+0..5` jump to one at once, from anywhere (the search box too). A
  bare digit still switches, after a moment (it may be a count, like `5j`).
- Downloads: **`R`** restarts a failed download; it was `r`, which cycles
  repeat everywhere else, so on a failed row the same key did something else.

## v0.1.4 -- 2026-10-24

- **The same glass as Vyom's panels**: without an `opacity` of your own in
  config.toml, the window takes varna's `ui.glass` (varna 0.1.9), shared by
  Vyom, vinyasa and the notifications. Without varna: 0.62, as before.

## v0.1.3 -- 2026-10-24

- **Background failures are reported again.** Every failed background job
  (lyrics, cover art, a YouTube lookup) crashed its own error handler with
  `NameError: cannot access free variable 'e'`: the callback ran after
  Python had unbound the exception. So "no lyrics", the art-less
  notification and the error toast never showed, and the real error was
  lost.
- **Logs go to the journal.** `nada` starts the player as your
  `nada.service` if you have one, else as a transient unit (`systemd-run`):
  `journalctl --user -u nada -u nada-daemon`. Only without systemd does it
  write `~/.local/state/nada/daemon.log`, now kept under 1 MB (it grew
  forever). An exception nobody caught, in a GTK callback or a thread, is
  logged with its traceback; `NADA_DEBUG=1` adds debug messages.
- Undo/redo keep the last 200 changes (they grew without limit).
- The README, CONTRIBUTING and the bug report form point to the journal.

## v0.1.2 -- 2026-10-21

- **Follows your theme**: with [varna](https://github.com/Theyashsawarkar/varna)
  installed, nāda takes the current theme's colours (its own pick under
  `tools.nada`, else the desktop's), accent included, and restyles the
  moment the theme changes, while it plays. Without varna, nothing changes.
- Placeholder covers use the theme's colours too.

## v0.1.1 -- 2026-10-21

- A website (GitHub Pages, https://theyashsawarkar.github.io/nada/): the README as a home page, the
  changelog, and architecture decision records (`docs/adr/`), built from these files by
  `scripts/build-site.py`; CI checks the site is up to date.
- Waybar module: the bars in the accent colour; a pause sign (not flat
  bars) while paused.

## v0.1.0 -- 2026-10-21

First release.

- **Home**: the playing song's lyrics, large, synced and centred on the line
  being sung (click a line to jump there); the cover, title, singers, film
  or album, views and release age, and the next three songs on the right.
- **Queue** with played / now playing / added by you / autoplay sections;
  every row shows views and how long ago the song came out. Vim editing
  (`dd`, `J`/`K`, `yy`/`p`, `V`, `u`, `Ctrl+r`), drag to reorder, × to remove.
- **Autoplay** like YouTube: a YouTube song's own mix, or the rest of a local
  song's album and its artist; refills as the queue runs low; `M` toggles it.
- **YouTube** search (yt-dlp, no account) with views and age on each result;
  stream links are renewed before they expire, and a failed stream is
  renewed and retried.
- **Downloads** (`D`): Opus (no re-encoding) into
  `~/Music/YouTube/<Artist>/<Title>.opus` with tags, cover and a `.lrc`;
  the queue entry becomes the file in place, playback carries on.
- **Lyrics** from a `.lrc`, the file's tags or LRCLIB, with YouTube titles
  cleaned up first; `:lyrics <search>` to pick by hand.
- **Library** in columns (artists, albums, genres, folders), **playlists**
  mixing files and YouTube (`:w`, `:e`), a **mini player** (`z`), vim
  commands (`:sleep`, `:seek`, `:vol`, `:yt`, `:play`…).
- **Desktop**: MPRIS (media keys, playerctl, KDE Connect), `nada ctl`,
  `nada status`, `nada waybar`, song-change notifications.
