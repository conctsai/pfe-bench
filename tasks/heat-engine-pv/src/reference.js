import {referenceTools} from '../shared/bench-metrology.js';
import {
  pressureCalibration, invertSensor, bridgeCoordinate,
  opticalCalibration, invertOptical, platinumK,
} from './physics.js';
import {meterView, bathView, cylinderView, headView, opticalView, screwView, gaugeView} from './render.js';

export function createPolicy(state, renderer, view, read) {
  const {camera, note, front, wait} = referenceTools(state, renderer, view);
  let optics, calibration, temperatures, expansion, jawZero, armOHM, loadOHM;
  const volume = () => (48 + invertOptical(read().opticMM, optics)) * expansion ** 2;
  function* photo(name, caption, pose = meterView()) {
    note(name, caption);
    yield camera.lookAt(pose.target, pose.horizontal, pose.vertical, pose.zoom);
  }
  function* selectProbe(id) {
    for (let i = 0; read().probeInput !== id && i < 7; i++) yield camera.hit('probe', 'press');
    if (read().probeInput !== id) throw Error('RTD selector did not reach ' + id);
  }
  function* temperature(id) {
    yield* selectProbe(id);
    if (read().probeCurrentMA < 5) yield camera.hit('probe-current', 'press');
    yield wait(6);
    const high = read();
    yield camera.hit('probe-current', 'press');
    yield wait(6);
    const low = read();
    yield* selectProbe('SHORT');
    const lead = read().probeOHM;
    const rh = high.probeOHM - lead, rl = low.probeOHM - lead;
    const qh = high.probeCurrentMA ** 2 * rh, ql = low.probeCurrentMA ** 2 * rl;
    return (platinumK(rl) * qh - platinumK(rh) * ql) / (qh - ql);
  }
  function* normalizedSignal() {
    const bridge = read();
    if (bridge.channel !== 'BRIDGE') throw Error('Reference meter is not showing bridge voltage');
    yield camera.hit('meter', 'press');
    yield camera.hit('meter', 'press');
    const head = read().meter;
    yield camera.hit('meter', 'press');
    const zero = read().meter;
    yield camera.hit('meter', 'press');
    const arm = read().meter;
    yield camera.hit('meter', 'press');
    const load = read().meter;
    yield camera.hit('meter', 'press');
    armOHM = arm; loadOHM = load;
    return bridgeCoordinate(bridge.meter, head, zero, armOHM, loadOHM);
  }
  function* standards() {
    const signals = [];
    for (const p of [80, 160, 240]) {
      yield camera.hit('reference', 'press');
      yield wait(30);
      signals.push(yield* normalizedSignal());
    }
    yield camera.hit('reference', 'press');
    return pressureCalibration(signals);
  }
  function* pressurePoint() {
    const V = volume(), s = yield* normalizedSignal();
    return {V, P: invertSensor(s, calibration), ...temperatures};
  }
  function* setVolume(target) {
    for (let i = 0; i < 8; i++) {
      const error = target - volume();
      if (Math.abs(error) < .07) return;
      yield front();
      yield* photo('screw', 'Manual screw adjustment with optical feedback.', screwView());
      yield camera.hit('piston', 'turn', Math.max(-20, Math.min(20, error / 5)));
      yield wait(30);
      yield front();
      yield* photo('travel', 'Instantaneous image-strip coordinate after settling.');
    }
    throw Error('Manual optical setting did not converge');
  }
  function* bath(target, lineTarget) {
    yield front();
    if (read().bath !== target) yield camera.hit('bath', 'press');
    while (read().lineBath !== lineTarget) yield camera.hit('line-bath', 'press');
    yield wait(30);
    yield wait(30);
    yield* photo('expansion', 'Manual contact measurement of the jacketed physical length standard.', gaugeView());
    yield camera.hit('jaw', 'turn', -20);
    yield wait(6);
    expansion = (read().jawMM - jawZero) / 40;
    yield front();
    yield* photo('thermometry', 'Raw RTD resistances at two excitation currents and the common lead short.');
    const shell = yield* temperature('SHELL');
    const line = yield* temperature('LINE');
    const body = yield* temperature('BODY');
    temperatures = {shell, line, body};
    calibration = yield* standards();
  }
  function* actions() {
    note('overview', 'Manual gas cylinder, separate jackets and raw instruments.', false);
    yield* photo('head', 'Oil-isolated bridge and height rail.', headView());
    yield camera.hit('head', 'pick');
    yield {action: 'move', right: 0, down: 0, lift: -80, frame: 'world'};
    yield {action: 'release'};
    if (read().headMM !== 125) throw Error('Pressure head did not reach the interface datum');
    yield front();
    yield* photo('fiducials', 'Raw image-strip coordinates at native volume-scale fiducials.');
    const fiducials = [];
    for (let i = 0; i < 3; i++) {
      yield camera.hit('optical', 'press');
      fiducials.push(read().opticMM);
    }
    optics = opticalCalibration(...fiducials, 99 - 48);
    yield camera.hit('optical', 'press');
    yield front();
    yield* photo('gauge-zero', 'Manual removal of the standard and empty-jaw contact reading.', gaugeView());
    yield camera.hit('rod', 'press');
    for (let i = 0; i < 3; i++) yield camera.hit('jaw', 'turn', -20);
    yield wait(6);
    jawZero = read().jawMM;
    for (let i = 0; i < 3; i++) yield camera.hit('jaw', 'turn', 20);
    yield wait(6);
    yield camera.hit('rod', 'press');
    if (!read().rodInserted) throw Error('Length standard did not enter the open jaws');
    const points = [];
    yield* bath('cold', 'ambient');
    for (const v of [55, 95]) {
      yield* setVolume(v);
      yield wait(30);
      points.push(yield* pressurePoint());
    }
    const coldK = temperatures.shell;
    yield* bath('hot', 'cold');
    for (const v of [90, 55]) {
      yield* setVolume(v);
      yield wait(30);
      points.push(yield* pressurePoint());
    }
    const hotK = temperatures.shell;
    // Linear inventory relation: 1000/P = a V/Tgas + b/Tline.
    let xx = 0, zz = 0, xz = 0, xy = 0, zy = 0;
    for (const p of points) {
      const x = p.V / p.shell, z = 1 / p.line, y = 1000 / p.P;
      xx += x * x; zz += z * z; xz += x * z; xy += x * y; zy += z * y;
    }
    const determinant = xx * zz - xz * xz;
    const a = (xy * zz - zy * xz) / determinant;
    const b = (zy * xx - xy * xz) / determinant;
    const nR = 1 / a, dead = b / a;
    const W = nR * (hotK - coldK) * Math.log((90 + dead) / (55 + dead));
    note('result', 'Reference-cycle work inferred from raw calibrated inventory observations.', true, 5.5);
    yield {action: 'answer', W};
  }
  const iterator = actions();
  return {next: () => iterator.next().value ?? null};
}
