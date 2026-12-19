"""Tests for the parts that don't need MPD, GTK or the network."""
import os
import sys
import time
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from nada import lyrics, youtube  # noqa: E402
from nada.mpd import address, quote, split_items  # noqa: E402


class YouTubeTitles(unittest.TestCase):
    def test_clean_film_titles(self):
        self.assertEqual(youtube.clean("ROCKSTAR: Kun Faya Kun (Full Video Song) | Ranbir Kapoor | A.R. Rahman", "T-Series"),
                         ("ROCKSTAR: Kun Faya Kun", "T-Series"))

    def test_clean_artist_dash_title(self):
        self.assertEqual(youtube.clean("Coldplay - Yellow (Official Video)", "Coldplay"), ("Yellow", "Coldplay"))

    def test_clean_tight_bars(self):
        self.assertEqual(youtube.clean("Tum Hi Ho|Arijit Singh|Aashiqui 2", "Sankalp")[0], "Tum Hi Ho")

    def test_clean_show_before_song(self):
        ch = "Coke Studio Pakistan"
        self.assertEqual(youtube.clean("Coke Studio | Season 14 | Thagyan | Zain Zohaib x Quratulain Balouch", ch),
                         ("Thagyan", ch))
        self.assertEqual(youtube.clean("Coke Studio Season 10| Latthay Di Chaadar| Quratulain Balouch", ch)[0],
                         "Latthay Di Chaadar")
        self.assertEqual(youtube.clean("Turri Jandi | Coke Studio Pakistan | Season 15 | Hasan Raheem", ch)[0], "Turri Jandi")
        self.assertEqual(youtube.clean("Coke Studio", "Coke Studio")[0], "Coke Studio")   # never empty
        c = youtube.credits("Coke Studio | Season 14 | Thagyan | Zain Zohaib x Quratulain Balouch", ch)
        self.assertEqual((c["movie"], c["people"]), ("Coke Studio Season 14", "Zain Zohaib x Quratulain Balouch"))

    def test_search_pages(self):
        with mock.patch.object(youtube, "_run", return_value='{"entries": []}') as run:
            youtube.search("thagyan", 25)
            youtube.search("thagyan", 50, 26)
        self.assertNotIn("--playlist-items", run.call_args_list[0].args[0])
        self.assertIn("26:50", run.call_args_list[1].args[0])
        self.assertIn("ytsearch50:thagyan", run.call_args_list[1].args[0])

    def test_search_hides_nothing_and_sorts_by_views(self):
        out = '{"entries": [{"id": "a", "title": "Live set", "view_count": 50}, {"id": "b", "title": "Song", "duration": 200, "view_count": 900},' \
              ' {"id": "c", "title": "Other", "duration": 180}, {"id": "d", "title": "Tie", "duration": 1, "view_count": 50}]}'
        with mock.patch.object(youtube, "_run", return_value=out):
            got = youtube.search("x", 4)
        self.assertEqual([e["yt"] for e in got], ["a", "b", "c", "d"])        # the live one (no length) too
        self.assertEqual([e["yt"] for e in youtube.by_views(got)], ["b", "a", "d", "c"])  # ties keep YouTube's order

    def test_credits(self):
        c = youtube.credits("ROCKSTAR: Kun Faya Kun (Full Video Song) | Ranbir Kapoor | A.R. Rahman, Javed Ali, Mohit Chauhan")
        self.assertEqual(c["movie"], "ROCKSTAR")
        self.assertEqual(c["cast"], "Ranbir Kapoor")
        self.assertEqual(c["people"], "A.R. Rahman, Javed Ali, Mohit Chauhan")

    def test_video_id(self):
        for url in ("https://www.youtube.com/watch?v=T94PHkuydcw&list=RD", "https://youtu.be/T94PHkuydcw",
                    "https://youtube.com/shorts/T94PHkuydcw", "T94PHkuydcw"):
            self.assertEqual(youtube.video_id(url), "T94PHkuydcw", url)
        self.assertIsNone(youtube.video_id("https://example.com/song.mp3"))

    def test_views_and_age(self):
        self.assertEqual(youtube.views(536717711), "536.7M views")
        self.assertEqual(youtube.views(1200), "1.2K views")
        self.assertEqual(youtube.views(0), "")
        self.assertEqual(youtube.ago(time.time() - 3 * 86400), "3 days ago")
        self.assertEqual(youtube.ago(time.time() - 40 * 86400), "1 month ago")
        self.assertEqual(youtube.ago(time.time() - 800 * 86400), "2 years ago")
        self.assertEqual(youtube.ago(0), "")


class Lyrics(unittest.TestCase):
    def test_parse_lrc(self):
        r = lyrics.parse("[ar:Someone]\n[00:12.50]first line\n[00:05.00][01:00.00]twice\n[offset:+500]")
        self.assertTrue(r["synced"])
        self.assertEqual([t for t, _ in r["lines"]], [5.0, 12.5, 60.0])

    def test_parse_plain(self):
        r = lyrics.parse("\n\nline one\nline two\n")
        self.assertFalse(r["synced"])
        self.assertEqual([x for _, x in r["lines"]][:2], ["line one", "line two"])

    def test_variants(self):
        v = lyrics.variants("Arijit Singh singing Tum Hi Ho Live (Aashiqui 2)")
        self.assertIn("Tum Hi Ho", v)
        self.assertEqual(lyrics.variants("ROCKSTAR: Kun Faya Kun")[0], "Kun Faya Kun")


class Protocol(unittest.TestCase):
    def test_quote(self):
        self.assertEqual(quote('a "b" \\c'), '"a \\"b\\" \\\\c"')

    def test_split_items(self):
        items = split_items([("file", "a.mp3"), ("Title", "A"), ("file", "b.mp3"), ("Title", "B")])
        self.assertEqual([i["Title"] for i in items], ["A", "B"])

    def test_missing_socket_falls_back_to_tcp(self):
        with mock.patch.dict(os.environ, {"MPD_HOST": "/nowhere/mpd/socket", "XDG_RUNTIME_DIR": "/nowhere"}):
            self.assertEqual(address()[0], "localhost")

    def test_existing_socket_is_used(self):
        with mock.patch.dict(os.environ, {"MPD_HOST": __file__}):
            self.assertEqual(address()[0], __file__)


if __name__ == "__main__":
    unittest.main()
