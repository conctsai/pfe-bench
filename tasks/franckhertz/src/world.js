import {common,keys,number,integer} from '../shared/validate.js';
import {transport,random,advanceHeater,emittedCurrent,voltageIndicator,advanceCollector,advanceGas} from './physics.js';
import {KNOBS,clearanceAudit,TUBE} from './geometry.js';

export const RANGES=[5,20,100,500];
export const VOLTAGE_CHANNELS=['GRID','SOURCE','0 V','20 V','60 V','CATHODE','COLLECTOR','DROP'];
export const CURRENT_CHANNELS=['TUBE','0 nA','2 nA','8 nA'];
export const SHUNTS=[.8,.2,.08,.02];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const rounded=(x,q)=>Number((Math.round(x/q)*q).toFixed(2));

export function createFranckhertzWorld(config){
 const seed=common(config,'franckhertz'),rng=random(seed);
 const ins=keys(config.instrument??{},['meter','voltageCalibration'],'instrument');
 const initial=keys(config.initial??{},['excitationEnergy','opticalDepth','elasticDepth','contactPotential','acceleratingVoltage','heaterVoltage','retardingVoltage','filamentTemperature','currentOffset','range','power','voltageRipple','shutterAngle'],'initial');
 const meter=ins.meter??'digital',voltageCalibration=ins.voltageCalibration??'factory';
 if(!['digital','analog'].includes(meter))throw Error('Invalid meter');
 if(!['factory','multipoint'].includes(voltageCalibration))throw Error('Invalid voltageCalibration');
 const s={
  task:'franckhertz',seed,instrument:{meter,voltageCalibration},
  excitationEnergy:number(initial.excitationEnergy??9+rng()*4,8,14,'excitationEnergy'),
  opticalDepth:number(initial.opticalDepth??12+rng()*8,4,80,'opticalDepth'),
  elasticDepth:number(initial.elasticDepth??1+rng(),.5,2.5,'elasticDepth'),
  contactPotential:number(initial.contactPotential??-.6+1.5*rng(),-1.5,1.5,'contactPotential'),
  currentOffset:number(initial.currentOffset??(rng()-.5)*.16,-.2,.2,'currentOffset'),
  temperature:number(initial.filamentTemperature??300,300,2100,'filamentTemperature'),glassTemperature:300,
  knobs:{
   acceleration:number(initial.acceleratingVoltage??15+rng()*30,0,80,'acceleratingVoltage'),
   heater:number(initial.heaterVoltage??5.4+rng()*1.2,0,7,'heaterVoltage'),
   retarding:number(initial.retardingVoltage??1+rng()*3,0,40,'retardingVoltage'),
   ripple:number(initial.voltageRipple??4,0,8,'voltageRipple'),
   range:integer(initial.range??1,0,3,'range'),zero:0,selector:0,input:0,
   shutter:number(initial.shutterAngle??25,0,90,'shutterAngle'),inlet:.4
  },
  shafts:Object.fromEntries(Object.keys(KNOBS).map(id=>[id,0])),
  power:initial.power??false,actual:{acceleration:0,source:0,heater:0,retarding:0,cathode:0,burden:0},
  meterDrop:0,collectorCurrent:0,gasPressure:40,pump:true,
  indication:0,currentTarget:0,gridLoad:0,time:0,phase:'active',held:null,action_index:0,result:null,clicks:[],
  pool:null,lastTransport:null,totalHistories:0,maxEnergyBalanceError:0,maxBelowThreshold:0,totalExhausted:0
 };
 if(typeof s.power!=='boolean')throw Error('Invalid power');
 const voltageCal=voltageCalibration==='multipoint'?{offset:.09,gain:1.08+.06*rng(),curvature:.0009+.0004*rng()}:{offset:0,gain:1,curvature:0};
 const circuit={resistance:.16,capacitance:2.0,bleeder:.2,bleederQuadratic:.004,potShape:.28+.13*rng(),cathodeResistance:.018,leakLinear:.025+.015*rng(),leakQuadratic:.006+.003*rng(),cableCapacitance:.08,meterCapacitance:2.2};
 const currentCal={offset:s.currentOffset,gain:1.02+.10*rng(),curvature:.009+.007*rng()};
 const upperExcitations=[{energy:s.excitationEnergy*(1.40+.08*rng()),strength:8+2*rng()},{energy:s.excitationEnergy*(1.83+.12*rng()),strength:4+rng()}];
 function turn(id,turns){
  const k=KNOBS[id];if(!k)return;
  const key=k.link??id,old=s.knobs[key];let next=clamp(old+turns*k.rate,k.min,k.max);
  if(id==='range'||id==='selector'||id==='input')next=Math.round(next);
  if(id==='input'&&old!==next){
   if(next===0)s.meterDrop*=circuit.meterCapacitance/(circuit.meterCapacitance+circuit.cableCapacitance);
   s.actual.burden=next===0?s.meterDrop:0;
  }
  s.knobs[key]=next;s.shafts[id]+=(next-old)/k.rate;
 }
 function press(id){if(id==='power')s.power=!s.power;if(id==='pump')s.pump=!s.pump;}
 function read(){
  const range=RANGES[s.knobs.range],iq=meter==='digital'?Math.max(.01,range/2000):range/200;
  const q=meter==='digital'?.01:.2,hq=meter==='digital'?.01:.02;
  const channel=s.knobs.selector;
  const grid=s.actual.acceleration+s.actual.cathode,barrier=s.actual.retarding+s.actual.burden;
  const input=[grid,s.actual.source,0,20,60,s.actual.cathode,grid-barrier,s.actual.burden][channel];
  return {
   power:s.power,channel:VOLTAGE_CHANNELS[channel],voltage:rounded(voltageIndicator(input,voltageCal),q),
   heater:rounded(s.actual.heater,hq),retarding:rounded(barrier,hq),currentChannel:CURRENT_CHANNELS[s.knobs.input],
   current:Math.abs(s.indication)>range?null:rounded(s.indication,iq),range,
   ripple:rounded(s.knobs.ripple,.2),glassC:rounded(s.glassTemperature-273.15,.5),
   shutter:rounded(s.knobs.shutter,5),pressurePa:rounded(s.gasPressure,.01),pump:s.pump
  };
 }
 function advance(dt){
  if(!Number.isFinite(dt)||dt<0)throw Error('Invalid time');if(!dt)return;
  for(let elapsed=0;elapsed<dt-1e-12;){
   const h=Math.min(.1,dt-elapsed),oldHeater=s.actual.heater,oldCollector=s.actual.acceleration+s.actual.cathode-s.actual.retarding,oldGlass=s.glassTemperature;
   const u=s.knobs.acceleration/80,command=80*((1-circuit.potShape)*u+circuit.potShape*u*u);
   s.actual.source+=((s.power?command:0)-s.actual.source)*(1-Math.exp(-h/.04));
   for(const id of ['heater','retarding'])s.actual[id]+=((s.power?s.knobs[id]:0)-s.actual[id])*(1-Math.exp(-h/.04));
   s.temperature=advanceHeater(s.temperature,s.power?s.knobs.heater:0,h,oldHeater);
   s.glassTemperature+=(300+.08*(s.temperature-300)-s.glassTemperature)*(1-Math.exp(-h/12));
   s.gasPressure=advanceGas({pressure:s.gasPressure,temperature:s.glassTemperature,oldTemperature:oldGlass,inlet:s.knobs.inlet,pump:s.pump,seconds:h});
   const emission=s.power?emittedCurrent(s.temperature):0;
   s.actual.cathode=circuit.cathodeResistance*emission;
   // Supply resistance, glass bleeder and grid emission jointly load the grid capacitor.
   const b=1+circuit.resistance*circuit.bleeder,c=circuit.resistance*circuit.bleederQuadratic;
   const rhs=Math.max(0,s.actual.source-circuit.resistance*s.gridLoad);
   const equilibrium=2*rhs/(b+Math.sqrt(b*b+4*c*rhs));
   const tau=circuit.resistance*circuit.capacitance/(b+2*c*equilibrium);
   s.actual.acceleration=clamp(s.actual.acceleration+(equilibrium-s.actual.cathode-s.actual.acceleration)*(1-Math.exp(-h/tau)),0,80);
   s.time+=h;elapsed+=h;
   let target=0;
   if(s.power){
    const barrier=s.actual.retarding+s.actual.burden;
    const density=s.gasPressure/40*400/s.glassTemperature,densityGradient=s.pump?.6:0;
    const key=[s.actual.acceleration.toFixed(2),barrier.toFixed(2),s.knobs.ripple.toFixed(2),s.knobs.shutter.toFixed(2),Math.round(s.temperature),density.toFixed(3)].join();
    const particles=Math.max(64,Math.round(16384*h));
    if(!s.pool||s.pool.key!==key)s.pool={key,particles:0,collected:0,grid:0,batches:0};
    const sample=transport({
     voltage:s.actual.acceleration,retarding:barrier,excitation:s.excitationEnergy,
     length:TUBE.grid-TUBE.cathode,radius:TUBE.transportRadius,collectorGap:TUBE.collector-TUBE.grid,
     gridPitch:TUBE.gridPitch,gridWire:TUBE.gridWire,opticalDepth:s.opticalDepth*density,elasticDepth:s.elasticDepth*density,
     upperExcitations,densityGradient,
     contact:s.contactPotential,temperature:s.temperature,voltageRipple:s.knobs.ripple,
     shutterAngle:s.knobs.shutter,shutterRadius:TUBE.shutterRadius,shutterDistance:TUBE.shutter-TUBE.grid,
     shutterThickness:TUBE.shutterThickness,particles,seed:(seed+0x9E3779B9*s.pool.batches)>>>0,audit:true
    });
    s.pool.batches++;s.pool.particles+=sample.particles;s.pool.collected+=sample.collected;s.pool.grid+=sample.grid;
    s.lastTransport=sample;s.totalHistories+=sample.particles;
    s.maxEnergyBalanceError=Math.max(s.maxEnergyBalanceError,sample.maxBalanceError);
    s.maxBelowThreshold=Math.max(s.maxBelowThreshold,sample.maxBelowThreshold);s.totalExhausted+=sample.exhausted;
    s.gridLoad=emission*s.pool.grid/s.pool.particles;
    const grid=s.actual.acceleration+s.actual.cathode,unloadedCollector=grid-s.actual.retarding;
    const conductivity=Math.exp(.008*(s.glassTemperature-400));
    const tube=s.knobs.input===0,resistance=SHUNTS[s.knobs.range];
    const injected=[0,0,2,8][s.knobs.input];
    const beam=emission*s.pool.collected/s.pool.particles;
    const displacement=tube?circuit.cableCapacitance*(unloadedCollector-oldCollector)/h:0;
    s.meterDrop=advanceCollector({
     drop:s.meterDrop,current:(tube?beam:injected)+displacement,
     voltage:unloadedCollector,conductivity:tube?conductivity:0,
     linear:circuit.leakLinear,quadratic:circuit.leakQuadratic,resistance,
     capacitance:circuit.meterCapacitance+(tube?circuit.cableCapacitance:0),seconds:h
    });
    s.actual.burden=tube?s.meterDrop:0;s.collectorCurrent=s.meterDrop/resistance;
    target=voltageIndicator(s.collectorCurrent,currentCal)+s.knobs.zero;
   }else{s.pool=null;s.gridLoad=0;s.meterDrop*=Math.exp(-h/(SHUNTS[s.knobs.range]*circuit.meterCapacitance));s.actual.burden=s.knobs.input===0?s.meterDrop:0;s.collectorCurrent=0;}
   const decay=Math.exp(-h/.35),oldTarget=s.power?s.currentTarget:0;
   s.indication=s.indication*decay+oldTarget*(1-decay)+(target-oldTarget)*(1-.35/h*(1-decay));
   s.currentTarget=target;
  }
 }
 function answer(a){
  const error=Math.abs(a.E-s.excitationEnergy)/s.excitationEnergy,ok=Number.isFinite(a.E)&&error<=.02;
  s.result={score:ok?1:0,relativeError:error,target:s.excitationEnergy,submitted:a};s.phase=ok?'success':'failure';
 }
 function audit(){return {...clearanceAudit(),transport:'Event-driven electron trajectories, loaded grid/collector circuits and finite butterfly shutter',total_histories:s.totalHistories,max_energy_balance_error_eV:s.maxEnergyBalanceError,max_below_threshold_collision_eV:s.maxBelowThreshold,exhausted_histories:s.totalExhausted};}
 return {state:s,turn,press,advance,answer,read,audit,pick(){},move(){},rotate(){},release(){},destroy(){}};
}
