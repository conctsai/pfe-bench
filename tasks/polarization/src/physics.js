// Millimetres, seconds, radians. No measured answer enters the propagation code.
import {opticalPlaneOffset,opticalHead,DIAPHRAGM_X} from './geometry.js';
import {makeLens,traceLens,effectiveFocalLength as lensPower} from './surfaces.js';
export const add=(a,b)=>a.map((v,i)=>v+b[i]);
export const sub=(a,b)=>a.map((v,i)=>v-b[i]);
export const mul=(a,t)=>a.map(v=>v*t);
export const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
export const unit=a=>mul(a,1/Math.hypot(...a));
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const rad=d=>d*Math.PI/180;
export const mod180=a=>((a%180)+180)%180;
export function random(seed){let n=seed>>>0;return()=>{n+=0x6D2B79F5;let t=n;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};}
export function refract(direction,normal,n1,n2){
 let n=normal;if(dot(direction,n)>0)n=mul(n,-1);
 const eta=n1/n2,c=-dot(n,direction),k=1-eta*eta*(1-c*c);
 return k<0?null:unit(add(mul(direction,eta),mul(n,eta*c-Math.sqrt(k))));
}
export function rotate(v,angles,inverse=false){
 let out=[...v];const axes=inverse?[2,1,0]:[0,1,2];
 for(const axis of axes){const t=rad(angles[axis])*(inverse?-1:1),c=Math.cos(t),s=Math.sin(t),i=(axis+1)%3,j=(axis+2)%3,a=out[i],b=out[j];out[i]=c*a-s*b;out[j]=s*a+c*b;}
 return out;
}
export function throughLens(origin,direction,lens,glass){
 const center=[lens.x,lens.y,lens.z],o=rotate(sub(origin,center),lens.angles,true),d=rotate(direction,lens.angles,true);
 const ray=traceLens(makeLens(glass),o,d);
 return ray?{origin:add(center,rotate(ray.origin,lens.angles)),direction:rotate(ray.direction,lens.angles)}:null;
}
export function screenHit(ray,screen,planeOffset=0){
 if(!ray)return null;const n=rotate([1,0,0],screen.angles),center=add([screen.x,screen.y,screen.z],rotate([planeOffset,0,0],screen.angles)),den=dot(ray.direction,n);
 if(Math.abs(den)<1e-9)return null;const t=dot(sub(center,ray.origin),n)/den;if(t<=0)return null;
 const local=rotate(sub(add(ray.origin,mul(ray.direction,t)),center),screen.angles,true);
 return [local[1],local[2]];
}
export function traceObjectPoint(state,y,z,pupilCount=48,targetId='screen'){
 const {source,lens,screen}=state.devices,origin=add([source.x,source.y,source.z],rotate([opticalPlaneOffset(state,'source'),y,z],source.angles)),hits=[];
 const pupilX=state.diaphragmRadius?DIAPHRAGM_X:-state.glass.thickness/2;
 for(let i=0;i<pupilCount;i++){
  const r=Math.sqrt((i+.5)/pupilCount)*(state.diaphragmRadius??state.glass.aperture*.88),t=i*2.399963229728653;
  const aim=add([lens.x,lens.y,lens.z],rotate([pupilX,r*Math.cos(t),r*Math.sin(t)],lens.angles));
  const ray=throughLens(origin,unit(sub(aim,origin)),lens,state.glass);
  const hit=state.task==='concave-lens'?compoundScreenHit(state,ray,targetId):screenHit(ray,screen,opticalPlaneOffset(state,'screen'));
  if(hit)hits.push(hit);
 }
 return hits;
}
function compoundScreenHit(state,initialRay,targetId){
 let ray=initialRay;
 const elements=['concave','intermediate','screen'].map(id=>state.devices[id]).sort((a,b)=>a.x-b.x);
 for(const device of elements){
  const head=opticalHead(device),offset=device.id==='concave'?0:opticalPlaneOffset(state,device.id);
  const hit=screenHit(ray,head,offset);
  if(!hit)return null;
  if(device.id===targetId)return Math.max(...hit.map(Math.abs))<=42?hit:null;
  if(device.id==='concave'){
   const radius=Math.hypot(...hit);
   if(radius<=state.negativeGlass.aperture+7){
    ray=throughLens(ray.origin,ray.direction,head,state.negativeGlass);
    if(!ray)return null;
   }
  }else if(Math.max(...hit.map(Math.abs))<=45)return null;
 }
 return null;
}
export function spotMetrics(state){
 const hits=traceObjectPoint(state,0,0,80);if(hits.length<10)return {rms:Infinity,centroid:[Infinity,Infinity],fraction:0};
 const center=[0,1].map(j=>hits.reduce((s,h)=>s+h[j],0)/hits.length);
 return {rms:Math.sqrt(hits.reduce((s,h)=>s+(h[0]-center[0])**2+(h[1]-center[1])**2,0)/hits.length),centroid:center,fraction:hits.length/80};
}
// Effective focal length of the SAME spherical glass used for rendering/tracing.
// Scoring only; render and manipulation never read this value.
export function effectiveFocalLength(g){return lensPower(makeLens(g));}
const complexMul=([ar,ai],[br,bi])=>[ar*br-ai*bi,ar*bi+ai*br];
const complexAdd=(a,b)=>[a[0]+b[0],a[1]+b[1]];
function applyAxes(field,angle,parallel,perpendicular){
 const c=Math.cos(angle),s=Math.sin(angle),along=complexAdd(mul(field[0],c),mul(field[1],s)),across=complexAdd(mul(field[0],-s),mul(field[1],c));
 const a=complexMul(along,parallel),b=complexMul(across,perpendicular);
 return [complexAdd(mul(a,c),mul(b,-s)),complexAdd(mul(a,s),mul(b,c))];
}
export function polarizer(field,angle,leak=0){return applyAxes(field,angle,[1,0],[Math.sqrt(leak),0]);}
export function waveplate(field,angle,retardance){return applyAxes(field,angle,[1,0],[Math.cos(retardance),Math.sin(retardance)]);}
export function fieldPower(field){return field.flat().reduce((s,v)=>s+v*v,0);}
export function detectorPower(s){
 const background=s.task==='polarization'?s.background*(1.7+.65*Math.cos(2*rad(s.devices.analyzer.angle))+.45*Math.sin(4*rad(s.devices.analyzer.angle))):s.background;
 if(!s.power)return background;
 const d=s.devices,order=['source','polarizer','analyzer','screen'];
 if(order.some((id,i)=>i&&d[id].x<=d[order[i-1]].x))return background;
 // Sample the actual beam cross section and clip against physical apertures.
 let transmission=0;const beam=rotate([1,0,0],d.source.angles),basisY=rotate([0,1,0],d.source.angles),basisZ=rotate([0,0,1],d.source.angles);
 for(let i=0;i<97;i++){
  const r=Math.sqrt((i+.5)/97)*8,a=i*2.399963229728653;
  const origin=add(add([d.source.x,d.source.y,d.source.z],mul(beam,opticalPlaneOffset(s,'source'))),add(mul(basisY,r*Math.cos(a)),mul(basisZ,r*Math.sin(a))));
  if(['polarizer','analyzer','screen'].every(id=>{const h=screenHit({origin,direction:beam},d[id],opticalPlaneOffset(s,id));return h&&Math.hypot(...h)<(id==='screen'?13:24);}))transmission++;
 }
 const axis=(mount,offset)=>{const t=-rad(mount.angle+offset),v=rotate([0,Math.cos(t),Math.sin(t)],mount.angles);return Math.atan2(dot(v,basisZ),dot(v,basisY));};
 const p=axis(d.polarizer,s.axisOffset),a=axis(d.analyzer,0),f=polarizer(polarizer([[1,0],[0,0]],p),a,1/s.extinction),g=polarizer(polarizer([[0,0],[1,0]],p),a,1/s.extinction);
 const detectorCos=Math.abs(dot(beam,rotate([1,0,0],d.screen.angles)));
 return background+s.sourcePower*transmission/97*detectorCos*(fieldPower(f)+fieldPower(g));
}
