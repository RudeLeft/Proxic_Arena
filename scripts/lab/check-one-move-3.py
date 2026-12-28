"""Spec 0243, quarter 3 of scripts/lab/check-one-move.py's games as one Lab scenario (CI's Lab list: one-move-3).

    python -I -X utf8 scripts/lab/check-one-move-3.py <worker.jar> <res> [trace.jsonl]
"""
import os
import runpy

os.environ["ONE_MOVE_PART"] = "3/4"
runpy.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)), "check-one-move.py"), run_name="__main__")
