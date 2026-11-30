"""Run the standalone Agent model execution service on port 8124."""

import os

import uvicorn
from agent.service import app


if __name__ == "__main__":
    uvicorn.run(app, host=os.environ.get("GNOSYS_AGENT_HOST", "127.0.0.1"),
                port=int(os.environ.get("GNOSYS_AGENT_PORT", "8124")))
