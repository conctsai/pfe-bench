import {referenceTools} from '../shared/bench-metrology.js';
import {reduceVectorPeriods,calibrateOptics,opticalAngle} from './period-analysis.js';
import {periodCoilView,periodCoilStandardView,periodTimerView,periodCurrentView,periodControlsView} from './period-render.js';

export function createPeriodPolicy(state,renderer,view,read){
 const {camera,summary,note,front,wait}=referenceTools(state,renderer,view);
 state.referenceChapters=summary.chapters;
 function* photo(name,caption,pose){
  yield front();note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 // Every value below is a single quantized cursor read after a public turn.
 // The record itself is never accessed by the reference.
 function* cursorEdges(baseline,step,count=4){
  const span=read().scope.spanS,edges=[];let previous=null;
  for(let time=0;time<=span+1e-9;time+=step){
   const r=read().scope;
   yield camera.hit('cursor','turn',(Math.min(time,span)-r.cursorTimeS)/span*10);
   const q=read().scope;
   if(q.cursorV===null)throw Error('Cursor outside acquired record');
   const point={t:q.cursorTimeS,v:q.cursorV-baseline};
   if(previous&&previous.v>0&&point.v<=0){
    edges.push(previous.t+(point.t-previous.t)*previous.v/(previous.v-point.v));
    if(edges.length===count)return edges;
   }
   previous=point;
  }
  throw Error('Insufficient visible oscillations in record');
 }
 function* sample(time){
  const r=read().scope;
  yield camera.hit('cursor','turn',(time-r.cursorTimeS)/r.spanS*10);
  return {t:read().scope.cursorTimeS,v:read().scope.cursorV};
 }
 function* actions(){
  note('overview','Manual raw measurements of the coupled apparatus.',false);
  note('coil','The skewed copper windings move on symmetric spacing slides.');yield camera.lookAt(periodCoilView().target,periodCoilView().horizontal,periodCoilView().vertical,periodCoilView().zoom);
  yield* photo('coil-standard','Native winding count and diameter on the coil support.',periodCoilStandardView());
  yield front();yield camera.hit('current','turn',-20);
  if(read().power)yield camera.hit('power','press');
  if(!read().damper)yield camera.hit('damper','press');
  yield wait(40);
  yield camera.hit('meter','turn',1);
  yield* photo('meter-zero','The same ammeter observes its disconnected zero branch.',periodCurrentView());
  const iz=read().currentA;
  yield front();yield camera.hit('meter','turn',1);const im=read().currentA;
  yield camera.hit('meter','turn',1);
  yield* photo('meter-reference','Independent current sources of 0.1000 A and 0.2000 A were observed through the same readout meter.',periodCurrentView());
  const ip=read().currentA;
  const cq=((ip-iz)-2*(im-iz))/.02,ig=((im-iz)-cq*.01)/.1;
  const inverseMeter=v=>{const u=v-iz;return (-ig+Math.sqrt(ig*ig+4*cq*u))/(2*cq);};
  summary.readings.push({stage:'ammeter standards',zero:iz,middle:im,high:ip,quadratic:cq,gain:ig});
  yield front();yield camera.hit('meter','turn',-3);
  const mirrors=[];yield camera.hit('optical','turn',3);
  for(const [j,angle] of [-15,-7.5,7.5,15].entries()){
   yield camera.hit('referenceAngle','turn',(angle-read().referenceAngleDeg)/2);
   yield* photo('mirror-'+j,'Manually positioned independent mirror standard.',periodCurrentView());
   const voltage=read().opticalV;
   if(voltage===null)throw Error('Reference mirror has no visible optical signal');
   mirrors.push({voltageV:voltage,angleDeg:read().referenceAngleDeg});yield front();
  }
  const optics=calibrateOptics(mirrors);
  yield camera.hit('optical','turn',-3);
  yield camera.hit('channel','turn',1);yield camera.hit('gain','turn',-1);
  yield camera.hit('timebase','turn',-1);yield camera.hit('timebase','turn',1);
  yield camera.hit('arm','press');yield wait(11);
  yield* photo('clock','Manual raw cursor readings on the certified one-hertz reference.',periodTimerView());
  const clockEdges=yield* cursorEdges(0,.25,3),clockGain=(clockEdges[2]-clockEdges[0])/2;
  yield front();yield camera.hit('channel','turn',-1);yield camera.hit('gain','turn',-1);
  yield camera.hit('timebase','turn',2);yield camera.hit('pressure','turn',-4);
  if(!read().power)yield camera.hit('power','press');
  let setting=0;const data=[];
  const conditions=[[-18,0,154],[-18,.15,144],[0,.1,154],[18,0,144],[18,.15,154]];
  for(let j=0;j<conditions.length;j++){
   const [az,I,spacing]=conditions[j];yield front();
   if(!read().damper)yield camera.hit('damper','press');
   yield camera.hit('azimuth','turn',(az-read().azimuthDeg)/4);
   yield camera.hit('current','turn',(Math.abs(I)-setting)/.025);setting=Math.abs(I);
   yield camera.hit('spacing','turn',(spacing-read().separationMM)/2);
   if(read().polarity!==(I<0?-1:1))yield camera.hit('reverse','press');
   yield wait(120);yield wait(120);
   yield* photo('geometry-'+j,'Coil spacing, anchor reference and pressure on mechanical gauges.',periodControlsView());
   const mechanical=read();
   const d=mechanical.separationMM/1000,R=.140;
   const k=1e6*4*Math.PI*1e-7*18*R**2/(R**2+d*d/4)**1.5;
   yield* photo('static-'+j,'Instantaneous optical voltage and signed ammeter indication before excitation.',periodCurrentView());
   const equilibrium=read();
   if(equilibrium.opticalV===null)throw Error('Equilibrium spot is outside the optical receiver');
   const angleDeg=opticalAngle(equilibrium.opticalV,optics);
   const currentA=inverseMeter(equilibrium.currentA);
   yield front();yield camera.hit('offset','turn',(Math.round(equilibrium.opticalV*10)/10-read().scope.offsetV)/.1);
   yield camera.hit('damper','press');yield camera.hit('pulse','press');yield wait(.25);
   yield camera.hit('arm','press');yield wait(55);
   yield* photo('trace-'+j,'Manually triggered optical record; one cursor sample is read at a time.',periodTimerView());
   const edges=yield* cursorEdges(equilibrium.opticalV,1.6);
   const indicatedPeriod=(edges[3]-edges[0])/3;
   const amplitudes=[];
   for(const edge of [edges[0],edges[2]]){
    const point=yield* sample(edge+indicatedPeriod/4);
    amplitudes.push({t:point.t/clockGain,a:Math.abs(opticalAngle(point.v,optics)-angleDeg)});
   }
   const decayPerS=Math.log(amplitudes[0].a/amplitudes[1].a)/(amplitudes[1].t-amplitudes[0].t);
   data.push({azimuthDeg:equilibrium.azimuthDeg,angleDeg,currentA,coilConstantUT:k,
    anchorDeg:mechanical.anchorDeg,headTemperatureC:equilibrium.headTemperatureC,
    decayPerS,periodS:indicatedPeriod/clockGain});
  }
  const fit=reduceVectorPeriods(data);
  note('result','Public raw readings give horizontal field '+fit.fieldUT.toFixed(3)+' uT.',true,6);
  yield {action:'answer',field:fit.fieldUT};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
