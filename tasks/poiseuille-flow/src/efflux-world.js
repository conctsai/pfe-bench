import {common,keys,number} from '../shared/validate.js';
import {E} from './efflux-geometry.js';
import {BASE_ML,DRAW_ML,UPPER_A_ML,UPPER_B_ML,clamp,hydraulicStep,thermalStep,effluxReading,glassReading} from './efflux-physics.js';

export function createEffluxWorld(config) {
 const seed=common(config,'poiseuille-flow');
 keys(config.instrument??{},['variant'],'instrument');
 if(config.instrument?.variant!=='gravity-efflux')throw Error('Invalid variant');
 const initial=config.initial??{};
 keys(initial,['bathSetC','bathC','temperatureBiasC','sampleAlphaPerK'],'initial');
 const bias=initial.temperatureBiasC===undefined?0:number(initial.temperatureBiasC,-2,2,'initial.temperatureBiasC');
 const alpha=initial.sampleAlphaPerK===undefined?.028:number(initial.sampleAlphaPerK,.015,.08,'initial.sampleAlphaPerK');
 const bathSetC=initial.bathSetC===undefined?22:number(initial.bathSetC,E.bath.minC,E.bath.maxC,'initial.bathSetC');
 const bathC=initial.bathC===undefined?bathSetC-bias:number(initial.bathC,E.bath.minC,E.bath.maxC,'initial.bathC');
 let rng=seed>>>0;
 const random=()=>{rng=(rng+0x6d2b79f5)>>>0;let x=rng;x=Math.imul(x^(x>>>15),x|1);x^=x+Math.imul(x^(x>>>7),x|61);return ((x^(x>>>14))>>>0)/4294967296;};
 // Specimen properties never enter state/read/reference. Only a balance force,
 // thermometer, liquid boundaries and the two optical gate events are observable.
 const specimen={mu20:(1.05+1.35*random())*1e-3,rho:1100+140*random(),alpha};
 const liquids={reference:{mu20:E.referenceViscosityPaS,rho:998.2,alpha:.024},sample:specimen};
 const s={phase:'active',action_index:0,clicks:[],result:null,variant:'gravity-efflux',t:0,
  bathSetC,bathC,liquidC:bathC,vacuumPa:5000,
  winding:{bath:(bathSetC-E.bath.minC)/E.bath.perTurnC,vacuum:3},
  fluid:null,pendingFluid:null,mode:'empty',gate:'none',elapsedS:0,temperatureOK:true,
  chargeML:0,baseML:0,upperML:0,receiverML:0,densityCellML:0,
  sourceML:{reference:E.sourceInitialML,sample:E.sourceInitialML},balanceMassG:E.density.glassMassG};
 // Electronic channels share a zero. Only their indications, not the bias,
 // enter the observable state. The physical bath/liquid temperatures stay true.
 function sensors() {
  if(!bias)return;
  s.bathIndicationC=s.bathC+bias;s.liquidIndicationC=s.liquidC+bias;
 }
 sensors();
 let destroyed=false;
 const alive=()=>{if(destroyed)throw Error('World destroyed');};
 const active=()=>{alive();if(s.phase!=='active')throw Error('Session ended');};
 const full=()=>s.chargeML>=E.chargeML-1e-8&&s.densityCellML>=E.density.volumeML-1e-8;
 function clearClock(){s.gate='none';s.elapsedS=0;s.temperatureOK=true;}
 function turn(id,turns) {
  active();number(turns,-20,20,'turns');
  if(id==='bath') {
   s.bathSetC=clamp(s.bathSetC+turns*E.bath.perTurnC,E.bath.minC,E.bath.maxC);
   s.winding.bath=(s.bathSetC-E.bath.minC)/E.bath.perTurnC;
  } else if(id==='vacuum') {
   s.vacuumPa=clamp(s.vacuumPa+turns*E.vacuum.perTurnPa,E.vacuum.minPa,E.vacuum.maxPa);
   s.winding.vacuum=(s.vacuumPa-E.vacuum.minPa)/E.vacuum.perTurnPa;
  } else return false;
  return true;
 }
 function press(id) {
  active();
  if(id==='load-ref'||id==='load-sample') {
   if(['purging','filling','drawing','flow'].includes(s.mode))return false;
   s.pendingFluid=id==='load-ref'?'reference':'sample';
   clearClock();
   if(s.chargeML+s.densityCellML>1e-9)s.mode='purging';
   else {s.fluid=s.pendingFluid;s.pendingFluid=null;s.mode='filling';}
  } else if(id==='draw') {
   if(!full()||['purging','filling'].includes(s.mode))return false;
   clearClock();s.mode='drawing';
  } else if(id==='start') {
   if(s.mode!=='ready')return false;
   s.mode='flow';s.gate='armed';s.elapsedS=0;
   s.temperatureOK=effluxReading(s).at20&&effluxReading(s).stable;
  } else if(id==='reset') {
   // Stop preparation/abort a timing run, open the vent, keep ALL liquid.
   // The menisci continue to equalize; resetting a stopwatch cannot reset head.
   clearClock();s.pendingFluid=null;s.mode=s.chargeML>0?'loaded':'empty';
  } else return false;
  return true;
 }
 function removeCharge(ml) {
  const next=Math.max(0,s.chargeML-ml),base=Math.min(BASE_ML,next);
  const mobile=next-base,old=s.upperML+s.receiverML;
  // Positive-displacement wash manifold drains both limbs (not a timed run).
  s.upperML=old?mobile*s.upperML/old:0;s.receiverML=mobile-s.upperML;
  s.baseML=base;s.chargeML=next;
 }
 function addCharge(ml) {
  const base=Math.min(ml,BASE_ML-s.baseML);
  s.baseML+=base;s.receiverML+=ml-base;s.chargeML+=ml;
 }
 function evolve(dt,mu) {
  const mobile=s.upperML+s.receiverML;
  if(!s.fluid||mobile<=0||s.baseML<BASE_ML-1e-8||s.mode==='ready'||s.mode==='purging')return;
  const old=s.upperML,draw=s.mode==='drawing';
  const next=hydraulicStep(old,mobile,dt,liquids[s.fluid].rho,mu,draw?s.vacuumPa:0,draw?DRAW_ML:Infinity);
  s.upperML=next;s.receiverML=mobile-next;
  if(draw&&next>=DRAW_ML-1e-8) {
   s.upperML=DRAW_ML;s.receiverML=mobile-DRAW_ML;s.mode='ready';
  }
  if(s.mode!=='flow')return;
  const drop=old-next;
  // A/B crossings are observed during integration, not inferred from viscosity.
  if(s.gate==='armed'&&next<=UPPER_A_ML&&drop>0) {
   s.gate='timing';s.elapsedS=dt*clamp((UPPER_A_ML-next)/drop,0,1);
  } else if(s.gate==='timing')s.elapsedS+=dt;
  if(s.gate==='timing'&&next<=UPPER_B_ML&&drop>0) {
   s.elapsedS=Math.max(0,s.elapsedS-dt*clamp((UPPER_B_ML-next)/drop,0,1));s.gate='complete';
  }
  if(s.gate==='armed'||s.gate==='timing')s.temperatureOK&&=effluxReading(s).at20&&effluxReading(s).stable;
  if(s.elapsedS>=E.timerMaxS){s.elapsedS=E.timerMaxS;s.gate='limit';}
 }
 function advance(seconds) {
  active();number(seconds,0,120,'seconds');
  for(let remaining=seconds;remaining>1e-10;) {
   const dt=Math.min(.04,remaining);remaining-=dt;
   const oldT=s.liquidC;
   Object.assign(s,thermalStep(s.bathC,s.liquidC,s.bathSetC-bias,dt));
   if(s.mode==='purging') {
    const u=Math.min(s.chargeML,E.loadRateMLPerS*dt),d=Math.min(s.densityCellML,E.densityRateMLPerS*dt);
    removeCharge(u);s.densityCellML-=d;s.sourceML[s.fluid]+=u+d;
    if(s.chargeML+s.densityCellML<1e-8) {
     s.chargeML=s.baseML=s.upperML=s.receiverML=s.densityCellML=0;
     s.fluid=s.pendingFluid;s.pendingFluid=null;s.mode='filling';
    }
   } else if(s.mode==='filling') {
    const u=Math.min(E.chargeML-s.chargeML,E.loadRateMLPerS*dt),d=Math.min(E.density.volumeML-s.densityCellML,E.densityRateMLPerS*dt);
    const prior=s.chargeML;
    addCharge(u);s.densityCellML+=d;s.sourceML[s.fluid]-=u+d;
    if(s.chargeML>0)s.liquidC=(prior*s.liquidC+u*E.temperatureC)/s.chargeML;
    if(full())s.mode='loaded';
   }
   sensors();
   if(s.fluid) {
    const liquid=liquids[s.fluid],mu=liquid.mu20*Math.exp(-liquid.alpha*((oldT+s.liquidC)/2-E.temperatureC));
    evolve(dt,mu);
    // The density bottle and source stocks are maintained at laboratory 20 °C.
    s.balanceMassG=E.density.glassMassG+liquid.rho*s.densityCellML/1000;
   }
  }
  s.t+=seconds;
 }
 function read(){alive();return effluxReading(s);}
 // Internal golden convenience only: the very same engraved analog division
 // visible in a look, never an unquantized state/temperature or extra LCD field.
 read.glass=()=>{alive();return glassReading(s.bathC);};
 function answer(action) {
  active();keys(action,['action','viscosity'],'answer');
  if(action.action!=='answer')throw Error('Invalid answer action');
  const submitted=number(action.viscosity,-Number.MAX_VALUE,Number.MAX_VALUE,'viscosity');
  const correct=Math.abs(submitted-specimen.mu20)<=E.viscosityRelativeTolerance*specimen.mu20;
  s.result={correct,submitted:{viscosity:submitted},checks:{viscosity:correct}};
  s.phase=correct?'success':'failed';return structuredClone(s.result);
 }
 return {state:s,turn,press,advance,read,answer,destroy(){destroyed=true;}};
}
