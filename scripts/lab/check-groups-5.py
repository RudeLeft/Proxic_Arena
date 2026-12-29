"""Behaviour groups, the first half of batch 5's recipes as one Lab scenario (CI's Lab list: groups-5).

    python -I scripts/lab/check-groups-5.py <worker.jar> <res> [trace.jsonl]

The same as `scripts/lab/check-groups.py 5 ...` with GROUPS_PART=1/2; this file exists so the Lab list's
`scripts/lab/check-<name>.py` finds it.
"""
import os
import runpy
import sys

os.environ["GROUPS_PART"] = "1/2"
sys.argv = [sys.argv[0], "5"] + sys.argv[1:]
runpy.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)), "check-groups.py"), run_name="__main__")
