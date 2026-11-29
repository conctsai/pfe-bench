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
  yield* photo(`conjugate${index}`,`第 ${index} 次清晰成像：读取透镜在导轨上的实际位置`,lensView(state));
  yield front();
  const eye=eyepieceView(state);
  yield camera.lookAt(eye.target,eye.horizontal,eye.vertical,eye.zoom);
  const [left,right]=imageCentres(m.field.pixels);
  const a=yield* aim(left,m.field);
  yield* photo(`image${index}-left`,`第 ${index} 次清晰成像：十字线对准左像，读测微鼓轮`);
  const b=yield* aim(right,m.field);
  yield* photo(`image${index}-right`,`第 ${index} 次清晰成像：对准右像，两读数之差为像间距`);
  const pair={kind:`image${index}`,lensX:read().lensX,left:a,right:b,separation:b-a};
  if(pair.separation<=0)throw Error('Invalid measured image separation');
  summary.readings.push(pair);return pair;
 }
 function* actions() {
  note('overview','双棱镜—测微目镜与凸透镜二次成像装置',false);
  if(!state.power)yield camera.hit('power','press');
  if(state.lensShift!==0)yield* turnTo('retract',0,()=>state.lensShift,C.retractPitch);
  yield* photo('apparatus','狭缝为纵向零点；保持狭缝、双棱镜和目镜不动，只移动辅助凸透镜',lensView(state));
  yield front();
  const rail=read();
  const [lo,hi]=travel(state,'lens'),middle=rail.screenX/2;
  if(!(lo<middle&&middle<hi))throw Error('Conjugate travel unavailable');
  note('search-near','在靠近双棱镜的一段导轨上连续寻找最窄、清晰的两个实像');
  const first=yield* focus(lo,middle-1,'near-focus');
  const image1=yield* measureImages(first,1);
  yield front();
  // Orbit first: the physical drum is behind the front eyepiece monitor.
  const macro=scaleView(state);
  yield camera.lookAt(macro.target,macro.horizontal,macro.vertical,5);
  yield* photo('micrometer','套筒与鼓轮读数和 Y 编码器同源；丝杠端面始终接触十字线滑台',macro);
  note('search-far','向目镜方向移动同一透镜，寻找第二个清晰的缩小双像');
  const second=yield* focus(middle+1,hi,'far-focus');
  const image2=yield* measureImages(second,2);
  yield front();
  yield* photo('distance','读取目镜接收面到狭缝零点的传播距离 D',railView(state));
  const D=read().screenX;
  yield front();
  yield* turnTo('retract',C.retractMax,()=>state.lensShift,C.retractPitch);
  yield* photo('lens-out','横向退出凸透镜至 OUT；保持棱镜及接收面位置不变',lensView(state));
  yield front();
  yield* photo('fringes','不用透镜，观察干涉条纹；跨多个亮纹间隔测量',eyepieceView(state));
  const field=read('FRINGES').field,locations=brightFringes(field);
  const left=yield* aim(locations[0],field);
  yield* photo('fringe-left','十字线对准起始亮纹中心，读取测微位置');
  const right=yield* aim(locations.at(-1),field),intervals=locations.length-1;
  yield* photo('fringe-right',`对准末条亮纹中心；两位置之间共有 ${intervals} 个条纹间隔`);
  const beta=(right-left)/intervals,d=Math.sqrt(image1.separation*image2.separation);
  const lambda=1e6*d*beta/D;
  summary.readings.push({kind:'fringes',left,right,intervals,D,beta},
   {kind:'calculation',d,beta,D,lambda});
  note('result',`两次像间距的几何平均得到虚光源间距；λ = dβ/D ≈ ${lambda.toFixed(1)} nm`,true,5.5);
  yield {action:'answer',lambda};
 }
 const it=actions();return {next:()=>it.next().value??null};
}
