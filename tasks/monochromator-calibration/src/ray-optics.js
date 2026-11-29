import {G} from './geometry.js';

const add=(a,b)=>a.map((x,i)=>x+b[i]), sub=(a,b)=>a.map((x,i)=>x-b[i]);
const mul=(a,t)=>a.map(x=>x*t), dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const norm=a=>mul(a,1/Math.hypot(...a));
const reflect=(d,n)=>sub(d,mul(n,2*dot(d,n)));
const K=G.halfDeviationDeg*Math.PI/180;
const opticalFlux = new WeakMap();
export function bindOpticalFlux(state,getter) {
 opticalFlux.set(state,getter); return ()=>opticalFlux.delete(state);
}
export function getOpticalFlux(state) {return opticalFlux.get(state)?.() ?? 0;}


function mirror(pole,focus) {
 const incoming=norm(sub(pole,G.grating.center)), toward=norm(sub(focus,pole));
 const n=norm(sub(toward,incoming)), u=[-n[1],n[0],0], y=mul(n,-1);
 const c=dot(n,toward), s=dot(u,toward), L=Math.hypot(...sub(focus,pole));
 function point(a,b) {
  const A=s*s, B=4*L*c-2*s*c*a, C=c*c*a*a+b*b;
  const sag=-2*C/(B+Math.sqrt(B*B-4*A*C));
  return add(add(pole,mul(u,a)),add(mul(y,sag),[0,0,b]));
 }
 function normal(p) {return norm(sub(norm(sub(focus,p)),incoming));}
 function hit(origin,direction) {
  // Plane-wave phase + distance to focus is constant on this real paraboloid.
  const q=sub(origin,focus), C=L-dot(incoming,sub(origin,pole)), k=dot(incoming,direction);
  const A=1-k*k, B=2*(dot(q,direction)+C*k), D=dot(q,q)-C*C;
  const disc=B*B-4*A*D;
  if(disc<0) return null;
  const root=Math.sqrt(disc);
  const candidates=Math.abs(A)<1e-12 ? [-D/B] : [(-B-root)/(2*A),(-B+root)/(2*A)];
  for(const t of candidates.sort((a,b)=>a-b)) {
   if(!(t>1e-6) || C-k*t<0) continue;
   const p=add(origin,mul(direction,t)), r=sub(p,pole);
   if(dot(r,u)**2+r[2]**2 <= (G.mirrors.diameter/2)**2) return p;
  }
  return null;
 }
 return {pole,focus,incoming,n,u,y,c,s,L,point,normal,hit};
}
const col=mirror(G.mirrors.collimator,G.slits.entrance.center);
const cam=mirror(G.mirrors.camera,G.slits.exit.center);
const pupil=mul(add(G.mirrors.collimator,G.grating.center),.5);
const pupilNormal=norm(sub(G.grating.center,G.mirrors.collimator));
const radius=G.grating.beamDiameter/2;
const glX=[.125233408511469,.36783149899818,.587317954286617,.769902674194305,.904117256370475,.981560634246719];
const glW=[.249147045813403,.233492536538355,.203167426723066,.160078328543346,.106939325995318,.047175336386512];

export function beamHeightMM(state) {
 return (state.heightMM ?? 0)+(state.source==='unknown'?G.launch.separationMM:0);
}

