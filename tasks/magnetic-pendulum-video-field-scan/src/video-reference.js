import {referenceTools} from '../shared/bench-metrology.js';
import {videoReadView,videoMeterView,videoControlsView,videoPendulumView,videoGapView,
 videoCalibrationView,videoCameraView,videoProbeView,videoCassetteView} from './video-geometry.js';

// Reduction of PUBLIC, selected image positions only. No access to the specimen,
// torque model, stored frame arrays, live mechanical angle, or answer target.
export function createVideoPolicy(state,renderer,view,readDisplay){
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const plateName=p=>p==='solid'?'实心板（SOLID）':'开槽板（SLOTTED）';
 const frameText=f=>`第${f.index}帧，t = ${f.time.toFixed(5)} s，u = ${f.u.toFixed(1)} px，v = ${f.v.toFixed(1)} px`;
 const fit=points=>{
  const mx=points.reduce((s,p)=>s+p[0],0)/points.length,my=points.reduce((s,p)=>s+p[1],0)/points.length;
  const slope=points.reduce((s,p)=>s+(p[0]-mx)*(p[1]-my),0)/points.reduce((s,p)=>s+(p[0]-mx)**2,0);
  return {slope,intercept:my-slope*mx};
 };
 function* photo(name,caption,pose){
  note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* goPhoto(name,caption,pose){yield front();yield* photo(name,caption,pose);}
 function reading(){
  const r=readDisplay(),f=r.frame,c=r.calibration;
  if(f.index===null) throw Error('Select a recorded frame, not the live image');
  // The reference reads the visible red optical dot from the same rendered
  // camera footage; no projected point or stored mechanical angle is used.
  const image=renderer.videoPixels();let x=0,y=0,n=0;
  for(let v=560;v<730;v++)for(let u=450;u<830;u++){
   const k=(v*image.width+u)*4,R=image.data[k],G=image.data[k+1],B=image.data[k+2];
   if(R>65&&R>G*1.6&&R>B*1.35){x+=u+.5;y+=v+.5;n++;}
  }
  if(n<8)throw Error('Optical dot not resolved in rendered footage');
  const u=Math.round(x/n*10)/10,v=Math.round(y/n*10)/10;
  return {index:f.index,time:f.time,u,v,
   amplitude:Math.atan2(u-c.pivotU,v-c.pivotV)*180/Math.PI};
 }
 function* frame(index){
  const n=Math.max(0,Math.min(readDisplay().frameCount-1,Math.round(index)));
  yield* turnTo('frame',n,()=>readDisplay().frameIndex,120);
  return reading();
 }
 function* peakNear(center,span=32){
  // A manually operated viewer: coarse jogs, then individual adjacent frames.
  // The wider late-time bracket allows period drift and first-period pixel rounding.
  const samples=new Map();
  function* sample(n){const r=yield* frame(n);samples.set(r.index,r);return r;}
  function best(){
   const maxU=Math.max(...[...samples.values()].map(r=>r.u));
   const tied=[...samples.values()].filter(r=>r.u===maxU).sort((a,b)=>a.index-b.index);
   return tied[Math.floor(tied.length/2)];
  }
  for(const dx of [-span,0,span]) yield* sample(center+dx);
  for(let step=Math.ceil(span/2);step>=1;step=Math.floor(step/2)){
   const b=best();yield* sample(b.index-step);yield* sample(b.index+step);
  }
  let chosen,before,after;
  for(let i=0;i<12;i++){
   chosen=best();before=yield* sample(chosen.index-1);after=yield* sample(chosen.index+1);
   if(chosen.u>=before.u && chosen.u>=after.u) break;
  }
  chosen=yield* frame(chosen.index);
  if(chosen.u<before.u || chosen.u<after.u) throw Error('Adjacent frames do not bracket the observed maximum at '+chosen.index);
  return {...chosen,neighbors:[before,after]};
 }
 function* firstPeriod(){
  const fps=readDisplay().calibration.fps,samples=[];
  // Broadly scan the first return; no mechanical frequency is supplied to the policy.
  for(let n=Math.round(.75*fps);n<=1.5*fps;n+=10) samples.push(yield* frame(n));
  const best=samples.sort((a,b)=>b.u-a.u)[0];
  return yield* peakNear(best.index,6);
 }
 function* measurement(plate,tap){
  const name=`video-${plate}-tap${tap}`;
  yield front();yield camera.hit('reset','press');
  if(readDisplay().plate!==plate) yield camera.hit('plate','press');
  yield* turnTo('field',tap,()=>readDisplay().tap,4);
  if(!readDisplay().magnet) yield camera.hit('magnet','press');
  yield* turnTo('probe',140,()=>readDisplay().probeMm,20);yield wait(4);
  const cal=readDisplay(),B=(cal.hallV-cal.calibration.hallZeroV)/cal.calibration.hallSensitivityVPerMT;
  if(cal.probeStatus!=='IN GAP') throw Error('Field calibration requires an inserted Hall probe');
  yield* photo(name+'-hall',`${plateName(plate)}，电流第${tap}档：霍尔电压 ${cal.hallV.toFixed(4)} V，线圈电流 ${cal.currentA.toFixed(3)} A。按铭牌的零点和灵敏度换算，气隙磁场为 ${B.toFixed(2)} mT。`,videoMeterView());
  if(plate==='solid'&&tap===0) yield* goPhoto('video-hall-in',`${plateName(plate)}已夹持；霍尔探头行程为 ${cal.probeMm.toFixed(1)} mm，敏感面位于16 mm气隙中央。释放摆板前须将探头完全退回。`,videoProbeView());
  yield front();yield* turnTo('probe',0,()=>readDisplay().probeMm,20);
  yield camera.hit('record','press');yield camera.hit('release','press');
  if(!readDisplay().recording) throw Error('External-trigger camera did not start');
  note(name+'-motion',`${plateName(plate)}在 ${B.toFixed(2)} mT下自由摆动，以120帧/s采集标记坐标 u、v（px）。等待会推进物理时间 t（s），完整录像会保留，无需凭实时反应抓取转折点。`,false,2.4);
  // Real evolving frames at 0.1 s intervals illustrate the motion; the remaining
  // acquisition can run unattended, without any wall-clock reaction requirement.
  yield wait(32);
  if(readDisplay().frameCount!==3841 || readDisplay().recording) throw Error('32 s frame memory incomplete');
  yield front();if(!readDisplay().crop) yield camera.hit('crop','press');
  yield* photo(name+'-start',`${plateName(plate)}，磁场 ${B.toFixed(2)} mT：${frameText(reading())}。第0帧对应静止释放；读取标记的图像坐标和帧钟时间，仪器不预先给出极值或衰减率。`,videoReadView());
  const initial=yield* frame(0),first=yield* firstPeriod(),T=first.time-initial.time;
  if(!(T>.7&&T<1.5)) throw Error('The observed return period is not resolved');
  const preliminary=Math.log(initial.amplitude/first.amplitude)/T;
  const endTime=Math.min(20,Math.log(initial.amplitude/4.8)/Math.max(.0001,preliminary));
  let cycles=Math.max(3,Math.floor(endTime/T));
  let last=yield* peakNear(first.index*cycles);
  while(last.amplitude<4.15 && cycles>3){cycles--;last=yield* peakNear(first.index*cycles);}
  const peaks=[initial,first,last].sort((a,b)=>a.time-b.time);
  if(peaks.some(p=>p.amplitude<4||p.amplitude>12)) throw Error('Use only observed amplitudes in the 4–12 degree window '+JSON.stringify({plate,tap,peaks}));
  const gamma=-fit(peaks.map(p=>[p.time,Math.log(p.amplitude)])).slope;
  // Re-show a widely separated observed turning frame for the illustrated reading.
  yield* frame(last.index);
  note(name+'-reading',`${plateName(plate)}，磁场 ${B.toFixed(2)} mT：${frameText(last)}。比较4–12°内的转折帧，用 atan2(u−u0, v−v0)换算振幅，拟合 ln(A) 随 t 的变化，得振幅衰减率 ${gamma.toFixed(5)} s^-1。`,false,5);
  const record={plate,tap,hallV:cal.hallV,currentA:cal.currentA,fieldMT:B,
   clip:readDisplay().selectedClip+1,peaks,gamma};summary.readings.push(record);
  return record;
 }
 function* actions(){
  note('video-overview',`当前装夹${plateName(readDisplay().plate)}。本装置用多磁场录像比较实心板与开槽板：观察标记坐标 u、v（px）随时间 t（s）的变化，并用霍尔探头标定气隙磁场（mT）。`,false,4);
  yield* photo('video-calibration','读取相机与霍尔元件标定值。',videoCalibrationView());
  yield front();yield camera.hit('reset','press');yield* turnTo('launch',11.8,()=>readDisplay().launchDeg,1);
  yield* photo('video-controls',`${plateName(readDisplay().plate)}的发射限位为 ${readDisplay().launchDeg.toFixed(2)}°。REC预备录像，RELEASE释放，BRAKE制动但保留录像；FRAME JOG逐帧查看坐标（px）与时间（s）。释放前须将霍尔探头退至0 mm。`,videoControlsView());
  const scans={};
  for(const plate of ['solid','slotted']){
   scans[plate]=[];for(const tap of [0,3]) scans[plate].push(yield* measurement(plate,tap));
  }
  // Separate fitted intercepts preserve the unequal zero-field backgrounds.
  const solid=fit(scans.solid.map(r=>[(r.fieldMT/1000)**2,r.gamma]));
  const slot=fit(scans.slotted.map(r=>[(r.fieldMT/1000)**2,r.gamma]));
  const Bstar=readDisplay().prescribedFieldMT/1000,decay=(solid.slope-slot.slope)*Bstar**2;
  summary.fieldFits={solid,slotted:slot,fieldUnit:'T',rateUnit:'s^-1'};
  yield* goPhoto('video-field-fit',`实心板与开槽板分别拟合 gamma(B) = 截距 + k B²，其中 B 用T、振幅衰减率用s^-1。两组零场录像约束各自不同的本底；在铭牌规定的 B* = ${readDisplay().prescribedFieldMT.toFixed(1)} mT处求各自的磁场附加衰减。`,videoCalibrationView());
  yield* goPhoto('video-final-frame',`屏幕保留开槽板（SLOTTED）的最后一组录像：${frameText(reading())}。可继续逐帧核查；用CLIP也能调出此前的实心板与开槽板录像，比较标记坐标（px）及帧钟时间（s）。`,videoMeterView());
  note('video-result',`在规定磁场 B*处，实心板相对零场的附加振幅衰减率，比开槽板多 (k_solid−k_slotted) B*² = ${decay.toFixed(5)} s^-1。这是振幅衰减率之差，不是数值为其两倍的能量衰减率之差。`,true,7);
  yield {action:'answer',decay};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
