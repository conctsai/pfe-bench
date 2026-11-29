import {referenceTools} from '../shared/bench-metrology.js';
import {G} from './geometry.js';
import {fitPeakCentres} from './peak-fit.js';
import {screenView, controlsView, ringView, constantsView} from './render.js';

// Uses only screen pixels, numerical cursor readouts, and engraved constants.
// No access to the specimen, zero error, physical arm angle or raw trace memory.
export function createPolicy(state, renderer, view, readDisplay) {
 const {camera, summary, note, turnTo, front, wait} = referenceTools(state, renderer, view);
 const read = () => readDisplay();
 const set = (id, value) => turnTo(id, value,
  () => id === 'cursor' ? (read().cursor?.index ?? 0) : id === 'dwell' ? read().dwellIndex : read()[id],
  id === 'cursor' ? G.cursorPitch : id === 'zero' ? G.zeroPitch : id === 'dwell' ? G.dwellPitch : G.rangePitch);
 function* photo(name, caption, pose = screenView(state)) {
  yield front(); note(name, caption);
  yield camera.lookAt(pose.target, pose.horizontal, pose.vertical, pose.zoom);
 }
 function* finishScan() {
  for (let i = 0; read().running; i++) {
   if (i === 16) throw Error('Scan did not finish within its physical acquisition time');
   yield wait(120);
  }
 }
 function peaksOnScreen() {
  const g = read().graph;
  if (!g) throw Error('No observed diffraction pattern');
  summary.readings.push({kind: 'plotted-integer-graph', ...g});
  const pixels = g.heights.filter(v => v !== null).sort((a,b)=>a-b);
  const baseline = pixels[Math.floor(pixels.length/2)];
  const threshold = baseline + Math.max(4,Math.ceil((Math.max(...pixels)-baseline)*.025));
  const angles = []; let group = [];
  const finish = () => {
   if (group.length >= 2) {
    const weight = group.reduce((s, i) => s + g.heights[i]-baseline, 0);
    const pixel = group.reduce((s, i) => s + i * (g.heights[i]-baseline), 0) / weight;
    angles.push(g.start + pixel / (G.graphWidth - 1) * (g.end - g.start));
   }
   group = [];
  };
  for (let i = 0; i < g.heights.length; i++) {
   if ((g.heights[i] ?? 0) > threshold) group.push(i); else finish();
  }
  finish(); return angles;
 }
 function* centerPeak(approximateAngle) {
  const g = read().graph, index = Math.round((approximateAngle - g.start) / .04);
  const offsets = [-10,-9,-8,...Array.from({length:11},(_,i)=>i-5),8,9,10], points = [];
  for (const offset of offsets) {
   const i=index+offset; yield* set('cursor',i);
   const c=read().cursor;
   if (!c || c.index!==i) throw Error('Cursor did not reach the observed channel');
   points.push({...c, role:Math.abs(offset)>=8?'background':'signal'});
  }
  const background=points.filter(p=>p.role==='background');
  const meanX=background.reduce((s,p)=>s+p.angle,0)/background.length;
  const meanY=background.reduce((s,p)=>s+p.cps,0)/background.length;
  const slope=background.reduce((s,p)=>s+(p.angle-meanX)*(p.cps-meanY),0)/background.reduce((s,p)=>s+(p.angle-meanX)**2,0);
  let weighted=0, weight=0;
  for(const p of points.filter(p=>p.role==='signal')) {
   const signal=Math.max(0,p.cps-meanY-slope*(p.angle-meanX));
   weighted+=p.angle*signal; weight+=signal;
  }
  if (!(weight>0)) throw Error('No measured peak above local background');
  const center=weighted/weight;
  yield* set('cursor',Math.round((center-g.start)/.04));
  const result={sample:g.sample,center,points,background:{meanAngle:meanX,meanCps:meanY,slopeCpsPerDegree:slope}};
  summary.readings.push(result); return result;
 }
 function* actions() {
  note('Instrument Overview', 'Using a silicon standard sample to calibrate the angle zero position, and then measuring the cubic lattice constant from multiple powder diffraction peaks.', false);
  yield* photo('Angle measuring mechanism', 'A fixed copper target light source, a dual capillary sample changer, and a counting detector that rotates around the sample; the protective cover is for teaching purposes only.', ringView(state));
  yield* photo('reference constant', 'Reading the wavelength on the nameplate, the peak position of the silicon standard sample, and the index sequence of the face-centered cubic crystal.', constantsView(state));
  yield front();
  if (!read().power) yield camera.hit('power', 'press');
  if (read().sample !== 'Si') yield camera.hit('sample', 'press');
  yield* set('zero', 0); yield* set('dwell', 1);
  yield* set('start', 27); yield* set('end', 58); yield wait(2);
  yield camera.hit('run', 'press'); yield* finishScan();
  yield* photo('silicon standard sample', 'Scanning at angles of 27° to 58°, the curves are derived from actual counts at intervals of 0.04° and at a rate of 0.25 s per point.');
  yield front();
  const silicon = peaksOnScreen();
  if (silicon.length !== 3) throw Error('Expected three visible silicon peaks');
  // One external Si line suffices for the common zero. Other standard peaks
  // remain visible and available; no private transport-centroid correction.
  const known = [28.442], errors = [];
  for (let i = 0; i < known.length; i++) {
   const p = yield* centerPeak(silicon[i]); errors.push(p.center - known[i]);
  }
  const error = errors.reduce((a, b) => a + b, 0) / errors.length;
  const trim = Math.round((read().zero - error) * 100) / 100;
  if (trim < G.zeroMin || trim > G.zeroMax) throw Error('Measured zero correction exceeds travel');
  yield* set('zero', trim);
  summary.readings.push({calibrationPeaks: known, observedOffsets: errors, zeroTrim: trim});
  yield* photo('Zero calibration', `Set the Si 111 external-standard correction to ${trim.toFixed(2)}°. Estimate the local background from six adjacent channels. The stored trace retains its acquisition zero.`, controlsView(state));
  yield front(); yield camera.hit('sample', 'press');
  yield* set('start', 34); yield* set('end', 92);
  yield camera.hit('run', 'press'); yield* finishScan();
  yield* photo('unknown sample', 'Switch to the unknown face-centered cubic powder, scan at 34°—92°. Verify the order of the five peaks according to the sin²θ ratio.');
  yield front(); const observed = peaksOnScreen();
  if (observed.length !== 5) throw Error('Expected five resolved FCC reflections');
  const N = [3, 4, 8, 11, 12], names = ['111', '200', '220', '311', '222'], centres = [];
  for (let i = 0; i < observed.length; i++) {
   const p = yield* centerPeak(observed[i]); centres.push(p.center);
   yield* photo(names[i] + ' diffraction peak', `Read the integer counts with the cursor. Subtract the background estimated from six sideband channels from the eleven channels around the peak. The resulting centroid is about ${p.center.toFixed(3)}°.`);
   yield front();
  }
  // Keep the public acquisition/cursor cadence. Only measured arithmetic changes:
  // retain the measured sub-trim residual, then fit a and dimensionless d/R together.
  // Five peaks are optional redundancy, NOT a requirement of the instrument/grader.
  const residualZero = error + trim;
  const correctedCentres = centres.map(x => x - residualZero);
  const fit = fitPeakCentres(correctedCentres, N);
  if (Math.max(...fit.individualLatticeNm) - Math.min(...fit.individualLatticeNm) > .0012)
   throw Error('Measured cubic reflections are inconsistent with ray-circle geometry');
  const lattice = fit.lattice;
  summary.readings.push({indices: names, measuredCentresDeg: centres, measuredResidualZeroDeg: residualZero,
   correctedCentresDeg: correctedCentres, fittedOffsetRatio: fit.ratio,
   individualLatticeNm: fit.individualLatticeNm, residualsDeg: fit.residualsDeg, fittedLatticeNm: lattice});
  // Existing overview action doubles as a completed-geometry chapter, no new macro.
  note('Overview after the measurement', 'Scan completed: The actual detector is at the final angle, and the capillary is still on the beam line; the right-side screen retains the FCC curve. The final angle in LIVE is not the center of the cursor peak.');
  yield front();
  const finalView = screenView(state);
  yield camera.lookAt(finalView.target, finalView.horizontal, finalView.vertical, finalView.zoom);
  note('Lattice calculation', `The screen retains the FCC counts. Fit lattice spacing and beam geometry jointly to the silicon-corrected peak positions. Submit a = ${lattice.toFixed(5)} nm. Counting noise and angular quantization limit the last digit.`, true, 5.5);
  yield {action: 'answer', lattice: Number(lattice.toFixed(6))};
 }
 const iterator = actions(); return {next: () => iterator.next().value ?? null};
}
