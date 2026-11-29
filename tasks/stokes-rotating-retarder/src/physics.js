import {SOURCE,DETECTOR,OPTIC,IDS,transform,qpose,vector,parts} from './geometry.js';
import {THREE} from '../shared/stage.js';
import {coherencyModes} from '../stokes/metrology.js';
export const rad=d=>d*Math.PI/180,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),sub=(a,b)=>a.map((x,i)=>x-b[i]),add=(a,b)=>a.map((x,i)=>x+b[i]);
const scale=(a,x)=>a.map(y=>y*x),cmul=([a,b],[c,d])=>[a*c-b*d,a*d+b*c];
function axes(field,angle,along,across){const c=Math.cos(angle),s=Math.sin(angle),u=add(scale(field[0],c),scale(field[1],s)),v=add(scale(field[0],-s),scale(field[1],c)),a=cmul(u,along),b=cmul(v,across);return [add(scale(a,c),scale(b,-s)),add(scale(a,s),scale(b,c))];}
export const polarizer=(f,a,leak=0)=>axes(f,a,[1,0],[Math.sqrt(leak),0]);
export const retarder=(f,a,delta)=>axes(f,a,[1,0],[Math.cos(delta),Math.sin(delta)]);
export const fieldPower=f=>f.flat().reduce((s,x)=>s+x*x,0);
function slab(o,d,lo,hi){let t0=-Infinity,t1=Infinity;for(let j=0;j<3;j++){if(Math.abs(d[j])<1e-12){if(o[j]<lo[j]||o[j]>hi[j])return null;continue;}let a=(lo[j]-o[j])/d[j],b=(hi[j]-o[j])/d[j];if(a>b)[a,b]=[b,a];t0=Math.max(t0,a);t1=Math.min(t1,b);if(t0>t1)return null;}return [t0,t1];}
export function cylinderInterval(o,d,r,half,axis=0){const ij=[0,1,2].filter(j=>j!==axis),a=ij.reduce((v,j)=>v+d[j]**2,0),b=ij.reduce((v,j)=>v+o[j]*d[j],0),c=ij.reduce((v,j)=>v+o[j]**2,0)-r*r;let lo=-Infinity,hi=Infinity;if(a<1e-16){if(c>0)return null;}else{const disc=b*b-a*c;if(disc<0)return null;lo=(-b-Math.sqrt(disc))/a;hi=(-b+Math.sqrt(disc))/a;}if(Math.abs(d[axis])<1e-12){if(Math.abs(o[axis])>half)return null;}else{const v=[(-half-o[axis])/d[axis],(half-o[axis])/d[axis]].sort((x,y)=>x-y);lo=Math.max(lo,v[0]);hi=Math.min(hi,v[1]);}return lo<=hi?[lo,hi]:null;}
export function localRay(p,origin,direction){const q=qpose(p).invert();return {o:new THREE.Vector3(...sub(origin,[p.x,p.y,p.z])).applyQuaternion(q).toArray(),d:new THREE.Vector3(...direction).applyQuaternion(q).toArray()};}
export function mountRay(s,id,origin,direction,maxT){const p=s.poses[id],{o,d}=localRay(p,origin,direction);for(const part of parts(id,s.instrument)){if(part.tag==='optic-envelope')continue;const a=sub(o,part.pos),h=part.type==='box'?slab(a,d,part.size.map(x=>-x/2),part.size.map(x=>x/2)):cylinderInterval(a,d,part.r,part.length/2,part.axis==='x'?0:part.axis==='y'?1:2);if(h&&h[1]>0&&h[0]<maxT)return {blocked:true};}
 const v=sub(o,OPTIC.center),outer=cylinderInterval(v,d,OPTIC.outer,OPTIC.depth/2,0);if(!outer||outer[1]<0||outer[0]>maxT)return {blocked:false};
 // The same finite outer ring and clear cylindrical bore used by the mesh.
 const bore=cylinderInterval(v,d,OPTIC.aperture,OPTIC.depth/2,0),lo=Math.max(0,outer[0]),hi=Math.min(maxT,outer[1]);if(!bore||bore[0]>lo+1e-7||bore[1]<hi-1e-7)return {blocked:true};
 if(Math.abs(d[0])<1e-12)return {blocked:false};const t=-v[0]/d[0];if(t<=0||t>=maxT)return {blocked:false};const point=add(v,scale(d,t));if(Math.hypot(point[1],point[2])>OPTIC.aperture)return {blocked:false};
 const angle=-rad(s.angles[id]+s.offsets[id]),axis=vector(p,[0,Math.cos(angle),Math.sin(angle)]),normal=vector(p,[1,0,0]),projectedAngle=Math.atan2(axis[2],axis[1]);return {blocked:false,t,angle:projectedAngle,axis,normal};}
