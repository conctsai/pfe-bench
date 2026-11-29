import {common,keys,number} from '../shared/validate.js';
import {hardenedCrest,hardenedTrace,incidentAt} from './tdr-hardened.js';
import {G} from './geometry.js';
import {TDR,immersedMm,wetLengthMm} from './tdr-geometry.js';
import {finiteRodVacuumF,wetFieldFraction} from './tdr-field.js';
import {INPUTS,STANDARD_PF,instrumentTrace} from './tdr-instrument.js';
import {clamp,quantize,probeLoad,pulseTrace,crestDeficit,mechanicalSweep} from './tdr-physics.js';

export function createTdrWorld(config) {
 const seed=common(config,'dielectric-relaxation');
 keys(config.instrument,['design','hardening','minimal'],'instrument');
 if(config.instrument.design!==TDR.design) throw Error('Invalid instrument.design');
 const hardening=config.instrument.hardening??false;if(typeof hardening!=='boolean')throw Error('Invalid instrument.hardening');
 const minimal=config.instrument.minimal??false;if(typeof minimal!=='boolean')throw Error('Invalid instrument.minimal');
 const initial=config.initial===undefined?{}:config.initial;
 keys(initial,['widthUs','depthMm','bath','power'],'initial');
 const widthUs=quantize(initial.widthUs===undefined?.020:number(initial.widthUs,TDR.widthMinUs,TDR.widthMaxUs,'initial.widthUs'),TDR.widthQuantumUs);
 const depthMm=initial.depthMm===undefined?0:number(initial.depthMm,0,TDR.mechanics.depthMax,'initial.depthMm');
 const bath=initial.bath===undefined?'reference':initial.bath;
 if(!['reference','sample'].includes(bath)) throw Error('Invalid initial.bath');
 const power=initial.power===undefined?false:initial.power;
 if(typeof power!=='boolean') throw Error('Invalid initial.power');
 let rng=seed>>>0;
 const random=()=>{
  rng=(rng+0x6d2b79f5)>>>0; let x=rng;
  x=Math.imul(x^(x>>>15),x|1); x^=x+Math.imul(x^(x>>>7),x|61);
  return ((x^(x>>>14))>>>0)/4294967296;
 };
 // Neither dielectric parameters nor the fitted geometry enter public state.
 const specimen=Object.freeze({tauS:(18+62*random())*1e-6,deltaEps:80+90*random()});
 // The field geometry is exactly the rendered radius, spacing and length;
 // no seeded multiplier changes the electrical length of identical rods.
 const probe=Object.freeze({vacuumF:finiteRodVacuumF(),strayF:(4+3*random())*1e-12,parasiticF:hardening?(45+40*random())*1e-12:0,parasiticTauS:hardening?(5+9*random())*1e-6:1e-6,riseS:hardening?(1.4+1.8*random())*1e-6:0});
 const bridgeGain=minimal?1.06+.22*random():1,bridgeOffset=minimal?16+18*random():0;
 const receiver=minimal?Object.freeze({gain:bridgeGain,receiverS:(.45+.55*random())*1e-6,feedthrough:(35+65*random())*1e-6,riseS:probe.riseS}):null;
 const trayMm=bath==='sample'?-TDR.mechanics.trayPitch:0;
 const state={phase:'active',action_index:0,clicks:[],result:null,design:TDR.design,
  hardening,minimal,inputIndex:0,cursorRatio:1,t:0,power,widthUs,widthLog:Math.log10(widthUs),depthMm,depthTargetMm:depthMm,
  trayMm,trayTargetMm:trayMm,stableS:0,scopeElapsedS:0,notice:'',
  winding:{width:Math.log10(widthUs/TDR.widthMinUs)/TDR.widthPitch,depth:depthMm/TDR.mechanics.depthPitch}};
 let analogDeficit=0, analogTrace=Array(181).fill(0),pending=null,capture=null;
 let destroyed=false,maxPenetration=0,minClearance=Infinity,latest;
 const alive=()=>{if(destroyed) throw Error('World destroyed');};
 const active=()=>{alive();if(state.phase!=='active') throw Error('Session ended');};
 const moving=()=>Math.abs(state.depthMm-state.depthTargetMm)>1e-9||Math.abs(state.trayMm-state.trayTargetMm)>1e-9;
 function recordGeometry(fromDepth=state.depthMm,fromTray=state.trayMm) {
  latest=mechanicalSweep(fromDepth,state.depthMm,fromTray,state.trayMm);
  maxPenetration=Math.max(maxPenetration,latest.penetrationMm);
  minClearance=Math.min(minClearance,latest.minimumClearanceMm);
 }
 recordGeometry();
 function physicsReport() {
  alive();
  return {max_recorded_penetration:maxPenetration,penetration_unit:'mm',
   minimum_recorded_clearance_mm:minClearance,clearances_mm:{...latest.clearancesMm},
   probe_descent_mm:state.depthMm,immersed_rod_length_mm:immersedMm(state.depthMm),tray_offset_mm:state.trayMm,
   scope:'mm; rigid rod/holder/cup/guide envelopes, independent-axis motor travel and full knob rotation. Rim microswitch permits tray motion only at the raised stop. Intended bearings, rigid joints, displaced fluid and flexible coax are not solid collisions.'};
 }
 function resetAcquisition() { state.stableS=0; state.scopeElapsedS=0; state.notice=''; }
 function turn(id,turns) {
  active(); number(turns,-20,20,'turns');
  if(id==='cursor'&&minimal){state.cursorRatio=quantize(clamp(state.cursorRatio+turns*.5,-.15,2.85),.0001);return true;}
  if(id==='input'&&minimal){state.inputIndex=clamp(state.inputIndex+Math.round(turns*2),0,2);return true;}
  if(id==='width') {
   const width=quantize(clamp(state.widthUs*10**(turns*TDR.widthPitch),TDR.widthMinUs,TDR.widthMaxUs),TDR.widthQuantumUs);
   if(width!==state.widthUs) {
    state.widthUs=width;state.widthLog=Math.log10(width);
    state.winding.width=Math.log10(width/TDR.widthMinUs)/TDR.widthPitch;
    analogDeficit=0;analogTrace.fill(0);resetAcquisition();recordGeometry();
   }
  } else if(id==='depth') {
   if(Math.abs(state.trayMm-state.trayTargetMm)>1e-9) {state.notice='LOCKED';return true;}
   const target=clamp(state.depthTargetMm+turns*TDR.mechanics.depthPitch,0,TDR.mechanics.depthMax);
   if(target!==state.depthTargetMm) {
    state.depthTargetMm=target;state.winding.depth=target/TDR.mechanics.depthPitch;
    resetAcquisition();recordGeometry();
   }
  } else return false;
  return true;
 }
 function press(id) {
  active();
  if(id==='trigger'&&minimal){if(!state.power)return false;pending={input:INPUTS[state.inputIndex],depth:state.depthMm,tray:state.trayMm,widthUs:state.widthUs,t:state.t};return true;}
  if(id==='power') { state.power=!state.power;if(!state.power){pending=null;capture=null;}resetAcquisition();return true; }
  if(id!=='bath') return false;
  if(!state.power) { state.notice='OFF';return true; }
  if(state.depthMm>1e-9||state.depthTargetMm>1e-9) { state.notice='LOCKED';return true; }
  if(moving()) { state.notice='MOVING';return true; }
  state.trayTargetMm=state.trayMm===0?-TDR.mechanics.trayPitch:0;
  resetAcquisition();return true;
 }
 function integrate(seconds,depth,tray) {
  if(minimal)return;
  if(seconds<=0) return;
  let target=0,trace=Array(181).fill(0);
  if(state.power) {
   const load=probeLoad(depth,tray,specimen,probe);
   if(hardening){
    const branches=[{cdF:probe.parasiticF,tauS:probe.parasiticTauS},...(load.cdF>0?[{cdF:load.cdF,tauS:load.tauS}]:[])];
    target=hardenedCrest(state.widthUs,load.ciF,branches,probe.riseS);
    trace=hardenedTrace(state.widthUs,load.ciF,branches,probe.riseS).map(p=>p.deficitUv*1e-6);
   }else{target=crestDeficit(state.widthUs,load.ciF,load.cdF,load.tauS);trace=pulseTrace(state.widthUs,load);}
   state.scopeElapsedS+=seconds;
  }
  const a=-Math.expm1(-seconds/TDR.averageTimeS);
  analogDeficit+=a*(target-analogDeficit);
  for(let i=0;i<trace.length;i++) analogTrace[i]+=a*(trace[i]-analogTrace[i]);
 }
 function advance(seconds) {
  active();number(seconds,0,120,'seconds');
  const finish=state.t+seconds;
  let left=seconds;
  // The actual motor speed, not the knob target, sets immersion and fields.
  // Midpoint quadrature resolves the moving-boundary measurement at <=20 ms.
  while(left>1e-12&&state.power&&moving()) {
   const d=state.depthMm,x=state.trayMm;
   const dtime=Math.abs(state.depthTargetMm-d)/TDR.mechanics.depthSpeed;
   const xtime=Math.abs(state.trayTargetMm-x)/TDR.mechanics.traySpeed;
   const dt=Math.min(left,.02,Math.max(dtime,xtime));
   // Resolve round-off at a physical end stop (tolerance < 10^-10 mm).
   const approach=(a,b,s)=>Math.abs(b-a)<=s*dt+1e-10?b:a+Math.sign(b-a)*s*dt;
   state.depthMm=approach(d,state.depthTargetMm,TDR.mechanics.depthSpeed);
   state.trayMm=approach(x,state.trayTargetMm,TDR.mechanics.traySpeed);
   integrate(dt,(d+state.depthMm)/2,(x+state.trayMm)/2);
   recordGeometry(d,x);state.stableS=0;left-=dt;
  }
  if(left>0) {integrate(left,state.depthMm,state.trayMm);state.stableS+=left;}
  state.t=finish;
  if(minimal&&pending&&state.t>=pending.t+TDR.periodS){
   const f=wetFieldFraction(wetLengthMm(pending.depth)),sample=pending.tray<-75;
   const ci=pending.input==='STANDARD'?STANDARD_PF*1e-12:pending.input==='ZERO'?1e-15:
    probe.strayF+probe.vacuumF*(1+f*((sample?TDR.backgroundEps:TDR.referenceEps)-1));
   const branches=pending.input!=='PROBE'?[]:[{cdF:probe.parasiticF,tauS:probe.parasiticTauS},
    ...(sample&&f>0?[{cdF:probe.vacuumF*f*specimen.deltaEps,tauS:specimen.tauS}]:[])];
   const offset=bridgeOffset+3*Math.sin(pending.t/65),jitterUs=.0015*(random()-.5);
   const raw=instrumentTrace(pending.widthUs,ci,branches,receiver,181,jitterUs);
   // Bounded aperture jitter and triangular ADC noise are drawn once per
   // acquisition. Rendering and repeated observation never resample them.
   const noise=()=>.12*(random()+random()-1);
   capture={input:pending.input,widthUs:pending.widthUs,trace:raw.map(p=>({
    timeUs:quantize(p.timeUs,.0001),incidentMv:quantize(p.incidentMv+noise()*.025,.01),
    bridgeUv:quantize(clamp(p.bridgeUv+offset+noise(),-2000,2000),.1)}))};pending=null;
  }
 }
 function read() {
  alive();
  const immersion=minimal?wetLengthMm(state.depthMm):immersedMm(state.depthMm),inSample=state.trayMm< -TDR.mechanics.trayPitch/2;
  const medium=immersion===0?'AIR':(immersion<TDR.rodLengthMm-1e-8?'PARTIAL ':'')+(inSample?'SAMPLE':'REF OIL');
  const status=!state.power?'OFF':moving()?'MOVING':state.stableS<TDR.readyTimeS?'AVERAGING':'READY';
  if(minimal){
   const trace=state.power&&capture?capture.trace:[],target=state.cursorRatio*(capture?.widthUs??state.widthUs),cursor=trace.length?trace.reduce((a,p)=>Math.abs(p.timeUs-target)<Math.abs(a.timeUs-target)?p:a,trace[0]):null;
   return {minimal:true,power:state.power,status:!state.power?'OFF':pending?'ARMED':capture?'TRACE':'NO TRACE',medium,widthUs:state.widthUs,
    input:INPUTS[state.inputIndex],captureInput:capture?.input??INPUTS[state.inputIndex],
    captureWidthUs:capture?.widthUs??state.widthUs,descentMm:quantize(state.depthMm,.1),targetMm:quantize(state.depthTargetMm,.1),trayMm:quantize(state.trayMm,.1),notice:state.notice,
    cursor:{timeUs:cursor?.timeUs??null,incidentMv:cursor?.incidentMv??null,bridgeUv:cursor?.bridgeUv??null},trace};
  }
  const deficitUv=state.power?quantize(analogDeficit*1e6,TDR.amplitudeQuantumUv):null;
  const trace=state.power?analogTrace.map((v,i)=>{
   const u=-.15+3*i/(analogTrace.length-1),a=hardening?incidentAt(u*state.widthUs*1e-6,state.widthUs,probe.riseS):TDR.incidentV*Math.max(0,Math.min(u,2-u));
   const d=quantize(v*1e6,TDR.amplitudeQuantumUv);
   return {timeUs:u*state.widthUs,incidentMv:a*1000,reflectedMv:a*1000-d/1000,deficitUv:d};
  }):[];
  const incident=hardening?incidentAt(state.widthUs*1e-6,state.widthUs,probe.riseS):TDR.incidentV;
  return {power:state.power,status,medium,rise1090Us:hardening?quantize(probe.riseS*1e6*Math.log(9),.001):0,notice:state.notice,widthUs:state.widthUs,
   incidentMv:state.power?incident*1000:null,
   reflectedMv:state.power?incident*1000-deficitUv/1000:null,deficitUv,
   descentMm:quantize(state.depthMm,.1),targetMm:state.depthTargetMm,immersionMm:quantize(immersion,.1),
   trayMm:quantize(state.trayMm,.1),sweeps:Math.floor((state.scopeElapsedS+1e-10)/TDR.periodS),
   triggerPhase:state.scopeElapsedS/TDR.periodS%1,trace};
 }
 Object.defineProperty(read,'physicsReport',{value:physicsReport});
 function answer(action) {
  active();keys(action,['action','tau'],'answer');
  if(action.action!=='answer') throw Error('Invalid answer action');
  const tau=number(action.tau,-Number.MAX_VALUE,Number.MAX_VALUE,'tau'),truth=specimen.tauS*1e6;
  const ok=Math.abs(tau-truth)<=Math.max(G.toleranceUs,G.toleranceRelative*truth);
  state.result={correct:ok,submitted:{tau},checks:{tau:ok},score:ok?1:0};
  state.phase=ok?'success':'failed';return structuredClone(state.result);
 }
 return {state,read,turn,press,advance,answer,physicsReport,
  pick:()=>false,move:()=>false,rotate:()=>false,release:()=>false,
  destroy(){destroyed=true;}};
}
