import {common,keys,number} from '../shared/validate.js';
import {G,inertia,carrierLimits} from './geometry.js';
import {createDynamics,torquePerKg} from './physics.js';

export function createWorld(config) {
 const seed=common(config,'cavendish-balance');
 const instrument=config.instrument??{};
 keys(instrument,['variant'],'instrument');
 const variant=instrument.variant??(seed%2?'bench':'module');
 if(!['bench','module'].includes(variant))throw Error('Invalid instrument.variant');
 const initial=config.initial??{};
 keys(initial,['carrierDeg','theta_mrad','omega_mrad_s'],'initial');
 const [lo,hi]=carrierLimits(variant);
 const carrierDeg=initial.carrierDeg===undefined?90:number(initial.carrierDeg,lo,hi,'initial.carrierDeg');
 const theta=initial.theta_mrad===undefined?.0025:number(initial.theta_mrad,-14,14,'initial.theta_mrad')/1000;
 const omega=initial.omega_mrad_s===undefined?.000025:number(initial.omega_mrad_s,-.2,.2,'initial.omega_mrad_s')/1000;

 // Unknown matched source mass and fibre dynamics are closure-private.
 let randomState=seed>>>0;
 function random() {
  randomState=(randomState+0x6d2b79f5)>>>0;
  let x=randomState;x=Math.imul(x^(x>>>15),x|1);
  x^=x+Math.imul(x^(x>>>7),x|61);
  return ((x^(x>>>14))>>>0)/4294967296;
 }
 const mass=variant==='bench'?.85+1.05*random():.45+.8*random();
 const period=(variant==='bench'?245:215)+(variant==='bench'?60:55)*random();
 const kappa=inertia(variant)*(2*Math.PI/period)**2;
 const beta=.0028+.0015*random();
 const scale=mass*torquePerKg(0,carrierLimits(variant)[0],variant);
 const biasTorque=(.4+.2*random())*scale,driftTorque=(.00035+.0002*random())*scale;
 const dynamics=createDynamics({variant,mass,kappa,beta,theta,omega,carrierDeg,biasTorque,driftTorque});
 const state={phase:'active',action_index:0,clicks:[],result:null,variant,
  pose:dynamics.pose(),display:reading(),winding:{source:(carrierDeg-90)/G.carrierPitch}};
 function reading(){const d=dynamics.measure();delete d.peaks;delete d.trace;delete d.recorder;return d;}
 let destroyed=false;
 function alive() { if(destroyed)throw Error('World destroyed'); }
 function active() { alive();if(state.phase!=='active')throw Error('Session ended'); }
 function sync() {
  state.pose=dynamics.pose();state.display=reading();
  state.winding.source=(state.pose.carrierDeg-90)/G.carrierPitch;
 }
 function turn(id,turns) {
  active();number(turns,-20,20,'turns');
  if(id!=='source')return false;
  dynamics.moveCarrier(state.pose.carrierDeg+turns*G.carrierPitch);sync();return true;
 }
 function press(id) {
  active();
  if(id==='kick')dynamics.kick();
  else if(id==='record')dynamics.clearRecorder();
  else return false;
  sync();return true;
 }
 function advance(seconds) {
  active();number(seconds,0,120,'seconds');dynamics.advance(seconds);sync();
 }
 function read() { alive();return structuredClone(state.display); }
 // Only the renderer's diagnostic path uses this closure. No specimen
 // parameter, equilibrium target or unquantized reading is returned by read().
 read.physicsReport=()=>{alive();return dynamics.physicsReport();};
 function answer(action) {
  active();keys(action,['action','mass'],'answer');
  if(action.action!=='answer')throw Error('Invalid answer action');
  const submitted=number(action.mass,-Number.MAX_VALUE,Number.MAX_VALUE,'mass');
  const ok=Math.abs(submitted-mass)<=Math.max(G.answerAbsolute,G.answerRelative*mass);
  state.result={correct:ok,submitted:{mass:submitted},checks:{mass:ok}};
  state.phase=ok?'success':'failed';
  return structuredClone(state.result);
 }
 return {state,turn,press,advance,read,answer,
  physicsReport:()=>dynamics.physicsReport(),
  destroy(){destroyed=true;}};
}
