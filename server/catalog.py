"""Bind each published configuration to its own verified simulator revision."""
import json
from pathlib import Path, PurePosixPath

from aiohttp import web

ROOT = Path(__file__).resolve().parents[1]
TASKS = ROOT / "tasks"
CATALOG = json.loads((TASKS / "catalog.json").read_text())


def canonical(config):
    # Trial runners may attach service limits without changing the experiment.
    physical = {"task": "caliper", **config}
    physical.pop("execution", None)
    return json.dumps(physical, sort_keys=True)


def load_bindings():
    bindings = {}
    for task in CATALOG:
        config = json.loads((TASKS / task / "config.json").read_text())
        key = canonical(config)
        if key in bindings:
            raise ValueError(f"Ambiguous benchmark configuration for {task}")
        bindings[key] = task
    return bindings


BINDINGS = load_bindings()


def resolve(config):
    try:
        return BINDINGS[canonical(config)]
    except KeyError:
        raise ValueError("Supply a released tasks/<id>/config.json") from None


def contract(config):
    directory = TASKS / resolve(config) / "src"
    return json.loads((directory / "action-schema.json").read_text()), (directory / "prompt.txt").read_text()


async def world_module(request):
    task = request.match_info["task"]
    spec = CATALOG.get(task)
    path = PurePosixPath(request.match_info["path"])
    if spec is None or path.is_absolute() or ".." in path.parts or path.suffix not in {".js", ".mjs", ".json"}:
        raise web.HTTPNotFound()

    source = TASKS / task / "src"
    backend = PurePosixPath("core") if spec["factory"] is None else PurePosixPath("experiments", spec["folder"])
    if path.parent == backend and (source / path.name).is_file():
        file = source / path.name
    elif path == PurePosixPath("reference/policy.js") and spec["factory"] is None:
        file = source / "reference.js"
    elif path.parts[0] in {"core", "experiments"}:
        file = ROOT / path
    else:
        raise web.HTTPNotFound()
    if not file.is_file():
        raise web.HTTPNotFound()
    mime = "application/json" if path.suffix == ".json" else "text/javascript"
    return web.FileResponse(file, headers={"Content-Type": mime})
