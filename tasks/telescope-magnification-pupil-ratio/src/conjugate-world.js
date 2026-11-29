import {common,keys,number} from '../shared/validate.js';
import {clamp} from './physics.js';
import {C,DRIVES,SLIDES,docked} from './conjugate-geometry.js';
import {observeConjugate,observeInfinity,servoPosition,acceptsConjugateMagnitude} from './conjugate-physics.js';

export function createConjugateWorld(config) {
  const seed=common(config,'telescope-magnification');
  const instrument=keys(config.instrument,['design'],'instrument');
  if(instrument.design!=='conjugate-foci')throw Error('Invalid design');
  const initial=keys(config.initial===undefined?{}:config.initial,[...Object.values(DRIVES).map(d=>d.key),
    'power','channel','aOnAxis','bOnAxis'],'initial');
  const boolean=(key,value)=>{
    const v=initial[key]===undefined?value:initial[key];
    if(typeof v!=='boolean')throw Error('Invalid '+key);
    return v;
  };
  const channel=initial.channel===undefined?'A':initial.channel;
  if(!['A','B','INF'].includes(channel))throw Error('Invalid channel');
  let r=seed>>>0;
  const random=()=>{
    r=(r+0x6D2B79F5)>>>0;let z=r;
    z=Math.imul(z^(z>>>15),z|1);z^=z+Math.imul(z^(z>>>7),z|61);
    return ((z^(z>>>14))>>>0)/4294967296;
  };
  // The SAME physical samples are translated between the two conjugate rails
  // and the common telescope axis. No replacement lens or assembled target.
  const sampleA=140+55*random(),sampleB=32+18*random();
  const state={phase:'active',action_index:0,clicks:[],result:null,
    design:'conjugate-foci',variant:'conjugate-foci',t:0,
    power:boolean('power',true),channel,
    aObjectMM:100,aScreenMM:690,bObjectMM:40,bScreenMM:264,lengthMM:185,
    aSlideMM:boolean('aOnAxis',false)?0:C.laneA,
    bSlideMM:boolean('bOnAxis',false)?0:C.laneB,
    command:{},winding:{},encoders:null,docks:null,lit:false,image:null,
  };
  for(const [id,d] of Object.entries(DRIVES)) {
    if(initial[d.key]!==undefined)state[d.key]=number(initial[d.key],d.lo,d.hi,d.key);
    state.command[id]=state[d.key];
  }
  for(const [id,d] of Object.entries(SLIDES))state.command[id]=state[d.key];
  let destroyed=false;
  const alive=()=>{if(destroyed)throw Error('World destroyed');};
  const active=()=>{alive();if(state.phase!=='active')throw Error('Session ended');};
  const mm=x=>Math.round(x*10)/10;
  function refresh() {
    for(const [id,d] of Object.entries(DRIVES))state.winding[id]=(state[d.key]-d.lo)/d.pitch;
    state.docks={
      A:docked(state.aSlideMM,C.laneA)?'rail':docked(state.aSlideMM,0)?'axis':'moving',
      B:docked(state.bSlideMM,C.laneB)?'rail':docked(state.bSlideMM,0)?'axis':'moving',
    };
    state.encoders={
      A:{objectMM:mm(state.aObjectMM),lensMM:C.lensAX,screenMM:mm(state.aScreenMM)},
      B:{objectMM:mm(state.bObjectMM),lensMM:C.lensBLocal,screenMM:mm(state.bScreenMM)},
      separationMM:mm(state.lengthMM),
    };
    // Dock limit contacts gate the LEDs during sample transfer. The slit
    // illuminators and collimator have visible matching pilot lights.
    state.lit=state.power&&(state.channel==='A'?state.docks.A==='rail':
      state.channel==='B'?state.docks.B==='rail':state.docks.A==='axis'&&state.docks.B==='axis');
    state.image=state.channel==='A' ? observeConjugate(sampleA,state.aObjectMM,C.lensAX,state.aScreenMM,state.lit)
      :state.channel==='B' ? observeConjugate(sampleB,state.bObjectMM,C.lensBLocal,state.bScreenMM,state.lit)
      :observeInfinity(sampleA,sampleB,state.lengthMM,state.lit);
  }
  function turn(id,turns) {
    active();number(turns,-Number.MAX_SAFE_INTEGER,Number.MAX_SAFE_INTEGER,'turns');
    const d=DRIVES[id];if(!d)return;
    // Encoder handwheels request motor travel, not instantaneous translation.
    state.command[id]=clamp(state.command[id]+turns*d.pitch,d.lo,d.hi);
  }
  function press(id) {
    active();
    if(id==='power')state.power=!state.power;
    else if(id==='channel')state.channel=['A','B','INF'][(['A','B','INF'].indexOf(state.channel)+1)%3];
    else if(id==='dock-a')state.command[id]=state.command[id]===0?C.laneA:0;
    else if(id==='dock-b')state.command[id]=state.command[id]===0?C.laneB:0;
    else return;
    refresh();
  }
  function advance(seconds) {
    active();number(seconds,0,Number.MAX_SAFE_INTEGER-state.t,'seconds');
    for(const [id,d] of Object.entries({...DRIVES,...SLIDES}))
      state[d.key]=servoPosition(state[d.key],state.command[id],d.speed,seconds);
    state.t+=seconds;
    refresh();
  }
  function read() {
    alive();
    return structuredClone({power:state.power,channel:state.channel,lit:state.lit,
      encoders:state.encoders,docks:state.docks,image:state.image});
  }
  function answer(action) {
    active();keys(action,['action','M'],'answer');
    if(action.action!==undefined&&action.action!=='answer')throw Error('Invalid answer action');
    const M=number(action.M,0,Number.MAX_VALUE,'M');
    const correct=acceptsConjugateMagnitude(M,sampleA,sampleB);
    state.result={correct,submitted:{M}};state.phase=correct?'success':'failed';
    return structuredClone(state.result);
  }
  refresh();
  return {state,turn,press,advance,read,answer,destroy(){destroyed=true;}};
}
