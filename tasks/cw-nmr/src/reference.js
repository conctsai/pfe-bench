import {compactReference} from './reference-compact.js';
import {FRONT as REFERENCE_FRONT} from './geometry.js';
import {nearest, referenceTools} from '../shared/bench-metrology.js';
import {G} from './geometry.js';
import {magnetView, meterView, radioView, carriageView} from './render.js';

export function refinedExtremum(rows, index, polarity) {
 const y = rows[index].signal * polarity, left = rows[index - 1], right = rows[index + 1];
 if (!left || !right) throw Error('Resonance extremum is not bracketed');
 const a = left.signal * polarity, b = right.signal * polarity, denominator = a - 2 * y + b;
 return denominator < 0 ? rows[index].f + (right.f - left.f) / 4 * (a - b) / denominator : rows[index].f;
}

export function createPolicy(state, renderer, view, readDisplay) {
 if(readDisplay().hardened) return createHistoryPolicy(state,renderer,view,readDisplay);
 const {camera, summary, note, front, turnTo, wait} = referenceTools(state, renderer, view);
 const read = () => readDisplay(); // exactly the printed 0.1 mT / kHz / 0.01 mV values
 const photo = pose => camera.lookAt(pose.target, pose.horizontal, pose.vertical, pose.zoom);
 const frequency = value => turnTo('frequency', value, () => read().frequencyMHz, G.frequencyPitch);
 function* reading(f) {
  yield* frequency(f);
  const r = read(), row = {f: r.frequencyMHz, B: r.fieldT, signal: r.signalMV};
  summary.readings.push(row);
  return row;
 }
 function* hallTarget(target) {
  // Feedback from the Hall display, not a hidden uniform field or dial position.
  yield wait(1.6);
  for (let n = 0; n < 5; n++) {
   const difference = target - read().fieldT;
   if (Math.abs(difference) < .000051) return;
   yield camera.hit('field', 'turn', difference / G.fieldPitch);
   yield wait(1.6);
  }
  throw Error('Hall target was not reached with the calibrated field control');
 }
 function* resonance(target, chapter) {
  yield front();
  yield* hallTarget(target);
  const B = read().fieldT;
  // Each operating point gets its OWN full native-range search. A one-point
  // ratio would be a biased prediction when a fixed local field is present.
  let largest = {f: 3, signal: 0};
  for (let f = G.frequencyMin; f <= G.frequencyMax; f += .25) {
   const row = yield* reading(f);
   if (Math.abs(row.signal) > Math.abs(largest.signal)) largest = row;
  }
  yield* frequency(largest.f);
  if (chapter === 'resonance-a') {
   note('sweep', 'After the frequency sweep, inspect the Hall field, detector signal, and RF frequency together at the resonance response.');
   yield photo(meterView());
   yield front();
  }
  const rows = [];
  for (let i = -32; i <= 32; i++) {
   const f = nearest(largest.f + i * .02, .001);
   if (f >= G.frequencyMin && f <= G.frequencyMax) rows.push(yield* reading(f));
  }
  const max = rows.reduce((best, row, i) => row.signal > rows[best].signal ? i : best, 0);
  if (rows[max].signal < 1) throw Error('No resolved resonance');
  let f0 = refinedExtremum(rows, max, 1);
  if (read().variant === 'dispersion') {
   const min = rows.reduce((best, row, i) => row.signal < rows[best].signal ? i : best, 0);
   if (rows[min].signal > -1) throw Error('Both dispersion extrema were not resolved');
   if (chapter === 'resonance-a') {
    yield* frequency(rows[min].f);
    note('negative', 'Inspect the negative side of the dispersion signal together with the Hall field and RF frequency.');
    yield photo(meterView());
    yield front();
   }
   f0 = (f0 + refinedExtremum(rows, min, -1)) / 2;
  }
  // Tune back and record the actual kHz indication, rather than reporting an
  // unshown sub-digit oscillator setting as the resonance measurement.
  yield* frequency(nearest(f0, .001));
  const pair = {kind: 'resonance', B, f0: read().frequencyMHz};
  summary.readings.push(pair);
  note(chapter, (read().variant === 'dispersion' ? 'Dispersion Center of the Signal' : 'absorption peak position') +
   '. Hall field = ' + B.toFixed(4) + ' T, RF frequency = ' + pair.f0.toFixed(3) + ' MHz');
  yield photo(meterView());
  return pair;
 }
 function* actions() {
  note('overview', 'Continuous Wave Resonance Device: Initial States of Electromagnets, Detectors, and Radio Frequency Oscillators', false);
  if (!read().power) yield camera.hit('power', 'press');
  note('magnet', 'RF coils in the magnetic pole gap, sample holders, and Hall probes with samples that are offset');
  yield photo(magnetView());
  yield front();
  note('radio', 'Frequency display and calibration of the radio frequency oscillator with the tuning knob');
  yield photo(radioView());
  const a = yield* resonance(.33, 'resonance-a');
  const b = yield* resonance(.43, 'resonance-b');
  const gamma = (b.f0 - a.f0) / (b.B - a.B);
  summary.counterfactual = {kind: 'one-field Hall ratio', f: a.f0, B: a.B, gamma: a.f0 / a.B};
  summary.controls = {
   positive: {gamma, expectedSuccess: true},
   wrong: {gamma: gamma * 1.1, expectedSuccess: false},
   nearWrong: {gamma: gamma * 1.025, expectedSuccess: false},
  };
  note('result', 'Final Hall field, detection signal, and radio frequency readings; measurement results submitted in MHz/T', true, 5.5);
  yield {action: 'answer', gamma};
 }
 const iterator = actions();
 return {next: () => iterator.next().value ?? null};
}

