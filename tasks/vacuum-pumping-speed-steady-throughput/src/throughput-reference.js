import {compactReference} from './reference-compact.js';
import {THROUGHPUT_FRONT as REFERENCE_FRONT} from './throughput-geometry.js';
import {referenceTools} from '../shared/bench-metrology.js';
import {throughputPlateView,throughputPressureView,throughputCounterView,throughputTubeView,throughputReferenceView,throughputWitnessView} from './throughput-geometry.js';
import {flowFromTransit,speedFromSteadyPoints} from './throughput-physics.js';

// Offline author reduction only. These functions are not instrument controls,
// displays or Agent tools; all inputs below are copied from visible readings.
function solve3(matrix,rhs) {
 const rows=matrix.map((r,i)=>[...r,rhs[i]]);
 for(let j=0;j<3;j++) {
  let pivot=j;for(let i=j+1;i<3;i++)if(Math.abs(rows[i][j])>Math.abs(rows[pivot][j]))pivot=i;
  [rows[j],rows[pivot]]=[rows[pivot],rows[j]];
  const d=rows[j][j];if(Math.abs(d)<1e-15)throw Error('Unresolved calibration span');
  for(let k=j;k<4;k++)rows[j][k]/=d;
  for(let i=0;i<3;i++)if(i!==j){const v=rows[i][j];for(let k=j;k<4;k++)rows[i][k]-=v*rows[j][k];}
 }
 return rows.map(r=>r[3]);
}
export function fitNonidealSteady(points,Pc,marked) {
 const fit=(bg,transition)=>{
  const xs=points.map(r=>[1,r.pressurePa,1/(r.pressurePa+transition)]),
   ys=points.map(r=>r.pressurePa*293.15/(r.temperatureK??293.15)/(r.throughputPaLps+bg));
  const A=Array.from({length:3},()=>[0,0,0]),b=[0,0,0];
  for(let i=0;i<xs.length;i++)for(let j=0;j<3;j++){b[j]+=xs[i][j]*ys[i];for(let k=0;k<3;k++)A[j][k]+=xs[i][j]*xs[i][k];}
  let coeff;try{coeff=solve3(A,b);}catch{return {loss:Infinity,bg,transition};}let loss=0;
  for(let i=0;i<xs.length;i++)loss+=(xs[i].reduce((v,x,j)=>v+x*coeff[j],0)-ys[i])**2;
  if(coeff.some(c=>c<=0))loss+=1e3;
  return {loss,coeff,bg,transition};
 };
 const upper=Math.max(2,.5*Math.max(...points.map(p=>p.throughputPaLps)));
 const profile=transition=>{
  let best=fit(0,transition);
  for(let i=1;i<=200;i++){const r=fit(upper*i/200,transition);if(r.loss<best.loss)best=r;}
  let lo=Math.max(0,best.bg-upper/100),hi=Math.min(upper,best.bg+upper/100);
  for(let i=0;i<35;i++){const a=lo+(hi-lo)/3,b=hi-(hi-lo)/3;if(fit(a,transition).loss<fit(b,transition).loss)hi=b;else lo=a;}
  return fit((lo+hi)/2,transition);
 };
 let result;
 if(Pc!==null)result=profile(Pc);
 else {
  const scale=Math.max(...points.map(r=>r.pressurePa));
  let best={loss:Infinity},bestLog=0;
  for(let i=0;i<=160;i++) {
   const log=-7+i*14/160,r=profile(scale*Math.exp(log));
   if(r.loss<best.loss){best=r;bestLog=log;}
  }
  let lo=bestLog-.1,hi=bestLog+.1;
  for(let i=0;i<40;i++){const a=lo+(hi-lo)/3,b=hi-(hi-lo)/3;if(profile(scale*Math.exp(a)).loss<profile(scale*Math.exp(b)).loss)hi=b;else lo=a;}
  result=profile(scale*Math.exp((lo+hi)/2));
 }
 const [A,B,C]=result.coeff;
 return {...result,speed:1/(A+B*marked+C/(marked+result.transition))};
}
export function fitGaugePlay(rows) {
 const fit=h=>{
  const xs=rows.map(r=>{const x=r.p+r.branch*h;return [1,x,x*x];});
  const A=Array.from({length:3},()=>[0,0,0]),b=[0,0,0];
  for(let i=0;i<xs.length;i++)for(let j=0;j<3;j++){b[j]+=xs[i][j]*rows[i].y;for(let k=0;k<3;k++)A[j][k]+=xs[i][j]*xs[i][k];}
  const coefficients=solve3(A,b);
  return {halfWidthPa:h,coefficients,loss:xs.reduce((s,x,i)=>s+(x.reduce((v,t,j)=>v+t*coefficients[j],0)-rows[i].y)**2,0)};
 };
 const upper=(Math.max(...rows.map(r=>r.p))-Math.min(...rows.map(r=>r.p)))/4;
 let best=fit(0);for(let i=1;i<=300;i++){const r=fit(upper*i/300);if(r.loss<best.loss)best=r;}
 let lo=Math.max(0,best.halfWidthPa-upper/150),hi=Math.min(upper,best.halfWidthPa+upper/150);
 for(let i=0;i<50;i++){const a=lo+(hi-lo)/3,b=hi-(hi-lo)/3;if(fit(a).loss<fit(b).loss)hi=b;else lo=a;}
 return fit((lo+hi)/2);
}

