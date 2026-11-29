// Author-assisted native optical centroids (6 um), clock and voltmeters.
// Identity association is the only private assistance. No truth charge, radius,
// velocity, integer multiplicity, equilibrium voltage or score is read here.
import {referenceTools} from '../shared/bench-metrology.js';
import {OPTICS} from './geometry.js';
import {lineSlope,commonCharge} from './physics.js';
import {reversalCharge,suspensionCharge} from './design-physics.js';
import {measurementView,calibrationView,supplyView} from './design-render.js';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
class Lost extends Error {}

export function createDesignPolicy(state,renderer,getView,read) {
 const a=read.apparatus,reversing=a.id==='field-reversal',tools=referenceTools(state,renderer,getView),{camera,summary}=tools;
 let known=null,measurements=[],fit=null,complete=false,attempts=0;
 const report=()=>complete?structuredClone({kind:'author-assisted native reticle / stopwatch / plate voltmeter',design:a.id,known,measurements,fit}):null;
 const noted=new Set();
 const note=(name,caption,after=false)=>{if(!noted.has(name)){noted.add(name);tools.note(a.id+'-'+name,caption,after,3.4);}};
 const click=(id,action='press',turns)=>camera.hit(id,action,turns);
 function* view(v){yield camera.lookAt(v.target,v.horizontal,v.vertical,v.zoom);}
 function* front(){yield {action:'front'};}
 function* wait(seconds){while(seconds>1e-8){const dt=Math.min(2,seconds);yield {action:'wait',seconds:dt};seconds-=dt;}}
 function* voltage(V){
  const wanted=Math.round(clamp(V,a.minV,a.maxV)/a.resolution)*a.resolution;
  for(let n=0;Math.abs(wanted-read.bias())>a.resolution*.51;n++){
   if(n>8)throw Error('Bias knob did not reach setting');
   const diff=wanted-read.bias(),fine=Math.abs(diff)<2;
   yield click(fine?'voltage:fine':'voltage:coarse','turn',clamp(diff/(fine?a.fine:a.coarse),-20,20));
  }
 }
 function sample(id){const p=read.spot(id);if(!p)throw new Lost('Clipped or unresolved spot');return {t:read.clock(),z:(OPTICS.pixels/2-p.v)*OPTICS.field/OPTICS.pixels,u:p.u,v:p.v,V:read.voltage()};}
 function* setFocus(position){yield* front();yield click('focus:coarse','turn',(position-read.controls().focus)/.00005);yield* view(measurementView);}
 function* prepare(){
  yield* front();
  if(reversing){if(read.controls().polarity>0){yield click('polarity');yield* wait(.25);}yield* voltage(500);yield* wait(.2);}
  else if(read.controls().biasEnabled){yield click('field');yield* wait(.1);}
  if(Math.abs(read.controls().stage)>1e-9)yield click('stage','turn',-read.controls().stage/.0001);
  if(read.controls().compression>.05)yield* wait(.35);
  const previous=new Set(read.spots().map(p=>p.id));yield click('spray');yield* view(measurementView);
  const visible=read.spots().filter(p=>!previous.has(p.id)&&p.peak>8).sort((p,q)=>q.peak-p.peak);
  if(!visible.length)throw new Lost('No isolated new droplet');const id=visible[0].id;
  const widths=[];
  for(const focus of [-.0001,0,.0001]){yield* setFocus(focus);const p=read.spot(id);if(!p)throw new Lost('Focus obscured');widths.push(p.sigma*p.sigma);}
  const [l,m,r]=widths,den=l-2*m+r,x=den>1e-6?clamp((l-r)/(2*den),-1.1,1.1):0;
  yield* setFocus(x*.0001);
  if(!measurements.length)note('focus','用可见光斑宽度调焦；标尺每小格 0.10 mm，秒表独立连续计时。');
  return id;
 }
 function* leg(id,sign,edge,kind){
  const points=[sample(id)];
  for(let n=0;n<100;n++){
   const last=points.at(-1);
   if(sign*(last.z-edge)>=0&&points.length>=4){
    if(Math.abs(last.z-points[0].z)<.0005)throw new Lost('Insufficient travel');
    return {kind,points,slope:lineSlope(points),voltage:points.reduce((sum,p)=>sum+p.V,0)/points.length};
   }
   const v=points.length>1?Math.max(.000025,Math.abs(lineSlope(points))):.0007;
   const dt=points.length===1?.2:clamp(.8*Math.abs(edge-last.z)/v,.1,1.8);
   yield* wait(Math.round(dt*1000)/1000);const next=sample(id);if(next.t>last.t)points.push(next);
  }
  throw new Lost('Travel not resolved');
 }
 function* reverse(){yield* front();yield click('polarity');yield* view(measurementView);yield* wait(.25);}
 function* reversal(id){
  const edge=known.gap*.26;
  const pilotDown=yield* leg(id,-1,-edge,'negative pilot');yield* reverse();
  const pilotUp=yield* leg(id,1,edge,'positive pilot');
  const down=-pilotDown.slope,up=pilotUp.slope;
  if(!(down>up&&up>0))throw new Lost('Pilot did not bracket gravity');
  const chosen=Math.abs(pilotUp.voltage)*2*(down-up)/(down+up);
  yield* front();yield* voltage(chosen);yield* view(supplyView);
  if(!measurements.length)note('amplitude','仅由两段有场试测选择幅值；换向时不改动幅值旋钮。');
  yield* front();yield* view(measurementView);
  const legs=[];
  for(let cycle=0;cycle<4;cycle++){
   yield* reverse();const d=yield* leg(id,-1,-edge,'negative');legs.push({...d,cycle:cycle+1});
   if(!measurements.length&&cycle===0)note('negative','负向电场与重力同向：记录多点下降 z(t)，不是无场落速。');
   yield* reverse();const u=yield* leg(id,1,edge,'positive');legs.push({...u,cycle:cycle+1});
   if(!measurements.length&&cycle===0)note('positive','正向等幅电场：记录多点上升 z(t)。两速度之差的一半才是等效无场落速。');
  }
  const average=(key,positive)=>legs.filter(p=>(p.kind==='positive')===positive).reduce((sum,p)=>sum+p[key],0)/4;
  const vd=-average('slope',false),vu=average('slope',true),V=(average('voltage',true)-average('voltage',false))/2;
  if(Math.abs(average('voltage',true)+average('voltage',false))>a.resolution*2)throw new Lost('Unequal field magnitudes');
  return {number:measurements.length+1,protocol:'equal magnitude, both legs in field',V,vd,vu,...reversalCharge(vd,vu,V,known),pilot:[pilotDown,pilotUp],legs};
 }
 function* nullBalance(id){
  const fall=yield* leg(id,-1,-known.gap*.19,'grounded fall'),falls=[fall];let vf=-fall.slope;
  if(!(vf>0))throw new Lost('No resolved free fall');
  if(!measurements.length)note('free-fall','极板接地，按下降标尺与秒表拟合无场落速；随后只找悬浮电压，不测上升速率。');
  // Coarse sign bracketing is for operating the null control, not a charge
  // estimate. Short observations avoid losing a droplet at a bad trial bias.
  let lo=0,hi=null,V=100,bracket=[];
  yield* front();yield* voltage(V);yield click('field');yield* view(measurementView);
  for(let i=0;i<8;i++){
   yield* wait(.5);const start=sample(id);yield* wait(.7);const end=sample(id),delta=end.z-start.z;
   bracket.push({V:read.voltage(),start,end,delta});
   if(Math.abs(delta)<=.000006)break;
   if(delta>0)hi=V;else lo=V;
   if(hi!==null&&hi-lo<Math.max(.5,V*.04))break;
   V=hi===null?Math.min(a.maxV,V*2):(lo+hi)/2;
   if(V===a.maxV&&lo===V)throw new Lost('Balance above supply range');
   yield* front();yield* voltage(V);yield* view(measurementView);
  }
  // Repeat the FREE falls of the same droplet. Field-on repositioning is not a
  // timed rising leg and does not enter the charge calculation.
  const balanceSetting=read.bias();
  for(let cycle=0;cycle<2;cycle++){
   yield* front();yield* voltage(balanceSetting*2.2);
   if(!read.controls().biasEnabled)yield click('field');yield* view(measurementView);
   for(let j=0;sample(id).z<known.gap*.26;j++){
    if(j>80)throw new Lost('Could not reposition within field of view');
    const distance=known.gap*.26-sample(id).z;
    yield* wait(clamp(.65*distance/(vf*1.5),.1,1.5));
   }
   yield* front();yield click('field');yield* view(measurementView);yield* wait(.05);
   falls.push(yield* leg(id,-1,-known.gap*.26,'grounded fall'));
  }
  const fallTime=falls.reduce((sum,f)=>sum+f.points.at(-1).t-f.points[0].t,0);
  // For drift plus Wiener noise, total displacement / total duration is the
  // unbiased large-sample drift estimator; interior points verify identity.
  vf=falls.reduce((sum,f)=>sum+f.points[0].z-f.points.at(-1).z,0)/fallTime;
  yield* front();yield* voltage(balanceSetting);yield click('field');yield* view(measurementView);yield* wait(.6);
  if(!measurements.length)note('repeated-falls',`同滴重复 ${falls.length} 次无场下落，共 ${fallTime.toFixed(1)} s；送回起点的有场运动不参与电量反算。`);
  // Move only the microscope's calibrated stage, not the droplet, to put the
  // balance region at the fine null reticle. Respect its +/-0.5 mm stops.
  const shift=clamp(read.controls().stage+sample(id).z,-.0005,.0005);
  yield* front();yield click('stage','turn',(shift-read.controls().stage)/.0001);yield* view(measurementView);
  const rough=read.bias(),anchor=sample(id).z;
  // Manual position-null adjustments: the apparatus has NO servo. Every
  // adjustment below becomes an ordinary public knob turn. No upward velocity
  // is used to calculate q. A long, bounded drift record determines V0.
  const holds=[];let base=rough,origin=anchor;
  for(let i=0;i<12;i++){
   const p=sample(id),correction=base*(p.z-origin)/(vf*16);
   yield* front();yield* voltage(base-clamp(correction,-base*.2,base*.2));yield* view(measurementView);
   yield* wait(.6);const start=sample(id),points=[start];
   for(let j=0;j<4;j++){yield* wait(2);points.push(sample(id));}
   const end=points.at(-1),volts=points.reduce((sum,p)=>sum+p.V,0)/points.length;
   holds.push({warmup:i<4,V:volts,start,end,points});
   if(i===3){base=holds.slice(-3).reduce((sum,h)=>sum+h.V,0)/3;origin=end.z;}
   if(!measurements.length&&i===4)note('null-observation','用微调保持标线附近，连续观察均值漂移；单帧静止不算悬浮，布朗运动仍存在。');
  }
  const stable=holds.filter(h=>!h.warmup),duration=stable.reduce((sum,h)=>sum+h.end.t-h.start.t,0);
  const V0=stable.reduce((sum,h)=>sum+h.V*(h.end.t-h.start.t),0)/duration;
  const row={number:measurements.length+1,protocol:'grounded fall and prolonged position null',vf,V0,
   ...suspensionCharge(vf,V0,known),fall,falls,fallTime,bracket,holds,duration,
   netNullDisplacement:stable.at(-1).end.z-stable[0].start.z};
  if(!measurements.length)note('suspension-voltage',`连续 ${duration.toFixed(0)} s 的悬浮电压均值 ${V0.toFixed(2)} V；保留完整位置、时间及电压记录。`);
  return row;
 }
 function* run(){
  note('initial',reversing?'双极源有两个稳定触点，无中位档；等幅换向测速。':'接地下降、精密直流悬浮；滤波电源与细标线用于长时间判定平均漂移。');
  yield* front();if(!read.controls().lamp)yield click('lamp');
  if(read.controls().timerRunning)yield click('timer:start');yield click('timer:reset');yield click('timer:start');
  const stage=read.controls().stage;if(Math.abs(stage)>1e-9)yield click('stage','turn',-stage/.0001);
  yield* view(calibrationView);known=read.known();note('calibration','读取极板间距、温度、气压、油密度及黏度；计算时包含空气浮力和滑移修正。');yield* front();
  while(measurements.length<10){
   if(attempts++>=36)throw Error('Not enough independent measurable droplets');
   try{const id=yield* prepare();const row=reversing?yield* reversal(id):yield* nullBalance(id);measurements.push(row);summary.readings.push({number:row.number,q:row.q,voltage:row.V??row.V0,fall:row.fall?.slope??row.fall,duration:row.duration});note('drop-'+row.number,`第 ${row.number} 滴：V = ${(row.V??row.V0).toFixed(2)} V，q = ${row.q.toExponential(5)} C。`);}
   catch(e){if(!(e instanceof Lost))throw e;summary.readings.push({discarded:e.message,attempt:attempts});}
  }
  fit=commonCharge(measurements.map(m=>m.q),reversing?.015:.02);complete=true;
  // Author-only measurement metadata: pure public replay need not invoke the
  // policy to reproduce every physical snapshot field.
  summary.report=report();
  note('result',`由 ${measurements.length} 滴的电量拟合共同电荷单位：e = ${fit.e.toExponential(6)} C。不是代入现实常数。`,true);
  yield {action:'answer',e:Number(fit.e.toPrecision(7))};
 }
 note('initial',reversing?'双极源有两个稳定触点，无中位档；等幅换向测速。':'接地下降、精密直流悬浮；滤波电源与细标线用于长时间判定平均漂移。');
 const iterator=run();return {next:()=>{const n=iterator.next();return n.done?null:n.value;},report};
}
