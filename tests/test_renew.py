"""Links are renewed ahead only when something is about to play."""
import os
import sys
import unittest
from types import SimpleNamespace

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

try:
    from nada.core import Core
except (ImportError, ValueError):   # no GTK here (CI)
    Core = None


@unittest.skipIf(Core is None, "needs PyGObject")
class Renew(unittest.TestCase):
    def renewed(self, state, visible):
        got = []
        song = {"id": "1", "pos": 0, "stream": True, "yt": "x"}
        core = SimpleNamespace(connected=True, cur_pos=-1, queue=[song], meta={"1": {"yt": "x", "expire": 0}}, refreshing=set(),
                               state=state, window_visible=visible, status={}, current=None, autoplay=False, filling=False,
                               renew=lambda s, play=False: got.append(s["id"]))
        Core._housekeeping(core)
        return got

    def test_stopped_and_closed_waits(self):
        self.assertEqual(self.renewed("stop", False), [])

    def test_open_window_or_playing_renews_the_next_song(self):
        self.assertEqual(self.renewed("stop", True), ["1"])
        self.assertEqual(self.renewed("play", False), ["1"])


if __name__ == "__main__":
    unittest.main()
