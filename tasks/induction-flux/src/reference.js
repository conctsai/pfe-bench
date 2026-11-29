import {calibrateUnknownTap,undoTap,fitDecay,decayingMoment} from './circuit.js';
import {referenceTools} from '../shared/bench-metrology.js';
import {G,meterView,railView,standardView} from './geometry.js';

export function createPolicy(state,renderer,view,read) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 let baseline=null,captureStart=0;const bias=t=>baseline.intercept+baseline.slope*t;
 const setTarget=x=>turnTo('position',x,()=>read().targetMM,G.rail.pitch);
 function* photo(name,pose=meterView(state)) {
  yield front();note(name,'');
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* source(mode) {
  yield front();
  while(read().inputMode!==mode)yield camera.hit('input','press');
 }
 function* cursors(settings,label) {
  yield* photo(label+'-cursor');
  const points=[];
  for(const time of settings) {
   yield* turnTo('cursor',time,()=>read().cursor.settingS,1);
   const c=read().cursor;
   if(c.timeS===null||![c.voltageMV,c.witnessMV].every(Number.isFinite))
    throw Error('Selected raw cursor reading unavailable');
   points.push({timeS:c.timeS,voltageMV:c.voltageMV,witnessMV:c.witnessMV,biasMV:bias(captureStart+c.timeS)});
  }
  if(read().record?.active||read().record?.overload)throw Error('Capture incomplete or clipped');
  summary.readings.push({label,manualCursorReadings:points});
  return points;
 }
 function* capture(target,settings,label) {
  yield front();yield* setTarget(target);
  captureStart=read().clockS;yield camera.hit('arm','press');yield camera.hit('run','press');yield wait(3.6);
  yield* photo(label+'-wave');
  yield wait(read().gateS-3.6+.1);
  if(read().running||Math.abs(read().positionMM-target)>.05)throw Error('Carriage did not reach marked endpoint');
  return yield* cursors(settings,label);
 }
 function* actions() {
  yield* photo('coil',railView(state));
  const N=read().turns,sign=read().sign;
  yield* photo('standard',standardView(state));
  const M=read().mutualMH/1000;
  yield front();if(!read().power)yield camera.hit('power','press');
  while(read().rangeMV!==400)yield camera.hit('range','press');
  yield* turnTo('speed',30,()=>read().speedMMS,G.speed.pitch);
  yield* turnTo('gate',24,()=>read().gateS,G.gate.pitch);
  // Warm-up is measured through the same U input. No independent Z channel.
  yield* source('ZERO');yield* photo('baseline');const zeros=[];
  for(let j=0;j<7;j++){yield wait(30);const m=read();if(j>=3)zeros.push({t:m.clockS,v:m.voltageMV});}
  const mt=zeros.reduce((v,r)=>v+r.t,0)/zeros.length,mv=zeros.reduce((v,r)=>v+r.v,0)/zeros.length;
  const slope=zeros.reduce((v,r)=>v+(r.t-mt)*(r.v-mv),0)/zeros.reduce((v,r)=>v+(r.t-mt)**2,0);
  baseline={slope,intercept:mv-slope*mt};summary.readings.push({kind:'observed-zero-drift',zeros,baseline});
  const rows=[];
  for(const mode of ['+20','+40','-20','-40','+60','-60','+80','-80']) {
   yield* source(mode);yield wait(12);
   yield* photo('reference-'+mode);
   for(let j=0;j<2;j++) {
    if(j)yield wait(.035);
    const m=read();
    if(m.overload)throw Error('Reference reading clipped');
    rows.push({referenceMV:m.referenceMV,voltageMV:m.voltageMV,biasMV:bias(m.clockS)});
   }
  }
  const calibration=calibrateUnknownTap(rows);
  summary.readings.push({signedReferenceReadings:rows,calibration});
  yield front();while(read().rangeMV!==100)yield camera.hit('range','press');
  yield* source('ZERO');yield wait(24);
  yield front();
  // Resolve the fast standard pulse densely, then sample the slow decay.
  const tailSettings=[8.5,9,10,12,14,16,20,24];
  const standardSettings=[...Array.from({length:21},(_,j)=>j*.1),
   ...Array.from({length:24},(_,j)=>2.25+j*.25),...tailSettings];
  const forwardSettings=[...Array.from({length:27},(_,j)=>j*.3),8,...tailSettings];
  const witness=yield* capture(180,Array.from({length:17},(_,j)=>1.5*j),'zero');
  let cross=0,square=0;
  for(const p of witness) {
   cross+=undoTap(p.voltageMV,p.biasMV,calibration)*p.witnessMV;
   square+=p.witnessMV*p.witnessMV;
  }
  if(square<.01)throw Error('Motor witness reference is not excited');
  const ratio=cross/square;
  summary.readings.push({returnRatio:ratio});
  const corrected=raw=>raw.map(p=>({timeS:p.timeS,
   voltageMV:undoTap(p.voltageMV,p.biasMV,calibration)-ratio*p.witnessMV}));
  yield front();yield* setTarget(0);yield camera.hit('run','press');yield wait(24);yield wait(24);
  yield* source('M');yield wait(24);
  yield* photo('standard-current-before');
  const initialI=read().standardCurrentMA/1000;
  const standard=yield* capture(0,standardSettings,'mutual');
  const finalI=read().standardCurrentMA/1000,standardPoints=corrected(standard);
  const decay=fitDecay(standardPoints,4);
  const standardFit=decayingMoment(standardPoints,4,decay.tauS),standardMoment=standardFit.moment;
  if(finalI-initialI<.05||Math.abs(standardMoment)<1)throw Error('Mutual standard not excited');
  summary.readings.push({initialMA:initialI*1000,finalMA:finalI*1000,standardMoment,
   standardTail:standardFit.decay});
  yield* source('COIL');yield wait(24);yield wait(24);
  const forward=yield* capture(180,forwardSettings,'forward');
  const forwardFit=decayingMoment(corrected(forward),8,decay.tauS),forwardMoment=forwardFit.moment;
  const fluxChange=1e6*M*(finalI-initialI)*forwardMoment/(standardMoment*sign*N);
  summary.readings.push({forwardMoment,forwardTail:forwardFit.decay,fluxChange});
  note('result','',true,3);
  yield {action:'answer',fluxChange};
 }
 const iterator=actions();
 return {next:()=>iterator.next().value??null};
}
