import {cameraDelta, look} from '../shared/stage.js';
import {createPhaseWorld} from './world.js';
import {FRONT, makePhaseRenderer} from './render.js';
import {createPhasePolicy} from './reference.js';

export async function createPhaseChangeTask({config, canvas, renderSize}) {
  const world = await createPhaseWorld(config);
  const s = world.state;
  const renderer = makePhaseRenderer(canvas, world, renderSize);
  let view = structuredClone(FRONT);
  let queued;

  function act(a) {
    if (s.phase !== 'active') throw Error('Session ended');
    s.action_index++;
    const id = ['pick', 'press', 'turn'].includes(a.action)
      ? renderer.hit(a.x, a.y, a.action)?.id ?? null : null;
    if (['pick', 'press', 'turn'].includes(a.action)) {
      s.clicks.push({step:s.action_index, action:a.action, target:id});
    }
    switch (a.action) {
      case 'look': case 'front': view = look(view, a, renderer, FRONT); break;
      case 'pick': world.pick(id); break;
      case 'move': world.move(cameraDelta(view, a)); break;
      case 'rotate': world.rotate(a); break;
      case 'release': world.release(); break;
      case 'turn': world.turn(id, a.turns); break;
      case 'press': world.press(id); break;
      case 'wait': world.advance(a.seconds); break;
      case 'answer': world.answer(a); break;
    }
  }

  const render = () => renderer.render(view);
  const policy = createPhasePolicy(world, renderer, () => view);
  render();
  return {
    submit(a) { queued = structuredClone(a); },
    advance() { if (queued) { act(queued); queued = null; } },
    render,
    snapshot: () => ({
      ...structuredClone(s), camera:structuredClone(view),
      physics:world.audit(), readings:world.reading(),
    }),
    status: () => ({phase:s.phase}),
    nextReference: () => policy.next(),
    human: {
      hit: (x, y) => renderer.hit(x, y),
      controlPoint: id => renderer.controlPoint(id, view),
      setCamera(v) { view = {...view, ...v}; },
      world,
      // Author diagnostics only; evaluator actions/tools are unchanged.
      readCalibration: scope => renderer.readCalibration(scope),
    },
    destroy() { renderer.destroy(); world.destroy(); },
  };
}
