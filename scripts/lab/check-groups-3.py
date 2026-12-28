"""Phase 12 Gate 9, batch 3's group recipes as one Lab scenario (CI's Lab list: groups-3).

    python -I scripts/lab/check-groups-3.py <worker.jar> <res> [trace.jsonl]

The same as `scripts/lab/check-groups.py 3 ...`; this file exists so the Lab list's
`scripts/lab/check-<name>.py` finds it.
"""
import os
import runpy
import sys

sys.argv = [sys.argv[0], "3"] + sys.argv[1:]
runpy.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)), "check-groups.py"), run_name="__main__")
