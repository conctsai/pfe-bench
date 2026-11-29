import {add,sub,dot,mul,unit,rotate} from '../optics/physics.js';
import {makeLens,traceLens,effectiveFocalLength} from '../optics/surfaces.js';
import {DIAPHRAGM_X} from '../optics/geometry.js';
import {RETURN_HEAD as HEAD,MIRROR,screenPosition} from './geometry.js';

const normal=[Math.SQRT1_2,-Math.SQRT1_2,0],width=[Math.SQRT1_2,Math.SQRT1_2,0];
const reflect=(d,n)=>sub(d,mul(n,2*dot(d,n)));

export function planeIntersection(ray,center,n){
 const den=dot(ray.direction,n);
 if(Math.abs(den)<1e-10)return null;
 const t=dot(sub(center,ray.origin),n)/den;
 return t>1e-7?add(ray.origin,mul(ray.direction,t)):null;
}

function pellicleHit(ray,center){
 const p=planeIntersection(ray,center,normal);
 if(!p)return null;
 const offset=sub(p,center);
 return Math.abs(dot(offset,width))<=HEAD.splitterWidth/2&&Math.abs(offset[2])<=HEAD.splitterHeight/2?p:null;
}

function mirrorReflection(ray,center,n){
 const p=planeIntersection(ray,center,n);
 if(!p||Math.hypot(...sub(p,center))>MIRROR.radius)return null;
 return {origin:p,direction:reflect(ray.direction,n)};
}

// Target for grading. Symmetric thick lens in air, paraxial matrix D / -C.
export function frontFocalDistance(glass){
 const lens=makeLens(glass);
 const D=1-lens.thickness*(lens.index-1)/(lens.index*lens.radii[0]);
 return D*effectiveFocalLength(lens);
}

export function traceReturn(state,count=192){
 const {source,lens,mirror}=state.devices;
 if(!state.power||source.x+HEAD.splitterX>=lens.x+DIAPHRAGM_X||lens.x>=mirror.x)return [];
 const glass=makeLens(state.glass);
 const lc=[lens.x,lens.y,lens.z],splitter=[source.x+HEAD.splitterX,source.y,source.z];
 const mc=add([mirror.x,mirror.y,mirror.z],rotate([MIRROR.face,0,0],mirror.angles));
 const mn=rotate([-1,0,0],mirror.angles);
 const sc=screenPosition(source);
 const pointToLocal=p=>rotate(sub(p,lc),lens.angles,true);
 const rayToWorld=ray=>({origin:add(lc,rotate(ray.origin,lens.angles)),direction:rotate(ray.direction,lens.angles)});
 const stop=add(lc,rotate([DIAPHRAGM_X,0,0],lens.angles)),stopNormal=rotate([1,0,0],lens.angles);
 const hits=[];
 for(let i=0;i<count;i++){
  const a=i*2.399963229728653,r=HEAD.pupil*Math.sqrt((i+.5)/count);
  const py=r*Math.cos(a),pz=r*Math.sin(a),pinA=(i%11)*2.399963229728653;
  const pinR=HEAD.pinhole*Math.sqrt(((i%11)+.5)/11);
  const origin=[source.x+HEAD.objectX,source.y+pinR*Math.cos(pinA),source.z+pinR*Math.sin(pinA)];
  const pupil=add(lc,rotate([DIAPHRAGM_X,py,pz],lens.angles));
  const direction=unit(sub(pupil,origin));
  if(!pellicleHit({origin,direction},splitter))continue;
  const outgoing=traceLens(glass,pointToLocal(origin),rotate(direction,lens.angles,true));
  if(!outgoing)continue;
  const reflected=mirrorReflection(rayToWorld(outgoing),mc,mn);
  if(!reflected)continue;
  const incoming=traceLens(glass,pointToLocal(reflected.origin),rotate(reflected.direction,lens.angles,true));
  if(!incoming)continue;
  const ray=rayToWorld(incoming);
  const stopHit=planeIntersection(ray,stop,stopNormal);
  if(!stopHit||Math.hypot(...sub(stopHit,stop))>HEAD.pupil)continue;
  const p=pellicleHit(ray,splitter);
  if(!p)continue;
  const final=planeIntersection({origin:p,direction:reflect(ray.direction,normal)},sc,[0,-1,0]);
  if(!final)continue;
  const offset=sub(final,sc);
  if(Math.max(Math.abs(offset[0]),Math.abs(offset[2]))<=HEAD.screenSize/2)
   hits.push({u:offset[0],v:offset[2],weight:1/count});
 }
 return hits;
}
