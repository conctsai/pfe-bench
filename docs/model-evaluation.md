# Model evaluation

Follow the [Quick start](../README.md#quick-start) to start the service and launch a model. The launcher selects the native client from the endpoint in `--spec`.

| Client | API endpoint | Model configuration |
| --- | --- | --- |
| Codex CLI | OpenAI Responses or a compatible `/v1/responses` endpoint | [Responses example](../examples/responses.json) |
| Claude Code | Anthropic Messages or a compatible `/v1/messages` endpoint | [Messages example](../examples/messages.json) |

## Choose a client and endpoint

Copy the example for your client to `runs/model.json`. Set `body.model` to a vision-capable model ID available to you. For a compatible provider, change `url` to its complete API endpoint. Supply the key for that endpoint in `ULAB_GATEWAY_TOKEN`.

For example, to evaluate Claude Code with the Anthropic API, install the native `claude` CLI, activate the Python environment, and run the following from the repository root. Set `ANTHROPIC_API_KEY` in your environment first.

```bash
mkdir -p runs
cp examples/messages.json runs/model.json
export ULAB_GATEWAY_TOKEN="$ANTHROPIC_API_KEY"
```

Edit the model ID in `runs/model.json`, then use the same single-task or full-benchmark commands as in the Quick start. On macOS, if your client is outside `/opt/homebrew/bin` and `/usr/local/bin`, set `ULAB_RUNTIME_BIN` to the directory containing its executable. For example, use `export ULAB_RUNTIME_BIN="$(dirname "$(command -v claude)")"` for a user-local Claude installation.

## Linux and headless hosts

The agent runs under a dedicated OS user in a separate namespace. Build the runtime for the client you want to evaluate and keep the sandbox environment variables set in the terminal that launches trials. [Linux runtime setup](../tools/linux/README.md)

On a fresh Linux host, install Chromium and its system dependencies with `python -m playwright install --with-deps chromium`. If the host needs software WebGL, start the benchmark service with

```bash
ULAB_CHROME_ARGS='["--use-angle=swiftshader","--enable-unsafe-swiftshader"]' python server/service.py
```

The service listens on loopback. The operator API, agent API, and renderer use ports 18780, 18781, and 18782, respectively.

## Score a full benchmark run

Run the following in the terminal where you set `suite` in the Quick start, or set `suite` to a previous suite directory. The script checks for a graded outcome for each catalog entry, then prints the number passed, the number evaluated, and the pass rate overall and for each discipline.

```bash
python - "$suite" <<'PY'
import json
import sys
from collections import defaultdict
from pathlib import Path

suite = Path(sys.argv[1])
catalog = json.loads(Path("tasks/catalog.json").read_text())
groups = defaultdict(list)
ungraded = []
for task, entry in catalog.items():
    summary = suite / task / "summary.json"
    score = json.loads(summary.read_text()).get("score") if summary.is_file() else None
    if score not in (0, 1):
        ungraded.append(task)
        continue
    groups[entry["discipline"]].append(score)

if ungraded:
    sys.exit("Missing or ungraded trials: " + ", ".join(ungraded))
groups["Overall"] = [score for group in groups.values() for score in group]
for name, scores in groups.items():
    print(f"{name}: {sum(scores)}/{len(scores)} ({sum(scores) / len(scores):.1%})")
PY
```

A completed trial’s `summary.json` includes its model, harness version, tool count, score, and termination reason. For an ungraded trial, inspect `terminationReason` and `stderr.txt` in that task’s output directory.
