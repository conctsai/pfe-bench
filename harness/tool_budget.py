"""Persistent MCP-call admission budget. No experiment data is accessible here."""
import contextlib
import fcntl
import json
import os
import time
from pathlib import Path


class BudgetExhausted(ValueError):
    pass


def initialize(path, limit, used=0):
    if isinstance(limit, bool) or not isinstance(limit, int) or limit <= 0:
        raise ValueError('Tool budget must be a positive integer')
    if isinstance(used, bool) or not isinstance(used, int) or not 0 <= used <= limit:
        raise ValueError('Invalid prior tool count')
    data = {'version': 1, 'limit': limit, 'used': used, 'initialUsed': used,
            'inFlight': 0, 'completedThisRun': 0, 'blocked': 0,
            'exhausted': used == limit, 'updatedAt': time.time(),
            'scope': 'observe, act, calculate; invalid arguments count; transport retries do not'}
    path = Path(path)
    with path.open('x') as f:
        json.dump(data, f)
    return data


def read(path):
    return json.loads(Path(path).read_text())


def update(path, change):
    path = Path(path)
    # A separate stable lock also protects against concurrent MCP connections.
    with path.with_suffix('.lock').open('a+') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        data = read(path)
        result = change(data)
        data['updatedAt'] = time.time()
        tmp = path.with_name(path.name + '.tmp')
        with tmp.open('w') as f:
            json.dump(data, f)
            f.flush()
            os.fsync(f.fileno())
        tmp.replace(path)
        return result


@contextlib.contextmanager
def claim(path, tool):
    path = Path(path)
    if not path.exists():
        yield
        return

    def reserve(data):
        if data['used'] >= data['limit']:
            data['blocked'] += 1
            return False
        data['used'] += 1
        data['inFlight'] += 1
        data['lastTool'] = tool
        return True

    if not update(path, reserve):
        raise BudgetExhausted('Tool-call budget exhausted; no further tool was executed.')
    try:
        yield
    finally:
        def finish(data):
            data['inFlight'] -= 1
            data['completedThisRun'] += 1
            data['exhausted'] = data['used'] >= data['limit'] and data['inFlight'] == 0
        update(path, finish)


def should_stop(data, environment_phase):
    # An answer accepted on the final permitted call retains its verifier score.
    return environment_phase == 'active' and bool(data.get('exhausted')) and data.get('inFlight', 0) == 0


def count_native_calls(path):
    """Count actual client tool invocations without loading image payloads."""
    counts = {}; seen = set()
    with Path(path).open('rb') as f:
        for line in f:
            head = line[:250]
            if b'item.started' in head and b'mcp_tool_call' in head:
                item = json.loads(line)['item']
                key = item['id']
                if key in seen:
                    continue
                seen.add(key)
                name = item['tool']
                counts[name] = counts.get(name, 0) + 1
            elif b'"type":"assistant"' in head or b'"type": "assistant"' in head:
                event = json.loads(line)
                for block in event.get('message', {}).get('content', []):
                    if block.get('type') != 'tool_use' or block.get('id') in seen:
                        continue
                    seen.add(block['id'])
                    name = block['name'].split('__')[-1]
                    counts[name] = counts.get(name, 0) + 1
    return {'total': sum(counts.values()), 'byTool': counts}
