import {common,keys,number} from '../shared/validate.js';
import {random} from '../optics/physics.js';
import {makePreisach,majorLoop,initializeMagnet,clamp} from './physics.js';
import {COIL,KNOBS,clearanceAudit,ELECTRICAL,OPTICAL,AIR,gaugeLimits} from './ballistic-geometry.js';
import {METER,quantize,evolveDC,resetFlux,opticalSpot,mirrorEquilibrium} from './ballistic-physics.js';
import {solenoidMutual,solenoidSelf,windingResistance} from './ballistic-coupling.js';

const airMutual=solenoidMutual(AIR);
const airInductance=solenoidSelf(AIR);

export function createDCWorld(config){
 const seed=common(config,'hysteresis');
 const instrument=keys(config.instrument??{},['design','hardening'],'instrument');
 if(instrument.design!=='ballistic-dc')throw Error('Invalid DC design');
 const initial=keys(config.initial??{},['Bs','coercivity','coerciveSpread','biasSpread','relaxation','magnetization','knobs','output','hold','input','flux','offsetUV','historyAm','eddyTau'],'initial');
 const rng=random(seed);
 const material={Bs:number(initial.Bs??(.85+rng()*.5),.7,1.5,'Bs'),
  coercivity:number(initial.coercivity??(85+rng()*75),60,200,'coercivity'),
  coerciveSpread:number(initial.coerciveSpread??(20+rng()*20),10,60,'coerciveSpread'),
  biasSpread:number(initial.biasSpread??(35+rng()*30),20,80,'biasSpread'),
  // Effective macroscopic switching relaxation. The frozen quasi-static
  // targets use the same Preisach population as the legacy ring experiment.
  relaxation:number(initial.relaxation??.006,.002,.020,'relaxation'),
  eddyTau:number(initial.eddyTau??(instrument.hardening?.55:0),0,1.5,'eddyTau')};
 const model=makePreisach(material);model.eddyTau=material.eddyTau;const major=majorLoop(model);
 const truth=Object.freeze({Br:major.Br,Hc:major.Hc});
 const initialMag=initial.magnetization??(instrument.hardening?'minor':rng()<.5?'positive':'negative');
 if(!['positive','negative','demagnetized','minor'].includes(initialMag))throw Error('Invalid magnetization');
 const history=initial.historyAm??(initialMag==='minor'?[480,-200,135,-55,0]:initialMag==='positive'?[1000,0]:initialMag==='negative'?[-1000,0]:Array.from({length:100},(_,j)=>(j%2?1:-1)*1000*.90**j));
 if(!Array.isArray(history)||history.length<1||history.length>200)throw Error('Invalid history');history.forEach(h=>number(h,-1000,1000,'historyAm'));
 const magnet=initializeMagnet(model,history);
 const offsetV=number(initial.offsetUV??(instrument.hardening?48:-8+16*rng()),-80,80,'offsetUV')*1e-6;
 const flux=number(initial.flux??((rng()-.5)*.010),-.045,.045,'flux');
 const s={task:'hysteresis',seed,instrument:{design:'ballistic-dc',hardening:!!instrument.hardening},phase:'active',result:null,
  action_index:0,clicks:[],time:0,t:0,coil:{...COIL},
  knobs:{current:0,slew:.25,trim:0,distance:instrument.hardening?93.5:100,yaw:instrument.hardening?8:0,
   outside:110,inside:80,height:50},
  output:initial.output??false,hold:initial.hold??false,input:initial.input??'COIL',
  current:0,command:0,sourceV:0,pickupEmf:0,reference:'SHUNT',polarity:1,
  pulse:{remaining:0,sign:1},shuntTemperature:20,referenceTemperature:20,noiseSeed:seed,
  electronics:{gain:.88+.24*rng(),zero:(rng()-.5)*.024},
  optics:{zero:(rng()-.5)*.08,sensitivity:8.5+3*rng(),theta:0,velocity:0},
  magnet,screenedH:0,initialB:magnet.B,inducedIntegral:0,
  integrator:{value:flux,origin:flux,signal:0,biasIntegral:0,lost:0,overload:false,resets:0,resetAt:null},
  aperture:{duration:0,current:0,flux:0,input:0,voltage:0,shunt:0,resistor:0},meter:null,
  physicsData:{...clearanceAudit(),max_supply_voltage:0,max_current_slew:0,faraday_balance_error:0,air_balance_error:0,integrator_balance_error:0}};
 s.optics.cubic=instrument.hardening?30+35*rng():0;
 s.drive={gain:instrument.hardening?.82+.12*rng():1,zero:instrument.hardening?.020+.015*rng():0};
 s.air={mutual:instrument.hardening?airMutual:0,inductance:instrument.hardening?airInductance:0,
  resistance:instrument.hardening?windingResistance(AIR):0,integral:0};
 for(const key of ['output','hold'])if(typeof s[key]!=='boolean')throw Error('Invalid '+key);
 if(!['COIL','SHORT','AIR'].includes(s.input))throw Error('Invalid input');
 for(const [id,value]of Object.entries(keys(initial.knobs??{},Object.keys(s.knobs),'knobs'))){
  const k=KNOBS[id];s.knobs[id]=number(value,k.min,k.max,id);
 }
 s.optics.theta=mirrorEquilibrium(s.optics,flux);
 s.meter={at:0,currentA:0,fluxVs:quantize(flux,METER.fluxQuantum),inputV:quantize(offsetV-s.knobs.trim*1e-6,METER.inputQuantum),sourceV:0,overload:false,
  shuntV:quantize(s.electronics.zero,1e-5),temperatureC:20,spotMM:quantize(opticalSpot(s.optics.theta,s.knobs.distance,s.knobs.yaw),OPTICAL.spotQuantum)};
 let destroyed=false;
 function active(){if(destroyed)throw Error('World destroyed');if(s.phase!=='active')throw Error('Session ended');}
 function read(){
  const {at,inputV,sourceV,overload,shuntV,temperatureC,spotMM}=s.meter;
  return {at:quantize(at,.01),inputV,sourceV,overload,shuntV,temperatureC,spotMM,
   offScale:Math.abs(spotMM)>OPTICAL.halfWidth,
   input:s.input,output:s.output,hold:s.hold,reference:s.reference,polarity:s.polarity,
   setCurrentA:quantize(s.knobs.current,.00001),slewAps:quantize(s.knobs.slew,.001),trimUV:quantize(s.knobs.trim,.01),
   distanceMM:quantize(s.knobs.distance,.1),yawDeg:quantize(s.knobs.yaw,.1),
   outsideMM:quantize(s.knobs.outside,.01),insideMM:quantize(s.knobs.inside,.01),heightMM:quantize(s.knobs.height,.01),
   standards:{N1:s.coil.N1,N2:s.coil.N2,referenceV:ELECTRICAL.referenceV,
    pulseV:ELECTRICAL.pulseV,pulseS:ELECTRICAL.pulseS,resistanceOhm:ELECTRICAL.resistanceOhm}};
 }
 function save(){
  s.physicsData={...s.physicsData,...clearanceAudit(s.physicsData.max_recorded_penetration)};
 }
 function turn(id,turns){
  active();number(turns,-20,20,'turns');const k=KNOBS[id];if(!k)return false;
  const key=k.link??id,limits=k.gauge?gaugeLimits(s.coil)[id]:k;
  s.knobs[key]=clamp(s.knobs[key]+turns*k.rate,limits.min,limits.max);save();return true;
 }
 function press(id){
  active();
  if(id==='output')s.output=!s.output;
  else if(id==='hold')s.hold=!s.hold;
  else if(id==='input'){const modes=s.instrument.hardening?['COIL','SHORT','AIR']:['COIL','SHORT'];
   s.input=modes[(modes.indexOf(s.input)+1)%modes.length];}
  else if(id==='zero')resetFlux(s);
  else if(id==='reference'){const modes=['SHUNT','ZERO','REF+','REF-','RREF'];s.reference=modes[(modes.indexOf(s.reference)+1)%modes.length];}
  else if(id==='polarity')s.polarity=-s.polarity;
  else if(id==='plus'||id==='minus'){
   if(s.input!=='SHORT'||s.pulse.remaining>0)return false;
   s.pulse={remaining:ELECTRICAL.pulseS,sign:id==='plus'?1:-1};
  }else return false;
  save();return true;
 }
 function advance(seconds){active();evolveDC(s,model,offsetV,number(seconds,0,3600,'seconds'));save();}
 function answer(a){
  active();const errors={Br:Math.abs(a.Br-truth.Br)/truth.Br,Hc:Math.abs(a.Hc-truth.Hc)/truth.Hc};
  const ok=[a.Br,a.Hc].every(Number.isFinite)&&errors.Br<=.05&&errors.Hc<=.05;
  s.result={submitted:structuredClone(a),errors,score:ok?1:0};s.phase=ok?'success':'failure';
 }
 save();
 return {state:s,model,turn,press,advance,answer,read,audit:()=>({...s.physicsData}),destroy(){destroyed=true;}};
}
