import {referenceTools,nearest} from '../shared/bench-metrology.js';
import {P} from './pupil-geometry.js';
import {pupilMeterView,entranceView,pupilPlaneView,pupilRailView} from './pupil-render.js';

// Threshold interpolation of exactly the camera samples painted on the
// monitor. No access to specimen parameters or an analytic focus location.
export function edgeRadius(image,fraction) {
  const black=image.levels.at(-1),peak=image.levels[0]-black;
  if(!(peak>0))return Infinity;
  const level=black+peak*fraction;
  for(let i=1;i<image.levels.length;i++)if(image.levels[i]<=level) {
    const a=image.levels[i-1],b=image.levels[i];
    return (i-1+(a-level)/(a-b||1))*image.pitchMM;
  }
  return Infinity;
}

export function createPupilPolicy(state,renderer,view,readDisplay) {
  const {camera,summary,note,turnTo,front}=referenceTools(state,renderer,view);
  // Both recorder conventions refer to the SAME chapter sequence.
  state.referenceChapters=summary.chapters;
  const length=x=>turnTo('tube',x,()=>state.lengthMM,P.lengthPitch);
  const pupil=x=>turnTo('pupil',x,()=>state.viewerMM,P.viewerPitch);
  const iris=x=>turnTo('iris',x,()=>state.apertureMM,P.aperturePitch);
  function* photo(name,caption,pose=pupilMeterView(state)) {
    // Orbit first, while still at overview distance. A single look/focus
    // from the opposite side would focus on an occluding barrel instead.
    const current=view();
    yield {action:'look',horizontal:((pose.horizontal-current.horizontal+540)%360)-180,
      vertical:pose.vertical-current.vertical};
    note(name,caption);
    yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
  }
  function* measurement(){
   const r=readDisplay(),left=nearest(r.entrance.leftMM,.1),right=nearest(r.entrance.rightMM,.1),samples=[];
   for(let j=0;j<=36;j++){
    const x=j*.25;yield* turnTo('cursor',x,()=>readDisplay().cursorMM,2);const p=readDisplay();samples.push({r:p.cursorMM,L:p.cursorLevel});
   }
   const bg=samples.at(-1).L;let den=0,num=0;
   for(let j=1;j<samples.length;j++){const a=samples[j-1],b=samples[j],dr=b.r-a.r,va=Math.max(0,a.L-bg),vb=Math.max(0,b.L-bg);den+=dr*(a.r*va+b.r*vb)/2;num+=dr*(a.r**3*va+b.r**3*vb)/2;}
   if(!(den>0))throw Error('No collected radiant flux');
   const reading={entranceLeft:left,entranceRight:right,D:right-left,meanRadiusSquared:num/den,samples,background:bg,screenZ:nearest(state.viewerMM,.1),tube:nearest(state.lengthMM,.1)};
   summary.readings.push(reading);return reading;
  }
  function* actions() {
    note('overview','Adjust the Keplerian telescope for afocal operation. Determine its angular magnification from the entrance and real exit pupil diameters.',false);
    if(!state.power)yield camera.hit('power','press');
    if(state.diffuser)yield camera.hit('diffuser','press');
    if(state.screenMode!=='infinity')yield camera.hit('view','press');
    yield* iris(P.apertureMax);
    yield* photo('alignment-blur','Retract the diffuser. Focus on the unscaled image of the point at infinity.');
    yield front();
    let bestLength=state.lengthMM,bestSpot=Infinity;
    const checkTube=()=>{
      const width=edgeRadius(readDisplay().image,.1);
      if(width<bestSpot){bestSpot=width;bestLength=state.lengthMM;}
    };
    for(let x=P.lengthMin;x<=P.lengthMax;x+=8){yield* length(x);checkTube();}
    let center=bestLength;
    for(let x=Math.max(P.lengthMin,center-7);x<=Math.min(P.lengthMax,center+7);x+=1){yield* length(x);checkTube();}
    center=bestLength;
    for(let j=-4;j<=4;j++){
      const x=center+j*.2;
      if(x<P.lengthMin||x>P.lengthMax)continue;
      yield* length(x);checkTube();
    }
    yield* length(bestLength);
    yield* photo('aligned','Keep the lens spacing fixed once the point image is smallest and sharpest. Use the pupils for the magnification measurement.');
    yield front();
    yield camera.hit('diffuser','press');
    yield camera.hit('view','press');
    yield* pupil(P.viewerMin);
    yield* photo('pupil-blur','Insert the diffuser and measuring screen. The aperture image blurs when the screen is displaced from the real exit pupil.');
    yield front();
    let bestZ=state.viewerMM,bestEdge=Infinity;
    const checkPupil=()=>{
      const image=readDisplay().image;
      const width=edgeRadius(image,.1)-edgeRadius(image,.9);
      if(width<bestEdge){bestEdge=width;bestZ=state.viewerMM;}
    };
    for(let z=P.viewerMin;z<=P.viewerMax;z+=5){yield* pupil(z);checkPupil();}
    center=bestZ;
    for(let j=-9;j<=9;j++){
      const z=center+j*.5;
      if(z<P.viewerMin||z>P.viewerMax)continue;
      yield* pupil(z);checkPupil();
    }
    center=bestZ;
    for(let j=-5;j<=5;j++){
      const z=center+j*.1;
      if(z<P.viewerMin||z>P.viewerMax)continue;
      yield* pupil(z);checkPupil();
    }
    yield* pupil(bestZ);
    yield* photo('pupil-rail','Use the measuring head’s lead screw to find the axial position where the aperture image is sharpest.',pupilRailView(state));
    yield front();
    yield* photo('real-pupil','The frosted screen is at the real exit pupil behind the eyepiece.',pupilPlaneView(state));
    yield front();
    yield* photo('entrance','Read both edges of the entrance pupil on the millimeter scale in front of the objective.',entranceView(state));
    yield front();
    yield* photo('exit','Read both edges of the exit pupil on the millimeter scale in the focused aperture image.');
    const first=yield* measurement();
    yield front();
    yield* iris(12);
    yield* photo('entrance-check','Reduce the aperture stop and remeasure the entrance pupil diameter.',entranceView(state));
    yield front();
    yield* photo('exit-check','The exit pupil shrinks in proportion to the stop. Remeasure both edges.');
    const second=yield* measurement(),M=Math.sqrt((first.D**2-second.D**2)/(8*(first.meanRadiusSquared-second.meanRadiusSquared)));
    note('result','Integrating the two independently sampled radial intensity profiles gives an angular magnification magnitude of about '+M.toFixed(2)+'. The ratio is calculated from the readings.',true,5.5);
    yield {action:'answer',M};
  }
  const iterator=actions();
  return {next:()=>iterator.next().value??null};
}
