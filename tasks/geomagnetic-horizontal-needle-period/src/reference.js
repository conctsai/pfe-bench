import {referenceTools} from '../shared/bench-metrology.js';
import {G} from './geometry.js';
import {rad} from './physics.js';
import {coilView,compassView,meterView,currentView,calibrationView} from './render.js';

export function createPolicy(state,renderer,view,read) {
 const {camera,summary,note,front,wait}=referenceTools(state,renderer,view);
 const poseAction=p=>camera.lookAt(p.target,p.horizontal,p.vertical,p.zoom);
 function* photo(name,caption,pose) {
  yield front();note(name,caption);yield poseAction(pose);
 }
 const capture=label=>{
  const r=read();
  if(!r.stable)throw Error('The magnetic needle is not yet stable.');
  const v={label,currentA:r.currentA,angleDeg:r.angleDeg};
  summary.readings.push(v);return v;
 };
 function* actions() {
  note('overview','Using coil current to generate a known transverse field, measure the horizontal geomagnetic field at this site in both the positive and negative directions.',false);
  yield* photo('coil','Identifying circular coils, central magnetic needles, turntables, and adjustment screws',coilView(state));
  yield* photo('calibration','Reading the turns, average radius, and central field constant from the nameplate',calibrationView(state));
  const k=read().coilConstantUT;
  yield front();
  if(read().power)yield camera.hit('power','press');
  // Twelve-turn physical travel: seek the zero stop using a legal public turn.
  yield camera.hit('current','turn',-20);
  yield wait(9);
  const zeroBefore=capture('Misaligned zero current angle');
  yield camera.hit('azimuth','turn',zeroBefore.angleDeg/G.azimuthPitchDeg);
  yield wait(3);
  const zero=capture('aligned zero current angle');
  yield* photo('zero','Power off and rotate the coil with the dial, causing the magnetic needle to point to zero; record the zero position.',meterView(state));
  yield front();
  if(read().polarity<0)yield camera.hit('reverse','press');
  const levels=state.variant==='bench'?[.35,.45]:[.17,.23];
  let setting=0;
  const estimates=[];
  for(let j=0;j<levels.length;j++) {
   yield camera.hit('current','turn',(levels[j]-setting)/G.currentPitchA);setting=levels[j];
   if(!read().power)yield camera.hit('power','press');
   if(read().polarity<0)yield camera.hit('reverse','press');
   yield wait(9);
   const p=capture('section'+(j+1)+'Group Forwarding');
   if(j===0)yield* photo('needle','The red end under the glass cover is deflected by the magnetic field; the scale corresponds to the optical angle reading.',compassView(state));
   yield* photo('positive'+(j+1),'Stable forward-field needle angle = '+p.angleDeg.toFixed(1)+'°',meterView(state));
   yield* photo('current'+(j+1),'Measured forward current = '+p.currentA.toFixed(4)+' A, read directly from the current meter.',currentView(state));
   yield front();yield camera.hit('reverse','press');yield wait(9);
   const m=capture('section'+(j+1)+'reverse group');
   yield* photo('negative'+(j+1),'Stable reverse-field needle angle = '+m.angleDeg.toFixed(1)+'°',meterView(state));
   yield* photo('reverseCurrent'+(j+1),'Measured signed reverse current = '+m.currentA.toFixed(4)+' A',currentView(state));
   const field=k*(p.currentA-m.currentA)/(Math.tan(rad(p.angleDeg))-Math.tan(rad(m.angleDeg)))/Math.cos(rad(zero.angleDeg));
   estimates.push(field);
   yield front();
  }
  const field=estimates.reduce((a,b)=>a+b,0)/estimates.length;
  summary.readings.push({label:'Public Reading Calculation',coilConstantUT:k,estimatesUT:estimates,fieldUT:field});
  note('result','Use the forward and reverse tangent differences and average the two estimates. The horizontal background field is about '+field.toFixed(2)+' μT',true,6);
  yield {action:'answer',field};
 }
 const iterator=actions();
 return {next:()=>iterator.next().value??null};
}
