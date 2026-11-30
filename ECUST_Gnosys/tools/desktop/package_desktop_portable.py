"""Assemble a portable Windows Electron folder without installer signing tools."""

from __future__ import annotations

import json
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
DESKTOP = ROOT / "desktop"
ELECTRON_DIST = DESKTOP / "node_modules" / "electron" / "dist"
ASAR_CLI = DESKTOP / "node_modules" / "@electron" / "asar" / "bin" / "asar.js"
RUNTIME = ROOT / "build" / "desktop-runtime"
DEBUG_DESKTOP = ROOT / "debug" / "desktop"
APP_DIR = DEBUG_DESKTOP / "Gnosys-portable"
STAGING = ROOT / "build" / "desktop-app"


def clear_generated(path: Path, parent: Path) -> None:
    if path.exists():
        if path.resolve().parent != parent.resolve():
            raise SystemExit(f"Refusing to clear generated path outside {parent}")
        shutil.rmtree(path)


def main() -> None:
    if sys.platform != "win32" or sys.maxsize <= 2**32:
        raise SystemExit("Portable package generation requires Windows x64.")
    required = [
        ELECTRON_DIST / "electron.exe",
        ASAR_CLI,
        DESKTOP / "dist" / "main.js",
        RUNTIME / "backend" / "gnosys-agent" / "gnosys-agent.exe",
        RUNTIME / "backend" / "gnosys-server" / "gnosys-server.exe",
        RUNTIME / "app-ui" / "dist" / ".vite" / "manifest.json",
    ]
    missing = [str(path) for path in required if not path.exists()]
    if missing:
        raise SystemExit("Missing desktop build inputs:\n" + "\n".join(missing))

    DEBUG_DESKTOP.mkdir(parents=True, exist_ok=True)
    clear_generated(APP_DIR, DEBUG_DESKTOP)
    clear_generated(STAGING, ROOT / "build")
    shutil.copytree(ELECTRON_DIST, APP_DIR)

    STAGING.mkdir(parents=True)
    shutil.copytree(DESKTOP / "dist", STAGING / "dist")
    (STAGING / "package.json").write_text(
        json.dumps({"name": "gnosys", "version": "0.1.0", "main": "dist/main.js"}, indent=2),
        encoding="utf-8",
    )

    resources = APP_DIR / "resources"
    subprocess.run(["node", str(ASAR_CLI), "pack", str(STAGING), str(resources / "app.asar")], check=True)
    shutil.copytree(RUNTIME / "backend", resources / "backend", dirs_exist_ok=True)
    shutil.copytree(RUNTIME / "app-runtime", resources / "app-runtime", dirs_exist_ok=True)
    shutil.copytree(RUNTIME / "app-ui" / "dist", resources / "app-ui" / "dist", dirs_exist_ok=True)

    electron = APP_DIR / "electron.exe"
    electron.rename(APP_DIR / "Gnosys.exe")
    archive = DEBUG_DESKTOP / "Gnosys-win32-x64-portable.zip"
    if archive.exists():
        archive.unlink()
    with zipfile.ZipFile(archive, "w", compression=zipfile.ZIP_STORED) as bundle:
        for file in APP_DIR.rglob("*"):
            if file.is_file():
                bundle.write(file, Path("Gnosys-portable") / file.relative_to(APP_DIR))
    print(f"Portable desktop bundle: {archive}")


if __name__ == "__main__":
    main()
