#!/usr/bin/env python3
"""Create an operator-owned session and export its agent-side MCP workspace."""
import argparse
import json
import os
import shutil
import tempfile
from pathlib import Path
from urllib.request import ProxyHandler, Request, build_opener

ROOT = Path(__file__).resolve().parents[1]


def export_client(out, session):
    for name in ("calculator.py", "tool_budget.py", "ulab_mcp.py"):
        shutil.copy2(ROOT / "harness" / name, out / name)
    (out / "prompt.txt").write_text(session["prompt"])
    public = {key: session[key] for key in ("session_id", "agent_url", "agent_token")}
    connection = out / "connection.json"
    with open(connection, "x", opener=lambda path, flags: os.open(path, flags, 0o600)) as f:
        json.dump(public, f, indent=2)
    launcher = out / "launch_bridge.py"
    launcher.write_text(
        "import json, os, runpy\n"
        "from pathlib import Path\n"
        "workspace = Path(__file__).resolve().parent\n"
        "connection = json.loads((workspace / 'connection.json').read_text())\n"
        "os.environ['ULAB_AGENT_URL'] = connection['agent_url']\n"
        "os.environ['ULAB_AGENT_TOKEN'] = connection['agent_token']\n"
        "runpy.run_path(str(workspace / 'ulab_mcp.py'), run_name='__main__')\n"
    )
    command = out / "mcp.command"
    command.write_text('#!/bin/sh\nTASK_DIR="$(cd -- "$(dirname -- "$0")" && pwd)"\n'
                       'exec python3 "$TASK_DIR/launch_bridge.py"\n')
    command.chmod(0o755)
    server = {"type": "stdio", "command": "python3", "args": [str(launcher)]}
    (out / ".mcp.json").write_text(json.dumps({"mcpServers": {"ulab": server}}, indent=2))
    (out / "codex-mcp.toml").write_text(
        '[mcp_servers.ulab]\ncommand = "python3"\nargs = ' + json.dumps([str(launcher)]) + '\n'
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config", type=Path, default=ROOT / "tasks/vernier-150-v10/config.json")
    parser.add_argument("--url", default="http://127.0.0.1:18780")
    parser.add_argument("--token-file", type=Path, default=ROOT / "private-runs/operator-token")
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    out = (args.out or Path(tempfile.mkdtemp(prefix="pfe-agent-"))).resolve()
    out.mkdir(parents=True, exist_ok=True)
    if (out / "connection.json").exists():
        parser.error("Choose a new workspace for this session")
    headers = {"Authorization": "Bearer " + args.token_file.read_text().strip(),
               "Content-Type": "application/json"}
    admin = args.url.rstrip("/") + "/admin/sessions"
    http = build_opener(ProxyHandler({}))
    request = Request(admin, data=args.config.read_bytes(), headers=headers, method="POST")
    with http.open(request, timeout=600) as response:
        session = json.load(response)
    try:
        export_client(out, session)
    except BaseException:
        with http.open(Request(admin + "/" + session["session_id"], headers=headers, method="DELETE"),
                       timeout=30):
            pass
        raise
    print(json.dumps({"workspace": str(out), "session_id": session["session_id"],
                      "prompt": str(out / "prompt.txt"),
                      "trial_runner": str(ROOT / "server/run_gateway_trial.py"),
                      "claude_config": str(out / ".mcp.json")}, indent=2))


if __name__ == "__main__":
    main()
