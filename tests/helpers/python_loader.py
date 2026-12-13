"""Shared module-loading helper for offline Python test suites."""
import importlib.util
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def load_script(relpath, name=None):
    """Load a Python script by repo-relative path without relying on sys.path."""
    path = ROOT / relpath
    if not path.is_file():
        raise FileNotFoundError(f'script missing: {path}')
    spec = importlib.util.spec_from_file_location(name or path.stem, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module
