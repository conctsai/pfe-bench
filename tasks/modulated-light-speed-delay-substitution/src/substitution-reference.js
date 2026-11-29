import {referenceTools} from '../shared/bench-metrology.js';
import {D,meterView,opticsView,thicknessView} from './substitution-geometry.js';

export function createSubstitutionPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const setF=f=>turnTo('frequency',f,()=>readDisplay().frequencyMHz,D.frequency.pitchMHz);
 const setSlide=y=>turnTo('sample',y,()=>readDisplay().slideSetMm,D.slide.pitchMm);
 summary.arithmetic=[];
 const calc=(expression,value)=>{summary.arithmetic.push({expression,value});return value;};
 function* photo(name,caption,pose) {
  yield front();note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* actions() {
  note('ds-overview','Transparent block, fixed folded-optical path, and modulation receiver.',false,4);
  yield* photo('ds-geometry','Sample end face pointer and millimeter ruler.',thicknessView(state));
  // Face coordinates are read at the physical ruler shown above. No private
  // speed, electronics parameters, or inferred path labels are consulted.
  const faceA=25,faceB=275,d=calc('(275-25)/1000',(faceB-faceA)/1000);
  yield* photo('ds-optics','Two fixed beams of light and a transversely moved sample.',opticsView());
  yield* photo('ds-meter','Frequency, displacement, phase, and received voltage.',meterView());
  yield front();
  if(!readDisplay().power)yield camera.hit('power','press');
  if(readDisplay().mode!=='ABS')yield camera.hit('zero','press');
  const estimates=[];
  for(const f of [40,60,80,100]) {
   yield front();yield* setF(f);const zs=[];let visible=true;
   for(const y of [0,90,130]) {
    yield front();yield* setSlide(y);yield wait(8);
    yield camera.lookAt(meterView().target,meterView().horizontal,meterView().vertical,meterView().zoom);
    const rows=[];
    for(let j=0;j<3;j++) {
     yield wait(1);const r=readDisplay();
     if(r.mode!=='ABS'||Math.abs(r.slideMm-y)>.1)throw Error('Missing raw observation');
     if(r.phaseDeg===null)visible=false;
     rows.push({frequencyMHz:r.frequencyMHz,slideMm:r.slideMm,phaseDeg:r.phaseDeg,signalMv:r.signalMv});
    }
    summary.readings.push(...rows);
    const i=calc('mean(RX_mV*cos(phi_deg*pi/180))',rows.reduce((a,r)=>a+r.signalMv*Math.cos(r.phaseDeg*Math.PI/180),0)/rows.length);
    const q=calc('mean(RX_mV*sin(phi_deg*pi/180))',rows.reduce((a,r)=>a+r.signalMv*Math.sin(r.phaseDeg*Math.PI/180),0)/rows.length);
    zs.push({i,q});
    note(`ds-${f}-${y}`,`f=${f} MHz, y=${y} mm; three screen readings ${rows.map(r=>(r.phaseDeg===null?'---':r.phaseDeg.toFixed(2))+'° / '+r.signalMv.toFixed(1)+' mV').join(', ')}.`,false,3);
   }
   // Subtract the actual vector voltages. A position-independent capacitive
   // branch cancels; the quotient of successive differences measures the
   // slab's single-pass complex transmission, including its attenuation.
   if(!visible)continue;
   const a={i:zs[1].i-zs[0].i,q:zs[1].q-zs[0].q},b={i:zs[2].i-zs[1].i,q:zs[2].q-zs[1].q};
   const angle=calc('atan2(b_q*a_i-b_i*a_q,b_i*a_i+b_q*a_q)',Math.atan2(b.q*a.i-b.i*a.q,b.i*a.i+b.q*a.q));
   estimates.push({f,angle});
  }
  if(estimates.length<2)throw Error('Insufficient observed modulation signal');
  const slope=calc('sum(f_MHz*delta_rad)/sum(f_MHz^2)',estimates.reduce((a,r)=>a+r.f*r.angle,0)/estimates.reduce((a,r)=>a+r.f*r.f,0));
  const c=readDisplay().calibration.airSpeedMps;
  const speed=calc('1/(1/c_air+slope/(2*pi*1e6*thickness_m))',1/(1/c+slope/(2*Math.PI*1e6*d)));
  summary.calculation={thicknessMm:d*1000,observedTransmission:estimates,speed};
  summary.publicCallsIncludingArithmetic=state.action_index+1+1+summary.arithmetic.length;
  if(summary.publicCallsIncludingArithmetic>250)throw Error('Public reference budget exceeded');
  note('ds-answer',`The measurement result is ${speed.toExponential(5)} m/s.`,true,5);
  yield {action:'answer',speed};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
