"""Compatibility wrapper for `python3 -m http.server`.

The multiplayer game needs the local Node API routes for accounts, game state,
join codes, and ZIP import. Python's stdlib static server cannot provide those
routes, so this wrapper starts `server.js` on the requested port.
"""

from __future__ import annotations

import os
from pathlib import Path
import sys


ROOT = Path(__file__).resolve().parents[1]
NODE_SERVER = ROOT / "server.js"


def requested_port(args: list[str]) -> str:
    skip_next = False
    for arg in args:
        if skip_next:
            skip_next = False
            continue
        if arg in {"--bind", "-b", "--directory", "-d", "--protocol", "-p"}:
            skip_next = True
            continue
        if arg.startswith("-"):
            continue
        return arg
    return os.environ.get("PORT", "8000")


def main() -> int:
    port = requested_port(sys.argv[1:])
    if not port.isdigit():
        print(f"Invalid port: {port}", file=sys.stderr)
        return 2

    env = os.environ.copy()
    env["PORT"] = port
    os.chdir(ROOT)

    print("This project uses a Node multiplayer backend for login and join codes.", flush=True)
    print(f"Starting http://localhost:{port} from {ROOT}", flush=True)
    try:
        os.execvpe("node", ["node", str(NODE_SERVER)], env)
    except FileNotFoundError:
        print("Node.js is required. Install Node, then rerun this command.", file=sys.stderr)
        return 127


if __name__ == "__main__":
    raise SystemExit(main())
