import os
import sys
import tempfile
from pathlib import Path

_tmp = Path(tempfile.mkdtemp(prefix="mashup_test_"))
os.environ["MASHUP_CACHE"] = str(_tmp / "cache")
os.environ["MASHUP_OUTPUT"] = str(_tmp / "output")
sys.path.insert(0, str(Path(__file__).parent))
