// Author reference facade: only native marks which are in the current image
// may supply numbers. world.read() remains a raw sensor diagnostic for physics
// tests, and is deliberately NOT wired directly to a task reference.
import {project} from '../shared/stage.js';
import {HOT,CUP,PLAQUE} from './geometry.js';
import {RTD_CERT} from './rtd-circuit.js';
import {BALANCE as B,beamPoint,residualAngle} from './mass-balance.js';
const fields=new Set(['hot','T','ambient','t','mass','waterMass','cupCapacity','holderMass','resolution','rpm','motorOn','stalled','hotVoltage','cupVoltage','hotMode','cupMode','rtdSpec']);
function restricted(o,label,known=fields){return new Proxy(Object.freeze(o),{get(t,k){
 if(typeof k==='string'&&known.has(k)&&!Object.hasOwn(t,k))throw Error('Native '+label+k+' is not visible in this view');
 return Reflect.get(t,k);
}});}
export function createVisibleReadings(s,renderer,getView,rawRead) {
 return ()=>{
  const view=getView(),r=rawRead(),out={};
  const pixelDistance=(a,b)=>{const p=project(view,a),q=project(view,b);return Math.hypot((p.x-q.x)*1280,(p.y-q.y)*720);};
  const sight=p=>{
   const q=project(view,p);if(q.x<.005||q.x>.995||q.y<.005||q.y>.995)return false;
   const hit=renderer.hit(q.x,q.y);return !!hit&&Math.hypot(...hit.point.map((x,i)=>x-p[i]))<1;
  };
  function face(center,width,height,normal='y',minimumHeight=12){
   const axis=normal==='z'?1:2;
   const p=(x,h)=>center.map((v,i)=>v+(i===0?x:i===axis?h:0));
   return pixelDistance(p(0,-height/2),p(0,height/2))>=minimumHeight&&
    [[0,0],[-width*.42,-height*.3],[width*.42,-height*.3],[-width*.42,height*.3],[width*.42,height*.3]].every(([x,h])=>sight(p(x,h)));
  }
  // Each LCD text area, not the overall console bounding box.
  if(face([90,-158.1,52],65,15))out.ambient=r.ambient;
  if(face([-84,-158.1,24],85,14))out.t=r.t;
  if(s.rtd){
   if(face([-90,-158.1,52],65,15)){out.hotVoltage=r.hotVoltage;out.hotMode=r.hotMode;}
   if(face([0,-158.1,52],65,15)){out.cupVoltage=r.cupVoltage;out.cupMode=r.cupMode;}
   if(face(RTD_CERT.face,125,75,'z',180))out.rtdSpec=r.rtdSpec;
  }else if(s.instrument.thermometer==='digital'){
   if(face([-90,-158.1,52],65,15))out.hot=r.hot;
   if(face([0,-158.1,52],65,15))out.T=r.T;
  }else{
   for(const [id,b]of [['hot',HOT],['T',CUP]]){
    const degree=178*(1840/2048)/100,z=126-89+178*(88/2048)+degree*r[id],p=[b.x+50.1,b.y+.2,z];
    if(sight(p)&&sight([p[0],p[1],z-degree])&&sight([p[0],p[1],z+degree])&&pixelDistance(p,[p[0],p[1],z+degree/10])>=1.2)out[id]=r[id];
   }
  }
  if(Object.hasOwn(out,'T')||Object.hasOwn(out,'hot'))out.resolution=r.resolution;
  if(face([80.63,-158.1,36],18,4.57,'y',8)&&!r.stalled)out.rpm=r.rpm;
  if(face([111.19,-158.1,36],14,3.71,'y',7)){out.motorOn=r.motorOn;out.stalled=r.stalled;}
  // The certificate is a separate physical surface. In particular none of its
  // numbers is returned at the thermometer or residual-pointer close-up.
  if(face(PLAQUE.face,112,57,'z',95)){
   out.mass=r.mass;out.waterMass=r.waterMass;out.cupCapacity=r.cupCapacity;
   if(s.balance)out.holderMass=r.holderMass;
  }
  if(s.balance){
   const b=s.balance,visible={};
   const check=k=>{try{renderer.checkMassView(k,view);return true;}catch{return false;}};
   const cx=B.zeroOffset+b.coarse*6,fx=B.zeroOffset+b.fine,coarse=beamPoint([cx,43,.85],b.angle),fine=beamPoint([fx,-22,.85],b.angle);
   if(check('coarse')&&pixelDistance(coarse,beamPoint([cx+6,43,.85],b.angle))>=6)visible.coarse=r.balance.coarse;
   if(check('fine')&&pixelDistance(fine,beamPoint([fx+1.2,-22,.85],b.angle))>=3)visible.fine=r.balance.fine;
   if(check('pointer')){
    const p=beamPoint([146,-35.06,0],b.angle),minor=beamPoint([146,-35.06,0],b.angle+residualAngle(.1));
    if(pixelDistance(p,minor)>=.5){visible.direction=Math.sign(r.balance.residual);visible.stop=r.balance.stop;}
    if(pixelDistance(p,minor)>=3)visible.residual=r.balance.residual;
   }
   // Presence is a neutral fixture state, not a reading or precise pose.
   out.balance=restricted(visible,'balance.',new Set(['coarse','fine','residual','direction','stop']));
  }else out.balance=null;
  return restricted(out,'');
 };
}
