import {createProfilePolicy} from './otdr-profile-reference.js';
import {createMetrologyPolicy} from './otdr-metrology-reference.js';
import {referenceTools} from '../shared/bench-metrology.js';
import {O,traceView,fiberView,cursorView} from './otdr-geometry.js';

export function createOtdrPolicy(state,renderer,view,read) {
 if(state.metrology)return createMetrologyPolicy(state,renderer,view,read);
 if(state.profile)return createProfilePolicy(state,renderer,view,read);
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 // Both recorder interfaces refer to the same public chapter sequence.
 state.referenceChapters=summary.chapters;
 const pulse=ns=>turnTo('pulse',ns,()=>read().pulseNs,O.pulsePitchNs);
 const cursor=(id,km)=>turnTo(id,km,()=>read()[id].distanceKm,O.cursorPitchKm);
 function* photo(name,caption,pose=traceView()) {
  note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function observe(kind) {
  const d=read(),a=d.cursorA,b=d.cursorB;
  if(a.flag!=='OK'||b.flag!=='OK'||!(b.distanceKm>a.distanceKm)||!(a.returnDb>b.returnDb))
   throw Error('OTDR cursors must be on an acquired, descending, in-range trace');
  const r={kind,wavelengthNm:d.wavelengthNm,pulseNs:d.pulseNs,
   A:{...a},B:{...b},deltaKm:d.deltaKm,rawLossDb:d.rawLossDb};
  summary.readings.push(r);return r;
 }
 const reduce=r=>(r.A.returnDb-r.B.returnDb)/(2*(r.B.distanceKm-r.A.distanceKm));
 function* actions() {
  note('overview','The single-ended OTDR connects to the test spool through a launch fiber covering the dead zone. The far end is open.',false);
  if(!read().power)yield camera.hit('power','press');
  if(read().running)yield camera.hit('run','press');
  yield* pulse(100);
  yield* photo('calibration','Reading of 850 nm, group refractive index, and horizontal and vertical scales. The vertical axis represents the original return in dB of the 10 log power ratio, not the single-pass loss after division by two.');
  yield front();
  if(!read().connected)yield camera.hit('connect','press');
  yield* photo('connection','Connect FIBER LINK to the 0.500 km launch fiber, followed by the test spool. Leave the far end of the spool open.',fiberView());
  yield front();yield camera.hit('run','press');
  yield wait(.000015);
  yield* photo('flight','15 µs after the first launch: Only the distance units for round-trip light have been reached; distant areas have not yet been captured.');
  yield wait(.25);
  yield* photo('trace','Complete backscattering trajectory: Lossy steps are generated at the course joints, followed by reflection and recovery tails; select homogeneous straight segments between adjacent joints.');
  const snap=km=>Number((Math.round(km/O.sampleKm)*O.sampleKm).toFixed(3));
  // Scan exactly the quantized ordinates drawn on the LCD for a straight,
  // descending .55 km interval. Local steps/reflection recovery fail this check.
  function interval(d,minKm=d.launchKm+.2) {
   const n=110;
   for(let i=Math.ceil(minKm/O.sampleKm);i+n<d.samplesDb.length;i++) {
    const a=d.samplesDb[i],b=d.samplesDb[i+n];
    if(a===null||b===null||a<-85||b<-85)continue;
    const slope=(a-b)/(n*O.sampleKm);
    if(slope<1||slope>9)continue;
    let residual=0;
    for(let j=0;j<=n;j++)residual=Math.max(residual,Math.abs(d.samplesDb[i+j]-(a+(b-a)*j/n)));
    if(residual<.013)return [snap(i*O.sampleKm),snap((i+n)*O.sampleKm)];
   }
   throw Error('No visible uniform attenuation interval');
  }
  const [aKm,bKm]=interval(read());
  yield front();yield* cursor('cursorA',aKm);yield* cursor('cursorB',bKm);
  yield* photo('controls','A and B independent coding knobs have a circumference of 0.50 km per turn, with a step size of 0.005 km; both cursors need to be placed manually.',cursorView());
  yield front();
  const first=observe('100 nanoseconds dual cursor');
  yield* photo('cursors',`A ${first.A.distanceKm.toFixed(3)} km / ${first.A.returnDb.toFixed(2)} dB; B ${first.B.distanceKm.toFixed(3)} km / ${first.B.returnDb.toFixed(2)} dB. Only record the original distance and return level.`);
  yield front();yield* pulse(200);yield wait(.25);
  const [repeatA,repeatB]=interval(read(),aKm+.03);
  yield* cursor('cursorA',repeatA);yield* cursor('cursorB',repeatB);
  yield camera.hit('run','press');
  const repeat=observe('200 nanoseconds point re-measurement');
  yield* photo('repeat',`After widening the pulse, re-collect and HOLD. A ${repeat.A.distanceKm.toFixed(3)} km / ${repeat.A.returnDb.toFixed(2)} dB; B ${repeat.B.distanceKm.toFixed(3)} km / ${repeat.B.returnDb.toFixed(2)} dB. Pulse width affects the return level and spatial resolution, and the slope of the uniform section should not be changed.`);
  const one=reduce(first),two=reduce(repeat);
  if(Math.abs(one-two)>.02)throw Error('Independent OTDR slopes do not agree');
  const attenuation=(one+two)/2;
  note('result',`The original return in dB includes round-trip attenuation: α=(R_A−R_B)/[2(z_B−z_A)]. The two independent calculations yielded ${one.toFixed(3)} and ${two.toFixed(3)} dB/km, with an average of ${attenuation.toFixed(3)} dB/km.`,true,6);
  yield {action:'answer',attenuation};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
