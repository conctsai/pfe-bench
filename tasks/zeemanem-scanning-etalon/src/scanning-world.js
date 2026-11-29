import {common,keys,number} from '../shared/validate.js';
import {random} from '../optics/physics.js';
import {REAL_EM} from './physics.js';
import {G,mechanicalAudit} from './scanning-geometry.js';
import {clamp,relax,magneticCircuit,hallSensitivity,transmittedPower,detectorEquilibrium,
 detectorNoise,equilibriumTravel,oscillatorStep,capacitance,displacementFromCapacitance,
 scanVoltage,adcX,adcY} from './scanning-physics.js';
const rounded=(x,p)=>Math.round(x*p)/p;

export function createScanningWorld(config){
 const seed=common(config,'zeemanem');
 keys(config.instrument??{},['design'],'instrument');
 if(config.instrument?.design!=='scanning-etalon')throw Error('Wrong scanning design');
 const initial=keys(config.initial??{},['em','hallDensity','hallOffset','turns','current','bias','span','period','analyzer','lamp','magnet','reverse','run','gain','cursorA','cursorB'],'initial');
 const rng=random((seed^0x51ad0c3)>>>0);
 let sampled;do{sampled=1.2e11+1.3e11*rng();}while(Math.abs(sampled/REAL_EM-1)<.12);
 // The interaction parameter and magnetic calibration internals never enter state or read().
 const specimen=Object.freeze({
  em:number(initial.em??sampled,1.2e11,2.5e11,'em'),
  hallDensity:number(initial.hallDensity??(7e20+4e20*rng()),5e20,1.5e21,'hallDensity'),
  hallOffset:number(initial.hallOffset??(rng()-.5)*.4,-1,1,'hallOffset'),
  turns:number(initial.turns??(3700+400*rng()),3000,4500,'turns')
 });
 const S=hallSensitivity(specimen.hallDensity);
 const calibration=Object.freeze({gapMm:G.gapMm,index:G.n,hallSensitivity:rounded(S,1e5),
  lambdaAirNm:G.lambdaAir*1e9,reflectivity:G.reflectivity,linewidthMHz:G.linewidthHz/1e6,
  upperTerm:'3S1',lowerTerm:'3P2',gu:2,gl:1.5});
 const numeric=(id,fallback)=>number(initial[id]??fallback,G.controls[id].min,G.controls[id].max,id);
 const flag=(id,fallback=false)=>{
  const v=initial[id]??fallback;if(typeof v!=='boolean')throw Error('Invalid '+id);return v;
 };
 const s={task:'zeemanem',instrument:{design:'scanning-etalon'},phase:'active',action_index:0,
  clicks:[],result:null,evidence:[],t:0,current:numeric('current',0),
  bias:numeric('bias',12),span:numeric('span',76),period:numeric('period',4),
  analyzer:numeric('analyzer',0),gain:numeric('gain',1.5),
  cursorA:numeric('cursorA',180),cursorB:numeric('cursorB',450),
  lamp:flag('lamp'),magnet:flag('magnet'),reverse:flag('reverse'),run:flag('run'),
  actualCurrent:0,brightness:0,driveVoltage:0,commandVoltage:0,
  displacementNm:0,velocityNmS:0,detectorVoltage:0,transmittedPowerW:0,scanElapsed:0,
  scope:{trace:[],live:[],frame:0,metadata:null},winding:{},
  maxRecordedPenetration:0,stopContacts:0,clearPressedUntil:-1};
 if(s.bias+s.span>G.maxHV)throw Error('Bias + span exceeds the 100 V driver travel');
 for(const id of Object.keys(G.controls))if(!G.controls[id].type)s.winding[id]=s[id]/G.controls[id].perTurn;
 s.commandVoltage=s.driveVoltage=s.bias;
 s.displacementNm=equilibriumTravel(s.bias);
 const r={destroyed:false,ticks:0,pending:0,field:0,hall:specimen.hallOffset,
  sensorC:capacitance(s.displacementNm),holdVoltage:s.bias,forward:true,
  startMeta:null,targetField:0,lastCurrent:NaN};
 const noise=random((seed^0xd4c83271)>>>0);
 let spareNormal=null;
 function normal(){
  if(spareNormal!==null){const n=spareNormal;spareNormal=null;return n;}
  const a=Math.sqrt(-2*Math.log(Math.max(1e-15,noise()))),b=2*Math.PI*noise();
  spareNormal=a*Math.sin(b);return a*Math.cos(b);
 }
 function alive(){if(r.destroyed)throw Error('World destroyed');}
 function active(){alive();if(s.phase!=='active')throw Error('Session ended');}
 function hall(){return rounded(r.hall,1000);}
 function meta(){return {time:rounded(s.t,1000),hallMv:hall(),currentA:rounded(s.actualCurrent,1000),analyzerDeg:s.analyzer};}
 function begin(){s.scope.live=[];r.startMeta=meta();}
 function complete(){
  if(s.scope.live.length<8)return;
  s.scope.trace=s.scope.live.map(p=>p.slice());
  s.scope.frame++;
  s.scope.metadata={start:r.startMeta,end:meta(),samples:s.scope.trace.length};
 }
 if(s.run)begin();
 function audit(){return mechanicalAudit(s);}
 function recordContact(){s.maxRecordedPenetration=Math.max(s.maxRecordedPenetration,audit().max_penetration);}

 function turn(id,turns){
  active();number(turns,-20,20,'turns');
  const c=G.controls[id];if(!c||c.type)return false;
  let hi=c.max;
  if(id==='bias')hi=G.maxHV-s.span;
  if(id==='span')hi=G.maxHV-s.bias;
  s[id]=clamp(s[id]+turns*c.perTurn,c.min,hi);
  s.winding[id]=s[id]/c.perTurn;
  if(id==='bias'&&!s.run)r.holdVoltage=s.bias;
  recordContact();return true;
 }
 function press(id){
  active();
  if(['lamp','magnet','reverse'].includes(id))s[id]=!s[id];
  else if(id==='run'){
   s.run=!s.run;
   if(s.run){s.scanElapsed=0;r.forward=true;begin();}
   else r.holdVoltage=s.commandVoltage;
  }else if(id==='clear'){
   s.scope.trace=[];s.scope.live=[];s.scope.metadata=null;
   s.clearPressedUntil=s.t+.12;r.startMeta=meta();
  }else return false;
  return true;
 }
 function tick(){
  r.ticks++;s.t=r.ticks*G.dt;
  const wanted=s.magnet?(s.reverse?-s.current:s.current):0;
  s.actualCurrent=relax(s.actualCurrent,wanted,G.dt,G.currentTau);
  if(!Number.isFinite(r.lastCurrent)||Math.abs(s.actualCurrent-r.lastCurrent)>1e-10){
   r.lastCurrent=s.actualCurrent;r.targetField=magneticCircuit(s.actualCurrent,specimen.turns);
  }
  r.field=relax(r.field,r.targetField,G.dt,G.fieldTau);
  r.hall=relax(r.hall,S*r.field+specimen.hallOffset,G.dt,G.hallTau);
  s.brightness=relax(s.brightness,s.lamp?1:0,G.dt,G.lampTau);
  if(s.run){
   s.scanElapsed+=G.dt;
   const q=scanVoltage(s.scanElapsed,s.period,s.bias,s.span);
   if(q.forward&&!r.forward)begin();
   if(!q.forward&&r.forward)complete();
   r.forward=q.forward;s.commandVoltage=q.voltage;
  }else s.commandVoltage=r.holdVoltage;
  s.driveVoltage=relax(s.driveVoltage,s.commandVoltage,G.dt,G.driverTau);
  const p=oscillatorStep(s.displacementNm,s.velocityNmS,equilibriumTravel(s.driveVoltage),G.dt);
  if(p.x<0||p.x>G.travelNm){
   s.stopContacts++;s.displacementNm=clamp(p.x,0,G.travelNm);s.velocityNmS=0;
  }else{s.displacementNm=p.x;s.velocityNmS=p.v;}
  r.sensorC=relax(r.sensorC,capacitance(s.displacementNm),G.dt,G.detectorTau);
  const power=transmittedPower(specimen.em,r.field,s.displacementNm,s.analyzer,s.brightness);
  s.transmittedPowerW=power;
  const target=detectorEquilibrium(power,s.gain);
  s.detectorVoltage=relax(s.detectorVoltage,target,G.dt,G.detectorTau);
  if(r.ticks%2===0&&s.run&&r.forward){
   const x=adcX(displacementFromCapacitance(r.sensorC));
   const y=adcY(.025+s.detectorVoltage+normal()*detectorNoise(s.detectorVoltage,s.gain));
   s.scope.live.push([x,y]);
  }
  recordContact();
 }
 function advance(seconds){
  active();number(seconds,0,2,'seconds');r.pending+=seconds;
  const count=Math.floor((r.pending+1e-12)/G.dt);
  for(let i=0;i<count;i++)tick();
  r.pending-=count*G.dt;
 }
 function read(){
  alive();
  return {calibration:{...calibration},
   currentA:rounded(s.actualCurrent,1000),hallMv:hall(),
   driveV:rounded(s.driveVoltage,100),displacementNm:rounded(displacementFromCapacitance(r.sensorC),10),
   detectorV:rounded(clamp(.025+s.detectorVoltage,0,G.adcVolts),1000),
   cursorA:rounded(s.cursorA,10),cursorB:rounded(s.cursorB,10),deltaNm:rounded(rounded(s.cursorB,10)-rounded(s.cursorA,10),10),
   trace:s.scope.trace.map(p=>p.slice()),live:s.scope.live.map(p=>p.slice()),
   frame:s.scope.frame,metadata:s.scope.metadata?structuredClone(s.scope.metadata):null,
   adcMax:G.adcMax,xFullScaleNm:G.travelNm,yFullScaleV:G.adcVolts};
 }
 function answer(a){
  active();keys(a,['action','em'],'answer');
  const em=number(a.em,0,1e13,'em'),relativeError=Math.abs(em-specimen.em)/specimen.em;
  const ok=relativeError<=.05;
  s.result={submitted:structuredClone(a),relativeError,tolerance:.05,score:ok?1:0};
  s.phase=ok?'success':'failure';return structuredClone(s.result);
 }
 return {state:s,turn,press,advance,read,answer,audit,
  // This fixed optical rail is not a free-hand ring microscope. No movable target is registered.
  pick:()=>false,move:()=>false,rotate:()=>false,release:()=>false,
  destroy(){r.destroyed=true;}};
}
