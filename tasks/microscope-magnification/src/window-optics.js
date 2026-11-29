// Fixed reference-arm window and position receiver; no microscope targets.
export const WINDOW=Object.freeze({
 detectorMM:28.000,entranceMM:12.000,thicknessMM:10.000,index:1.515,
 radiusMM:3.500,reflectance:.650,stopRadiusMM:.750,
 sourceGain:7,maxOrders:16,rings:8,spokes:24,
});
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const n=Math.hypot(...a);return a.map(x=>x/n);};

// Coordinates are in the receiver frame: z is its normal, x/y its plane.
// Trace forward transmitted orders and backward escape separately. A ray
// striking the blackened cylindrical edge is absorbed at the real boundary.
export function traceWindow(qx,qy,spec=WINDOW,record=false) {
 const {entranceMM:e,thicknessMM:t,detectorMM:L,index:n,radiusMM:A,reflectance:R,maxOrders}=spec;
 const T=1-R,cosI=1/Math.hypot(qx,qy,1);
 const cosG=Math.sqrt(1-(1-cosI*cosI)/(n*n));
 const gx=qx*cosI/(n*cosG),gy=qy*cosI/(n*cosG);
 const entry=[e*qx,e*qy,e],orders=[];
 if(Math.hypot(entry[0],entry[1])>A)
  return {orders,backPower:0,sideLoss:1,tailPower:0,stoppedAt:entry};
 let p=T,backPower=R,sideLoss=0,point=entry,sign=1;
 const path=record?[entry]:null;
 let stoppedAt=null;
 for(let pass=0;pass<2*maxOrders && p>1e-9;pass++) {
  const next=[point[0]+t*gx,point[1]+t*gy,sign>0?e+t:e];
  if(Math.hypot(next[0],next[1])>A) {
   const dx=next[0]-point[0],dy=next[1]-point[1];
   const aa=dx*dx+dy*dy,bb=2*(point[0]*dx+point[1]*dy),cc=point[0]**2+point[1]**2-A*A;
   const f=aa?Math.max(0,Math.min(1,(-bb+Math.sqrt(Math.max(0,bb*bb-4*aa*cc)))/(2*aa))):0;
   stoppedAt=point.map((v,i)=>v+f*(next[i]-v));
   sideLoss+=p;p=0;if(path)path.push(stoppedAt);break;
  }
  point=next;if(path)path.push(point);
  if(sign>0) {
   const detector=[point[0]+(L-e-t)*qx,point[1]+(L-e-t)*qy,L];
   const order={order:orders.length,power:p*T,detector};
   if(record)order.path=[...path,detector];
   orders.push(order);
  } else backPower+=p*T;
  p*=R;sign=-sign;
 }
 return {orders,backPower,sideLoss,tailPower:p,stoppedAt};
}

// Useful independent calibration expression for the primary transmission.
// A parallel window preserves the outgoing direction, not the intercept.
export function primaryReceiverSlope(qx,qy,spec=WINDOW) {
 const c=1/Math.hypot(qx,qy,1),cg=Math.sqrt(1-(1-c*c)/spec.index**2);
 const f=(spec.detectorMM-spec.thicknessMM+spec.thicknessMM*c/(spec.index*cg))/spec.detectorMM;
 return {x:qx*f,y:qy*f};
}

// Uniform-area pinhole quadrature. The receiver PSF is applied afterwards by
// the raster, so aperture loss and the detector's central stop are not merely
// tests on a single chief-ray centre. Broadband/incoherent orders add power.
export function windowPinhole(frame,pinholeRadiusDeg,relaySigmaDeg,power) {
 const spots=[];
 if(!power)return {kind:'window',spots,detectorMM:WINDOW.detectorMM,stopRadiusMM:WINDOW.stopRadiusMM};
 const b1=unit(cross(frame.ray,[0,1,0])),b2=cross(frame.ray,b1);
 const count=WINDOW.rings*WINDOW.spokes,radius=Math.tan(pinholeRadiusDeg*Math.PI/180);
 const flux=.9*WINDOW.sourceGain*2*Math.PI*(relaySigmaDeg**2+pinholeRadiusDeg**2/4)/count;
 for(let j=0;j<WINDOW.rings;j++)for(let k=0;k<WINDOW.spokes;k++) {
  const r=radius*Math.sqrt((j+.5)/WINDOW.rings),a=2*Math.PI*(k+.5*(j%2))/WINDOW.spokes;
  const ray=unit(frame.ray.map((v,i)=>v+r*(Math.cos(a)*b1[i]+Math.sin(a)*b2[i])));
  const den=dot(ray,frame.axis),qx=dot(ray,frame.ex)/den,qy=dot(ray,frame.ey)/den;
  const trace=traceWindow(qx,qy);
  for(const o of trace.orders) {
   const x=o.detector[0]/WINDOW.detectorMM,y=o.detector[1]/WINDOW.detectorMM;
   spots.push({kind:'spot',angleDeg:x*180/Math.PI,angleYDeg:y*180/Math.PI,
    sigmaDeg:relaySigmaDeg,psfSigmaDeg:relaySigmaDeg,
    intensity:flux*o.power/(2*Math.PI*relaySigmaDeg**2)});
  }
 }
 return {kind:'window',spots,detectorMM:WINDOW.detectorMM,stopRadiusMM:WINDOW.stopRadiusMM};
}
