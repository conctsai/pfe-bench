import {common, keys, number} from '../shared/validate.js';
import {clamp} from './physics.js';
import {P} from './pupil-geometry.js';
import {observeImage, acceptsMagnitude} from './pupil-physics.js';

export function createPupilWorld(config) {
  const seed=common(config,'telescope-magnification');
  const instrument=keys(config.instrument,['variant'],'instrument');
  if (instrument.variant!=='pupil-ratio') throw Error('Invalid variant');
  const initial=keys(config.initial??{},
    ['lengthMM','apertureMM','viewerMM','power','diffuser','screenMode'],'initial');
  const setting=(name,value,lo,hi)=>initial[name]===undefined ? value
    : number(initial[name],lo,hi,name);
  const boolean=(name,value)=>{
    const v=initial[name]===undefined ? value : initial[name];
    if (typeof v!=='boolean') throw Error('Invalid '+name);
    return v;
  };
  const screenMode=initial.screenMode??'infinity';
  if (!['infinity','screen'].includes(screenMode)) throw Error('Invalid screenMode');
  let randomState=seed>>>0;
  function random() {
    randomState=(randomState+0x6D2B79F5)>>>0;
    let z=randomState;
    z=Math.imul(z^(z>>>15),z|1);
    z^=z+Math.imul(z^(z>>>7),z|61);
    return ((z^(z>>>14))>>>0)/4294967296;
  }
  // Specimen data stay closure-private. Nothing in the policy receives these.
  const fo=140+55*random(), fe=32+18*random();
  const camera={blurMM:1.0+.55*random(),dark:.09+.06*random()};
  const state={
    phase:'active', action_index:0, clicks:[], result:null,
    variant:'pupil-ratio', t:0,
    lengthMM:setting('lengthMM',185,P.lengthMin,P.lengthMax),
    apertureMM:setting('apertureMM',22,P.apertureMin,P.apertureMax),
    viewerMM:setting('viewerMM',22,P.viewerMin,P.viewerMax),
    power:boolean('power',true), diffuser:boolean('diffuser',false), screenMode,
    winding:{}, entrance:null, image:null,cursorMM:0
  };
  let destroyed=false;
  function alive() { if (destroyed) throw Error('World destroyed'); }
  function active() { alive(); if (state.phase!=='active') throw Error('Session ended'); }
  function refresh() {
    state.winding={tube:(state.lengthMM-P.lengthMin)/P.lengthPitch,
      iris:(state.apertureMM-P.apertureMin)/P.aperturePitch,
      pupil:(state.viewerMM-P.viewerMin)/P.viewerPitch};
    // Coordinates of the real diaphragm edges against its engraved ruler.
    state.entrance={leftMM:-state.apertureMM/2,rightMM:state.apertureMM/2};
    state.image=observeImage(fo,fe,state,camera);
  }
  function turn(id,turns) {
    active(); number(turns,-Number.MAX_SAFE_INTEGER,Number.MAX_SAFE_INTEGER,'turns');
    if(id==='cursor'){state.cursorMM=clamp(Math.round((state.cursorMM+turns*2)*100)/100,0,10);refresh();return;}
    const controls={tube:['lengthMM',P.lengthPitch,P.lengthMin,P.lengthMax],
      iris:['apertureMM',P.aperturePitch,P.apertureMin,P.apertureMax],
      pupil:['viewerMM',P.viewerPitch,P.viewerMin,P.viewerMax]};
    const c=controls[id];
    if (!c) return;
    state[c[0]]=clamp(state[c[0]]+turns*c[1],c[2],c[3]);
    refresh();
  }
  function press(id) {
    active();
    if (id==='power') state.power=!state.power;
    else if (id==='diffuser') state.diffuser=!state.diffuser;
    else if (id==='view') state.screenMode=state.screenMode==='screen'?'infinity':'screen';
    else return;
    // Two-position constrained slides. No implicit passage of simulation time.
    refresh();
  }
  function advance(seconds) {
    active(); number(seconds,0,Number.MAX_SAFE_INTEGER-state.t,'seconds');
    state.t+=seconds; // Static geometric optics, as in the released variants.
  }
  function read() {
    alive();
    return structuredClone({power:state.power,diffuser:state.diffuser,
      screenMode:state.screenMode,entrance:state.entrance,image:state.image,
      cursorMM:state.cursorMM,cursorLevel:state.image.levels[Math.round(state.cursorMM/state.image.pitchMM)]});
  }
  function answer(action) {
    active(); keys(action,['action','M'],'answer');
    if (action.action!==undefined&&action.action!=='answer') throw Error('Invalid answer action');
    const M=number(action.M,0,Number.MAX_VALUE,'M');
    const correct=acceptsMagnitude(M,fo,fe);
    state.result={correct,submitted:{M}};
    state.phase=correct?'success':'failed';
    return structuredClone(state.result);
  }
  refresh();
  return {state,turn,press,advance,read,answer,destroy(){destroyed=true;}};
}
