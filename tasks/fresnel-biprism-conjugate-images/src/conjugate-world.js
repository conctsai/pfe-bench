import {common,keys,number} from '../shared/validate.js';
import {C,travel} from './conjugate-geometry.js';
import {opticalField,guideRays} from './conjugate-optics.js';
import {fieldY,conjugateReading} from './conjugate-readout.js';

// Identical source family to the released experiment, closure-private.
function sourceUnit(seed) {
 let x=(seed+0x6D2B79F5)|0;
 x=Math.imul(x^(x>>>15),x|1);
 x^=x+Math.imul(x^(x>>>7),x|61);
 return ((x^(x>>>14))>>>0)/4294967296;
}
export function createConjugateWorld(config) {
 const seed=common(config,'fresnel-biprism');
 const instrument=keys(config.instrument??{},['variant'],'instrument');
 if(instrument.variant!=='conjugate-images')throw Error('Invalid variant');
 const initial=keys(config.initial??{},
  ['prismX','screenX','lensX','lensShift','scanY','power'],'initial');
 const init=(key,value,lo,hi)=>initial[key]===undefined?value:number(initial[key],lo,hi,'initial.'+key);
 if(initial.power!==undefined&&typeof initial.power!=='boolean')throw Error('Invalid initial.power');
 const targetNm=560+100*sourceUnit(seed);
 const state={phase:'active',action_index:0,clicks:[],result:null,
  variant:'conjugate-images',t:0,
  prismX:init('prismX',155,C.prismMin,C.prismMax),
  screenX:init('screenX',840,C.screenMin,C.screenMax),
  lensX:init('lensX',390,C.lensMin,C.lensMax),
  lensShift:init('lensShift',0,C.retractMin,C.retractMax),
  scanY:init('scanY',0,C.scanMin,C.scanMax),
  power:initial.power??true,pattern:[],rays:[],
  winding:{prism:0,screen:0,lens:0,retract:0,scan:0}};
 const controls={prism:['prismX',C.prismPitch],screen:['screenX',C.screenPitch],
  lens:['lensX',C.lensPitch],retract:['lensShift',C.retractPitch],scan:['scanY',C.scanPitch]};
 const origins={};
 for(const [id,[key]] of Object.entries(controls)) {
  const [lo,hi]=travel(state,id);
  if(state[key]<lo||state[key]>hi)throw Error('Invalid initial carriage overlap: '+id);
  origins[id]=state[key];
 }
 state.winding.scan=(state.scanY-C.scanMin)/C.scanPitch;
 state.winding.retract=state.lensShift/C.retractPitch;
 let destroyed=false;
 const alive=()=>{if(destroyed)throw Error('World destroyed');};
 const active=()=>{alive();if(state.phase!=='active')throw Error('Session ended');};
 function refresh() {
  const field=opticalField(state.prismX,state.screenX,state.lensX,state.lensShift,targetNm,state.power);
  state.pattern=Array.from({length:C.fieldSamples},(_,i)=>field(fieldY(i)));
  state.rays=state.power?guideRays(state.prismX,state.screenX,state.lensX,state.lensShift):[];
 }
 refresh();
 function turn(id,turns) {
  active();
  if(!Object.hasOwn(controls,id))return false;
  number(turns,-Number.MAX_VALUE,Number.MAX_VALUE,'turns');
  const [key,pitch]=controls[id], [lo,hi]=travel(state,id), old=state[key];
  state[key]=Math.max(lo,Math.min(hi,old+turns*pitch));
  const origin=id==='scan'?C.scanMin:id==='retract'?0:origins[id];
  state.winding[id]=(state[key]-origin)/pitch;
  if(state[key]!==old&&id!=='scan')refresh();
  return state[key]!==old;
 }
 function press(id) {
  active();if(id!=='power')return false;
  state.power=!state.power;refresh();return true;
 }
 function advance(seconds) {
  active();number(seconds,0,Number.MAX_VALUE-state.t,'seconds');state.t+=seconds;
  // Constrained screw motion and quasi-static optics; only wait advances time.
 }
 function read() {alive();return conjugateReading(state);}
 function answer(action) {
  active();keys(action,['action','lambda'],'answer');
  if(action.action!==undefined&&action.action!=='answer')throw Error('Invalid answer action');
  const lambda=number(action.lambda,Number.MIN_VALUE,Number.MAX_VALUE,'lambda');
  const success=Math.abs(lambda-targetNm)<=Math.max(12,.025*targetNm);
  state.phase=success?'success':'failed';
  state.result={success,submitted:{lambda}};
  return structuredClone(state.result);
 }
 return {state,turn,press,advance,read,answer,destroy(){destroyed=true;}};
}
