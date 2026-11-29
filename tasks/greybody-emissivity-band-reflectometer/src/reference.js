import {referenceTools} from '../shared/bench-metrology.js';
import {G, layoutFor} from './geometry.js';
import {emissivityFromReadings} from './physics.js';

export function createPolicy(state, renderer, view, readDisplay) {
 const {camera, summary, note, turnTo, front, wait} = referenceTools(state, renderer, view);
 const L = layoutFor(state); // Variant selects cameras only; no specimen data is read.
 const read = () => {
  const r = readDisplay();
  if (r.overload || !Number.isFinite(r.signalMV)) throw Error('Radiometer is out of range');
  return r;
 };
 const temperature = value => turnTo('temperature', value, () => read().setpointC, G.temperaturePitch);
 const distance = value => turnTo('distance', value, () => read().distanceMM, G.distancePitch);
 function* photo(name, caption, pose = L.meterView) {
  yield front();
  note(name, caption);
  yield camera.lookAt(pose.target, pose.horizontal, pose.vertical, pose.zoom);
 }
 const record = name => {
  const r = read();
  summary.readings.push({name, ...r});
  return r;
 };
 function compare(black, sample, dark) {
  if (black.distanceMM !== sample.distanceMM || !black.stable || !sample.stable
   || Math.abs(black.blackC - sample.sampleC) > .2)
   throw Error('Reference requires equal geometry and thermal equilibrium');
  return emissivityFromReadings({blackMV:black.signalMV, sampleMV:sample.signalMV,
   darkMV:dark.signalMV, blackC:black.blackC, sampleC:sample.sampleC,
   ambientC:dark.ambientC, referenceEmissivity:G.referenceEmissivity});
 }
 function* actions() {
  note('Instrument Overview', 'Comparing effective emissivity using a co-temperature dual radiation source, common detector, and ambient shutter.', false);
  yield* photo('Standard and Sample', 'Identifying the black body cavity, gray body disk, and radiation ports of the same diameter; the standard emissivity is set to 0.995.', L.sourceView);
  yield front();
  if (read().shutterOpen) yield camera.hit('shutter', 'press');
  if (read().source !== 'BB') yield camera.hit('source', 'press');
  yield* temperature(160);
  yield* distance(200);
  if (!read().heater) yield camera.hit('power', 'press');
  for (let i = 0; !read().stable; i++) {
   if (i >= 6) throw Error('Thermal equilibrium was not reached');
   yield wait(120);
  }
  yield* photo('equilibrium at the same temperature', 'Set the heater to 160.0 °C and read both contact thermometers after they stabilize.', L.heaterView);
  yield wait(14);
  const dark = record('Environmental Shutter Background');
  yield* photo('dark background', 'Close the ambient-temperature shutter and record U₀ = ' + dark.signalMV.toFixed(2) + ' mV.');
  yield front();
  yield camera.hit('shutter', 'press');
  yield wait(14);
  const black = record('Blackbody, 200 mm');
  yield* photo('Blackbody Reading', 'Open the shutter at the blackbody position. At d = 200 mm, Uᵦ = ' + black.signalMV.toFixed(2) + ' mV.');
  yield front();
  yield camera.hit('source', 'press');
  yield wait(14);
  const sample = record('sample, 200 mm');
  const first = compare(black, sample, dark);
  yield* photo('sample reading', 'Switch only the radiation source, holding temperature and distance fixed. Uₛ = ' + sample.signalMV.toFixed(2) + ' mV.');
  yield front();
  yield* distance(260);
  yield wait(14);
  const sampleFar = record('sample, 260 mm');
  yield* photo('Geometry check', 'Moving the detector to 260 mm: the signal should decrease. The new distance requires re-measurement of the blackbody.', L.geometryView);
  yield front();
  yield camera.hit('source', 'press');
  yield wait(14);
  const blackFar = record('Blackbody, 260 mm');
  const second = compare(blackFar, sampleFar, dark);
  yield* photo('Re-measurement of a blackbody', 'A blackbody was measured at 260 mm. Both sets of measurements maintained the same geometry. After removing the background, the ratios were calculated.');
  const emissivity = (first + second) / 2;
  note('emissivity result', 'Use ε = 0.995 × (Uₛ−U₀)/(Uᵦ−U₀) and apply the small fourth-power temperature correction. The two estimates are '
   + first.toFixed(3) + ', ' + second.toFixed(3) + ', with mean ' + emissivity.toFixed(3) + '.', true, 6);
  yield {action:'answer', emissivity};
 }
 const iterator = actions();
 return {next:() => iterator.next().value ?? null};
}
