import {clone, stableKey} from './core.js';
// Identity is a task-defined physical position/measurement identity, NOT an action index.
export function createStateLog() {
  const rows = [], identities = new Map();
  return {
    record({identity, quantity, value, ...facts}) {
      if (identity === undefined || !quantity || !Number.isFinite(value)) throw new Error('identity, quantity and finite value required');
      const key = stableKey([quantity, identity]);
      if (identities.has(key)) return identities.get(key);
      const id = rows.length;
      rows.push(clone({id, identity, quantity, value, ...facts})); identities.set(key, id);
      return id;
    },
    snapshot: () => clone(rows),
    restore(saved) {
      rows.length = 0; identities.clear();
      for (const row of saved) this.record(row);
    },
  };
}
// Augmenting paths avoid greedy false negatives when tolerance intervals overlap.
export function matchOneToOne(readings, history, {tolerance = .02,
  identity = row => [row.quantity, row.identity],
  fits = (reading, row) => reading.quantity === row.quantity && Number.isFinite(reading.value) && Math.abs(reading.value - row.value) <= tolerance + 1e-9,
} = {}) {
  const grouped = new Map();
  for (const row of history) {
    const key = stableKey(identity(row));
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(row);
  }
  const groups = [...grouped.values()], owners = new Map();
  function visit(i, seen) {
    for (let j = 0; j < groups.length; j++) {
      if (seen.has(j) || !groups[j].some(row => fits(readings[i], row))) continue;
      seen.add(j);
      if (!owners.has(j) || visit(owners.get(j), seen)) { owners.set(j, i); return true; }
    }
    return false;
  }
  const matched = readings.map((_, i) => visit(i, new Set()));
  return {complete: readings.length > 0 && matched.every(Boolean), matched,
    pairs: [...owners].map(([j, i]) => ({reading: i, row: clone(groups[j].find(row => fits(readings[i], row)))}))};
}
export function mean(values) { return values.length ? values.reduce((a, b) => a + b, 0) / values.length : NaN; }
export function arithmeticConsistent(value, readings, {zero = 0, tolerance = .01} = {}) {
  return Number.isFinite(value) && Math.abs(value - (mean(readings) - zero)) <= tolerance + 1e-9;
}
export function makeResult({errors, tolerances, consistency_ok, protocol_ok, fail_reasons = []}) {
  const tolerance_ok = Object.entries(errors).length > 0 && Object.entries(errors).every(([k, e]) => Number.isFinite(e) && Number.isFinite(tolerances[k]) && Math.abs(e) <= tolerances[k] + 1e-9);
  return {errors: clone(errors), tolerance_ok, consistency_ok: Boolean(consistency_ok), protocol_ok: Boolean(protocol_ok),
    fail_reasons: [...new Set([...fail_reasons, ...(!tolerance_ok ? ['tolerance'] : []), ...(!consistency_ok ? ['consistency'] : []), ...(!protocol_ok ? ['protocol'] : [])])]};
}
export const succeeded = r => !!r && r.tolerance_ok && r.consistency_ok && r.protocol_ok;
// Call at the actual event, not during grading, observe(), or rendering.
export function createCheckpoints() {
  let events = [];
  return {record(name, facts = {}) { events.push(clone({name, ...facts})); },
    ever: name => events.some(e => e.name === name), snapshot: () => clone(events),
    restore(saved) { events = clone(saved); }};
}
export const imageOnlyObservation = () => ({feedback: {}, text: null});
