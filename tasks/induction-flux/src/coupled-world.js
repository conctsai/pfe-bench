import {number,keys} from '../shared/validate.js';
import {G} from './geometry.js';
import {clamp,quantize,fluxWb,apertureAreaMVS,adc,acceptedFlux,createMotionAudit} from './physics.js';
import {diodeTap,acPathStep,dcPathStep,apertureNoise,motorStep,mutualStep} from './circuit.js';

const modes=['COIL','ZERO','+20','+40','-20','-40','+60','-60','+80','-80','M'];
const emptyPath=()=>({capacitor:0,first:0,second:0});

export function createCoupledWorld(config,seed,variant,initial,power) {
 let rng=seed>>>0;
 function random() {
  rng=(rng+0x6d2b79f5)>>>0;let x=rng;
  x=Math.imul(x^(x>>>15),x|1);x^=x+Math.imul(x^(x>>>7),x|61);
  return ((x^(x>>>14))>>>0)/4294967296;
 }
 const winding={turns:[200,240,300,360,400][Math.floor(random()*5)],sign:seed%2?1:-1};
 const field={peakT:.030+.035*random(),fringeMM:7+5*random()};
 const offsetMV=(.65+1.2*random())*(seed%2?1:-1),gain=1.18+.2*random();
 const drift=.08+.06*random(),thermalGain=8+4*random();
 const specification={
  coilOhm:18+3*Math.floor(random()*5),loadOhm:47,
  inductanceMH:65+5*Math.floor(random()*5),highpassS:1.6,
  firstS:.12,secondS:quantize(.45+.2*random(),.001),
  diodeScaleMV:26,senseKOhm:20,referenceMV:20,thermalTimeS:18,shuntOhm:.39
 };
 const positiveMV=2.4+2*random(),negativeMV=4+3*random(),coupling=.9+.8*random();
 const setting=(key,fallback,lo,hi,q)=>initial[key]===undefined?fallback:
  quantize(number(initial[key],lo,hi,'initial.'+key),q);
 const state={
  phase:'active',action_index:0,clicks:[],result:null,variant,hardening:true,minimal:true,
  t:0,power,inputMode:'COIL',rangeMV:25,cursorS:0,
  positionMM:setting('positionMM',0,0,180,.1),targetMM:setting('targetMM',180,0,180,.1),
  speedMMS:setting('speedMMS',60,20,120,.1),gateS:setting('gateS',2.5,1,24,.1),
  coilTurns:winding.turns,windingSign:winding.sign,armed:false,running:false,
  shafts:{position:0,speed:0,gate:0,cursor:0}
 };
 let destroyed=false,warm=0,velocity=0,coilCurrent=0,standardOn=false;
 let mutual={primary:0,secondary:0};
 let motor={command:0,current:0};
 let coilPath=emptyPath(),witnessPath=emptyPath(),calPath=emptyPath();
 let record=null,delayS=0,runTarget=state.targetMM;
 const audit=createMotionAudit(variant),eps=1e-10;
 function alive(){if(destroyed)throw Error('World destroyed');}
 function active(){alive();if(state.phase!=='active')throw Error('Session ended');}
 function shafts(){state.shafts={position:state.targetMM/G.rail.pitch,
  speed:(state.speedMMS-G.speed.min)/G.speed.pitch,gate:(state.gateS-G.gate.min)/G.gate.pitch,cursor:state.cursorS};}
 const biasAt=()=>offsetMV+drift*state.t+thermalGain*warm;
 shafts();audit.sample(state.positionMM);
 function turn(id,turns) {
  active();number(turns,-20,20,'turns');
  if(id==='cursor') {state.cursorS=quantize(clamp(state.cursorS+turns,0,state.gateS),.0001);shafts();return true;}
  if(state.running||record?.active)return false;
  if(id==='position')state.targetMM=quantize(clamp(state.targetMM+turns*G.rail.pitch,0,180),.1);
  else if(id==='speed')state.speedMMS=quantize(clamp(state.speedMMS+turns*G.speed.pitch,20,120),.1);
  else if(id==='gate')state.gateS=quantize(clamp(state.gateS+turns*G.gate.pitch,1,24),.1);
  else return false;
  shafts();return true;
 }
 function press(id) {
  active();
  if(id==='power') {
   state.power=!state.power;state.running=false;state.armed=false;velocity=0;delayS=0;
   if(record?.active)record=null;
  } else if(id==='range') {
   if(state.running||record?.active)return false;
   state.rangeMV=state.rangeMV===25?100:state.rangeMV===100?400:25;
  } else if(id==='input') {
   if(state.running||record?.active)return false;
   state.inputMode=modes[(modes.indexOf(state.inputMode)+1)%modes.length];
   standardOn=false;
  } else if(id==='direction') {
   if(state.running||record?.active)return false;
   state.targetMM=state.targetMM>=90?0:180;shafts();
  } else if(id==='arm') {
   if(!state.power||state.running||record?.active)return false;
   state.armed=!state.armed;if(state.armed)record=null;
  } else if(id==='run') {
   if(!state.power)return false;
   if(state.running){state.running=false;velocity=0;delayS=0;}
   else {
    if(record?.active)return false;
    runTarget=state.targetMM;delayS=G.triggerDelayS;
    state.running=Math.abs(runTarget-state.positionMM)>eps;
    if(state.inputMode==='M')standardOn=!standardOn;
    if(state.armed) {
     record={active:true,elapsed:0,binTime:0,bin:[0,0,0],trace:[],overload:false};
     state.armed=false;
    }
   }
  } else return false;
  return true;
 }
 function digitize(values,index) {
  return values.map((v,j)=>adc(v+apertureNoise(index,j,seed,j===2?.006:.012),state.rangeMV));
 }
 function advance(seconds) {
  active();number(seconds,0,120,'seconds');let remaining=seconds;
  while(remaining>eps) {
   let dt=Math.min(remaining,G.sampleS);
   if(record?.active)dt=Math.min(dt,G.sampleS-record.binTime,state.gateS-record.elapsed);
   if(delayS>eps&&state.running)dt=Math.min(dt,delayS);
   const x0=state.positionMM,v0=velocity;
   const R=specification.coilOhm+specification.loadOhm,L=specification.inductanceMH/1000;
   const dx=.001;
   const gradient=(fluxWb(x0+dx,field)-fluxWb(x0-dx,field))/(2*dx)*1000;
   const magneticForce=winding.sign*winding.turns*gradient*coilCurrent;
   const friction=.012*Math.tanh(v0/2),mass=.15,motorKt=.35;
   let command=0;
   if(state.running&&delayS<=eps) {
    const distance=runTarget-x0,desired=Math.sign(distance)*Math.min(state.speedMMS,Math.sqrt(2*65*Math.abs(distance)));
    const requested=clamp((desired-v0)*14,-90,90)/1000;
    command=(mass*requested+friction-magneticForce)/motorKt;
   } else if(state.running)delayS=Math.max(0,delayS-dt);
   motor=motorStep(motor,state.power?command:0,v0,dt,
    specification.shuntOhm*coupling,specification.shuntOhm);
   const acceleration=(motor.averageA*motorKt+magneticForce-friction)/mass*1000;
   if(state.running&&delayS<=eps) {
    velocity=v0+acceleration*dt;
    const next=x0+(v0+velocity)*dt/2;
    const direction=Math.sign(runTarget-x0);
    if(direction*(next-runTarget)>=0||Math.abs(runTarget-x0)<.00001) {
     state.positionMM=runTarget;velocity=0;state.running=false;
    } else state.positionMM=clamp(next,0,180);
   } else velocity=0;
   // Reciprocity: the current producing rail drag is the same loaded pickup current.
   const emf=apertureAreaMVS(x0,state.positionMM,dt,winding,field,0)/1000/dt;
   mutual=mutualStep(mutual,state.power&&standardOn?1.8:0,emf,dt,R,L);
   const currentArea=mutual.secondaryArea;
   coilCurrent=mutual.secondary;
   const terminalMV=1000*specification.loadOhm*currentArea/dt;
   const witnessMV=motor.witnessMV;
   const s=specification;
   coilPath=acPathStep(coilPath,terminalMV,dt,s.highpassS,s.firstS,s.secondS);
   witnessPath=acPathStep(witnessPath,witnessMV,dt,s.highpassS,s.firstS,s.secondS);
   const reference=/^[+-]\d+$/.test(state.inputMode)?Number(state.inputMode):0;
   calPath=dcPathStep(calPath,reference,dt,s.firstS,s.secondS);
   // The common-return contact drops Rreturn*I; W senses Rshunt*I.
   const signal=['COIL','M'].includes(state.inputMode)?coilPath.area/dt+coupling*witnessPath.area/dt:
    state.inputMode==='ZERO'?coupling*witnessPath.area/dt:calPath.area/dt;
   const oldBias=biasAt();warm=(state.power?1:0)+(warm-(state.power?1:0))*Math.exp(-dt/18);
   state.t+=dt;
   const bias=(oldBias+biasAt())/2;
   if(record?.active) {
    const values=[gain*diodeTap(signal,positiveMV,negativeMV)+bias,witnessPath.area/dt,bias];
    values.forEach((v,j)=>record.bin[j]+=v*dt);
    record.binTime+=dt;record.elapsed+=dt;
    if(record.binTime>=G.sampleS-eps||record.elapsed>=state.gateS-eps) {
     const index=Math.round((state.t-record.binTime/2)/G.sampleS);
     const sample=digitize(record.bin.map(v=>v/record.binTime),index);
     record.overload ||= sample.some(s=>s.overload);
     record.trace.push({timeS:quantize(record.elapsed-record.binTime/2,.0001),
      voltageMV:sample[0].value,witnessMV:sample[1].value,biasMV:sample[2].value});
     record.binTime=0;record.bin=[0,0,0];
    }
    if(record.elapsed>=state.gateS-eps)record.active=false;
   }
   if(state.positionMM!==x0)audit.sample(state.positionMM);
   remaining-=dt;
  }
 }
 function read() {
  alive();
  const signal=['COIL','M'].includes(state.inputMode)?coilPath.second+coupling*witnessPath.second:
   state.inputMode==='ZERO'?coupling*witnessPath.second:calPath.second;
  const bias=biasAt(),samples=digitize([gain*diodeTap(signal,positiveMV,negativeMV)+bias,
   witnessPath.second,bias],Math.floor(state.t/G.sampleS));
  const trace=record?.trace??[],cursor=trace.length?trace.reduce((best,p)=>
   Math.abs(p.timeS-state.cursorS)<Math.abs(best.timeS-state.cursorS)?p:best,trace[0]):null;
  return {
   minimal:true,power:state.power,inputMode:state.inputMode,rangeMV:state.rangeMV,
   status:!state.power?'OFF':record?.active?'ACQUIRE':state.armed?'ARMED':state.running?'DRIVE':record?'HOLD':'READY',
   clockS:quantize(state.t,.001),running:state.running,armed:state.armed,
   positionMM:quantize(state.positionMM,.1),targetMM:state.targetMM,speedMMS:state.speedMMS,gateS:state.gateS,
   turns:winding.turns,sign:winding.sign,
   referenceMV:/^[+-]\d+$/.test(state.inputMode)?Number(state.inputMode):null,
   mutualMH:100,standardCurrentMA:quantize(1000*mutual.primary,.01),
   voltageMV:state.power?samples[0].value:null,witnessMV:state.power?samples[1].value:null,
   overload:state.power&&samples.some(s=>s.overload),
   cursor:{settingS:state.cursorS,timeS:cursor?.timeS??null,voltageMV:cursor?.voltageMV??null,
    witnessMV:cursor?.witnessMV??null},
   record:state.power&&record?{active:record.active,overload:record.overload,trace:trace.map(({timeS,voltageMV,witnessMV})=>({timeS,voltageMV,witnessMV}))}:null
  };
 }
 function physicsReport(){alive();return audit.report();}
 Object.defineProperty(read,'physicsReport',{value:physicsReport});
 function answer(action) {
  active();keys(action,['action','fluxChange'],'answer');
  if(action.action!=='answer')throw Error('Invalid answer action');
  const submitted=number(action.fluxChange,-Number.MAX_VALUE,Number.MAX_VALUE,'fluxChange');
  const expected=(fluxWb(G.rail.max,field)-fluxWb(G.rail.min,field))*1e6;
  const correct=acceptedFlux(submitted,expected);
  state.result={correct,submitted:{fluxChange:submitted},checks:{fluxChange:correct}};
  state.phase=correct?'success':'failed';return structuredClone(state.result);
 }
 return {state,turn,press,advance,read,answer,physicsReport,destroy(){destroyed=true;}};
}
