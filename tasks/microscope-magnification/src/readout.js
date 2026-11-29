import {G} from './geometry.js';
export const FIELD=Object.freeze({left:70,top:57,width:1260,height:355,axisY:210,
 background:[10,21,27],ink:[85,230,105],fiducialInk:[245,75,45]});
export const pixelsPerDegree=FIELD.width/(2*G.fieldHalfDeg);

function normalCDF(z) {
 const a=Math.abs(z),t=1/(1+.2316419*a);
 const q=Math.exp(-a*a/2)/Math.sqrt(2*Math.PI)*t*(.319381530+
  t*(-.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));
 return z>=0?1-q:q;
}
// Sub-pixel kernel interpolation, not quantization of measurements. These
// tables approximate the same Gaussian to much better than an 8-bit code.
const STEP=.002,NC=6001,NG=2501;
const CT=Float64Array.from({length:NC},(_,i)=>normalCDF(-6+i*STEP));
const GT=Float64Array.from({length:NG},(_,i)=>Math.exp(-.5*(i*STEP)**2));
function cdf(z) {
 if(z<=-6)return 0;if(z>=6)return 1;
 const u=(z+6)/STEP,i=Math.floor(u),f=u-i;
 return CT[i]*(1-f)+CT[i+1]*f;
}
function gaussian(z) {
 const u=Math.abs(z)/STEP;if(u>=NG-1)return 0;
 const i=Math.floor(u),f=u-i;return GT[i]*(1-f)+GT[i+1]*f;
}
function addLine(light,mark) {
 if(!(mark.intensity>0))return;
 const W=FIELD.width,H=FIELD.height,p=pixelsPerDegree;
 const x=W/2+mark.angleDeg*p,y=FIELD.axisY-FIELD.top-(mark.angleYDeg||0)*p;
 const sx=mark.sigmaDeg*p,sy=mark.psfSigmaDeg*p,L=mark.lengthDeg*p;
 const a=(mark.lineTiltDeg||0)*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
 const shear=mark.psfShear||0;
 const hx=5*sx*Math.abs(c+shear*s)+(L/2+5*sy)*Math.abs(s);
 const hy=5*sx*Math.abs(-s+shear*c)+(L/2+5*sy)*Math.abs(c);
 const x0=Math.max(0,Math.floor(x-hx)),x1=Math.min(W-1,Math.ceil(x+hx));
 const y0=Math.max(0,Math.floor(y-hy)),y1=Math.min(H-1,Math.ceil(y+hy));
 if(x0>x1||y0>y1)return;
 if(Math.abs(s)<1e-10 && Math.abs(shear)<1e-12) {
  const rows=new Float32Array(H);
  for(let v=y0;v<=y1;v++) {
   const l=v+.5-y;rows[v]=cdf((l+L/2)/sy)-cdf((l-L/2)/sy);
  }
  for(let u=x0;u<=x1;u++) {
   const q=mark.intensity*gaussian((u+.5-x)/sx);if(q<.00001)continue;
   for(let v=y0;v<=y1;v++)light[v*W+u]+=q*rows[v];
  }
 } else {
  for(let v=y0;v<=y1;v++)for(let u=x0;u<=x1;u++) {
   const dx=u+.5-x,dy=v+.5-y,n=dx*c-dy*s,l=dx*s+dy*c-shear*n;
   const q=mark.intensity*gaussian(n/sx);if(q<.00001)continue;
   light[v*W+u]+=q*(cdf((l+L/2)/sy)-cdf((l-L/2)/sy));
  }
 }
}

// For this ruled specimen all centres share a longitudinal coordinate. Sum
// the Gaussian profiles in the normal direction for each physical line length
// before rotation. This is the same 2-D convolution, not a precomputed image.
// 1/16-pixel interpolation is below one native 8-bit code at the narrowest PSF.
function addGrating(light,all) {
 const marks=all.filter(m=>m.intensity>0);if(!marks.length)return;
 const W=FIELD.width,H=FIELD.height,p=pixelsPerDegree,first=marks[0];
 const a=(first.lineTiltDeg||0)*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
 const centres=marks.map(m=>{
  const x=W/2+m.angleDeg*p,y=FIELD.axisY-FIELD.top-(m.angleYDeg||0)*p;
  return {m,n:x*c-y*s,l:x*s+y*c};
 });
 const l0=centres[0].l;
 if(centres.some(({m,l})=>Math.abs(l-l0)>1e-7||m.lineTiltDeg!==first.lineTiltDeg||m.sigmaDeg!==first.sigmaDeg||m.psfShear)) {
  for(const m of marks)addLine(light,m);return;
 }
 const corners=[[0,0],[W,0],[0,H],[W,H]];
 const nn=corners.map(([x,y])=>x*c-y*s),ll=corners.map(([x,y])=>x*s+y*c);
 const scale=16,n0=Math.floor(Math.min(...nn))-2,lmin=Math.floor(Math.min(...ll))-2;
 const N=Math.ceil((Math.max(...nn)-n0+2)*scale)+2;
 const K=Math.ceil((Math.max(...ll)-lmin+2)*scale)+2;
 const groups=new Map(),sx=first.sigmaDeg*p,sy=first.psfSigmaDeg*p;
 for(const {m,n} of centres) {
  let g=groups.get(m.lengthDeg);
  if(!g) {
   const L=m.lengthDeg*p;
   g={normal:new Float32Array(N),long:new Float32Array(K)};
   for(let j=0;j<K;j++) {
    const l=lmin+j/scale-l0;
    g.long[j]=cdf((l+L/2)/sy)-cdf((l-L/2)/sy);
   }
   groups.set(m.lengthDeg,g);
  }
  const lo=Math.max(0,Math.floor((n-5*sx-n0)*scale));
  const hi=Math.min(N-1,Math.ceil((n+5*sx-n0)*scale));
  for(let i=lo;i<=hi;i++)g.normal[i]+=m.intensity*gaussian((n0+i/scale-n)/sx);
 }
 const gs=[...groups.values()];
 for(let y=0;y<H;y++)for(let x=0;x<W;x++) {
  const ni=((x+.5)*c-(y+.5)*s-n0)*scale;
  const li=((x+.5)*s+(y+.5)*c-lmin)*scale;
  const i=Math.floor(ni),j=Math.floor(li),u=ni-i,v=li-j;
  let q=0;
  for(const g of gs)q+=(g.normal[i]*(1-u)+g.normal[i+1]*u)*(g.long[j]*(1-v)+g.long[j+1]*v);
  light[y*W+x]+=q;
 }
}