export function createThroughputPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,front,wait}=referenceTools(state,renderer,view),read=()=>readDisplay();
 const flowView=()=>({target:[245,-113,133],horizontal:0,vertical:48,zoom:2.2});
 let lastPose=null;
 let calibration=null,halfWidthPa=0,vapourPa=0,inletOpening=0;
 function* photo(pose) {
  const key=JSON.stringify(pose);if(key===lastPose)return;
  let action;
  try {action=camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);}
  catch {yield front();lastPose=null;action=camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);}
  yield action;lastPose=key;
 }
 function* hit(id,action,turns) {
  let command;
  try {command=camera.hit(id,action,turns);}
  catch {yield front();lastPose=null;command=camera.hit(id,action,turns);}
  yield command;
 }
 function* picture(name,caption,pose) {note(name,caption);yield* photo(pose);}
 function scale() {const r=renderer.scaleReading(view());if(!r)throw Error('Visible meniscus pixels required');return r.volumeMl;}
 function* transitUntil(target) {
  let previous=scale(), rate=null;
  for(let i=0;previous<target;i++) {
   if(i>=120)throw Error('Unresolved observed film transit');
   const seconds=rate>0?Math.max(8,Math.min(120,.95*(target-previous)/rate)):8;
   yield wait(seconds);
   const current=scale();rate=(current-previous)/seconds;previous=current;
  }
 }
 function pressure() {
  const r=read();if(r.pressurePa===null)return null;
  if(!calibration)return r.pressurePa;
  const y=r.pressurePa,[a,b,c]=calibration;
  return 2*(y-a)/(b+Math.sqrt(b*b+4*c*(y-a)))+halfWidthPa;
 }
 function* source(index) {
  yield* hit('source','turn',(index-read().gaugeSource)/5);
  yield* photo(throughputPressureView());yield wait(120);
 }
 function* calibrate() {
  yield* picture('st-references','Marked values of the pressure standards',throughputReferenceView());
  const rows=[];
  if(read().coupled) {
   const indices=[1,2,3,4,3,2,1];
   for(let i=0;i<indices.length;i++) {
    yield* source(indices[i]);
    const r=read(),p=r.referencePa[indices[i]-1],y=r.pressurePa;
    if(i>0)rows.push({p,y,branch:i<=3?-1:1,indicationPa:r.pressurePa,headTemperatureK:r.headTemperatureK});
    note('st-calibration-'+i,'Manually selecting the reference, bridge original readings, temperature, and loading direction');
   }
   const fit=fitGaugePlay(rows);calibration=fit.coefficients;halfWidthPa=fit.halfWidthPa;
   summary.readings.push({kind:'manual-CDG-calibration',rows,...fit});
   yield* source(0);return;
  }
  for(let i=0;i<3;i++) {
   yield* hit('source','press');yield* photo(throughputPressureView());yield wait(120);
   const r=read(),p=r.referencePa[i],y=r.pressurePa;
   rows.push({p,y,indicationPa:r.pressurePa,headTemperatureK:r.headTemperatureK});
   note('st-calibration-'+i,'Reference pressure, original bridge reading, and meter head temperature');yield* photo(throughputPressureView());
  }
  calibration=solve3(rows.map(r=>[1,r.p,r.p*r.p]),rows.map(r=>r.y));
  summary.readings.push({kind:'manual-CDG-calibration',rows,coefficients:calibration});
  yield* hit('source','press');yield* photo(throughputPressureView());yield wait(120);
 }
 function* humidity() {
  yield* hit('humidityRef','press');yield* photo(flowView());yield wait(24);
  const wet=read();
  note('st-wet-reference','Read the pressure of the manually admitted moist gas sample.');
  yield* hit('humidityRef','press');yield* photo(flowView());yield wait(24);
  const dry=read();
  vapourPa=wet.referenceCellPa-dry.referenceCellPa*wet.meterTemperatureK/dry.meterTemperatureK;
  summary.readings.push({kind:'manual-condensation-reference',wetPressurePa:wet.referenceCellPa,
   dryPressurePa:dry.referenceCellPa,wetTemperatureK:wet.meterTemperatureK,dryTemperatureK:dry.meterTemperatureK,vapourPa});
  note('st-dry-reference','Isolation pressure of the sample from the cold surface');
  yield* hit('humidityRef','press');
 }
 function* settled() {
  if(read().coupled) {
   yield* photo(throughputWitnessView());
   let prev=read(),stable=0;
   for(let i=0;stable<2;i++) {
    if(i>=24)throw Error('Side vessel and quartz witness did not settle');
    yield wait(120);const now=read();
    const dw=(now.quartzReferenceHz-now.quartzWallHz)-(prev.quartzReferenceHz-prev.quartzWallHz);
    stable=Math.abs(now.sidePressurePa-prev.sidePressurePa)<=.010&&Math.abs(dw)<=.12&&
     Math.abs(now.temperatureK-prev.temperatureK)<=.02&&Math.abs(now.sideTemperatureK-prev.sideTemperatureK)<=.02?stable+1:0;
    prev=now;
   }
   summary.readings.push({kind:'manual-storage-stability',sidePressurePa:prev.sidePressurePa,
    quartzReferenceHz:prev.quartzReferenceHz,quartzWallHz:prev.quartzWallHz,
    temperatureK:prev.temperatureK,sideTemperatureK:prev.sideTemperatureK});
   return;
  }
  yield* photo(throughputPressureView());
  let prev=pressure(),stable=0;
  for(let i=0;stable<2;i++) {
   if(i>=40)throw Error('Raw pressure did not settle');yield wait(15);
   const now=pressure();stable=now!==null&&prev!==null&&Math.abs(now-prev)<=.008?stable+1:0;prev=now;
  }
 }
 function* point(name,opening) {
  // Continue the same monotone valve approach; its previous setting was
  // established by the preceding public turn, so resetting is redundant.
  yield* hit('inlet','turn',4*(opening-inletOpening));inletOpening=opening;
  for(let i=0;!read().launchReady;i++){if(i>=180)throw Error('Previous film did not exit');yield wait(5);}
  yield* settled();
  let basePressurePa=null;
  if(read().coupled){yield* photo(flowView());basePressurePa=read().meterPressurePa;}
  yield* hit('film','press');yield* photo(flowView());
  // Volumes are read from the visible scale, not from the gas model. The
  // operator chooses both clock edges; there are no optical-gate timestamps.
  yield* transitUntil(.8);
  const volumeA=scale();
  note('st-'+name+'-start','Read the initial soap-film scale mark and start the timer.');
  yield* hit('meterClock','press');
  let startMeter=null;
  if(read().coupled){yield* photo(flowView());startMeter=read();}
  yield* photo(flowView());
  yield* transitUntil(3.8);
  yield* photo(throughputTubeView());
  const volumeB=scale();
  note('st-'+name+'-end','Read the final soap-film scale mark and stop the timer.');
  yield* hit('meterClock','press');
  yield* photo(flowView());
  const m=read();
  const tm=startMeter?(startMeter.meterTemperatureK+m.meterTemperatureK)/2:m.meterTemperatureK;
  let throughputPaLps=flowFromTransit(m.meterPressurePa,volumeB-volumeA,m.meterClockS)*(m.nonideal?(m.coupled?293.15:m.temperatureK)/tm:1);
  if(m.coupled)throughputPaLps*=1-vapourPa/m.meterPressurePa;
  summary.readings.push({kind:name+'-primary-flow',volumeA,volumeB,intervalS:m.meterClockS,meterPressurePa:m.meterPressurePa,
   ...(startMeter?{startMeterTemperatureK:startMeter.meterTemperatureK,basePressurePa}: {}),
   meterTemperatureK:m.meterTemperatureK??m.temperatureK,throughputPaLps});
  yield* settled();
  let temperatureK=293.15;
  if(read().coupled) {
   temperatureK=read().temperatureK;
   yield* source(1);yield* source(0);
  }
  const a={timeS:read().timeS,indicationPa:read().pressurePa,headTemperatureK:read().headTemperatureK,pressurePa:pressure()};yield wait(15);
  const b={timeS:read().timeS,indicationPa:read().pressurePa,headTemperatureK:read().headTemperatureK,pressurePa:pressure()};
  if(a.pressurePa<1||b.pressurePa>100||Math.abs(a.pressurePa-b.pressurePa)>.008)throw Error('A quiet in-range pressure pair is required');
  const p=(a.pressurePa+b.pressurePa)/2;
  if(m.coupled)throughputPaLps*=(basePressurePa**2-p*p)/(m.meterPressurePa**2-p*p)*
   (1-vapourPa/basePressurePa)/(1-vapourPa/m.meterPressurePa);
  const result={pressurePa:p,throughputPaLps,...(m.coupled?{temperatureK}: {})};
  summary.readings.push({kind:name+'-equilibrium',samples:[a,b],...result});
  return result;
 }
 function* run() {
  note('st-overview','Manual Valves, Original Pressure, and Soap Film Volume Scale',false,4);
  yield* picture('st-mark','pressure mark',throughputPlateView());
  if(!read().pump)yield* hit('pump','press');yield* hit('valve','turn',4);yield* hit('inlet','turn',-4);yield* hit('zero','press');
  // Let the observed side-vessel and quartz-witness stability test determine
  // the warm-up time, instead of adding an unconditional pre-soak.
  // The uncoupled legacy form has no quartz/side-vessel stability channel.
  if(read().nonideal && !read().coupled)for(let i=0;i<18;i++)yield wait(120);
  if(read().nonideal)yield* calibrate();
  if(read().coupled)yield* humidity();
  const points=[];
  const openings=read().nonideal?[.26,.34,.42,.50,.58,.66]:[.32,.54];
  for(let i=0;i<openings.length;i++)points.push(yield* point('point-'+i,openings[i]));
  const mark=read().markedPa;
  if(!points.some(p=>p.pressurePa<mark)||!points.some(p=>p.pressurePa>mark))throw Error('No marked-pressure bracket');
  const reduction=read().nonideal?fitNonidealSteady(points,null,mark):{speed:speedFromSteadyPoints(points[0],points[1])};
  const speed=reduction.speed;summary.readings.push({kind:'manual-reduction',points,reduction});
  summary.controls={positive:{speed,expectedSuccess:true},wrong:{speed:speed*1.2,expectedSuccess:false}};
  note('st-result','Final pressure reading and measurement submission',true,6);yield {action:'answer',speed};
 }
 const it=run();return compactReference(it,view,REFERENCE_FRONT);
}
