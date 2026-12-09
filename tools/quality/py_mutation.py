"""Mutation-test only the Python files changed since BASE, then gate the covered-code score.

mutmut names mutants after modules (`pkg.mod.x_func__mutmut_1`), so each changed file becomes a
glob such as `pkg.mod.*`; `pkg/__init__.py` becomes `pkg.x[_ǁ]*` because mutmut drops __init__.
An empty diff mutates everything. "nothing matches" (only constants changed) passes: the
diff-cover gate covers untested changes.
Usage: python py_mutation.py mashup_helper origin/main
"""

import subprocess
import sys
from pathlib import Path

TOOLS = Path(__file__).parent


def changed_globs(package: str, base: str) -> list[str]:
    diff = subprocess.run(
        ["git", "diff", "--name-only", f"{base}...HEAD", "--", f"{package}/*.py"],
        capture_output=True, text=True, check=True,
    ).stdout.split()
    globs = []
    for name in diff:
        module = name.removesuffix(".py").replace("/", ".")
        globs.append(module.removesuffix(".__init__") + ".x[_ǁ]*" if module.endswith("__init__") else module + ".*")
    return globs


def main(package: str, base: str) -> int:
    run = subprocess.run(
        ["uv", "run", "--frozen", "mutmut", "run", *changed_globs(package, base)],
        capture_output=True, text=True, check=False,
    )
    output = run.stdout + run.stderr
    if run.returncode != 0:
        if "nothing matches" in output:
            print("mutation: no mutants in the changed files")
            return 0
        print(output)
        return 1
    subprocess.run(["uv", "run", "--frozen", "mutmut", "export-cicd-stats"], check=True)
    return subprocess.run(
        [sys.executable, str(TOOLS / "mutation_score.py"), "mutants/mutmut-cicd-stats.json", "--min-covered", "80"],
        check=False,
    ).returncode


if __name__ == "__main__":
    sys.exit(main(sys.argv[1], sys.argv[2]))
