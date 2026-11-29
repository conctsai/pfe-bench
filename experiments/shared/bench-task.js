import {cameraDelta, look} from './stage.js';

export function createBenchTask({config, canvas, renderSize}, {createWorld, makeRenderer, createPolicy, front}) {
 const world = createWorld(config);
 const state = world.state;
 const renderer = makeRenderer(canvas, state, renderSize, world.read);
 let view = structuredClone(front);
 let queued = null;

 function render() {
  renderer.render(view);
 }

 function act(action) {
  if (state.phase !== 'active') throw Error('Session ended');
  state.action_index++;
  const {action: name, x, y, turns, seconds} = action;
  let target = null;
  if (['pick', 'turn', 'press'].includes(name)) {
   target = renderer.hit(x, y, name)?.id ?? null;
   state.clicks.push({step: state.action_index, action: name, target});
  }
  if (name === 'look' || name === 'front') view = look(view, action, renderer, front);
  else if (name === 'pick') world.pick?.(target);
  else if (name === 'move') world.move?.(cameraDelta(view, action));
  else if (name === 'rotate') world.rotate?.(action);
  else if (name === 'release') world.release?.();
  else if (name === 'turn') world.turn(target, turns);
  else if (name === 'press') world.press(target);
  else if (name === 'wait') world.advance(seconds);
  else if (name === 'answer') world.answer(action);
 }

 const policy = createPolicy(state, renderer, () => view, world.read);
 render();
 return {
  submit(action) { queued = structuredClone(action); },
  advance() { if (queued) { const action = queued; queued = null; act(action); } },
  render,
  snapshot: () => ({...structuredClone(state), camera: structuredClone(view), physics: renderer.audit()}),
  status: () => ({phase: state.phase}),
  nextReference: () => policy.next(),
  reopenForOperator() {
   const previous = structuredClone(state.result);
   state.result = null;
   state.phase = 'active';
   return {result: previous};
  },
  human: {
   world,
   hit: (x, y) => renderer.hit(x, y),
   controlPoint: id => renderer.controlPoint(id, view),
   setCamera(camera) { view = {...view, ...camera}; },
  },
  destroy() { renderer.destroy(); world.destroy?.(); },
 };
}
