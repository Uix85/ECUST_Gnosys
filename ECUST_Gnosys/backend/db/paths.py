"""Application data paths."""

import os
from pathlib import Path


ROOT_DIR = Path(os.environ.get("GNOSYS_PROJECT_DIR", Path(__file__).resolve().parents[2])).resolve()
DATABASE_DIR = Path(os.environ.get("GNOSYS_DATA_DIR", ROOT_DIR / "database")).resolve()
BOOKS_DIR = os.environ.get("GNOSYS_BOOKS_DIR", str(DATABASE_DIR / "books"))
SETTINGS_DB = Path(os.environ.get("GNOSYS_SETTINGS_DB", DATABASE_DIR / "settings.db")).resolve()
