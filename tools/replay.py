"""Replay one published reference through the image-only evaluation API."""
import argparse
import base64
import json
import struct
from pathlib import Path
from urllib.request import ProxyHandler, Request, build_opener

ROOT = Path(__file__).resolve().parents[1]
HTTP = build_opener(ProxyHandler({}))


def request(url, token, *, method="GET", data=None):
    headers = {"Authorization": "Bearer " + token, "Content-Type": "application/json"}
    body = None if data is None else json.dumps(data, allow_nan=False).encode()
    with HTTP.open(Request(url, data=body, headers=headers, method=method), timeout=120) as reply:
        return json.load(reply)


def check_frame(frame, step):
    png = base64.b64decode(frame["image"], validate=True)
    if (frame["mimeType"] != "image/png" or png[:8] != b"\x89PNG\r\n\x1a\n"
            or struct.unpack(">II", png[16:24]) != (1280, 720) or frame["step"] != step):
        raise ValueError(f"Invalid observation at step {step}")


def replay(task, url, token_file, wrong=False):
    catalog = json.loads((ROOT / "tasks/catalog.json").read_text())
    directory = ROOT / "tasks" / task
    config = json.loads((directory / "config.json").read_text())
    actions = json.loads((directory / "reference-actions.json").read_text())
    if len(actions) != catalog[task]["reference_actions"] or actions[-1]["action"] != "answer":
        raise ValueError(f"Invalid reference for {task}")
    if wrong:
        actions[-1] = json.loads((directory / "wrong-answer.json").read_text())
    admin = url.rstrip("/") + "/admin/sessions"
    operator = token_file.read_text().strip()
    session = request(admin, operator, method="POST", data=config)
    endpoint = session["agent_url"] + "/v1"
    capability = session["agent_token"]
    try:
        frame = request(endpoint + "/observe", capability)
        check_frame(frame, 0)
        for step, action in enumerate(actions, 1):
            if frame["status"] != "active":
                raise ValueError(f"Session ended early at step {step - 1}")
            frame = request(endpoint + "/act", capability, method="POST",
                            data={"expected_step": step - 1, "action": action})
            check_frame(frame, step)
        expected = 0 if wrong else 1
        if frame["status"] != "ended" or frame.get("score") != expected:
            raise ValueError(f"{task}: expected score {expected}, received {frame.get('score')}")
        return {"task": task, "actions": len(actions), "score": frame["score"]}
    finally:
        request(admin + "/" + session["session_id"], operator, method="DELETE")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("task", choices=json.loads((ROOT / "tasks/catalog.json").read_text()))
    parser.add_argument("--operator-url", default="http://127.0.0.1:18780")
    parser.add_argument("--token-file", type=Path, default=ROOT / "private-runs/operator-token")
    parser.add_argument("--wrong-answer", action="store_true", help="replace only the final submission")
    args = parser.parse_args()
    print(json.dumps(replay(args.task, args.operator_url, args.token_file, args.wrong_answer)))
