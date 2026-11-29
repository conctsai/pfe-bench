import {referenceTools} from '../shared/bench-metrology.js';
import {C,travel} from './conjugate-geometry.js';
import {eyepieceView,lensView,railView,scaleView} from './conjugate-display.js';

// Image analysis is restricted to the EXACT 8-bit strip painted in the
// eyepiece. It aims a real reticle; all distances used in the answer are then
// read from the micrometer/rail indications, not from optical model state.
const light=p=>-.5*Math.log(Math.max(1e-5,1-(Math.min(p,254.5)/255)**2.2));
function sharpness(pixels) {
 let sum=0,square=0;
 for(const p of pixels){const v=light(p);sum+=v;square+=v*v;}
 if(sum===0)throw Error('No illuminated eyepiece field');
 return square/(sum*sum);
}
function imageCentres(pixels) {
 const middle=Math.floor(pixels.length/2),result=[];
 for(const [lo,hi] of [[0,middle-1],[middle+1,pixels.length-1]]) {
  let max=0;for(let i=lo;i<=hi;i++)max=Math.max(max,light(pixels[i]));
  if(max<.02)throw Error('Double image not resolved');
  const indices=[];
  for(let i=lo;i<=hi;i++)if(light(pixels[i])>=max*.5)indices.push(i);
  if(!indices.length||indices.at(-1)-indices[0]>pixels.length*.15)
   throw Error('Double image not focused');
  result.push((indices[0]+indices.at(-1))/2);
 }
 return result;
}
function brightFringes(field) {
 const p=field.pixels,found=[],threshold=Math.max(...p)*.85;
 for(let lo=1;lo<p.length-1;lo++) {
  let hi=lo;while(hi<p.length-1&&p[hi+1]===p[lo])hi++;
  if(hi<p.length-1&&p[lo]>=threshold&&p[lo]>p[lo-1]&&p[hi]>p[hi+1]) {
   const center=(lo+hi)/2,y=field.min+center/(p.length-1)*(field.max-field.min);
   if(Math.abs(y)<=1.6)found.push(center);
  }
  lo=hi;
 }
 if(found.length<5)throw Error('Insufficient visible fringes');
 return found;
}

