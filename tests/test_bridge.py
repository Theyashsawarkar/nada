"""nāda on ekatva (nada/bridge.py), against a throwaway MPD: its own folder,
a null audio output and two made-up songs. Never your MPD or your volume."""
import os
import shutil
import subprocess
import sys
import tempfile
import time
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


@unittest.skipUnless(shutil.which("mpd") and shutil.which("ffmpeg"), "needs mpd and ffmpeg")
class Bridge(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.dir = tempfile.mkdtemp(prefix="nada-bridge-")
        music = os.path.join(cls.dir, "music")
        os.makedirs(music)
        for name, title, artist in (("monsoon.mp3", "Monsoon Letters", "Asha and the Lanterns"),
                                    ("rivers.mp3", "Slow Rivers", "The Quiet Hours")):
            subprocess.run(["ffmpeg", "-loglevel", "error", "-f", "lavfi", "-i", "sine=frequency=440:duration=30",
                            "-metadata", f"title={title}", "-metadata", f"artist={artist}",
                            os.path.join(music, name)], check=True)
        cls.sock = os.path.join(cls.dir, "mpd.sock")
        conf = os.path.join(cls.dir, "mpd.conf")
        with open(conf, "w") as f:
            f.write(f'music_directory "{music}"\ndb_file "{cls.dir}/db"\nstate_file "{cls.dir}/state"\n'
                    f'pid_file "{cls.dir}/pid"\nbind_to_address "{cls.sock}"\n'
                    'audio_output {\n  type "null"\n  name "nothing"\n  mixer_type "software"\n}\n')
        cls.mpd = subprocess.Popen(["mpd", "--no-daemon", conf], stdout=subprocess.DEVNULL,
                                   stderr=subprocess.DEVNULL)
        os.environ["MPD_HOST"] = cls.sock
        for _ in range(100):
            if os.path.exists(cls.sock):
                break
            time.sleep(0.05)
        from nada import bridge
        cls.b = bridge
        c = bridge.mpd()
        c.run("update")
        for _ in range(100):
            if "updating_db" not in c.status():
                break
            time.sleep(0.05)

    @classmethod
    def tearDownClass(cls):
        cls.mpd.terminate()
        cls.mpd.wait(5)
        shutil.rmtree(cls.dir, ignore_errors=True)

    def setUp(self):
        self.b.mpd().run("clear")

    def test_search_add_play_and_status(self):
        found = self.b.search({"q": "monsoon"})
        self.assertEqual([s["title"] for s in found], ["Monsoon Letters"])
        st = self.b.add({"uri": found[0]["uri"], "play": True})
        self.assertEqual(st["state"], "play")
        self.assertEqual(st["song"]["title"], "Monsoon Letters")
        self.assertEqual(st["song"]["artist"], "Asha and the Lanterns")
        self.assertEqual(self.b.pause()["state"], "pause")
        self.assertEqual(self.b.toggle()["state"], "play")
        self.assertGreaterEqual(self.b.seek({"to": 12})["elapsed"], 11)

    def test_queue_next_and_volume(self):
        for q in ("monsoon", "rivers"):
            self.b.add({"uri": self.b.search({"q": q})[0]["uri"]})
        self.b.play_at({"pos": 0})
        q = self.b.queue()
        self.assertEqual(q["current"], 0)
        self.assertEqual(len(q["songs"]), 2)
        self.assertEqual(self.b.next_song()["song"]["pos"], 1)
        self.assertEqual(self.b.volume({"to": 30})["volume"], 30)
        self.assertEqual(self.b.volume({"by": -5})["volume"], 25)

    def test_handoff_plays_the_phones_song_where_it_was(self):
        self.b.handoff({"title": "Slow Rivers", "artist": "the quiet hours", "position": 9},
                       {"name": "Pixel 8"}, 0)
        st = self.b.status()
        self.assertEqual((st["state"], st["song"]["title"]), ("play", "Slow Rivers"))
        self.assertGreaterEqual(st["elapsed"], 8)

    def test_handoff_streams_what_the_library_lacks(self):
        # A song only YouTube has: the bridge resolves that video (a fake here,
        # a local file standing in for the stream) and tags it as nāda's own.
        yt = self.b.youtube
        asked = []
        import functools
        import http.server
        import threading
        srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(
            http.server.SimpleHTTPRequestHandler, directory=os.path.join(self.dir, "music")))
        srv.RequestHandlerClass.log_message = lambda *a: None
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        self.addCleanup(srv.shutdown)
        fake = {"yt": "abcDEF12345", "url": f"http://127.0.0.1:{srv.server_port}/monsoon.mp3",
                "title": "Paper Boats", "artist": "Mira Lake", "album": "Harbour"}
        saved = (yt.available, yt.resolve, yt.search)
        yt.available = lambda: True
        yt.resolve = lambda vid: asked.append(vid) or fake
        yt.search = lambda q, n=1: self.fail("searched though the phone named the video")
        try:
            self.b.handoff({"title": "Paper Boats", "artist": "Mira Lake", "yt": "abcDEF12345",
                            "position": 6}, {"name": "Pixel 8"}, 0)
        finally:
            yt.available, yt.resolve, yt.search = saved
        self.assertEqual(asked, ["abcDEF12345"])
        st = self.b.status()
        self.assertEqual((st["state"], st["song"]["title"], st["song"]["yt"]), ("play", "Paper Boats", "abcDEF12345"))
        self.assertGreaterEqual(st["elapsed"], 5)

    def test_refuses_what_isnt_the_library(self):
        for bad in ({"uri": "/etc/passwd"}, {"uri": "../../secret"}, {}):
            with self.assertRaises(ValueError):
                self.b.add(bad)
        with self.assertRaises(ValueError):
            self.b.seek({})

    def test_manifest_matches_the_handlers(self):
        a = self.b.app(path=os.path.join(self.dir, "no-ekatva.sock"))
        self.assertEqual(sorted(a.handlers), sorted(m["name"] for m in self.b.MANIFEST["methods"]))
        self.assertEqual(sorted(a.events), ["handoff"])
        a.close()


if __name__ == "__main__":
    unittest.main()
