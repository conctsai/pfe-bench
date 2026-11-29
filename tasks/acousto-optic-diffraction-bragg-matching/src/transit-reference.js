import {referenceTools} from '../shared/bench-metrology.js';
import {T,transitViews} from './transit-geometry.js';

export function createTransitPolicy(state,renderer,view,readDisplay){
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 // Exactly the digits printed on the source, encoder and scope. In particular
 // no waveform model, speed, channel skew, acoustic position or array search.
 const read=()=>{const d=readDisplay();return Object.fromEntries([
  'powerW','widthUs','laser','run','beamSetMm','beamMm','moving','timebaseUs',
  'cursorAUs','cursorBUs','deltaUs','aRfV','aPdV','bRfV','bPdV',
  'peakRfV','peakPdV','captureMm','scopeStatus','scopeSequence',
 ].map(k=>[k,d[k]]));};
 const keys={amplitude:'powerW',width:'widthUs',beam:'beamSetMm',timebase:'timebaseUs',cursorA:'cursorAUs',cursorB:'cursorBUs'};
 const set=(id,value)=>turnTo(id,value,()=>read()[keys[id]],T[id].pitch);
 function* photo(name,caption,pose){yield front();note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);}
 function observe(kind){const d=read();summary.readings.push({kind,...d});return d;}
 function* halfHeight(id){
  const key=id==='cursorA'?'aPdV':'bPdV',timeKey=keys[id],threshold=read().peakPdV/2;
  if(!(threshold>.025)||read().moving)throw Error('Need a settled, illuminated pulse');
  yield front();let lo=null,hi=null;
  // Manual-equivalent cursor sampling: bracket the rising edge, then refine
  // with the displayed CH2 voltage at each actual knob setting.
  for(let t=0;t<=20;t+=.5){
   yield* set(id,t);const d=read(),point={t:d[timeKey],v:d[key]};
   if(point.v===null)throw Error('Acquisition has not completed');
   if(point.v>=threshold){hi=point;break;}lo=point;
  }
  if(!lo||!hi)throw Error('Optical rising edge not bracketed');
  while(hi.t-lo.t>.010001){
   const t=Math.round((lo.t+hi.t)*50)/100;
   yield* set(id,t);const d=read(),p={t:d[timeKey],v:d[key]};
   if(p.v>=threshold)hi=p;else lo=p;
  }
  const best=Math.abs(hi.v-threshold)<Math.abs(lo.v-threshold)?hi:lo;
  yield* set(id,best.t);return read();
 }
 function* actions(){
  note('transit-overview','At step 0, inspect the gated RF source, mixer, piezoelectric transducer, movable laser and first-order photodiode, and two-channel oscilloscope. Measure acoustic pulse transit time.',false,5);
  yield* photo('transit-calibration','Read the distance zero, 0.01 mm encoder resolution, 1.80 mm beam diameter, 10 ns sampling interval, and 80 ns detector response from the nameplate.',transitViews.calibration());
  yield* photo('transit-electronics','A pulse gates the 80 MHz carrier. CH1 measures the RF envelope. CH2 reads the PIN diode that collects first-order light. EXT receives the gate pulse.',transitViews.source());
  yield front();if(read().run){yield camera.hit('run','press');yield wait(.001);}if(read().laser)yield camera.hit('laser','press');
  for(const id of Object.keys(keys))yield* set(id,T[id].min);
  yield wait(8);
  yield* photo('transit-lowstop','Switch off the laser and pulse train and check the lower stop at X = 2.00 mm. The bridge moves gradually. The pointer and the crystal’s millimeter scale show the same position.',transitViews.crystal());
  yield front();for(const id of Object.keys(keys))yield* set(id,T[id].max);
  yield wait(2);
  yield* photo('transit-motion','In 2.00 s, X moves only 16 mm toward the 48 mm setpoint. The large digits show the encoder reading. The maximum speed is 8 mm/s and the servo takes time to settle.',transitViews.position());
  yield* photo('transit-guides','Inspect the two rails, bored linear bearings, and end stops. Distances are shown to scale throughout the travel.',transitViews.stage());
  yield wait(6);
  yield* photo('transit-highstop','Reach the upper stop at X = 48.00 mm. All six controls have been exercised over their full travel. Restore the measurement settings.',transitViews.position());
  yield front();yield* set('amplitude',.64);yield* set('width',2);yield* set('timebase',2);
  yield* set('cursorA',0);yield* set('cursorB',8);yield* set('beam',8);yield wait(7);
  yield camera.hit('pulse','press');yield wait(.000030);observe('shutter-baseline');
  yield* photo('transit-dark','Pulse the RF with the laser off. CH1 shows the envelope while CH2 stays at zero.',transitViews.scope());
  yield front();yield camera.hit('laser','press');yield wait(.3);yield camera.hit('pulse','press');
  yield* photo('transit-button','The SINGLE button travels 0.60 mm and returns with a 0.08 s time constant. Each press issues one RF gate pulse.',transitViews.button());
  yield wait(.000001);
  yield* photo('transit-rf-front','At 1.00 µs after triggering, the scope is sampling the RF envelope. Light at 8 mm has yet to respond. The unsampled part of the trace remains blank.',transitViews.scope());
  yield* photo('transit-packet-one','At the same instant, blue indicates the acoustic envelope inside the crystal. Distances are to scale and the 80 MHz carrier runs at its physical frequency.',transitViews.crystal());
  yield wait(.000002);
  yield* photo('transit-packet-two','After another 2.00 µs, the acoustic envelope overlaps the finite laser beam. First-order diffraction grows with the overlap area.',transitViews.crystal());
  yield* photo('transit-diode','Check the first-order aperture and PIN diode. The stop blocks the zeroth order. The first order reaches the detector and its signal travels to CH2 by coaxial cable.',transitViews.detector());
  yield wait(.000030);
  yield* photo('transit-single','The completed trace shows the RF envelope in yellow and the optical pulse in green. Beam width, transducer response, and detector response broaden the optical rising edge.',transitViews.scope());
  yield front();yield camera.hit('run','press');yield wait(.1);
  yield* photo('transit-position-one','At the first position, X = 8.00 mm, trigger again with the same pulse width and peak power. X(acq) is the encoder position at acquisition.',transitViews.position());
  yield* halfHeight('cursorA');const first=observe('position-one-half-height');
  yield* photo('transit-time-one',`At the first position, CH2 peaks at ${first.peakPdV.toFixed(3)} V. Set cursor A at half-height on the rising edge, t₁ = ${first.cursorAUs.toFixed(2)} µs. Keep A at this time.`,transitViews.scope());
  yield front();yield* set('beam',40);yield wait(6);
  yield* photo('transit-position-two','Move the optical bridge to X = 40.00 mm. The source, collection lens, and first-order detector move together while the transducer stays fixed.',transitViews.crystal());
  yield* halfHeight('cursorB');const second=observe('position-two-half-height');
  yield* photo('transit-time-two',`At the second position, CH2 peaks at ${second.peakPdV.toFixed(3)} V. Put B at half-height on the new rising edge, t₂ = ${second.cursorBUs.toFixed(2)} µs. A retains the earlier time. The green trace is for X = ${second.captureMm.toFixed(2)} mm.`,transitViews.scope());
  const dx=second.captureMm-first.captureMm,dt=second.cursorBUs-first.cursorAUs,speed=1000*dx/dt;
  note('transit-result',`Subtract the two measurements to cancel the fixed electronic delay. Δx = ${dx.toFixed(2)} mm, Δt = ${dt.toFixed(2)} µs, and v = 1000 Δx/Δt ≈ ${speed.toFixed(0)} m/s. Use the change in arrival time between positions.`,true,7);
  yield {action:'answer',speed};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
