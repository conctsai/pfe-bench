import {referenceTools,nearest} from '../shared/bench-metrology.js';
import {C,DRIVES} from './conjugate-geometry.js';
import {conjugateMeterView,conjugateARailView,conjugateBRailView,
  conjugateLayoutView,conjugateAssemblyView} from './conjugate-render.js';

// Width measured from the actual quantised camera luminance, not a focus flag
// or an optical parameter. A narrow real slit has its least second moment
// at image focus, within the screen/pixel resolution.
export function slitVariance(image) {
  let flux=0,first=0,second=0;
  image.levels.forEach((v,i)=>{
    const x=-image.halfMM+i*image.pitchMM;
    flux+=v;first+=v*x;second+=v*x*x;
  });
  if(!flux)throw Error('Light and a docked sample are required');
  return second/flux-(first/flux)**2;
}
export function pointWidth(image) {
  const level=image.levels[0]*.1;
  if(!level)throw Error('Both samples must be on the lit common axis');
  for(let i=1;i<image.levels.length;i++)if(image.levels[i]<=level) {
    const a=image.levels[i-1],b=image.levels[i];
    return (i-1+(a-level)/(a-b||1))*image.pitchMM;
  }
  return Infinity;
}

export function createConjugatePolicy(state,renderer,view,readDisplay) {
  const {camera,summary,note,front}=referenceTools(state,renderer,view);
  state.referenceChapters=summary.chapters;
  function* waitFor(seconds,interval=2) {
    while(seconds>1e-8) {const dt=Math.min(interval,seconds);yield {action:'wait',seconds:dt};seconds-=dt;}
  }
  function* jog(id,position) {
    const d=DRIVES[id];
    const destination=Math.max(d.lo,Math.min(d.hi,position));
    let delta=destination-state.command[id];
    if(Math.abs(delta)<1e-8)return;
    const travel=Math.abs(delta);
    while(Math.abs(delta)>1e-8) {
      const turns=Math.max(-20,Math.min(20,delta/d.pitch));
      yield camera.hit(id,'turn',turns);
      delta=destination-state.command[id];
    }
    yield* waitFor(travel/d.speed+.95);
  }
  function* channel(name) {
    for(let i=0;readDisplay().channel!==name&&i<3;i++)yield camera.hit('channel','press');
  }
  function* photo(name,caption,pose=conjugateMeterView(state)) {
    const v=view();
    yield {action:'look',horizontal:((pose.horizontal-v.horizontal+540)%360)-180,vertical:pose.vertical-v.vertical};
    note(name,caption);
    yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
  }
  function* focus(id,lo,hi) {
    let best=lo,width=Infinity;
    function* observeAt(x) {
      yield* jog(id,nearest(x,.1));
      const w=slitVariance(readDisplay().image);
      if(w<width){width=w;best=state[DRIVES[id].key];}
      return w;
    }
    // Bracket by observed narrowing alone. This is a sequence of ordinary
    // handwheel turns and waits, not an apparatus auto-focus operation.
    const k=(Math.sqrt(5)-1)/2;
    let a=lo,b=hi,x1=b-k*(b-a),x2=a+k*(b-a);
    let w1=yield* observeAt(x1),w2=yield* observeAt(x2);
    while(b-a>.2) {
      if(w1<w2) {b=x2;x2=x1;w2=w1;x1=b-k*(b-a);w1=yield* observeAt(x1);}
      else {a=x1;x1=x2;w1=w2;x2=a+k*(b-a);w2=yield* observeAt(x2);}
    }
    yield* jog(id,best);
  }
  function reading(lens,repeat) {
    const e=readDisplay().encoders[lens];
    const u=e.lensMM-e.objectMM,v=e.screenMM-e.lensMM;
    const f=u*v/(u+v); // All operands are visible 0.1-mm position encoders.
    summary.readings.push({lens,repeat,...e,u,v,f});return f;
  }
  function* measure(lens) {
    yield* channel(lens);
    const id=lens==='A'?'screen-a':'screen-b',d=DRIVES[id];
    yield* photo('cf-'+lens.toLowerCase()+'-blur',lens+'. Inspect the defocused slit image before moving the screen.');
    yield front();
    yield* focus(id,d.lo,d.hi);
    const first=reading(lens,1);
    yield* photo('cf-'+lens.toLowerCase()+'-focus',lens+'. At the narrowest image and sharpest edges, record the object, lens, and screen coordinates.');
    yield front();
    yield* photo('cf-'+lens.toLowerCase()+'-rail',lens+'. The screen index and millimeter rail scale refer to the same position.',
      lens==='A'?conjugateARailView(state):conjugateBRailView(state));
    yield front();
    // Independent second conjugate. Predict only a search interval from the
    // FIRST MEASURED distances; still refocus using fresh visible images.
    const oldObject=readDisplay().encoders[lens].objectMM;
    const nextObject=lens==='A'?(oldObject<90?120:60):(oldObject<40?60:20);
    yield* jog(lens==='A'?'object-a':'object-b',nextObject);
    const e=readDisplay().encoders[lens],u=e.lensMM-e.objectMM;
    const predicted=e.lensMM+first*u/(u-first);
    yield* focus(id,Math.max(d.lo,predicted-12),Math.min(d.hi,predicted+12));
    const second=reading(lens,2);
    yield* photo('cf-'+lens.toLowerCase()+'-repeat',lens+'. Change the object distance and refocus. The second pair of conjugate distances gives the same focal length.');
    yield front();return (first+second)/2;
  }
  function* actions() {
    note('cf-overview','Use the two conjugate-distance rails to measure each converging lens, then slide the same lenses into place to form a telescope.',false);
    if(!readDisplay().power)yield camera.hit('power','press');
    for(const [id,name] of [['dock-a','A'],['dock-b','B']])if(readDisplay().docks[name]!=='rail') {
      yield camera.hit(id,'press');yield* waitFor(2.6,.2);
    }
    yield* photo('cf-layout','Each lens has an object and image screen. The local zero of the B millimeter scale moves with its support.',conjugateLayoutView(state));
    yield front();
    const fA=yield* measure('A'),fB=yield* measure('B');
    yield* channel('INF');
    yield camera.hit('dock-a','press');yield camera.hit('dock-b','press');
    yield* photo('cf-transfer','Slide the measured lenses A and B toward the common optical axis. Allow time for both to reach their stops.',conjugateAssemblyView(state));
    yield* waitFor(2.6,.2);
    yield front();
    yield* photo('cf-afocal-before','Inspect the defocused image of the point at infinity with the lenses on the same axis. Use the unscaled image to check afocal alignment.');
    yield front();
    const estimated=fA+fB;
    yield* jog('tube',estimated);
    let best=state.lengthMM,width=pointWidth(readDisplay().image);
    for(let j=-6;j<=6;j++) {
      yield* jog('tube',estimated+j*.2);
      const w=pointWidth(readDisplay().image);
      if(w<width){width=w;best=state.lengthMM;}
    }
    yield* jog('tube',best);
    summary.alignment={separationMM:readDisplay().encoders.separationMM,method:'minimum unscaled infinity point'};
    yield* photo('cf-afocal','Adjust the lens separation to minimize the image of the point at infinity. The two lenses now form an afocal telescope.');
    const M=nearest(Math.abs(fA/fB),.001);
    note('cf-result','Find each focal length from its measured object and image distances. The magnitude of the objective-to-eyepiece focal-length ratio is '+M.toFixed(3),true,5.5);
    yield {action:'answer',M};
  }
  const iterator=actions();return {next:()=>iterator.next().value??null};
}
