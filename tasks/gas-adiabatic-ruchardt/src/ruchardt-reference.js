import {referenceTools} from '../shared/bench-metrology.js';
import {tubeView,launchView,timingView,barometerView,headView,opticsView,
 plenumView} from './ruchardt-render.js';

// Author-side arithmetic on individual native readings, never an instrument
// feature. No specimen geometry, electronics constants or private truth enter.
export function calibrateManualReadings({zero,plus,minus,head,clock,step,marks}) {
 const L=plus.carriageMm,u0=zero.u1V,up=plus.u1V-u0,um=minus.u1V-u0;
 const b=-(up+um)/(L*(up-um)),k=up*(1+b*L)/L;
 const pickup=(plus.u2V-minus.u2V)/(plus.u1V-minus.u1V);
 const offset=zero.u2V-pickup*u0;
 if(head.waterC!==20)throw Error('Water reference temperature outside tabulated value');
 const waterDensity=998.2; // Pure water at the observed 20.0 C.
 const gain=(head.u2V-offset-pickup*head.u1V)/(waterDensity*9.80665*head.headMm*.001);
 const clockFactor=(Math.PI-Math.asin(clock.u2V/marks.referenceAmplitudeV))/
  (2*Math.PI*marks.referenceHz*clock.timeS);
 const responseS=-(step[1].timeS-step[0].timeS)*clockFactor/
  Math.log((head.u2V-step[1].u2V)/(head.u2V-step[0].u2V));
 if(!Number.isFinite(responseS)||responseS<=0)throw Error('Unresolved reference step');
 return {u0,b,k,pickup,offset,gain,clockFactor,responseS,ambientPa:marks.ambientKPa*1000};
}

export function reduceManualReadings({calibration:c,staticPlus,staticMinus,baseline,raw}) {
 const pressure=r=>c.ambientPa+(r.u2V-c.offset-c.pickup*r.u1V)/c.gain;
 const pp=pressure(staticPlus),pm=pressure(staticMinus),P0=pressure(baseline);
 const volumePerMm=(pm-pp)/(pp*staticPlus.carriageMm-pm*staticMinus.carriageMm);
 const h=(raw.at(-1).timeS-raw[0].timeS)/(raw.length-1)*c.clockFactor;
 const values=raw.map((r,i)=>{
  const delta=r.u1V-c.u0,x=delta/(c.k-c.b*delta),V=1+volumePerMm*x;
  if(i<2||i>raw.length-3)return {V};
  const slope=(-raw[i+2].u2V+8*raw[i+1].u2V-8*raw[i-1].u2V+raw[i-2].u2V)/(12*h);
  const P=c.ambientPa+(r.u2V+c.responseS*slope-c.offset-c.pickup*r.u1V)/c.gain;
  return {V,P,f:1-P0/(P*V)};
 });
 function interval(a,z){
  let integral=values[a].f+values[z].f;
  for(let i=a+1;i<z;i++)integral+=(i-a)%2?4*values[i].f:2*values[i].f;
  return {v:Math.log(values[z].V/values[a].V),p:Math.log(values[z].P/values[a].P),q:integral*h/3};
 }
 const a=interval(2,8),z=interval(8,22),det=a.v*z.q-z.v*a.q;
 if(Math.abs(det)<1e-12)throw Error('Insufficient independent pressure/volume intervals');
 const gamma=(-a.p*z.q+z.p*a.q)/det,thermalRate=(-a.v*z.p+z.v*a.p)/det;
 return {gamma,thermalRate,volumePerMm,responseS:c.responseS,clockFactor:c.clockFactor};
}

