"""Fail unless line AND branch coverage in a coverage.py JSON report both reach the floor.

coverage.py's fail_under only sees the combined figure, so each one is checked here.
Usage: python py_coverage_floor.py coverage.json 70
"""

import json
import sys
from pathlib import Path


def main(report: str, floor: str) -> int:
    totals = json.loads(Path(report).read_text())["totals"]
    lines = float(totals["percent_statements_covered"])
    branches = float(totals["percent_branches_covered"])
    print(f"line coverage {lines:.1f}%, branch coverage {branches:.1f}% (floor {floor}%)")
    return 1 if min(lines, branches) < float(floor) else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1], sys.argv[2]))