function addSpot(light,spot) {
 if(!(spot.intensity>0))return;
 const W=FIELD.width,H=FIELD.height,p=pixelsPerDegree;
 const x=W/2+spot.angleDeg*p,y=FIELD.axisY-FIELD.top-spot.angleYDeg*p;
 const s=spot.sigmaDeg*p;
 for(let v=Math.max(0,Math.floor(y-5*s));v<=Math.min(H-1,Math.ceil(y+5*s));v++)
  for(let u=Math.max(0,Math.floor(x-5*s));u<=Math.min(W-1,Math.ceil(x+5*s));u++)
   light[v*W+u]+=spot.intensity*gaussian((u+.5-x)/s)*gaussian((v+.5-y)/s);
}

const redCache=new WeakMap();
function referenceField(fiducial) {
 const W=FIELD.width,H=FIELD.height;
 if(!fiducial)return new Float32Array(W*H);
 if(redCache.has(fiducial))return redCache.get(fiducial);
 const red=new Float32Array(W*H);
 if(fiducial.kind==='window') {
  const mmPerPixel=fiducial.detectorMM*Math.PI/(180*pixelsPerDegree);
  const stop=fiducial.stopRadiusMM/mmPerPixel;
  const cx=W/2,cy=FIELD.axisY-FIELD.top;
  for(const spot of fiducial.spots) {
   const r=Math.hypot(spot.angleDeg,spot.angleYDeg)*pixelsPerDegree;
   if(r+5*spot.sigmaDeg*pixelsPerDegree<stop)continue;
   addSpot(red,spot);
  }
  // The absorbing detector region acts on finite irradiance and pixel area,
  // after optical spreading. It is not a chief-ray visibility switch.
  for(let y=0;y<H;y++)for(let x=0;x<W;x++) {
   const i=y*W+x;if(red[i]===0)continue;
   const dx=x+.5-cx,dy=y+.5-cy,r=Math.hypot(dx,dy);
   if(r<stop-1){red[i]=0;continue;}
   if(r>stop+1)continue;
   let open=0;
   for(const u of [-.25,.25])for(const v of [-.25,.25])if((dx+u)**2+(dy+v)**2>=stop*stop)open++;
   red[i]*=open/4;
  }
 } else if(fiducial.kind==='spot')addSpot(red,fiducial);
 else addLine(red,fiducial);
 redCache.set(fiducial,red);return red;
}

// Both colour channels are real forward-modelled angular images in registered
// rectilinear channels. Only an identical physical reference state is cached.
export function rasterizeField(marks,fiducial=null) {
 const W=FIELD.width,H=FIELD.height,green=new Float32Array(W*H),red=referenceField(fiducial);
 addGrating(green,marks);
 const pixels=new Uint8ClampedArray(W*H*4),bg=FIELD.background;
 for(let i=0;i<green.length;i++) {
  const g=Math.min(1,green[i]),r=Math.min(1,red[i]);
  for(let k=0;k<3;k++)pixels[4*i+k]=Math.round(bg[k]+(FIELD.ink[k]-bg[k])*g+(FIELD.fiducialInk[k]-bg[k])*r);
  pixels[4*i+3]=255;
 }
 return {width:W,height:H,pixels};
}

export function greenAt(raster,x,y) {
 const i=4*(y*raster.width+x),p=raster.pixels;
 return Math.max(0,p[i+1]-p[i]-(FIELD.background[1]-FIELD.background[0]));
}
export function visibleProfile(raster) {
 if(!raster)throw Error('Observation relay has not been rendered');
 const row=FIELD.axisY-FIELD.top,values=[];
 for(let u=2;u<FIELD.width-2;u+=2) {
  let sum=0;
  for(let v=row-1;v<=row+1;v++)for(let dx=0;dx<2;dx++)sum+=greenAt(raster,u+dx,v);
  values.push(Math.round(sum/6));
 }
 return {values,firstPixel:2,binWidth:2,width:FIELD.width};
}

// Same fixed-point native number that is drawn on the displacement display.
export function encoderDisplay(value) {return value.toFixed(3);}