export function createRuchardtPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 state.referenceChapters=summary.chapters;
 const read=()=>readDisplay();
 function* photo(name,caption,pose){
  yield front();note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* scope(){yield* photo('raw','Individually selected voltage/time display',timingView());}
 function* carriage(mm){
  yield front();yield* turnTo('displace',mm,()=>read().carriageMm,read().pitchMm);
  yield* photo('scale','Carriage pointer and millimetre graduations',launchView());
 }
 function* source(index){
  yield front();yield camera.hit('live','press');
  yield camera.hit('source','turn',index-read().sourceIndex);
  yield wait(.24);yield* scope();
 }
 function* cursor(index){
  yield* turnTo('cursor',index,()=>read().index,1);
  if(!read().valid)throw Error('Cursor not yet recorded');
  const d=read();summary.readings.push({stage:'selected raw cursor',...d});
  return d;
 }
 function* capture(){
  yield front();
  if(!read().held){
   yield* photo('scale','Sphere on actual millimetre scale',tubeView());
   const catchMm=Math.round(read().ballMm)/2;
   yield* carriage(catchMm);yield front();
   if(!read().catchArmed)yield camera.hit('latch','press');
   yield wait(2.4);
   if(!read().held)throw Error('Sphere did not cross magnetic catch');
  }
 }
 function* staticReading(mm){
  yield front();yield camera.hit('live','press');
  yield* carriage(mm);yield wait(.24);yield* scope();
  return read();
 }
 function* actions(){
  note('overview','Physical apparatus',false);
  yield* photo('ambient','Absolute ambient pressure',barometerView());
  const marks=read();
  yield front();yield camera.hit('optics','pick');
  yield {action:'move',right:0,down:15,lift:0};
  yield {action:'rotate',pitch:2,yaw:0,roll:0};
  yield {action:'release'};
  yield* photo('optics','Actual optical-head pose',opticsView());
  yield* capture();yield* carriage(0);yield* source(1);
  const zero=read(),plus=yield* staticReading(20),minus=yield* staticReading(-20);
  yield* carriage(0);yield front();yield camera.hit('head','turn',10-read().headMm);
  yield* photo('head','Physical water column and thermometer',headView());
  yield* source(2);const head=read();
  yield* source(3);yield front();
  yield camera.hit('timebase','turn',-2);yield camera.hit('sync','press');yield camera.hit('arm','press');
  yield wait(.6);yield* scope();const clock=yield* cursor(48);
  yield* source(1);yield front();yield camera.hit('arm','press');
  yield camera.hit('source','turn',1);yield wait(.6);yield* scope();
  const step=[yield* cursor(6),yield* cursor(18)];
  const calibration=calibrateManualReadings({zero,plus,minus,head,clock,step,marks});
  summary.readings.push({stage:'author calibration readings',zero,plus,minus,head,clock,step,marks});
  yield* source(0);
  const estimates=[];
  for(const [branch,amplitude] of [[true,26],[false,16]]){
   yield* capture();yield* carriage(0);
   if(read().extraOpen!==branch){
    yield front();yield camera.hit('plenum','press');
    yield* photo('plenum','Actual valve handle',plenumView());
   }
   const staticPlus=yield* staticReading(30),staticMinus=yield* staticReading(-30);
   const baseline=yield* staticReading(0);
   summary.readings.push({stage:'quasistatic raw readings',staticPlus,staticMinus,baseline});
   yield* carriage(amplitude);yield wait(.24);
   yield front();yield camera.hit('arm','press');yield camera.hit('latch','press');
   yield* photo('motion','Free sphere',tubeView());
   yield wait(.6);yield* scope();
   const raw=[];
   for(let index=0;index<=240;index+=10)raw.push(yield* cursor(index));
   estimates.push(reduceManualReadings({calibration,staticPlus,staticMinus,baseline,raw}));
  }
  const gamma=estimates.reduce((s,r)=>s+r.gamma,0)/estimates.length;
  summary.readings.push({stage:'author calculator result',calibration,estimates,gamma});
  note('result','Measured heat-capacity ratio '+gamma.toFixed(4),true,5.5);
  yield {action:'answer',gamma};
 }
 const iterator=actions();
 return {next:()=>iterator.next().value??null};
}