export function createConjugatePolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front}=referenceTools(state,renderer,view);
 const read=mode=>{
  const m=readDisplay();
  if(!m.power||m.status!=='ON'||(mode&&m.mode!==mode)||!m.field?.pixels?.length)
   throw Error('Reference requires a powered, in-range eyepiece indication');
  return m;
 };
 function* photo(name,caption,pose=eyepieceView(state)) {
  note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* inspectAt(x) {
  yield front();
  yield* turnTo('lens',x,()=>state.lensX,C.lensPitch);
  const p=eyepieceView(state);
  yield camera.lookAt(p.target,p.horizontal,p.vertical,p.zoom);
  return read('IMAGES');
 }
 function* focus(lo,hi,kind) {
  let best={score:-Infinity,x:lo};
  const observations=[];
  function* sample(x) {
   const m=yield* inspectAt(x),score=sharpness(m.field.pixels);
   observations.push({x:m.lensX,sharpness:score});
   if(score>best.score)best={score,x:m.lensX};
   return score;
  }
  // Sweep actual travel, then bracket the sharpest observed double image.
  // Golden-section refinement reuses observations to avoid redundant camera
  // moves. No focal coordinates, source separation, seed or wavelength enter.
  const coarse=20;
  for(let x=lo;x<=hi+1e-7;x+=coarse)yield* sample(x);
  yield* sample(hi);
  let a=Math.max(lo,best.x-coarse),b=Math.min(hi,best.x+coarse);
  const ratio=(Math.sqrt(5)-1)/2;
  let c=b-ratio*(b-a),d=a+ratio*(b-a);
  let sc=yield* sample(c),sd=yield* sample(d);
  for(let i=0;i<17;i++) {
   if(sc>sd) {
    b=d;d=c;sd=sc;c=b-ratio*(b-a);sc=yield* sample(c);
   } else {
    a=c;c=d;sc=sd;d=a+ratio*(b-a);sd=yield* sample(d);
   }
  }
  const m=yield* inspectAt(best.x);
  imageCentres(m.field.pixels);
  summary.readings.push({kind,range:[lo,hi],observations,lensX:m.lensX});
  return m;
 }
 function* aim(pixel,field) {
  const y=field.min+pixel/(field.pixels.length-1)*(field.max-field.min);
  yield* turnTo('scan',y,()=>state.scanY,C.scanPitch);
  return read().micrometer.reading;
 }
 function* measureImages(m,index) {
  yield front();
  yield* photo(`conjugate${index}`,`Focused image ${index}. Read the lens position on the rail.`,lensView(state));
  yield front();
  const eye=eyepieceView(state);
  yield camera.lookAt(eye.target,eye.horizontal,eye.vertical,eye.zoom);
  const [left,right]=imageCentres(m.field.pixels);
  const a=yield* aim(left,m.field);
  yield* photo(`image${index}-left`,`${index}th clear imaging: Align the crosshair with the left image, read the micrometer wheel.`);
  const b=yield* aim(right,m.field);
  yield* photo(`image${index}-right`,`Focused image ${index}. Align the right image. The difference between the two readings gives the image separation.`);
  const pair={kind:`image${index}`,lensX:read().lensX,left:a,right:b,separation:b-a};
  if(pair.separation<=0)throw Error('Invalid measured image separation');
  summary.readings.push(pair);return pair;
 }
 function* actions() {
  note('overview','Double Prism - Microscopic Eyepiece and Convex Lens Secondary Imaging Device',false);
  if(!state.power)yield camera.hit('power','press');
  if(state.lensShift!==0)yield* turnTo('retract',0,()=>state.lensShift,C.retractPitch);
  yield* photo('apparatus','The slit is at the longitudinal zero point; keep the slit, double prism, and eyepiece stationary, and only move the auxiliary convex lens.',lensView(state));
  yield front();
  const rail=read();
  const [lo,hi]=travel(state,'lens'),middle=rail.screenX/2;
  if(!(lo<middle&&middle<hi))throw Error('Conjugate travel unavailable');
  note('search-near','Continuously search for the narrowest and clearest real images on a section of guide rail near the double prism.');
  const first=yield* focus(lo,middle-1,'near-focus');
  const image1=yield* measureImages(first,1);
  yield front();
  // Orbit first: the physical drum is behind the front eyepiece monitor.
  const macro=scaleView(state);
  yield camera.lookAt(macro.target,macro.horizontal,macro.vertical,5);
  yield* photo('micrometer','The sleeve and drum readings are synchronized with the Y encoder; the screw end face always contacts the cross-line slide table.',macro);
  note('search-far','Move the same lens towards the eyepiece, looking for a second clear reduced double image.');
  const second=yield* focus(middle+1,hi,'far-focus');
  const image2=yield* measureImages(second,2);
  yield front();
  yield* photo('distance','Reading distance D from the eyepiece receiving surface to the zero point of the slit',railView(state));
  const D=read().screenX;
  yield front();
  yield* turnTo('retract',C.retractMax,()=>state.lensShift,C.retractPitch);
  yield* photo('lens-out','Transversely moving out of the convex lens; keeping the position of the prism and the receiving surface unchanged.',lensView(state));
  yield front();
  yield* photo('fringes','Without lenses, observe interference fringes; measure across multiple bright fringe intervals.',eyepieceView(state));
  const field=read('FRINGES').field,locations=brightFringes(field);
  const left=yield* aim(locations[0],field);
  yield* photo('fringe-left','Align the crosshair with the center of the starting bright line, and read the micrometer position.');
  const right=yield* aim(locations.at(-1),field),intervals=locations.length-1;
  yield* photo('fringe-right',`Align with the center of the last streak; there are ${intervals} streak intervals between the two positions.`);
  const beta=(right-left)/intervals,d=Math.sqrt(image1.separation*image2.separation);
  const lambda=1e6*d*beta/D;
  summary.readings.push({kind:'fringes',left,right,intervals,D,beta},
   {kind:'calculation',d,beta,D,lambda});
  note('result',`The geometric mean of the distance between two images gives the distance between virtual light sources; λ = dβ/D ≈ ${lambda.toFixed(1)} nm`,true,5.5);
  yield {action:'answer',lambda};
 }
 const it=actions();return {next:()=>it.next().value??null};
}
