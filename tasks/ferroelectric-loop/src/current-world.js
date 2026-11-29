import {common,keys,number,integer} from '../shared/validate.js';
import {clamp,quantize,makeMaterial,loopIntercepts} from './physics.js';
import {C} from './current-geometry.js';
import {MODES,createCurrentDynamics,driveCurrent,integrateCurrent} from './current-physics.js';

export function createCurrentWorld(config) {
 const seed=common(config,'ferroelectric-loop');
 const instrument=keys(config.instrument??{},['variant'],'instrument');
 if(instrument.variant!=='current-integration')throw Error('Invalid instrument.variant');
 const ini=keys(config.initial??{},['amplitudeV','frequencyHz','power','ground','hold','xScale','iScale','qScale','xOffsetV','iOffsetV','cursor','polarity','mode','page','conductanceNS','qZeroUC','closed'],'initial');
 const n=(key,def,lo,hi)=>ini[key]===undefined?def:number(ini[key],lo,hi,'initial.'+key);
 const b=(key,def)=>{
  if(ini[key]!==undefined&&typeof ini[key]!=='boolean')throw Error('Invalid initial.'+key);
  return ini[key]??def;
 };
 const choice=(key,def,allowed)=>{
  const value=ini[key]===undefined?def:ini[key];
  if(!allowed.includes(value))throw Error('Invalid initial.'+key);
  return value;
 };
 let rng=seed>>>0;
 const random=()=>{
  rng=(rng+0x6d2b79f5)>>>0;let x=rng;
  x=Math.imul(x^(x>>>15),x|1);x^=x+Math.imul(x^(x>>>7),x|61);
  return ((x^(x>>>14))>>>0)/4294967296;
 };
 // Only these calibrated constants are engraved. Conductance and domains are
 // private specimen properties: the operator must measure them, not read them.
 const engraving={areaMM2:[12.57,16,19.63][Math.floor(random()*3)],
  thicknessMM:.30+.02*Math.floor(random()*8),divider:C.divider,transimpedanceOhm:C.transimpedanceOhm};
 const specimen={areaM2:engraving.areaMM2*1e-6,thicknessM:engraving.thicknessMM*1e-3,
  conductanceS:(75+95*random())*1e-9};
 const median=(2.1+1.2*random())*1e5;
 const material=makeMaterial({Ps:.19+.09*random(),median,spread:.38*median,disorder:.86*median,
  bias:(random()-.5)*.22e5,epsilon:850+600*random(),tau:.00045+.00025*random()});
 const offsetX=quantize(n('xOffsetV',(random()-.5)*.3,-.4,.4),C.adcQuantumV);
 const offsetI=quantize(n('iOffsetV',(random()-.5)*.16,-.4,.4),C.adcQuantumV);
 const polarity=integer(n('polarity',0,-1,1),-1,1,'initial.polarity');
 const state={phase:'active',action_index:0,clicks:[],result:null,variant:'current-integration',t:0,
  power:b('power',false),ground:b('ground',false),hold:b('hold',false),closed:b('closed',false),
  amplitudeV:quantize(n('amplitudeV',100,0,420),.1),frequencyHz:quantize(n('frequencyHz',12,1,50),.1),
  mode:choice('mode','sine',MODES),page:choice('page','current',['current','charge']),
  xScale:choice('xScale',1,C.xScales),iScale:choice('iScale',.5,C.iScales),qScale:choice('qScale',2,C.qScales),
  trimX:0,trimI:0,conductanceNS:quantize(n('conductanceNS',0,0,400),.1),qZeroUC:quantize(n('qZeroUC',0,-20,20),.001),
  cursor:integer(n('cursor',0,0,C.intervals),0,C.intervals,'initial.cursor'),
  engraving,trace:[],ready:false,clipped:false,overload:false,sweeps:0,driftUC:null,biasUA:null,
  acquisition:{kind:'none',mode:null,ground:false,amplitudeV:null,frequencyHz:null,dt:null}};
 const dyn=createCurrentDynamics(material,specimen,polarity);
 let rawTrace=[],rawDC=null,partial=[],binCharge=0,binTime=0,dcTime=0,dcCharge=0,dcVoltage=0,destroyed=false;
 // A separate physical periodic D(E) experiment defines grading, not Ps, the
 // threshold median, or the operator's current-compensation/zero settings.
 const canonical=createCurrentDynamics(material,specimen),major=[];
 driveCurrent(canonical,material,specimen,{amplitudeV:C.referenceAmplitudeV,frequencyHz:C.referenceHz},.8,x=>{
  if(x.t>=.6-1e-10)major.push({E:x.E,D:x.D});
 });
 const target=loopIntercepts(major);
 if(!Number.isFinite(target.Pr)||!Number.isFinite(target.Ec))throw Error('Unresolved major loop');
 const alive=()=>{if(destroyed)throw Error('World destroyed');};
 const active=()=>{alive();if(state.phase!=='active')throw Error('Session ended');};
 const adc=(X,U)=>({X:quantize(clamp(X+offsetX,-C.adcLimitV,C.adcLimitV),C.adcQuantumV),
  U:quantize(clamp(U+offsetI,-C.adcLimitV,C.adcLimitV),C.adcQuantumV)});
 const display=p=>({X:quantize(p.X+state.trimX,C.adcQuantumV),U:quantize(p.U+state.trimI,C.adcQuantumV),Q:null});
 function refresh() {
  const raw=rawTrace.length?rawTrace:rawDC?[rawDC]:[];
  state.trace=raw.map(display);state.ready=raw.length===C.intervals+1||raw.length===1;
  state.overload=raw.some(p=>Math.abs(p.X)>=C.adcLimitV||Math.abs(p.U)>=C.adcLimitV);
  state.driftUC=null;state.biasUA=null;
  if(rawTrace.length===C.intervals+1&&!state.overload){
   const integral=integrateCurrent(state.trace,{dt:state.acquisition.dt,
    transimpedanceOhm:engraving.transimpedanceOhm,divider:engraving.divider,
    conductanceNS:state.conductanceNS,closed:state.closed,qZeroUC:state.qZeroUC});
   state.driftUC=quantize(integral.driftUC,.001);state.biasUA=quantize(integral.biasUA,.001);
   state.trace.forEach((p,i)=>{p.Q=quantize(integral.charge[i],C.chargeQuantumUC);});
  }
  state.clipped=state.overload||state.trace.some(p=>Math.abs(p.X)>5*state.xScale||
   (state.page==='current'?Math.abs(p.U)>4*state.iScale:p.Q!==null&&Math.abs(p.Q)>4*state.qScale));
 }
 function invalidate() {
  partial=[];binCharge=0;binTime=0;dcTime=0;dcCharge=0;dcVoltage=0;
  if(!state.hold){rawTrace=[];rawDC=null;state.acquisition={kind:'none',mode:null,ground:false,amplitudeV:null,frequencyHz:null,dt:null};}
 }
 function turn(id,turns) {
  active();number(turns,-20,20,'turns');
  const control={amplitude:['amplitudeV',C.amplitude],frequency:['frequencyHz',C.frequency],
   trimX:['trimX',C.trimX],trimI:['trimI',C.trimI],leakage:['conductanceNS',C.leakage],
   qZero:['qZeroUC',C.qZero],cursor:['cursor',C.cursor]}[id];
  if(!control)return false;
  const [key,r]=control,old=state[key];
  state[key]=quantize(clamp(old+turns*r.pitch,r.min,r.max),r.quantum);
  if(old!==state[key]&&['amplitude','frequency'].includes(id))invalidate();
  refresh();return true;
 }
 function press(id) {
  active();
  if(['power','ground','hold','close'].includes(id)){
   const key=id==='close'?'closed':id;state[key]=!state[key];
   if(id==='power'||id==='ground')invalidate();
  }else if(id==='mode'){
   state.mode=MODES[(MODES.indexOf(state.mode)+1)%MODES.length];invalidate();
  }else if(id==='page')state.page=state.page==='current'?'charge':'current';
  else if(id==='xScale')state.xScale=C.xScales[(C.xScales.indexOf(state.xScale)+1)%C.xScales.length];
  else if(id==='yScale'){
   const key=state.page==='current'?'iScale':'qScale',scales=state.page==='current'?C.iScales:C.qScales;
   state[key]=scales[(scales.indexOf(state[key])+1)%scales.length];
  }else return false;
  refresh();return true;
 }
 const acquisition=kind=>({kind,mode:state.mode,ground:state.ground,amplitudeV:state.power?state.amplitudeV:0,
  frequencyHz:state.frequencyHz,dt:kind==='cycle'?1/(state.frequencyHz*C.intervals):null});
 function advance(seconds) {
  active();number(seconds,0,120,'seconds');
  driveCurrent(dyn,material,specimen,{amplitudeV:state.power?state.amplitudeV:0,frequencyHz:state.frequencyHz,mode:state.mode,intervals:C.intervals},seconds,(x,previous,tick)=>{
   const dt=x.t-previous.t,I=state.ground?0:x.currentA;
   binCharge+=I*dt;binTime+=dt;
   // The DC reference uses the same amplifier and ADC with a ~10 ms aperture.
   // Switching transients are real until subsequent settled windows replace them.
   dcTime+=dt;dcCharge+=I*dt;dcVoltage+=(state.ground?0:(previous.sampleV+x.sampleV)/2)*dt;
   if(dcTime>=C.dcGateS){
    if(!state.hold&&(state.mode!=='sine'||state.ground)){
     rawDC=adc(dcVoltage/dcTime/engraving.divider,engraving.transimpedanceOhm*dcCharge/dcTime);
     rawTrace=[];state.acquisition=acquisition(state.ground?'zero':'dc');
    }
    dcTime=0;dcCharge=0;dcVoltage=0;
   }
   if(tick!==null){
    const p=adc(state.ground?0:x.sampleV/engraving.divider,engraving.transimpedanceOhm*binCharge/binTime);
    if(tick%C.intervals===0){
     if(partial.length===C.intervals){
      partial.push(p);
      if(!state.hold&&!state.ground&&state.mode==='sine'){
       rawTrace=partial;rawDC=null;state.acquisition=acquisition('cycle');
      }
     }
     state.sweeps++;partial=[p];
    }else if(partial.length)partial.push(p);
    binCharge=0;binTime=0;
   }
  });
  state.t=dyn.t;refresh();
 }
 function read() {
  alive();const p=state.trace[state.acquisition.kind==='cycle'?state.cursor:0];
  return {power:state.power,ground:state.ground,hold:state.hold,mode:state.mode,page:state.page,closed:state.closed,
   amplitudeV:state.amplitudeV,frequencyHz:state.frequencyHz,xScale:state.xScale,iScale:state.iScale,qScale:state.qScale,
   conductanceNS:state.conductanceNS,qZeroUC:state.qZeroUC,cursor:state.cursor,
   X:p?.X??null,U:p?.U??null,Q:p?.Q??null,
   timeMS:state.acquisition.dt===null?null:quantize(1000*state.cursor*state.acquisition.dt,.001),
   dtMS:state.acquisition.dt===null?null:quantize(1000*state.acquisition.dt,.0001),
   driftUC:state.driftUC,biasUA:state.biasUA,ready:state.ready,clipped:state.clipped,overload:state.overload,
   acquisition:{...state.acquisition},engraving:{...engraving}};
 }
 function answer(a) {
  active();keys(a,['action','Pr','Ec'],'answer');if(a.action!=='answer')throw Error('Invalid answer action');
  const Pr=number(a.Pr,-Number.MAX_VALUE,Number.MAX_VALUE,'Pr'),Ec=number(a.Ec,-Number.MAX_VALUE,Number.MAX_VALUE,'Ec');
  const checks={Pr:Math.abs(Pr-target.Pr)<=Math.max(C.tolerance.PrAbsolute,C.tolerance.PrRelative*target.Pr),
   Ec:Math.abs(Ec-target.Ec)<=Math.max(C.tolerance.EcAbsolute,C.tolerance.EcRelative*target.Ec)};
  const correct=checks.Pr&&checks.Ec;
  state.result={correct,submitted:{Pr,Ec},checks};state.phase=correct?'success':'failed';return structuredClone(state.result);
 }
 refresh();return {state,turn,press,advance,read,answer,destroy(){destroyed=true;}};
}
