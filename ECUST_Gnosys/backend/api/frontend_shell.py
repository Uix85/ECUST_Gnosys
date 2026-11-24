"""Resolve the Vue entry for the FastAPI page shell."""

import json
import os
from pathlib import Path

UI_DIR = Path(__file__).resolve().parents[2] / "frontend"
UI_DIST = UI_DIR / "dist"
UI_ENTRY = "src/app/main.ts"
UI_ASSET_PREFIX = "/ui-assets/"
VITE_DEV_ORIGIN = "http://127.0.0.1:5173"


def vue_enabled() -> bool:
    return os.environ.get("GNOSYS_FRONTEND") == "vue"


def ui_assets() -> dict:
    if os.environ.get("GNOSYS_UI_DEV") == "1":
        return {
            "scripts": [f"{VITE_DEV_ORIGIN}/@vite/client", f"{VITE_DEV_ORIGIN}/{UI_ENTRY}"],
            "styles": [],
        }
    try:
        manifest = json.loads((UI_DIST / ".vite" / "manifest.json").read_text(encoding="utf-8"))
        entry = manifest[UI_ENTRY]
        script = entry["file"]
        if not (UI_DIST / script).is_file():
            return {}
        # CSS can belong to the entry or a statically imported chunk.
        styles = []
        visited = set()

        def visit(key):
            if key in visited:
                return
            visited.add(key)
            chunk = manifest[key]
            styles.extend(chunk.get("css", ()))
            for imported in chunk.get("imports", ()):
                visit(imported)

        visit(UI_ENTRY)
        return {
            "scripts": [UI_ASSET_PREFIX + script],
            "styles": [UI_ASSET_PREFIX + file for file in dict.fromkeys(styles)],
        }
    except (OSError, ValueError, KeyError, TypeError):
        return {}
