// Exact Snell propagation through the existing bounded spherical glass.
// No answer, nominal focal length or grading result is used by this channel.
import {add,sub,mul,dot,unit,rotate,throughLens,screenHit,traceObjectPoint} from './physics.js';
import {DIAPHRAGM_X} from './geometry.js';
import {PUPIL,TARGET_RADIUS,COLLIMATOR,RETURN,scaleOffset} from './lens-design.js';
import {rasterize,imageReading} from './pinhole-raster.js';

const center=d=>[d.x,d.y,d.z];
const localPoint=(d,p)=>add(center(d),rotate(p,d.angles));
export const MIRROR_FACE=-1.01;
export const MIRROR_APERTURE=27.5;

function reflected(ray,mirror){
 const n=rotate([1,0,0],mirror.angles),point=localPoint(mirror,[MIRROR_FACE,0,0]);
 const t=dot(sub(point,ray.origin),n)/dot(ray.direction,n);
 if(!(t>0))return null;
 const at=add(ray.origin,mul(ray.direction,t));
 const local=rotate(sub(at,point),mirror.angles,true);
 if(Math.hypot(local[1],local[2])>MIRROR_APERTURE)return null;
 return {origin:at,direction:sub(ray.direction,mul(n,2*dot(ray.direction,n)))};
}
function inSplitter(ray,source){
 const o=rotate(sub(ray.origin,localPoint(source,[RETURN.splitter,0,0])),source.angles,true);
 const d=rotate(ray.direction,source.angles,true),t=-(o[0]-o[1])/(d[0]-d[1]);
 if(!(t>0))return false;
 const p=add(o,mul(d,t));return Math.abs(p[1])<12&&Math.abs(p[2])<12;
}
export function collimatorRay(source,aim,y,z){
 const direction=rotate(unit([1,-y/COLLIMATOR.length,-z/COLLIMATOR.length]),source.angles);
 const exit=source.x+scaleOffset('source')+COLLIMATOR.length;
 const origin=sub(aim,mul(direction,(aim[0]-exit)/direction[0]));
 return Math.hypot(origin[1]-source.y,origin[2]-source.z)<=COLLIMATOR.beamRadius?{origin,direction}:null;
}
export function traceDesignPoint(s,y,z,count=256){
 if(s.instrument.design==='conjugates')return traceObjectPoint(s,y,z,count);
 const {source,lens,screen,mirror}=s.devices,hits=[];
 for(let i=0;i<count;i++){
  const rho=PUPIL*Math.sqrt((i+.5)/count),a=i*2.399963229728653;
  const aim=localPoint(lens,[DIAPHRAGM_X,rho*Math.cos(a),rho*Math.sin(a)]);
  let origin,direction;
  if(s.instrument.design==='collimated'){
   // Sealed, corrected collimator: its illuminated pinhole is in its calibrated
   // focal plane. Each object point emits a parallel bundle, with finite angular
   // extent, and an independently specified 24 mm clear output beam.
   const incident=collimatorRay(source,aim,y,z);if(!incident)continue;
   ({origin,direction}=incident);
  }else{
   origin=localPoint(source,[scaleOffset('source'),y,z]);
   const r=RETURN.apertureRadius*Math.sqrt((i+.5)/count);
   const illumination=localPoint(source,[scaleOffset('source')+RETURN.apertureDistance,r*Math.cos(a),r*Math.sin(a)]);
   direction=unit(sub(illumination,origin));
   const stop=screenHit({origin,direction},lens,DIAPHRAGM_X);
   if(!stop||Math.hypot(...stop)>PUPIL||!inSplitter({origin,direction},source))continue;
  }
  let ray=throughLens(origin,direction,lens,s.glass);
  if(!ray)continue;
  if(screen){
   const hit=screenHit(ray,screen,scaleOffset('screen'));if(hit)hits.push(hit);
  }else{
   ray=reflected(ray,mirror);if(!ray)continue;
   ray=throughLens(ray.origin,ray.direction,lens,s.glass);if(!ray)continue;
   const stop=screenHit(ray,lens,DIAPHRAGM_X);
   if(!stop||Math.hypot(...stop)>PUPIL||!inSplitter(ray,source))continue;
   // Unfold the 45-degree splitter. Equal target/receiver optical paths:
   // B-O = 65-31.1 = 33.9 mm; receiver lies at y=-33.9 mm.
   const hit=screenHit(ray,source,scaleOffset('source'));
   if(hit&&Math.max(...hit.map(Math.abs))<RETURN.halfSize)hits.push(hit);
  }
 }
 return hits;
}
export function createDesignObserver(s){
 let key=null,image=null,reading=null;
 function update(){
  const next=JSON.stringify([s.power,s.devices,s.glass]);if(next===key)return;
  key=next;const points=[[0,0]];
  for(let i=0;i<6;i++)points.push([TARGET_RADIUS*Math.cos(i*Math.PI/3),TARGET_RADIUS*Math.sin(i*Math.PI/3)]);
  const hits=[],count=256;
  if(s.power)for(const [y,z]of points)for(const h of traceDesignPoint(s,y,z,count))hits.push({y:h[0],z:h[1],weight:1/(count*points.length)});
  // The return head uses a four-times-brighter lamp to compensate the two
  // 50:50 splitter encounters. Unit incident weight is thus common to both
  // screens. Pupil/screen clipping still loses flux and invalidates a reading.
  image=rasterize(hits);reading=imageReading(image);
 }
 return {image(){update();return image;},reading(){update();return reading;}};
}
