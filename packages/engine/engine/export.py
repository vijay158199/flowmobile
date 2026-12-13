"""Write the registry payload as JSON: `python -m engine.export path/to/registry.json`.

The web app bundles this file so the canvas and forms work offline; a test fails if it is stale."""

import json
import sys
from pathlib import Path

from .nodes.registry import registry_payload


def render() -> str:
    return json.dumps(registry_payload(), indent=1, sort_keys=False, ensure_ascii=False) + "\n"


if __name__ == "__main__":
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else None
    if out:
        out.write_text(render(), encoding="utf-8")
    else:
        sys.stdout.write(render())
