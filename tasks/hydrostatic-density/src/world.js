import {common, keys, number} from '../shared/validate.js';
import {G, TASK_ID} from './geometry.js';
import {
 METROLOGY, tankArea, specimenVolume, tankAt, apertureBounds, traversePosition, hoistPosition,
 massGrams, bathWithWire, settle, nativeIndication, clamp, waterDensity,
 thermalDensity, expandedSpecimen, bridgeReading, suspensionForce, transferPose
} from './physics.js';
import {CALIPER_PITCH,caliperParts,contactGap} from './metrology.js';

function randomSource(seed) {
 let s=seed>>>0;
 return ()=>{
  s=(s+0x6D2B79F5)>>>0;
  let t=Math.imul(s^(s>>>15),s|1);
  t^=t+Math.imul(t^(t>>>7),t|61);
  return ((t^(t>>>14))>>>0)/4294967296;
 };
}

export function createWorld(config) {
 const seed=common(config,TASK_ID);
 const instrument=keys(config.instrument??{},
  ['variant','zeroSpan','waterSurfaceTension','liquidSurfaceTension'],'instrument');
 const variant=instrument.variant??'digital';
 if(!['digital','analog'].includes(variant))throw Error('Invalid variant');
 const zeroSpan=number(instrument.zeroSpan??METROLOGY.offsetSpan,0,50,'zeroSpan');
 const gamma=[
  number(instrument.waterSurfaceTension??.072,0,.2,'waterSurfaceTension'),
  number(instrument.liquidSurfaceTension??.044,0,.2,'liquidSurfaceTension')
 ];
 const initial=keys(config.initial??{},['x','z'],'initial');
 const random=randomSource(seed);
 const u=random(),v=random(),w=random(),radius=16+2*u;
 const specimen=Object.freeze(variant==='digital' ?
  {kind:'cylinder',radius,width:2*radius,depth:2*radius,height:42+8*w} :
  {kind:'block',radius:0,width:30+4*u,depth:27+4*v,height:42+8*w});
 // Target parameters stay private; observations contain native channels only.
 const solidDensity=4200+3200*random(),choice=random();
 const liquidDensity=choice<.32 ? 820+110*choice/.32 :
  1090+260*(choice-.32)/.68;
 const fills=[96+8*random(),96+8*random()];
 const calibration={zero:zeroSpan*(.35+.65*random()),
  gain:.86+.12*random(),curvature:.00035+.00025*random()};
 const betaSolid=.000032+.000078*random();
 const betaLiquid=.00065+.00045*random();
 const mass=massGrams(solidDensity,specimenVolume(specimen));
 const referenceMass=waterDensity(20);
 const state={
  phase:'active',action_index:0,clicks:[],result:null,variant,specimen,
  x:number(initial.x??G.tankX[0],G.xMin,G.xMax,'initial.x'),
  z:number(initial.z??G.zMax,G.zMin,G.zMax,'initial.z'),
  attached:true,transfer:null,samplePose:null,body:specimen,
  surface:[...fills],bathC:[31,47],setC:[31,47],sampleC:20,cellC:23,
  bathRead:[31,47],sampleRead:20,cellRead:23,standard:0,
  standardTravel:0,weightTravel:[0,0,0,0],isolated:false,gaugeG:0,t:0,contactBranch:[1,1],
  winding:{traverse:0,hoist:0}
 };
 state.caliperGap=[20,20,20];
 state.caliperTravel=[0,1,0];
 state.caliperPark=[false,true,false];
 let destroyed=false,targetLoad=0,previousLoad=0,creep=0;
 const budget=config.execution?.actionBudget??Infinity;
 function alive(){if(destroyed)throw Error('World destroyed');}
 function active(){
  alive();
  if(state.phase!=='active')throw Error('Session ended');
  if(state.action_index>budget)throw Error('Action budget exceeded');
 }
 function synchronize() {
  const body=expandedSpecimen(specimen,betaSolid,state.sampleC);
  const bottom=state.z+specimen.height-body.height;
  const tip=state.z+specimen.height;
  const previousBath=tankAt(state.x,state.body);
  if(state.attached && bottom<G.rimZ && previousBath>=0){
   // Wall contact takes up the carriage's free play during thermal expansion.
   const bounds=apertureBounds(body,previousBath);
   state.x=clamp(state.x,bounds.minX,bounds.maxX);
  }
  const hanging=state.attached?body:{kind:'cylinder',radius:G.wireRadius};
  const index=tankAt(state.x,hanging);
  if((state.attached?bottom:tip)<G.rimZ && index<0)
   throw Error('Aperture constraint violated');
  const rho=[waterDensity(state.bathC[0]),
   thermalDensity(liquidDensity,betaLiquid,state.bathC[1])];
  const rho20=[referenceMass,liquidDensity];
  const currentFill=fills.map((fill,i)=>
   G.floorZ+(fill-G.floorZ)*rho20[i]/rho[i]);
  const baths=currentFill.map((fill,i)=>i===index?
   bathWithWire(body,bottom,fill,state.attached):
   {level:fill,displaced:0,wireDisplaced:0});
  for(let i=0;i<2;i++){
   const b=baths[i];
   if(Math.abs(tankArea*(b.level-currentFill[i])-b.displaced-b.wireDisplaced)>1e-6 ||
    b.level<G.floorZ || b.level>G.rimZ)throw Error('Reservoir invariant violated');
  }
  state.body=body;
  state.surface=baths.map(b=>b.level);
  if(!state.transfer)state.samplePose=state.attached?
   {x:state.x,z:bottom}:{x:270,z:32};
  const wet=index<0?0:baths[index].displaced;
  const buoyancy=massGrams(G.airDensity,specimenVolume(body)-wet)+
   (index<0?0:massGrams(rho[index],wet));
  const tension=index<0?0:gamma[index]*
   (1-.0015*(state.bathC[index]-20))*
   (state.contactBranch[index]>0?1:.68);
  const suspended=(state.attached?mass-buoyancy:0)+
   suspensionForce(tip,index<0?0:baths[index].level,
    index<0?0:rho[index],tension,index>=0);
  const standardLoad=G.standardLoads.reduce((sum,load,i)=>sum+load*state.weightTravel[i],0);
  targetLoad=(state.isolated?0:suspended)+standardLoad;
  creep-=.018*(targetLoad-previousLoad);
  previousLoad=targetLoad;
  state.bathRead=state.bathC.map(t=>Math.round(t*10)/10);
  state.sampleRead=Math.round(state.sampleC*10)/10;
  state.cellRead=Math.round(state.cellC*10)/10;
 }
 synchronize();
 state.gaugeG=bridgeReading(targetLoad,state.cellC,calibration);
 function turn(id,turns) {
  active();number(turns,-20,20,'turns');
  if(id===null)return;
  if(state.transfer)return;
  if(id==='traverse'){
   const next=traversePosition(state.x,
    state.attached?state.samplePose.z:state.z+specimen.height,
    state.x+turns*G.traversePitch);
   state.winding.traverse+=(next-state.x)/G.traversePitch;state.x=next;
  }else if(id==='hoist'){
   const requested=state.z+turns*G.hoistPitch;
   const shift=specimen.height-state.body.height;
   const next=state.attached?
    hoistPosition(state.x,requested+shift,state.body)-shift:
    Math.max(clamp(requested,G.zMin,G.zMax),
     tankAt(state.x,{kind:'cylinder',radius:G.wireRadius})<0?
      G.rimZ-specimen.height:G.zMin);
   let limited=clamp(next,G.zMin,G.zMax);
   const [hx,hy]=state.attached?
    [state.body.width/2,state.body.depth/2]:[G.wireRadius,G.wireRadius];
   const shiftBottom=state.attached?specimen.height-state.body.height:specimen.height;
   for(let i=0;i<3;i++)for(const part of caliperParts(i,state.caliperGap[i],state.caliperTravel[i],state.x)){
    if(Math.abs(state.x-part.pos[0])<hx+part.size[0]/2 &&
     Math.abs(G.tankY-part.pos[1])<hy+part.size[1]/2 &&
     limited+shiftBottom<part.pos[2]+part.size[2]/2 &&
     state.z+shiftBottom>=part.pos[2]+part.size[2]/2)
     limited=Math.max(limited,part.pos[2]+part.size[2]/2-shiftBottom);
   }
   const index=tankAt(state.x,state.attached?state.body:
    {kind:'cylinder',radius:G.wireRadius});
   if(index>=0 && limited!==state.z)state.contactBranch[index]=limited<state.z?1:-1;
   state.winding.hoist+=(limited-state.z)/G.hoistPitch;state.z=limited;
  }else if(id==='waterHeat'||id==='liquidHeat'){
   const i=id==='waterHeat'?0:1;
   state.setC[i]=clamp(state.setC[i]+turns*G.temperaturePitch,G.bathMinimum,G.bathMaximum);
  }else if(id==='standard'){
   if(!state.isolated || state.standardTravel<.999 && state.standard!==0)return;
   state.standard=clamp(Math.round(state.standard+turns),0,3);
   state.standardTravel=0;
  }else if(['boreX','boreY','wireCaliper'].includes(id)){
   const i=['boreX','boreY','wireCaliper'].indexOf(id);
   if(state.caliperTravel[i]!==Number(state.caliperPark[i]))return;
   state.caliperGap[i]=contactGap(i,state.caliperGap[i]+turns*CALIPER_PITCH,state.caliperTravel[i]);
  }else throw Error('Unknown turn control');
  synchronize();
 }
 function press(id) {
  active();
  if(id===null)return;
  if(state.transfer || state.z<G.zMax-.001)return false;
  if(id==='boreX'||id==='boreY'){
   const i=id==='boreX'?0:1;
   if(state.caliperTravel[i]!==Number(state.caliperPark[i]))return false;
   if(state.caliperPark[i] && state.caliperTravel[1-i]<1)return false;
   if(state.caliperGap[i]>(i?G.insideDepth:G.insideWidth))return false;
   state.caliperPark[i]=!state.caliperPark[i];return true;
  }
  if(id==='sample'){
   if(state.isolated)return false;
   const to=state.attached?{x:270,z:32}:
    {x:state.x,z:state.z+specimen.height-state.body.height};
   state.transfer={from:{...state.samplePose},to,elapsed:0,attach:!state.attached};
   state.attached=false;synchronize();return true;
  }
  if(id==='clutch'){
   if(state.standard!==0 || state.weightTravel.some(v=>v>.001))return false;
   state.isolated=!state.isolated;synchronize();return true;
  }
  throw Error('Unknown press control');
 }
 function advance(seconds) {
  active();number(seconds,0,86400,'seconds');
  // Observation never advances the heater, specimen, cam or cell creep.
  const steps=Math.ceil(seconds/.04);
  for(let n=0;n<steps;n++){
   const dt=seconds/steps;
   state.caliperTravel=state.caliperTravel.map((v,i)=>
    v+clamp(Number(state.caliperPark[i])-v,-dt/.8,dt/.8));
   state.bathC=state.bathC.map((t,i)=>t+(state.setC[i]-t)*-Math.expm1(-dt/2.8));
   const index=tankAt(state.x,state.attached?state.body:
    {kind:'cylinder',radius:G.wireRadius});
   const wet=state.attached && index>=0 &&
    state.surface[index]>state.z+specimen.height;
   state.sampleC+=(wet?state.bathC[index]-state.sampleC:20-state.sampleC)*
    -Math.expm1(-dt/(wet?1.8:2.8));
   const cellTarget=22+(index<0?0:.16*(state.bathC[index]-20));
   state.cellC+=(cellTarget-state.cellC)*-Math.expm1(-dt/7);
   if(state.transfer){
    state.transfer.elapsed+=dt;
    state.samplePose=transferPose(state.transfer.from,state.transfer.to,state.transfer.elapsed);
    if(state.transfer.elapsed>=3){
     state.attached=state.transfer.attach;state.transfer=null;
    }
   }
   state.weightTravel=state.weightTravel.map((v,i)=>
    i>0&&i===state.standard?Math.min(1,v+dt/1.2):Math.max(0,v-dt/1.2));
   state.standardTravel=state.weightTravel[state.standard];
   synchronize();
   creep*=Math.exp(-dt/4);
   const force=bridgeReading(targetLoad+creep,state.cellC,calibration);
   state.gaugeG=settle(state.gaugeG,force,dt);
   state.t+=dt;
  }
  if(seconds>0)state.gaugeG+=(random()-.5)*.08;
 }
 function read() {
  alive();
  return {value:nativeIndication(state.gaugeG,variant),unit:'g',
   bathC:[...state.bathRead],sampleC:state.sampleRead,cellC:state.cellRead,
   caliperMM:state.caliperGap.map(v=>Number(v.toFixed(2)))};
 }
 function answer(action) {
  active();keys(action,['action','rhoSolid','rhoLiquid'],'answer');
  const rs=number(action.rhoSolid,Number.MIN_VALUE,1e6,'rhoSolid');
  const rl=number(action.rhoLiquid,Number.MIN_VALUE,1e6,'rhoLiquid');
  const tolerance=METROLOGY.accuracy[variant];
  const success=Math.abs(rs-solidDensity)<=tolerance.solid*solidDensity &&
   Math.abs(rl-liquidDensity)<=tolerance.liquid*liquidDensity;
  state.phase=success?'success':'failed';state.result={success};
  return {...state.result};
 }
 return {state,turn,press,advance,read,answer,destroy(){destroyed=true;}};
}
