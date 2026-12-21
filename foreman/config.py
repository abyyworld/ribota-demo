"""Settings, read from the environment and the git-ignored .env file."""

import os
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")

DATA_DIR = Path(os.environ.get("FOREMAN_DATA", ROOT / "data"))
TURING_DIR = DATA_DIR / "turing"

LLM_BASE_URL = os.environ.get("LLM_BASE_URL", "").rstrip("/")
LLM_API_KEY = os.environ.get("LLM_API_KEY", "")
LLM_MODEL = os.environ.get("LLM_MODEL", "llm")

# "modal" runs the big batches on Modal; "local" runs them on this machine.
SIM_BACKEND = os.environ.get("SIM_BACKEND", "modal")
FULL_RUNS = int(os.environ.get("FULL_RUNS", "1000"))
