import canonical from './action_space.schema.json' with {type: 'json'};
import {clone} from './core.js';
export const actionSchema = (action, properties = {}, required = []) => ({type: 'object', properties: {action: {const: action}, ...properties}, required: ['action', ...required], additionalProperties: false});
// The JSON file is the only source of the nine shared branches, including prose.
export function composeSchema(answerBranch) {
  if (answerBranch?.properties?.action?.const !== 'answer') throw new TypeError('One task-defined answer branch is required');
  return {...clone(canonical), oneOf: [...clone(canonical.oneOf), clone(answerBranch)]};
}
export function validAction(a) {
  const b = canonical.oneOf.find(b => b.properties.action.const === a?.action);
  if (!b || b.required.some(k => !(k in a)) || Object.keys(a).some(k => !(k in b.properties))) return false;
  return Object.entries(a).every(([k, v]) => {
    const p = b.properties[k];
    return p.const !== undefined ? v === p.const : p.enum ? p.enum.includes(v) : Number.isFinite(v) &&
      (p.minimum === undefined || v >= p.minimum) && (p.exclusiveMinimum === undefined || v > p.exclusiveMinimum) &&
      (p.maximum === undefined || v <= p.maximum);
  });
}
