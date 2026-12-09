# Python gates for the local helper. `npm run quality` calls these; see CONTRIBUTING.md.
S     := tools/quality
PKG   := mashup_helper
TESTS := tests
RUN   := uv run --frozen
BASE  ?= origin/main

py-fast:
	$(RUN) ruff format --check $(PKG) $(TESTS)
	$(RUN) ruff check $(PKG) $(TESTS)
	$(RUN) complexipy
	$(RUN) basedpyright
	$(RUN) python $(S)/complexity_gate.py $(PKG) --params-max 5 --nloc-max 60
	$(RUN) python $(S)/halstead_gate.py $(PKG)
	$(RUN) pytest -q -x $(TESTS)

py-full: py-fast
	$(RUN) vulture
	$(RUN) deptry .
	$(RUN) pylint $(PKG) $(TESTS)
	$(RUN) semgrep scan --config .semgrep --error --metrics=off --quiet
	$(RUN) pytest -q $(TESTS) --cov --cov-report=term-missing:skip-covered \
	  --cov-report=lcov:coverage.lcov --cov-report=json:coverage.json --cov-report=xml:coverage.xml
	$(RUN) python $(S)/py_coverage_floor.py coverage.json 70
	$(RUN) diff-cover coverage.xml --compare-branch=$(BASE) --fail-under=70
	$(RUN) python $(S)/complexity_gate.py $(PKG) --coverage coverage.lcov
	$(MAKE) -s py-mutation

py-mutation:
	$(RUN) python $(S)/py_mutation.py $(PKG) $(BASE)

.PHONY: py-fast py-full py-mutation
