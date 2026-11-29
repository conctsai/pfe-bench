import {referenceCamera} from '../shared/bench-reference.js';
import {GRAPH,SOURCE} from './geometry.js';
import {SOURCE_RESISTANCE_OHM, RESISTANCES_OHM} from './physics.js';

export function createPolicy(state, renderer, view, read) {
 const camera = referenceCamera(renderer, view);
 const summary = {chapters: [], readings: []};
 state.referenceSummary = summary;
 function note(name,caption,after=true,duration=3.4) {
  summary.chapters.push({name,caption,step:state.action_index + Number(after),duration});
 }
 const front = () => ({action:'front'});
 function measure(wave, amplitude, resistance) {
  const end = wave.trigger === 'rising' ? amplitude : 0;
  const start = wave.samples[0].voltageV;
  const level = end + (start - end) / Math.E;
  const index = wave.samples.findIndex(sample => sample.voltageV !== null &&
   (wave.trigger === 'rising' ? sample.voltageV >= level : sample.voltageV <= level));
  if (index < 1) throw Error('Reference trace has no visible time-constant crossing');
  const a = wave.samples[index-1], b = wave.samples[index];
  const time = a.tSeconds + (b.tSeconds - a.tSeconds) * (level - a.voltageV) / (b.voltageV - a.voltageV);
  const division = wave.timebaseMsPerDiv / 1000;
  const nativeTime = Math.round(time / division * 100) / 100 * division;
  return {start, end, level, ms:nativeTime*1000, C:nativeTime*1e6/resistance};
 }
 function* actions() {
  note('overview','Measuring capacitance from the charging and discharging waveforms across the capacitor',false);
  note('source','Reading Series Resistors and Signal Source Internal Resistance');
  yield camera.lookAt(SOURCE,0,72,4.3);
  yield front();
  const panel = read().panel;
  if (panel.driveHigh) {
   yield camera.hit('step','press');
  }
  if (state.knobs.resistance.index !== 1) yield camera.hit('resistance','turn',(1-state.knobs.resistance.positionDetents)/4);
  if (state.knobs.timebase.index !== 5) yield camera.hit('timebase','turn',(5-state.knobs.timebase.positionDetents)/12);
  if (state.knobs.volts.index !== 3) yield camera.hit('volts','turn',(3-state.knobs.volts.positionDetents)/12);
  yield {action:'wait',seconds:.35};
  const resistance = RESISTANCES_OHM[state.knobs.resistance.index] + SOURCE_RESISTANCE_OHM;
  yield camera.hit('step','press');
  yield camera.lookAt(GRAPH,0,0,2.9);
  note('rise','Observing the charging curve, where the horizontal axis represents the time after triggering.');
  yield {action:'wait',seconds:.14};
  const rise = measure(read().chart,panel.sourceAmplitudeV,resistance);
  summary.readings.push(rise);
  yield front();
  yield camera.hit('step','press');
  yield camera.lookAt([GRAPH[0]+314,GRAPH[1],GRAPH[2]],0,0,2.9);
  note('fall','Observe the discharge curve and compare the time constants measured twice.');
  yield {action:'wait',seconds:.12};
  const fall = measure(read().chart,panel.sourceAmplitudeV,resistance);
  summary.readings.push(fall);
  const C = (rise.C+fall.C)/2;
  note('result','Time constant ≈ '+((rise.ms+fall.ms)/2).toFixed(2)+' ms, capacitance = '+C.toFixed(3)+' µF',true,5.5);
  yield {action:'answer',C};
 }
 const iterator = actions();
 return {next:()=>iterator.next().value??null};
}
