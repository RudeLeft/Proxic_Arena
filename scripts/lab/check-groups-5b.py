"""Behaviour groups, the second half of batch 5's recipes as one Lab scenario (CI's Lab list: groups-5b).

    python -I scripts/lab/check-groups-5b.py <worker.jar> <res> [trace.jsonl]

`scripts/lab/check-groups.py 5 ...` with GROUPS_PART=2/2. Its traces are named groups-5, as the
first half's are: the evidence credits batch 5's groups to that name (check-group-witness.py).
"""
import os
import runpy
import sys

os.environ["GROUPS_PART"] = "2/2"
trace = [os.path.join(os.path.dirname(t), "groups-5.jsonl") for t in sys.argv[3:4]]
sys.argv = [sys.argv[0], "5"] + sys.argv[1:3] + trace
runpy.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)), "check-groups.py"), run_name="__main__")
