import {referenceTools} from '../shared/bench-metrology.js';
import {G,meterView,calibrationView} from './senarmont-geometry.js';
export function createSenarmontReference(state,renderer,view,readDisplay){
 const {camera,summary,note,front,wait,turnTo}=referenceTools(state,renderer,view);summary.arithmetic=[];
 const read=()=>readDisplay(),calc=(expression,value,cols={})=>{summary.arithmetic.push({expression,...cols,value});return value;};
 function* photo(name,caption,pose=meterView()){yield front();note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);}
 function* setAngle(id,value){const d=((value-read().demands[id]+540)%360)-180;if(Math.abs(d)>.004)yield camera.hit(id,'turn',d/G.anglePitch);}
 function* settle(){for(let k=0;k<12;k++){yield wait(2);if(!read().moving){yield wait(.8);return;}}throw Error('Motion did not settle');}
 function* measure(name,P,Q,A,cal){
  yield* setAngle('P',P+cal.zeros.P);yield* setAngle('Q',Q+cal.zeros.Q);yield* setAngle('A',A+cal.zeros.A);yield* settle();yield camera.hit('record','press');
  const r=read();if(r.overload)throw Error('Saturated power');const row={name,power:r.power,encoders:r.encoders,slide:r.slide};summary.readings.push(row);yield* photo(name,'Record the optical power and the values at each original angle.');return r.power;
 }
 function* actions(){
  note('overview','Independent optical components, stage, angle encoder, and optical power meter.',false);
  yield* photo('markings','Recording wavelength, axial scale, and resolution.',calibrationView());const cal=read().calibration;summary.calibration=cal;
  yield* photo('meter','Review the original optical power meter.');if(read().lamp)yield camera.hit('power','press');while(read().range!==2)yield camera.hit('range','press');yield* settle();const dark=read().power;summary.dark=dark;
  yield camera.hit('power','press');yield* turnTo('X',G.slideMax,()=>read().slideDemand,G.slidePitch);yield* settle();
  const qPlus=yield* measure('q45',45,0,45,cal),qMinus=yield* measure('q135',45,0,135,cal);
  const pq=(cal.extinction.P-1)/(cal.extinction.P+1)*(cal.extinction.A-1)/(cal.extinction.A+1);
  const qc=calc(`(${qPlus}-${qMinus})/(${qPlus}+${qMinus}-2*${dark})/${pq}`,(qPlus-qMinus)/(qPlus+qMinus-2*dark)/pq);
  const compensatorDegrees=calc(`acos(${qc})*180/pi`,Math.acos(Math.max(-1,Math.min(1,qc)))*180/Math.PI);
  const blankFast=yield* measure('blank-fast',45,45,45,cal),blankSlow=yield* measure('blank-slow',135,135,135,cal);
  yield* turnTo('X',0,()=>read().slideDemand,G.slidePitch);yield* settle();
  const sampleFast=yield* measure('sample-fast',45,45,45,cal),sampleSlow=yield* measure('sample-slow',135,135,135,cal);
  const tf=calc(`(${sampleFast}-${dark})/(${blankFast}-${dark})`,(sampleFast-dark)/(blankFast-dark));
  const ts=calc(`(${sampleSlow}-${dark})/(${blankSlow}-${dark})`,(sampleSlow-dark)/(blankSlow-dark));
  const ratio=calc(`${ts}/${tf}`,ts/tf);
  const aligned=yield* measure('specimen0',0,0,0,cal),crossed=yield* measure('specimen90',0,0,90,cal);
  const S1=calc(`(${aligned}-${crossed})/(${aligned}+${crossed}-2*${dark})/${pq}`,(aligned-crossed)/(aligned+crossed-2*dark)/pq);
  const cd=calc(`${S1}*(1+${ratio})/(2*sqrt(${ratio}))`,S1*(1+ratio)/(2*Math.sqrt(ratio)));
  const delta=calc(`acos(${Math.max(-1,Math.min(1,cd))})*180/pi`,Math.acos(Math.max(-1,Math.min(1,cd)))*180/Math.PI);
  summary.calculation={delta,compensatorDegrees,ratio,tf,ts,S1};summary.publicCallsIncludingArithmetic=state.action_index+2+summary.arithmetic.length;
  note('result','Determine retardance from the measured intensities and independent axis transmissions.',true,5);yield {action:'answer',delta};
 }
 const it=actions();return {next:()=>it.next().value??null};
}