// Accepted source radiance is Gaussian vertically, uniform across the tiny
// adjustable entrance width. Integration limits are the real blade height.
function heightNodes(height) {
 const sigma=G.launch.sigmaZMM, half=G.slits.jaw.height/2;
 const low=Math.max(-half,height-4.5*sigma), high=Math.min(half,height+4.5*sigma);
 if(high<=low) return [];
 const middle=(low+high)/2, span=(high-low)/2, out=[];
 for(let j=0;j<glX.length;j++) for(const sign of [-1,1]) {
  const z=middle+sign*span*glX[j];
  out.push([z,span*glW[j]*Math.exp(-.5*((z-height)/sigma)**2)/(sigma*Math.sqrt(2*Math.PI))]);
 }
 return out;
}
const cache=new Map();
function incidentBundle(width,height,resolution) {
 const key=[width,height,resolution].join(':');
 if(cache.has(key)) return cache.get(key);
 const rays=[], R=G.mirrors.diameter/2, step=2*R/resolution;
 const nx=width>.24?24:width>.12?16:8, heights=heightNodes(height);
 const scale=G.focalMM**2/(Math.PI*radius*radius);
 for(let i=0;i<resolution;i++) for(let j=0;j<resolution;j++) {
  const u=-R+(i+.5)*step, v=-R+(j+.5)*step;
  if(u*u+v*v>R*R) continue;
  const point=col.point(u,v), n=col.normal(point);
  // Local projected-area element, corrected for the paraboloid surface slope.
  const area=step*step/Math.abs(dot(n,col.n));
  for(let a=0;a<nx;a++) for(const [z,wz] of heights) {
   const x=width*((a+.5)/nx-.5);
   const source=add(G.slits.entrance.center,add(mul(G.slits.entrance.across,x),[0,0,z]));
   const delta=sub(point,source), distance=Math.hypot(...delta), d=mul(delta,1/distance);
   const out=reflect(d,n), t=dot(sub(pupil,point),pupilNormal)/dot(out,pupilNormal);
   if(!(t>0)) continue;
   const atStop=add(point,mul(out,t)), radial=sub(atStop,pupil);
   if(dot(radial,radial)>radius*radius) continue;
   const weight=area*Math.abs(dot(d,n))/(distance*distance)*scale*wz/nx;
   rays.push({origin:atStop,direction:out,weight});
  }
 }
 if(cache.size>=4) cache.delete(cache.keys().next().value);
 cache.set(key,rays); return rays;
}

// Standard-normal CDF; its error is well below the 0.1 mV displayed resolution.
function cdf(x) {
 if(x>9) return 1; if(x< -9) return 0;
 const a=Math.abs(x), t=1/(1+.2316419*a);
 const tail=Math.exp(-a*a/2)/Math.sqrt(2*Math.PI)*t*(.319381530+t*(-.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));
 return x<0?tail:1-tail;
}
function interval(x,half,sigma) {
 if(Math.abs(x)>half+9*sigma) return 0;
 return Math.max(0,cdf((half-x)/sigma)-cdf((-half-x)/sigma));
}

// Vector grating momentum conservation: tangential component changes by
// lambda/d; the groove-parallel component is conserved (conical diffraction).
export function traceRay(ray,lambda,phi,details=false) {
 const tangent=[Math.cos(phi),Math.sin(phi),0], normal=[Math.sin(phi),-Math.cos(phi),0];
 const d=ray.direction, denom=dot(d,normal);
 const t=dot(sub(G.grating.center,ray.origin),normal)/denom;
 if(!(t>0)) return null;
 const p=add(ray.origin,mul(d,t)), relative=sub(p,G.grating.center);
 if(Math.abs(dot(relative,tangent))>G.grating.width/2 || Math.abs(relative[2])>G.grating.height/2) return null;
 const u=dot(d,tangent)-lambda/G.grooveSpacingNM, z=d[2], n2=1-u*u-z*z;
 if(n2<=0) return null;
 const outgoing=add(add(mul(tangent,u),mul(normal,Math.sqrt(n2))),[0,0,z]);
 const hit=cam.hit(p,outgoing); if(!hit) return null;
 const reflected=reflect(outgoing,cam.normal(hit));
 const time=dot(sub(G.slits.exit.center,hit),G.slits.exit.beam)/dot(reflected,G.slits.exit.beam);
 if(!(time>0)) return null;
 const image=sub(add(hit,mul(reflected,time)),G.slits.exit.center);
 const detector=sub(G.detectorCenter,mul(G.slits.exit.beam,11.2));
 const td=dot(sub(detector,hit),G.slits.exit.beam)/dot(reflected,G.slits.exit.beam);
 const pmt=sub(add(hit,mul(reflected,td)),detector);
 if(dot(pmt,pmt)>G.detectorApertureRadiusMM**2) return null;
 const result={x:dot(image,G.slits.exit.across),z:image[2]};
 if(details) return {...result,cameraPoint:hit,exitPoint:add(image,G.slits.exit.center),
  detectorPoint:add(pmt,detector),direction:reflected};
 return result;
}

