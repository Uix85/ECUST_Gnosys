"""Build the Windows desktop resources consumed by electron-builder."""

from __future__ import annotations

import shutil
import subprocess
import sys
import argparse
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
DESKTOP = ROOT / "desktop"
RUNTIME = ROOT / "build" / "desktop-runtime"
PYINSTALLER_WORK = ROOT / "build" / "pyinstaller"


def run(*command: str, cwd: Path = ROOT) -> None:
    if command[0] == "npm" and sys.platform == "win32":
        npm = shutil.which("npm.cmd")
        if not npm:
            raise SystemExit("npm.cmd was not found; install Node.js 22.12 or newer.")
        command = (npm, *command[1:])
    subprocess.run(command, cwd=cwd, check=True)


def build_backend(name: str, entry: str) -> None:
    run(
        sys.executable,
        "-m",
        "PyInstaller",
        "--noconfirm",
        "--clean",
        "--onedir",
        "--console",
        "--name",
        name,
        "--paths",
        str(ROOT),
        "--paths",
        str(ROOT / "backend"),
        "--collect-all",
        "agents",
        "--copy-metadata",
        "mcp",
        "--copy-metadata",
        "openai-agents",
        "--distpath",
        str(RUNTIME / "backend"),
        "--workpath",
        str(PYINSTALLER_WORK / name),
        "--specpath",
        str(PYINSTALLER_WORK / name),
        str(ROOT / entry),
    )


def clear_backend_output() -> None:
    output = RUNTIME / "backend"
    if output.exists():
        expected_parent = (ROOT / "build" / "desktop-runtime").resolve()
        if output.resolve().parent != expected_parent:
            raise SystemExit(f"Refusing to clear backend output outside {expected_parent}")
        shutil.rmtree(output)


def remove_old_singlefile_outputs() -> None:
    output = (RUNTIME / "backend").resolve()
    expected = (ROOT / "build" / "desktop-runtime" / "backend").resolve()
    if output != expected:
        raise SystemExit(f"Refusing to clean backend output outside {expected}")
    for name in ("gnosys-agent.exe", "gnosys-server.exe"):
        stale = output / name
        if stale.is_file():
            stale.unlink()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--backend-only", action="store_true", help="rebuild the two frozen services without packaging Electron")
    parser.add_argument("--package-only", action="store_true", help="reuse already built backend resources")
    parser.add_argument("--portable", action="store_true", help="produce a Windows zip instead of the NSIS installer")
    args = parser.parse_args()
    if sys.platform != "win32":
        raise SystemExit("The first desktop package target is Windows x64; build this runtime on Windows.")

    if not args.backend_only and not args.package_only:
        run("npm", "--prefix", "frontend", "run", "build")
    if not args.package_only:
        clear_backend_output()
        build_backend("gnosys-agent", "agent_service.py")
        build_backend("gnosys-server", "server.py")
    if args.backend_only:
        return

    runtime_frontend = RUNTIME / "app-runtime" / "frontend"
    runtime_docs = RUNTIME / "app-runtime" / "docs"
    runtime_frontend.mkdir(parents=True, exist_ok=True)
    runtime_docs.mkdir(parents=True, exist_ok=True)
    shutil.copytree(ROOT / "frontend" / "templates", runtime_frontend / "templates", dirs_exist_ok=True)
    shutil.copy2(ROOT / "docs" / "reading_semantics.md", runtime_docs / "reading_semantics.md")
    shutil.copytree(ROOT / "frontend" / "dist", RUNTIME / "app-ui" / "dist", dirs_exist_ok=True)
    remove_old_singlefile_outputs()
    if args.portable:
        run(sys.executable, str(ROOT / "tools" / "desktop" / "package_desktop_portable.py"))
    else:
        run("npm", "run", "package:win", cwd=DESKTOP)


if __name__ == "__main__":
    main()
