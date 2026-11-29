import {common,keys,number} from '../shared/validate.js';
import {A,SIDE_AREA_MM2,FIXED_LIQUID_ML,gasVolumeML,auxiliaryGeometry} from './air-geometry.js';
import {clamp,motorInterval,circuit,limitedRate,airStep,airReading} from './air-physics.js';

export function createAirWorld(config) {
 const seed=common(config,'poiseuille-flow');
 keys(config.instrument??{},['design','auxGasML'],'instrument');
 const auxGasML=config.instrument?.auxGasML===undefined?0:number(config.instrument.auxGasML,0,1.2,'instrument.auxGasML');
 if(auxGasML>0&&auxGasML<.1)throw Error('Auxiliary volume must contain its connector (minimum 0.1 mL)');
 if(config.instrument?.design!=='trapped-air')throw Error('Invalid design');
 const initial=config.initial??{};keys(initial,['rateMLMin','gasML'],'initial');
 const rateMLMin=initial.rateMLMin===undefined?0:number(initial.rateMLMin,0,A.pump.rateMaxMLMin,'initial.rateMLMin');
 const gasML=initial.gasML===undefined?A.gas.initialML:number(initial.gasML,A.gas.minML,A.gas.maxML,'initial.gasML');
 // Preserve the specimen distribution and answer units; the unknown stays
// in this closure, never in state/read/renderer/reference or a control label.
 let x=(seed+0x6d2b79f5)>>>0;x=Math.imul(x^(x>>>15),x|1);x^=x+Math.imul(x^(x>>>7),x|61);
 const mu=(1.05+1.35*((x^(x>>>14))>>>0)/4294967296)*1e-3;
 let gasPV=A.atmospherePa*gasVolumeML(A.side.initialXMM,gasML,auxGasML);
 const s={phase:'active',action_index:0,clicks:[],result:null,design:'trapped-air',t:0,
  atmospherePa:A.atmospherePa,rateMLMin,gasML,gasSetML:gasML,ventOpen:true,
  meniscusMM:A.side.initialXMM,pumpML:A.pump.initialML,sourceML:A.pump.sourceML,
  running:false,refilling:false,pumpVelocityMLPerS:0,forceLimit:false,
  deliveredML:0,lifetimeDeliveredML:0,clockS:0,effluentML:0,outletRateMLPerS:0,
  winding:{rate:rateMLMin/A.pump.perTurnMLMin,gas:(gasML-A.gas.minML)/A.gas.perTurnML}};
 // Renderer-only measured shape. No auxiliary capacity, gas inventory or Y
 // pressure enters LCDs, status, or enumerable snapshots.
 if(auxGasML)Object.defineProperty(s,'auxiliaryGeometry',{value:auxiliaryGeometry(auxGasML)});
 s.initialInventoryML=s.pumpML+s.sourceML+FIXED_LIQUID_ML+SIDE_AREA_MM2*s.meniscusMM/1000;
 let destroyed=false;
 const alive=()=>{if(destroyed)throw Error('World destroyed');};
 const active=()=>{alive();if(s.phase!=='active')throw Error('Session ended');};
 function turn(id,turns) {
  active();number(turns,-20,20,'turns');
  if(id==='rate') {
   s.rateMLMin=clamp(s.rateMLMin+turns*A.pump.perTurnMLMin,0,A.pump.rateMaxMLMin);
   s.winding.rate=s.rateMLMin/A.pump.perTurnMLMin;
  } else if(id==='gas') {
   // The vent cam releases the second carriage brake. Closing the vent
// physically locks its current position; this is not a scoring prerequisite.
   if(!s.ventOpen)return false;
   s.gasSetML=clamp(s.gasSetML+turns*A.gas.perTurnML,A.gas.minML,A.gas.maxML);
   s.winding.gas=(s.gasSetML-A.gas.minML)/A.gas.perTurnML;
  } else return false;
  return true;
 }
 function press(id) {
  active();
  if(id==='run') {
   if(s.refilling||!s.running&&s.pumpML<=1e-10)return false;
   s.running=!s.running;
  } else if(id==='refill') {
   if(s.running||s.pumpVelocityMLPerS>1e-5)return false;
   if(s.refilling)s.refilling=false;
   else if(s.pumpML<A.pump.capacityML-1e-10&&s.sourceML>0)s.refilling=true;
   else return false;
  } else if(id==='zero') {
   if(s.running||s.refilling||s.pumpVelocityMLPerS>1e-5)return false;
   s.deliveredML=0;s.clockS=0;
  } else if(id==='vent') {
   s.ventOpen=!s.ventOpen;
   if(!s.ventOpen) {
    s.gasSetML=s.gasML;
    s.winding.gas=(s.gasSetML-A.gas.minML)/A.gas.perTurnML;
   }
  } else return false;
  return true;
 }
 function advance(seconds) {
  active();number(seconds,0,120,'seconds');
  let remaining=seconds;
  while(remaining>1e-12) {
   let h=Math.min(remaining,A.integrationStepS);
   const u=SIDE_AREA_MM2*s.meniscusMM/1000;
   const command=s.running&&!s.refilling&&s.pumpML>1e-10?s.rateMLMin/60:0;
   const target=limitedRate(command,u,gasPV,s.gasML,mu,s.atmospherePa,auxGasML);
   const v0=s.refilling||s.pumpML<=1e-10?0:limitedRate(s.pumpVelocityMLPerS,u,gasPV,s.gasML,mu,s.atmospherePa,auxGasML);
   const tau=s.running?A.pump.tauRunS:A.pump.tauStopS;
   const motor=dt=>motorInterval(v0,target,dt,tau);
   s.forceLimit=target<command-1e-8;
   let empty=false;
   if(motor(h).volume>=s.pumpML&&s.pumpML>1e-10) {
    // Locate the *physical* piston/end-cap contact time, not the wait endpoint.
    let lo=0,hi=h;
    for(let i=0;i<40;i++){const m=(lo+hi)/2;if(motor(m).volume<s.pumpML)lo=m;else hi=m;}
    h=(lo+hi)/2;empty=true;
   }
   const dose=Math.min(s.pumpML,motor(h).volume);
   const gasSpeed=s.ventOpen?clamp((s.gasSetML-s.gasML)/h,-A.gas.speedMLPerS,A.gas.speedMLPerS):0;
   const next=airStep({sideML:u,gasPV,gasML:s.gasML,gasSpeed,ventOpen:s.ventOpen,atmospherePa:s.atmospherePa,auxGasML},
    mu,h,t=>motor(t).rate,dose);
   gasPV=next.gasPV;s.meniscusMM=next.sideML*1000/SIDE_AREA_MM2;
   s.gasML=clamp(s.gasML+gasSpeed*h,A.gas.minML,A.gas.maxML);
   s.pumpML-=dose;s.deliveredML+=dose;s.lifetimeDeliveredML+=dose;s.effluentML+=next.outML;
   s.pumpVelocityMLPerS=motor(h).rate;
   if(empty||s.pumpML<=1e-10) {s.pumpML=0;s.pumpVelocityMLPerS=0;s.running=false;}
   if(s.refilling) {
    const draw=Math.min(A.pump.refillMLPerS*h,A.pump.capacityML-s.pumpML,s.sourceML);
    s.pumpML+=draw;s.sourceML-=draw;s.pumpVelocityMLPerS=0;
    if(s.pumpML>=A.pump.capacityML-1e-10||s.sourceML<=1e-10)s.refilling=false;
   }
   s.outletRateMLPerS=circuit(next.sideML,gasPV,s.gasML,s.pumpVelocityMLPerS,mu,s.atmospherePa,auxGasML).outRate;
   s.t+=h;s.clockS+=h;remaining-=h;
  }
 }
 function answer(a) {
  active();keys(a,['action','viscosity'],'answer');
  if(a.action!=='answer')throw Error('Invalid answer');
  const submitted={viscosity:number(a.viscosity,-Number.MAX_VALUE,Number.MAX_VALUE,'viscosity')};
  const checks={viscosity:Math.abs(submitted.viscosity-mu)<=A.viscosityRelativeTolerance*mu};
  s.result={correct:checks.viscosity,submitted,checks};s.phase=checks.viscosity?'success':'failed';return s.result;
 }
 return {state:s,turn,press,advance,answer,read(){alive();return airReading(s);},destroy(){destroyed=true;}};
}
