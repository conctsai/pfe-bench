import {common,keys,number} from '../shared/validate.js';
import {G,TIME_MS,VOLTS,CONTROLS,geometryAudit} from './design-geometry.js';
import {clamp,tubeVoltage,burstImpulse,pulsePaths,pulseVoltages,adc,motorPosition,strikerPosition,strikeDelay,strikerDuration} from './design-physics.js';
const rounded=(v,q)=>Number((Math.round(v/q)*q).toFixed(7));
function random(seed){let a=seed>>>0;return ()=>{a=(a+0x6d2b79f5)>>>0;let t=Math.imul(a^(a>>>15),1|a);t^=t+Math.imul(t^(t>>>7),61|t);return ((t^(t>>>14))>>>0)/4294967296;};}

export function createDesignWorld(config) {
 const seed=common(config,'sound'),inst=keys(config.instrument??{},['design'],'instrument');
 if(!['tube-echo','pulse-transit'].includes(inst.design))throw Error('Invalid sound design');
 const tube=inst.design==='tube-echo',rng=random(seed);
 const i=keys(config.initial??{},tube?['c','length','sourceLevel','on','timebase','gain']:['c','position','lateral','sourceLevel','on','timebase','gain','channelDelay','crosstalk','reflectance'],'initial');
 // Specimen speed is closure-private: neither the renderer nor the reference
 // receives it. Numerical tests may prescribe specimens through initial.c.
 const c=number(i.c??240+380*rng(),180,900,'c');
 const material=random(seed ^ 0x718bdedf);
 const receiver={delay:number(i.channelDelay??(.00045+.00025*material()),0,.002,'channelDelay'),crosstalk:number(i.crosstalk??(.35+.15*material()),0,1,'crosstalk'),reflectance:number(i.reflectance??(.65+.25*material()),0,1,'reflectance'),wallOffset:.30};
 const lengthMm=number(i.length??G.defaultLength,600,1100,'length');
 const positionMm=number(i.position??500,G.minRange,G.maxRange,'position');
 const lateralMm=number(i.lateral??0,-G.lateralLimit,G.lateralLimit,'lateral');
 const sourceLevel=number(i.sourceLevel??1,.2,2,'sourceLevel');
 const on=i.on??true;if(typeof on!=='boolean')throw Error('Invalid initial.on');
 const s={task:'sound',seed,instrument:{design:inst.design},phase:'active',action_index:0,clicks:[],result:null,
  time:0,on,lengthMm,positionMm,lateralMm,commandedMm:positionMm,
  knobs:{timebase:number(i.timebase??(tube?4:2),0,5,'timebase'),gain:number(i.gain??(tube?3:2),0,5,'gain'),cursorA:0,cursorB:3,level:sourceLevel},
  strikerMm:0,strikerRelease:null,contactCount:0,buttonTimes:{},sourceLamp:false,maxPenetration:0,
  scope:{status:'IDLE',samples:[],sampleIntervalMs:0,recordDivMs:0,adcVoltsPerDiv:0,clipped:false,shots:0},evidence:[]};
 let dead=false,events=[],acquisition=null;
 const plans=[{time:-1000,x0:positionMm,target:positionMm}],alignments=[{time:-1000,y:lateralMm}];
 const positionAt=t=>motorPosition(plans.findLast(p=>p.time<=t)??plans[0],t);
 const lateralAt=t=>(alignments.findLast(p=>p.time<=t)??alignments[0]).y;
 const medium={c,lengthM:lengthMm/1000};
 let cachedKey='',cachedPaths=[];
 function pathsAt(t) {
  const x=positionAt(t),y=lateralAt(t),key=x.toFixed(7)+':'+y.toFixed(7);
  if(key!==cachedKey){cachedPaths=pulsePaths(x,y);cachedKey=key;}
  return cachedPaths;
 }
 const hum=t=>.00025*Math.sin(2*Math.PI*50*t)+.00013*Math.sin(2*Math.PI*137*t);
 function referenceVoltage(t) {
  return (tube?tubeVoltage(t,events,medium):events.reduce((v,e)=>v+e.level*burstImpulse(t-e.time),0))+hum(t);
 }
 function voltages(t) {
  if(tube)return [referenceVoltage(t),0];
  const sampled=t-receiver.delay;
  const reflected=pulsePaths(positionAt(sampled),600-lateralAt(sampled));
  const [a,b]=pulseVoltages(t,events,c,pathsAt(sampled),receiver,reflected);return [a+hum(t),b+hum(t+.003)];
 }
 function active(){if(dead)throw Error('World destroyed');if(s.phase!=='active')throw Error('Session ended');}
 function audit(){const a=geometryAudit(s);s.maxPenetration=a.max_recorded_penetration;return a;}
 function read() {
  const tb=TIME_MS[Math.round(s.knobs.timebase)],q=tube?.001:.0001;
  const a=rounded(s.knobs.cursorA*tb,q),b=rounded(s.knobs.cursorB*tb,q);
  return {design:inst.design,on:s.on,scopeStatus:s.scope.status,timebaseMs:tb,voltsPerDiv:VOLTS[Math.round(s.knobs.gain)],
   cursorA_ms:a,cursorB_ms:b,deltaMs:rounded(b-a,q),
   lengthMm:rounded(lengthMm,.1),axialMm:rounded(s.positionMm,.1),lateralMm:rounded(s.lateralMm,.1),
   level:rounded(s.knobs.level,.01),clipped:s.scope.clipped,sampleIntervalMs:s.scope.sampleIntervalMs,
   samples:s.scope.samples.filter(r=>r[0]>=-tb-1e-9&&r[0]<=9*tb+1e-9)};
 }
 function save(kind){const r=read();s.evidence.push({step:s.action_index,time:s.time,kind,status:r.scopeStatus,axialMm:r.axialMm,lateralMm:r.lateralMm,cursorA_ms:r.cursorA_ms,cursorB_ms:r.cursorB_ms,deltaMs:r.deltaMs});if(s.evidence.length>240)s.evidence.shift();}
 function turn(id,turns) {
  active();number(turns,-1e6,1e6,'turns');const k=CONTROLS[id];if(!k)return false;
  if(id==='range') {
   if(tube)return false;
   s.commandedMm=clamp(s.commandedMm+turns*k.rate,k.min,k.max);
   plans.push({time:s.time,x0:s.positionMm,target:s.commandedMm});
  } else if(id==='lateral') {
   if(tube)return false;
   s.lateralMm=clamp(s.lateralMm+turns*k.rate,k.min,k.max);alignments.push({time:s.time,y:s.lateralMm});
  } else {
   if(id==='level'&&tube)return false;
   let v=clamp(s.knobs[id]+turns*k.rate,k.min,k.max);
   if(id.startsWith('cursor'))v=rounded(v,.0001);
   s.knobs[id]=v;
  }
  audit();save('turn:'+id);return true;
 }
 function press(id) {
  active();s.buttonTimes[id]=s.time;
  if(id==='power')s.on=!s.on;
  else if(id==='arm') {
   const tb=TIME_MS[Math.round(s.knobs.timebase)];
   acquisition={armedAt:s.time,trigger:null,next:0,divMs:tb,dtMs:10*tb/(G.sampleCount-1),gain:VOLTS[Math.round(s.knobs.gain)]};
   s.scope={status:'ARMED',samples:[],sampleIntervalMs:acquisition.dtMs,recordDivMs:tb,adcVoltsPerDiv:acquisition.gain,clipped:false,shots:s.scope.shots};
  } else if(id==='fire') {
   const ready=tube?(s.strikerRelease===null||s.time-s.strikerRelease>=strikerDuration()):(!events.length||s.time-events.at(-1).time>=.08);
   if(s.on&&ready) {
    if(tube)s.strikerRelease=s.time;
    events.push({time:s.time+(tube?strikeDelay():.002),level:tube?sourceLevel:s.knobs.level});
   }
  } else return false;
  save('press:'+id);return true;
 }
 // Trigger is an actual positive voltage crossing (CH1, 0.12 V). Search only
 // causal signal-support intervals, on an absolute clock; no target timing is
 // passed into the DSO buffer or to the operator.
 function findTrigger(from,to) {
  const dt=tube?2e-6:.5e-6,windows=[];
  // Later tube returns are below the 0.12 V trigger even at maximum source
  // sensitivity. The voltage sampler itself sums every causal return.
  for(const e of events)for(let n=0;n<=(tube?10:0);n++) {
   const start=e.time+(tube?2*n*lengthMm/1000/c:0),end=start+(tube?.0064:.00035);
   if(end>=from&&start<=to)windows.push([Math.max(from,start,acquisition.armedAt),Math.min(to,end)]);
  }
  windows.sort((a,b)=>a[0]-b[0]);
  for(const [a,b]of windows)for(let j=Math.floor(a/dt)+1;j*dt<=b+1e-12;j++) {
   const t=j*dt;if(t-dt<acquisition.armedAt)continue;
   let lo=t-dt,hi=t;
   if(referenceVoltage(lo)<.12&&referenceVoltage(hi)>=.12) {
    for(let k=0;k<20;k++){const m=(lo+hi)/2;if(referenceVoltage(m)<.12)lo=m;else hi=m;}
    return (lo+hi)/2;
   }
  }
  return null;
 }
 function advance(seconds) {
  active();number(seconds,0,3600,'seconds');const old=s.time;s.time+=seconds;
  if(tube) {
   if(s.strikerRelease!==null) {
    const hit=s.strikerRelease+strikeDelay();if(old<hit&&s.time>=hit)s.contactCount++;
    s.strikerMm=strikerPosition(s.time-s.strikerRelease);
   }
  } else s.positionMm=positionAt(s.time);
  s.sourceLamp=events.some(e=>s.time>=e.time&&s.time<e.time+.1);
  if(acquisition&&seconds>0) {
   if(acquisition.trigger===null) {
    acquisition.trigger=findTrigger(old,s.time);
    if(acquisition.trigger!==null){s.scope.status='ACQUIRING';s.scope.shots++;}
   }
   if(acquisition.trigger!==null) {
    const a=acquisition;
    while(a.next<G.sampleCount) {
     const relMs=-a.divMs+a.next*a.dtMs,t=a.trigger+relMs/1000;
     if(t>s.time+1e-12)break;
     const [v1,v2]=voltages(t),g1=tube?a.gain:1;
     if(Math.abs(v1)>=4*g1||Math.abs(v2)>=4*a.gain)s.scope.clipped=true;
     s.scope.samples.push([relMs,adc(v1,g1),adc(v2,a.gain)]);a.next++;
    }
    if(a.next===G.sampleCount){s.scope.status='HOLD';acquisition=null;}
   }
  }
  audit();save('wait');
 }
 function answer(a) {
  active();keys(a,['action','c'],'answer');const submitted=number(a.c,-Number.MAX_VALUE,Number.MAX_VALUE,'c');
  const error=Math.abs(submitted-c)/c,ok=error<=.01;
  s.result={submitted:{action:'answer',c:submitted},error,score:ok?1:0};s.phase=ok?'success':'failure';
 }
 audit();return {state:s,turn,press,advance,read,answer,audit,destroy(){dead=true;events=[];}};
}
