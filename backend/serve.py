"""Windows production entry point using waitress.

Run with: ``py -m backend.serve``
"""
from __future__ import annotations

import os

from waitress import serve

from backend.run import app

HOST = os.getenv("BIND_HOST", "0.0.0.0")
PORT = int(os.getenv("BIND_PORT", "3001"))
THREADS = int(os.getenv("WAITRESS_THREADS", "8"))


def main():
    print(f"[waitress] serving parking-system on http://{HOST}:{PORT} (threads={THREADS})")
    serve(app, host=HOST, port=PORT, threads=THREADS)


if __name__ == "__main__":
    main()