export function squaredFrequencyCurvature(rows) {
 if(rows.length!==3) throw Error('Three resolved current-frequency pairs required');
 const [a,b,c]=rows;
 return ((c.f*c.f-b.f*b.f)/(c.I-b.I)-(b.f*b.f-a.f*a.f)/(b.I-a.I))/(c.I-a.I);
}

export function transitionInvariant(frequencies) {
 if(frequencies.length===1) return frequencies[0]**2;
 if(frequencies.length!==2) throw Error('One standard line or two adjacent crystal transitions required');
 const [a,b]=frequencies;
 return (a*a+a*b+b*b)/3;
}

function createHistoryPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,front,turnTo,wait}=referenceTools(state,renderer,view), read=()=>readDisplay();
 const photo=pose=>camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 const set=(id,v)=>turnTo(id,v,()=>read()[id==='tune'?'tuneMHz':'frequencyMHz'],G.frequencyPitch);
 const phase=v=>turnTo('phase',nearest(v,.1),()=>read().phaseDeg,90);
 const zeros=[], angles=[];let spectrumBackground=0;
 const interpolate=(rows,f)=>rows.reduce((sum,r,i)=>
  sum+r.value*rows.reduce((p,q,j)=>i===j?p:p*(f-q.f)/(r.f-q.f),1),0);
 function* input(mode) {
  while(read().input!==mode) yield camera.hit('input','press');
 }
 function* voltage() {
  yield wait(2);
  const r=read();
  summary.readings.push({kind:'bridge',f:r.frequencyMHz,input:r.input,
   phase:r.phaseDeg,signal:r.signalMV,current:r.rfCurrentMA});
  return r.signalMV;
 }
 function* calibrate() {
  yield photo(meterView());
  for (const f of [6,15,24]) {
   yield* set('frequency',f); yield* set('tune',f);
   yield* input('ZERO');
   const zero=yield* voltage(); zeros.push({f:read().frequencyMHz,value:zero});
   if(f===15) continue;
   yield* input('CAL'); yield* phase(0);
   const x=(yield* voltage())-zero;
   yield* phase(90);
   const y=(yield* voltage())-zero;
   angles.push({f:read().frequencyMHz,value:Math.atan2(y,x)*180/Math.PI});
  }
  note('electrical-reference','ZERO and CAL original voltage, loop current, manual phase scale');
  yield photo(meterView());
  yield* input('SAMPLE');
 }
 function* row(f) {
  yield* set('frequency',f);yield* set('tune',f);
  yield* phase(interpolate(angles,f));
  yield wait(2);
  const r=read(),v={f:r.frequencyMHz,signal:r.signalMV-interpolate(zeros,r.frequencyMHz),
   rawMV:r.signalMV,current:r.rfCurrentMA,B:r.fieldT,stage:r.stageMM,phase:r.phaseDeg};
  summary.readings.push(v);return v;
 }
 function* position(mm,label) {
  if(Math.abs(mm-read().stageMM)<.05)return;
  yield front(); yield photo(carriageView());
  yield camera.hit('carriage','pick');
  yield {action:'move',right:0,down:0,lift:mm-read().stageMM,frame:'world'};
  yield {action:'release'};
  note(label,'Millimeter scale of the slide platform and marking of the moving reference sample');
  yield photo(carriageView());
  yield front(); yield photo(meterView());
 }
 function* peak(label,pairs,crystal) {
  const previous=pairs.at(-1);

  const broad=[];
  let best=previous?{f:nearest(previous.f*read().dcCurrentA/previous.I,.001)}:null;
  if(!previous) for(const f of [9,12,15,18,24]) {
   const v=yield* row(f);broad.push(v);if(!best||v.signal>best.signal)best=v;
  }
  if(!previous)spectrumBackground=Math.min(...broad.map(r=>r.signal));

  const grids=[];
  if(!previous) {
   if(crystal) {
    const maxima=broad.map((r,i)=>i).filter(i=>i>0&&i<broad.length-1&&
     broad[i].signal>broad[i-1].signal&&broad[i].signal>broad[i+1].signal)
     .sort((a,b)=>broad[b].signal-broad[a].signal).slice(0,2).sort((a,b)=>a-b);
    if(maxima.length!==2) throw Error('Two crystal transitions were not resolved');
    for(const i of maxima) {
     const rows=[];
     for(let j=-1;j<=1;j++) {
      const f=broad[i].f+j*.75;if(f>=3&&f<=26)rows.push(yield* row(nearest(f,.001)));
     }
     grids.push({rows,index:rows.reduce((b,r,j)=>r.signal>rows[b].signal?j:b,0)});
    }
   } else {
    const rows=[];
    for(let j=-1;j<=1;j++) {
     const f=best.f+j*.75;if(f>=3&&f<=26)rows.push(yield* row(nearest(f,.001)));
    }
    grids.push({rows,index:rows.reduce((b,r,i)=>r.signal>rows[b].signal?i:b,0)});
   }
  } else {
   for(let line=0;line<previous.frequencies.length;line++) {
    const prior=pairs.at(-2);
    const prediction=prior?previous.frequencies[line]+
     (read().dcCurrentA-previous.I)*(previous.frequencies[line]-prior.frequencies[line])/(previous.I-prior.I):
     previous.frequencies[line]*read().dcCurrentA/previous.I;
    const rows=[],halfWindow=1;

    for(let j=-halfWindow;j<=halfWindow;j++) {
     const f=nearest(prediction+j*(prior?.5:1.2),.001);
     if(f>=3&&f<=26) rows.push(yield* row(f));
    }
    grids.push({rows,index:rows.reduce((b,r,i)=>r.signal>rows[b].signal?i:b,0)});
   }
  }
  const frequencies=[];
  for(const grid of grids) {
   const rows=grid.rows;let index=grid.index;
   for(let j=0;j<8&&(index===0||index===rows.length-1);j++) {
    const left=index===0,edge=left?rows[0]:rows.at(-1);
    const f=nearest(edge.f+(left?-.25:.25),.001);
    if(f<3||f>26) throw Error('Resonance reaches the oscillator stop');
    const v=yield* row(f);if(left)rows.unshift(v);else rows.push(v);
    index=rows.reduce((b,r,i)=>r.signal>rows[b].signal?i:b,0);
   }
   // Reciprocal-Lorentz interpolation is ill-conditioned if one flank is
   // much farther away. Acquire the missing close flank through ordinary
   // frequency/tune/phase turns, based on the observed maximum.
   for(let n=0;n<3;n++){
    const left=rows[index-1],middle=rows[index],right=rows[index+1];
    const a=middle.f-left.f,b=right.f-middle.f;
    if(Math.max(a,b)<=1.5*Math.min(a,b))break;
    const f=nearest(middle.f+(a>b?-b:a),.001);
    rows.push(yield* row(f));rows.sort((a,b)=>a.f-b.f);
    index=rows.reduce((j,r,i)=>r.signal>rows[j].signal?i:j,0);
   }
   const local=rows.slice(index-1,index+2);
   const background=spectrumBackground;
   const inverse=local.map(r=>({...r,signal:1/Math.max(.05,r.signal-background)}));
   const [left,middle,right]=inverse, u=left.f-middle.f,v=right.f-middle.f;
   const sl=(left.signal-middle.signal)/u,sr=(right.signal-middle.signal)/v;
   const curvature=(sr-sl)/(v-u),linear=sl-curvature*u;
   let center=nearest(curvature>0?Math.max(left.f,Math.min(right.f,middle.f-linear/(2*curvature))):middle.f,.001);
   // The middle point has twice the leverage in a curvature difference.
   // Reuse its nearest observed lower flank and acquire two fine readings
   // rather than running another full sweep.
   if(!crystal&&pairs.length===1){
    const lower=rows.filter(r=>r.f<center).at(-1),span=center-lower.f;
    if(span>.025&&span<.10){
     const fine=[lower,yield* row(center),yield* row(nearest(center+span,.001))];
     center=nearest(refinedExtremum(fine,1,1),.001);
    }
   }
   // The peak is inferred from three native, phase-aligned flank readings.
   // It need not be revisited by an extra actuator move.
   frequencies.push(center);
  }
  const result={frequencies,f:Math.sqrt(transitionInvariant(frequencies)),I:read().dcCurrentA,B:read().fieldT};
  summary.readings.push({kind:'resonance',label,stage:read().stageMM,...result});
  note(label,'Testing voltage, manual phase, loop current, and current Hall indication');
  return result;
 }
 let currentPitch=null;
 function* current(target) {
  if(currentPitch===null) {
   const before=read().dcCurrentA;
   yield camera.hit('field','turn',1);yield wait(2);
   currentPitch=read().dcCurrentA-before;
  }
  for(let n=0;n<4;n++) {
   const delta=target-read().dcCurrentA;
   if(Math.abs(delta)<.0003) return;
   yield camera.hit('field','turn',delta/currentPitch);yield wait(2);
  }
  throw Error('DC current did not settle at the requested reading');
 }
 function* series(label,crystal=false) {
  yield camera.hit('field','turn',-20);yield wait(2);
  const pairs=[];
  for(const I of [7.1,8.4,9.7]) {
   yield* current(I);
   pairs.push(yield* peak(`${label}-${pairs.length+1}`,pairs,crystal));
  }
  return pairs;
 }
 function* run() {
  note('overview','Initial State of a Continuous Wave Device with Reference Sample',false);yield front();
  if(!read().power)yield camera.hit('power','press');
  yield* calibrate();
  yield* position(0,'unknown-position');
  const x=yield* series('unknown-peak',true);
  yield* position(-50,'reference-position');
  const refs=yield* series('reference-peak');
  const gamma=read().standardGamma*Math.sqrt(squaredFrequencyCurvature(x)/squaredFrequencyCurvature(refs));
  summary.counterfactual={kind:'coincident-cell frequency ratio',f:x[0].f,reference:refs[0].f,
   gamma:read().standardGamma*x[0].f/refs[0].f};
  summary.singleLineCurvature={gamma:read().standardGamma*Math.sqrt(
   squaredFrequencyCurvature(x.map(r=>({...r,f:r.frequencies[0]})))/squaredFrequencyCurvature(refs))};
  summary.controls={positive:{gamma,expectedSuccess:true},wrong:{gamma:gamma*1.1,expectedSuccess:false}};
  note('result','Final Reference Sample Readings and Measurement Submissions',true,5.5);yield {action:'answer',gamma};
 }
 const it=run();return compactReference(it,view,REFERENCE_FRONT);
}
