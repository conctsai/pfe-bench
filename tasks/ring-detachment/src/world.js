import {common,keys,number} from '../shared/validate.js';
import {G,gaugeSeat} from './geometry.js';
import {clamp,quantize,createMeniscus,equilibrium,relax} from './physics.js';
import {carrierSamples,carrierCollision} from './metrology.js';

export function createWorld(config) {
 const seed=common(config,'ring-detachment');
 const instrument=keys(config.instrument??{},['variant'],'instrument');
 const variant=instrument.variant??(seed%2?'bench':'module');
 if(!['bench','module'].includes(variant))throw Error('Invalid instrument.variant');
 const initial=keys(config.initial??{},['stageMm','tareMN'],'initial');
 const stageMm=initial.stageMm===undefined?7.5:number(initial.stageMm,G.stageMin,G.stageMax,'initial.stageMm');
 let zero=initial.tareMN===undefined?0:number(initial.tareMN,-60,60,'initial.tareMN');
 let rng=seed>>>0;
 function random() {
  rng=(rng+0x6d2b79f5)>>>0;let x=rng;
  x=Math.imul(x^(x>>>15),x|1);x^=x+Math.imul(x^(x>>>7),x|61);
  return ((x^(x>>>14))>>>0)/4294967296;
 }
 // Exact original RNG order and arithmetic: liquid, suspension weight, electronic zero.
 const gamma=40+36*random(), specimenWeight=18+8*random(), sensorOffset=(random()-.5)*2;
 const dryLoad=specimenWeight+sensorOffset;
 const f=G.forms[variant],model=createMeniscus(gamma,f),samples=carrierSamples(f);
 let mechanics=equilibrium(stageMm,false,model);
 let sensor=dryLoad+mechanics.forceMN, peak=null, peakStage=null, destroyed=false;
 const state={phase:'active',action_index:0,clicks:[],result:null,variant,t:0,
  stageMm,tareSet:initial.tareMN!==undefined,winding:{stage:stageMm/G.stagePitch,gaugeCoarse:20,gaugeFine:0},
  carrier:{seat:'force',held:false,position:[...f.ring],rotation:[0,0,0],blocked:false},
  gauge:{travelMm:40,high:false},mechanics:{},display:{},trace:[]};
 function alive(){if(destroyed)throw Error('World destroyed');}
 function active(){alive();if(state.phase!=='active')throw Error('Session ended');}
 function supportLoad(p=state.carrier.position,rotation=state.carrier.rotation) {
  if(state.carrier.seat==='force')return specimenWeight+mechanics.forceMN;
  // While lifting vertically, the hand unloads the flexure continuously until the cap clears.
  const upright=Math.abs(rotation[0])<.5&&Math.abs(rotation[1])<.5;
  if(state.carrier.held&&upright&&Math.abs(p[0]-f.ring[0])<1&&Math.abs(p[1]-f.ring[1])<1)
   return clamp(specimenWeight-f.stiffness*(p[2]-f.ring[2]),0,specimenWeight);
  return 0;
 }
 const seatTop=(p,rot)=>f.ring[2]+G.gauge.seatHeight+(specimenWeight-supportLoad(p,rot))/f.stiffness;
 const sensorTarget=()=>sensorOffset+supportLoad();
 function geometry() {
  if(state.carrier.seat==='force')state.carrier.position=[f.ring[0],f.ring[1],f.ring[2]-mechanics.forceMN/f.stiffness];
  state.mechanics={mode:state.carrier.seat==='force'?mechanics.mode:'unmounted',
   ringZ:state.carrier.position[2],waterZ:f.ring[2]-state.stageMm,
   profile:state.carrier.seat==='force'?mechanics.profile:[],
   contactOffsetMm:mechanics.contactOffsetMm??0,theta:state.carrier.seat==='force'?mechanics.theta:null,
   forceSeatTop:seatTop()};
 }
 function sample(remember=false) {
  const forceMN=quantize(sensor-zero,G.forceResolution),d=quantize(state.stageMm,G.stageResolution);
  const overload=Math.abs(sensor)>G.forceFullScale || Math.abs(sensor-zero)>G.forceFullScale;
  if(remember&&!overload) {
   if(peak===null||forceMN>peak){peak=forceMN;peakStage=d;}
   const point={stageMm:d,forceMN},last=state.trace.at(-1);
   if(last&&last.stageMm===d)state.trace[state.trace.length-1]=point;else state.trace.push(point);
   if(state.trace.length>180)state.trace.splice(0,1);
  }
  state.display={forceMN:overload?null:forceMN,stageMm:d,peakMN:peak,peakStageMm:peakStage,
   tareSet:state.tareSet,overload,stable:Math.abs(sensor-sensorTarget())<.015,
   gaugeMm:quantize(state.gauge.travelMm,G.gauge.resolution),gaugeHigh:state.gauge.high,
   carrierState:state.carrier.held?(state.carrier.blocked?'HELD / STOP':'IN HAND'):
    state.carrier.seat==='force'?'FORCE SEAT':'OPTICAL SEAT'};
 }
 function resetLogger(){peak=null;peakStage=null;state.trace=[];sample(true);}
 geometry();resetLogger();
 function translateControl(object,key,next) {
  const start=object[key],n=state.carrier.held?Math.max(1,Math.ceil(Math.abs(next-start)/G.carrier.moveStep)):1;
  for(let i=1;i<=n;i++) {
   const previous=object[key];object[key]=start+(next-start)*i/n;
   if(state.carrier.held&&carrierCollision(state,state.carrier.position,state.carrier.rotation,seatTop(),samples)) {
    object[key]=previous;state.carrier.blocked=true;break;
   }
  }
 }
 function turn(id,turns) {
  active();number(turns,-20,20,'turns');
  if(id==='stage') {
   translateControl(state,'stageMm',clamp(state.stageMm+turns*G.stagePitch,G.stageMin,G.stageMax));
   state.winding.stage=state.stageMm/G.stagePitch;
   mechanics=equilibrium(state.stageMm,state.carrier.seat==='force'&&mechanics.attached,model);
  } else if(id==='gaugeCoarse'||id==='gaugeFine') {
   const pitch=id==='gaugeCoarse'?G.gauge.coarsePitch:G.gauge.finePitch;
   const before=state.gauge.travelMm,next=clamp(before+turns*pitch,G.gauge.min,G.gauge.max);
   translateControl(state.gauge,'travelMm',next);state.winding[id]+=(state.gauge.travelMm-before)/pitch;
  } else return false;
  geometry();sample();return true;
 }
 function press(id) {
  active();
  if(id==='tare'){zero=sensor;state.tareSet=true;resetLogger();}
  else if(id==='clear')resetLogger();
  else if(id==='objective'){state.gauge.high=!state.gauge.high;sample();}
  else return false;
  return true;
 }
 function pick(id) {
  active();if(id!=='carrier'||state.carrier.held)return false;
  if(state.carrier.seat==='force'&&mechanics.mode!=='air')return false;
  state.carrier.held=true;state.carrier.seat=null;state.carrier.blocked=false;
  mechanics=equilibrium(state.stageMm,false,model);geometry();sample();return true;
 }
 function move(delta) {
  active();if(!state.carrier.held)return false;
  delta.forEach((x,i)=>number(x,-450,450,'translation '+i));
  const start=[...state.carrier.position],n=Math.max(1,Math.ceil(Math.hypot(...delta)/G.carrier.moveStep));
  state.carrier.blocked=false;
  for(let i=1;i<=n;i++) {
   const p=start.map((x,j)=>x+delta[j]*i/n),rot=state.carrier.rotation;
   if(carrierCollision(state,p,rot,seatTop(p,rot),samples)){state.carrier.blocked=true;break;}
   state.carrier.position=p;
  }
  geometry();sample();return true;
 }
 function rotate(action) {
  active();if(!state.carrier.held)return false;
  const d=[action.pitch??0,action.roll??0,action.yaw??0];d.forEach(x=>number(x,-180,180,'angle'));
  const start=[...state.carrier.rotation],n=Math.max(1,Math.ceil(Math.max(...d.map(Math.abs))));
  state.carrier.blocked=false;
  for(let i=1;i<=n;i++) {
   const r=start.map((x,j)=>((x+d[j]*i/n+540)%360)-180),p=state.carrier.position;
   if(carrierCollision(state,p,r,seatTop(p,r),samples)){state.carrier.blocked=true;break;}
   state.carrier.rotation=r;
  }
  geometry();sample();return true;
 }
 function release() {
  active();if(!state.carrier.held)return false;
  const c=state.carrier;
  if(Math.abs(c.rotation[0])>G.carrier.tiltCapture||Math.abs(c.rotation[1])>G.carrier.tiltCapture)return false;
  for(const [name,p] of [['force',f.ring],['gauge',gaugeSeat(state)]]) {
   const dz=c.position[2]-p[2];
   if(Math.hypot(c.position[0]-p[0],c.position[1]-p[1])>G.carrier.seatCapture || dz<-.01 || dz>G.carrier.seatDrop)continue;
   if(name==='force'&&state.stageMm<=f.wireRadius)return false;
   // A tapered seat captures only the final millimetre. No transport or measurement macro.
   const start=[...c.position],n=Math.max(1,Math.ceil(Math.hypot(...p.map((x,i)=>x-start[i]))/.1));
   for(let i=1;i<=n;i++) {
    const next=start.map((x,j)=>x+(p[j]-x)*i/n);
    if(carrierCollision(state,next,[0,0,c.rotation[2]],seatTop(next,[0,0,c.rotation[2]]),samples))return false;
   }
   c.position=[...p];c.rotation=[0,0,c.rotation[2]];c.seat=name;c.held=false;c.blocked=false;
   mechanics=equilibrium(state.stageMm,false,model);geometry();sample();return true;
  }
  // Safe handling boundary: an unsupported release does not drop/damage the delicate ring.
  c.blocked=true;sample();return false;
 }
 function advance(seconds) {
  active();number(seconds,0,120,'seconds');let remaining=seconds;
  while(remaining>1e-10) {
   const dt=Math.min(.04,remaining);remaining-=dt;
   sensor=relax(sensor,sensorTarget(),dt);state.t+=dt;sample(true);
  }
 }
 function read(){alive();return structuredClone(state.display);}
 function answer(action) {
  active();keys(action,['action','gamma'],'answer');
  if(action.action!==undefined&&action.action!=='answer')throw Error('Invalid answer action');
  const submitted=number(action.gamma,-Number.MAX_VALUE,Number.MAX_VALUE,'gamma');
  const ok=Math.abs(submitted-gamma)<=Math.max(G.toleranceAbsolute,G.toleranceRelative*gamma);
  state.result={correct:ok,submitted:{gamma:submitted},checks:{gamma:ok}};
  state.phase=ok?'success':'failed';return structuredClone(state.result);
 }
 return {state,turn,press,pick,move,rotate,release,advance,read,answer,destroy(){destroyed=true;}};
}