export function obliqueRetardance(delta,normal,axis,direction=[1,0,0]){const no=1.50,ne=1.60,c=dot(direction,normal),sin2=Math.max(0,1-c*c),qa=dot(direction,axis),ko=Math.sqrt(no*no-sin2),ke=Math.sqrt(ne*ne-sin2-qa*qa*(ne*ne/(no*no)-1));return delta*(ke-ko)/(ne-no);}
export function trace(s,count=193){
 const rays=[],totals={power:0,blocked:0,plateFraction:0};
 const origin0=SOURCE.point,maxT=DETECTOR.point[0]-origin0[0],direction=[1,0,0];
 const input=s.sourceStokes?coherencyModes(s.sourceStokes):[[[1,0],[0,0]],[[0,0],[1,0]]];
 const normalization=s.sourceStokes?1:.5;
 for(let i=0;i<count;i++){
  const r=SOURCE.radius*Math.sqrt((i+.5)/count),a=i*2.399963229728653;
  const origin=[origin0[0],r*Math.cos(a),origin0[2]+r*Math.sin(a)],events=[];
  let blocked=false,intensity=0;
  for(const id of IDS){
   const hit=mountRay(s,id,origin,direction,maxT);
   if(hit.blocked){blocked=true;break;}
   if(hit.t!==undefined)events.push({...hit,id});
  }
  if(!blocked){
   let fields=input,transmission=1;
   events.sort((a,b)=>a.t-b.t);
   for(const e of events){
    if(e.id==='waveplate'){
     const delta=obliqueRetardance(rad(s.delta),e.normal,e.axis);
     fields=fields.map(f=>retarder(f,e.angle,delta));
     transmission*=s.plateTransmission??1;
     totals.plateFraction+=1/count;
    }else{
     const leak=1/s.extinction[e.id];
     fields=fields.map(f=>polarizer(f,e.angle,leak));
    }
   }
   intensity=fields.reduce((sum,f)=>sum+fieldPower(f),0)*normalization*transmission;
  }else totals.blocked++;
  totals.power+=intensity/count;
  rays.push({origin,relativePower:intensity,blocked});
 }
 return {...totals,power:s.background+(s.power?s.sourcePower*totals.power:0),rays};
}
export function meterReading(s){const q=s.instrument.meter==='analog'?s.range/2000:.0001;return Math.round(clamp(s.indication,0,s.range)/q)*q;}
export function advanceMeter(s,seconds,target){if(!Number.isFinite(seconds)||seconds<0||seconds>2)throw Error('Invalid wait');const tau=s.instrument.meter==='analog'?.2:.12;s.indication=target+(s.indication-target)*Math.exp(-seconds/tau);s.time+=seconds;}
export function harmonicFit(rows,harmonic){const n=rows.length,mean=rows.reduce((v,r)=>v+r.power,0)/n,c=2*rows.reduce((v,r)=>v+r.power*Math.cos(rad(harmonic*r.angle)),0)/n,s=2*rows.reduce((v,r)=>v+r.power*Math.sin(rad(harmonic*r.angle)),0)/n;return {mean,cos:c,sin:s,amplitude:Math.hypot(c,s),phase:Math.atan2(s,c)/harmonic*180/Math.PI};}
export function inferRetardance(baseline,scan){const b=harmonicFit(baseline,2),w=harmonicFit(scan,4),rho=clamp(w.amplitude/b.amplitude,0,1);return {delta:2*Math.asin(Math.sqrt(rho))*180/Math.PI,rho,baseline:b,waveplate:w};}
