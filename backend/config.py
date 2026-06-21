"""Minimal .env loader (stdlib only) — keeps secrets out of source."""
import os


def load_env(path: str | None = None) -> None:
    path = path or os.path.join(os.path.dirname(__file__), ".env")
    if not os.path.exists(path):
        return
    with open(path) as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, _, val = line.partition("=")
            key, val = key.strip(), val.strip().strip('"').strip("'")
            # Don't override variables already set in the real environment
            os.environ.setdefault(key, val)
