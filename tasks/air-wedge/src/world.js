import {common,keys,number} from '../shared/validate.js';
import {G} from './geometry.js';
import {clamp,quantize,warmLamp,displayReading,gapUm} from './physics.js';

export function createWorld(config) {
 const seed=common(config,'air-wedge');
 const optional=(value,fallback)=>value===undefined?fallback:value;
 const instrument=keys(optional(config.instrument,{}),['variant'],'instrument');
 const variant=optional(instrument.variant,seed%2?'bench':'module');
 if(!['bench','module'].includes(variant)) throw Error('Invalid instrument.variant');
 const initial=keys(optional(config.initial,{}),
  ['power','seated','mode','scanMm','spacerMm','focusMm','cursorA','cursorB','curvatureUmPerMm2'],'initial');
 if(initial.mode!==undefined&&!['survey','fringes'].includes(initial.mode))
  throw Error('Invalid initial.mode');
 let r=seed>>>0;
 const random=()=>{
  r=(r+0x6d2b79f5)>>>0; let x=r;
  x=Math.imul(x^(x>>>15),x|1); x^=x+Math.imul(x^(x>>>7),x|61);
  return ((x^(x>>>14))>>>0)/4294967296;
 };
 // The specimen target stays in this closure. Only actual mesh transforms
 // (not a metrology shortcut) are supplied to the renderer in assembly.
 const thicknessUm=17+17*random(),contactMm=2+6*random();
 const materialRandom=(()=>{let z=(seed^0x852713df)>>>0;return()=>{z=(z+0x6d2b79f5)>>>0;let t=z;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};})();
 // Shallow intrinsic cylindrical curvature. Two support contacts determine
 // the affine rigid tilt; the relaxed curvature is retained between them.
 // Independent material RNG preserves the original thickness/contact/setting draws.
 const curvatureUmPerMm2=initial.curvatureUmPerMm2===undefined?
  -(.62+.10*materialRandom())*thicknessUm/(90-contactMm)**2:
  number(initial.curvatureUmPerMm2,-.004,.004,'curvatureUmPerMm2');
 const specimen=Object.freeze({thicknessUm,contactMm,curvatureUmPerMm2});
 const initialSpacer=65+20*random();
 const numeric=(name,fallback,g)=>quantize(initial[name]===undefined?fallback:
  number(initial[name],g.min,g.max,'initial.'+name),g.resolution);
 const boolean=(name,fallback)=>{
  const v=initial[name]===undefined?fallback:initial[name];
  if(typeof v!=='boolean') throw Error('Invalid initial.'+name);
  return v;
 };
 const mode=initial.mode??'survey';
 if(!['survey','fringes'].includes(mode)) throw Error('Invalid initial.mode');
 const state={phase:'active',action_index:0,clicks:[],result:null,
  variant,t:0,power:boolean('power',false),seated:boolean('seated',false),mode,
  scanMm:numeric('scanMm',30,G.rail),spacerMm:numeric('spacerMm',initialSpacer,G.spacer),
  focusMm:numeric('focusMm',.8,G.focus),
  cursorA:numeric('cursorA',-4.5,G.cursor),cursorB:numeric('cursorB',4.5,G.cursor),
  lampLevel:0,winding:{},assembly:null};
 state.lampLevel=state.power?1:0;
 let destroyed=false;
 const alive=()=>{if(destroyed) throw Error('World destroyed');};
 const active=()=>{alive();if(state.phase!=='active') throw Error('Session ended');};
 function mechanics() {
  const slope=state.seated?specimen.thicknessUm/1000/(state.spacerMm-specimen.contactMm):0;
  state.assembly={contactMm:specimen.contactMm,
   upperAngle:Math.atan(slope),
   upperMidGap:((specimen.contactMm+102)/2-specimen.contactMm)*slope,
   shimMeshHeight:specimen.thicknessUm/1000,
   supportMm:state.spacerMm,curvatureUmPerMm2:state.seated?specimen.curvatureUmPerMm2:0};
  state.winding={scan:state.scanMm/G.rail.pitch,spacer:state.spacerMm/G.spacer.pitch,
   focus:state.focusMm/G.focus.pitch,cursorA:state.cursorA/G.cursor.pitch,cursorB:state.cursorB/G.cursor.pitch};
 }
 mechanics();
 function turn(id,turns) {
  active(); number(turns,-20,20,'turns');
  const control={scan:['scanMm',G.rail],spacer:['spacerMm',G.spacer],
   focus:['focusMm',G.focus],cursorA:['cursorA',G.cursor],cursorB:['cursorB',G.cursor]}[id];
  if(!control || id==='spacer'&&state.seated) return false;
  const [key,g]=control;
  state[key]=quantize(clamp(state[key]+turns*g.pitch,g.min,g.max),g.resolution);
  mechanics(); return true;
 }
 function press(id) {
  active();
  if(id==='power') {state.power=!state.power;state.lampLevel=0;}
  else if(id==='seat') state.seated=!state.seated;
  else if(id==='mode') state.mode=state.mode==='survey'?'fringes':'survey';
  else return false;
  mechanics(); return true;
 }
 function advance(seconds) {
  active(); number(seconds,0,120,'seconds');
  if(state.power) state.lampLevel=warmLamp(state.lampLevel,seconds);
  state.t+=seconds;
 }
 function read() {alive();return displayReading(state,specimen);}
 function answer(action) {
  active();keys(action,['action','thickness'],'answer');
  if(action.action!=='answer') throw Error('Invalid answer action');
  const thickness=number(action.thickness,-Number.MAX_VALUE,Number.MAX_VALUE,'thickness');
  const correct=Math.abs(thickness-specimen.thicknessUm)<=
   Math.max(G.tolerance.absoluteUm,G.tolerance.relative*specimen.thicknessUm);
  state.result={correct,submitted:{thickness},checks:{thickness:correct}};
  state.phase=correct?'success':'failed';
  return structuredClone(state.result);
 }
 return {state,turn,press,advance,read,answer,destroy(){destroyed=true;}};
}