// Scalarized equivalent of traceRay for the integration hot loop. Keeping the
// literal vector implementation above permits independent equivalence checks.
function fastTracer(lambda,phi) {
 const c=Math.cos(phi),s=Math.sin(phi),nx=s,ny=-c,ld=lambda/G.grooveSpacingNM;
 const [gx,gy,gz]=G.grating.center, [mx,my,mz]=cam.pole, [fx,fy,fz]=cam.focus;
 const [ix,iy]=cam.incoming, [ux,uy]=cam.u, r2=(G.mirrors.diameter/2)**2;
 const [ex,ey,ez]=G.slits.exit.center, [bx,by]=G.slits.exit.beam, [ax,ay]=G.slits.exit.across;
 const detectorDistance=(G.detectorCenter[0]-ex)*bx+(G.detectorCenter[1]-ey)*by-11.2;
 return ray=>{
  const [ox,oy,oz]=ray.origin,[dx,dy,dz]=ray.direction;
  const tg=((gx-ox)*nx+(gy-oy)*ny)/(dx*nx+dy*ny);
  if(!(tg>0)) return null;
  const px=ox+tg*dx,py=oy+tg*dy,pz=oz+tg*dz;
  if(Math.abs((px-gx)*c+(py-gy)*s)>G.grating.width/2 || Math.abs(pz-gz)>G.grating.height/2) return null;
  const u=dx*c+dy*s-ld,n2=1-u*u-dz*dz;
  if(n2<=0) return null;
  const n=Math.sqrt(n2),vx=u*c+n*nx,vy=u*s+n*ny,vz=dz;
  const qx=px-fx,qy=py-fy,qz=pz-fz,C=cam.L-ix*(px-mx)-iy*(py-my),k=ix*vx+iy*vy;
  const A=1-k*k,B=2*(qx*vx+qy*vy+qz*vz+C*k),D=qx*qx+qy*qy+qz*qz-C*C;
  const discriminant=B*B-4*A*D;if(discriminant<0) return null;
  const root=Math.sqrt(discriminant);
  for(let branch=0;branch<(Math.abs(A)<1e-12?1:2);branch++) {
   const t=Math.abs(A)<1e-12?-D/B:(-B+(branch?root:-root))/(2*A);
   if(!(t>1e-6)||C-k*t<0) continue;
   const hx=px+t*vx,hy=py+t*vy,hz=pz+t*vz;
   const radial=(hx-mx)*ux+(hy-my)*uy;
   if(radial*radial+(hz-mz)**2>r2) continue;
   const inv=1/Math.hypot(fx-hx,fy-hy,fz-hz);
   const nnx=(fx-hx)*inv-ix,nny=(fy-hy)*inv-iy,nnz=(fz-hz)*inv;
   const factor=2*(vx*nnx+vy*nny+vz*nnz)/(nnx*nnx+nny*nny+nnz*nnz);
   const rx=vx-factor*nnx,ry=vy-factor*nny,rz=vz-factor*nnz;
   const speed=rx*bx+ry*by,te=((ex-hx)*bx+(ey-hy)*by)/speed;
   if(!(te>0)) return null;
   const x=(hx+te*rx-ex)*ax+(hy+te*ry-ey)*ay,z=hz+te*rz-ez;
   const extra=detectorDistance/speed,detX=x+extra*(rx*ax+ry*ay),detZ=z+extra*rz;
   if(detX*detX+detZ*detZ>G.detectorApertureRadiusMM**2) return null;
   return {x,z};
  }
  return null;
 };
}
export function traceRayFast(ray,lambda,phi) {return fastTracer(lambda,phi)(ray);}

export function raySignalMV(phi,width,lines,sigma,height=0,resolution=64,cull=true) {
 const rays=incidentBundle(width,height,resolution);
 if(!rays.length) return 0;
 let total=0;
 for(const line of lines) {
  // A conservative far-field cull: 5 mm is over 100 blur widths and far beyond
  // the slit plus the finite-field aberrations. The no-cull convergence test
  // validates this bound; it is not a sampled/canned spectral response.
  const gamma=Math.atan(height/G.focalMM);
  const sb=line.lambdaNM/(G.grooveSpacingNM*Math.cos(gamma))-Math.sin(phi+K);
  if(Math.abs(sb)>1) continue;
  const coarse=G.focalMM*Math.tan(Math.asin(sb)-(phi-K));
  if(cull && Math.abs(coarse)>5) continue;
  let transmitted=0;
  const trace=fastTracer(line.lambdaNM,phi);
  for(const ray of rays) {
   const image=trace(ray); if(!image) continue;
   transmitted+=ray.weight*interval(image.x,width/2,sigma)*interval(image.z,G.slits.jaw.height/2,sigma);
  }
  total+=line.strength*transmitted;
 }
 return G.gainMV*(width/G.slitMax)*total;
}

export function opticalBundleForTest(width,height,resolution=40) {
 return incidentBundle(width,height,resolution).map(ray=>({origin:[...ray.origin],direction:[...ray.direction],weight:ray.weight}));
}
