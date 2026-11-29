import {referenceCamera} from '../shared/bench-reference.js';
import {G} from './geometry.js';

export function createCapillaryPolicy(state, renderer, view, read) {
 const camera = referenceCamera(renderer, view);
 const result = {chapters: [], readings: []};
 state.referenceSummary = result;
 const note = (name, caption, after = true, duration = 3.5) => {
  result.chapters.push({name, caption, duration, step: state.action_index + Number(after)});
 };
 const front = () => ({action: 'front'});
 const optical = state.form === 'optical-reticle';
 const scaleX = optical ? G.tube.x[0] - 7 : G.scale.stick.x;
 const round = x => {
  const step = optical ? .1 : .5;
  return Math.round(x / step) * step;
 };
 const showScale = z => camera.lookAt([scaleX, -8.03, z], 0, 0, optical ? 27 : 17);
 function* actions() {
  note('overview', 'Measurement of surface tension of sample liquid using the capillary rise method', false);
  note('density', 'Read the liquid density on the vessel’s nameplate, ' + state.environment.densityKgM3 + ' kg/m³');
  yield camera.lookAt([3, -47, 21.04], 0, 78, 10);
  yield front();
  while (state.rackMM > 0) {
   noteIfFirst();
   yield camera.hit('rack', 'turn', -G.rack.maxTurnsPerAction);
  }
  function noteIfFirst() {
   if (!result.chapters.some(c => c.name === 'immerse')) note('immerse', 'Turn the lifting knob to immerse the lower end of the capillary in the liquid.');
  }
  for (let i = 0; i < 16; i++) yield {action: 'wait', seconds: 20};
  const observed = read();
  const radius = observed.printed.boreRadiiMM[0];
  const bath = round(observed.reservoir.coordinateMM);
  const meniscus = round(observed.tubes[0].meniscus.coordinateMM);
  const height = meniscus - bath;
  const sigma = observed.printed.densityKgM3 * observed.printed.gravityMS2 * radius * height / 2000;
  result.readings.push({radiusMM: radius, bathMM: bath, meniscusMM: meniscus});
  note('bore', 'Read the inner radius of the first capillary, ' + radius.toFixed(3) + ' mm');
  yield camera.lookAt([G.tube.x[0], -14, 184], 0, 0, 13);
  yield front();
  note('bath', 'Reservoir liquid level = ' + bath.toFixed(1) + ' mm');
  yield showScale(state.surfaceMM);
  yield front();
  note('meniscus', 'Capillary liquid level = ' + meniscus.toFixed(1) + ' mm');
  yield showScale(observed.tubes[0].meniscus.coordinateMM + observed.scale.zeroZMM);
  note('result', 'Height difference = ' + height.toFixed(1) + ' mm, giving a surface tension of ' + sigma.toFixed(2) + ' mN/m', true, 5.5);
  yield {action: 'answer', sigma};
 }
 const iterator = actions();
 return {next: () => iterator.next().value ?? null};
}
