// Lengths are mm. The lower lens surface is a rigidly rotated sphere; its
// vertical support translation enforces nonnegative separation from the plate.
export const PLATE_Z=38,LENS_RADIUS=12,LENS_THICKNESS=4,FOV=10,SCAN_PITCH=.5;
export function sphere(s){
 const R=s.radius*1000,a=s.tiltX*Math.PI/180,b=s.tiltY*Math.PI/180;
 return {R,x:R*Math.sin(b),y:-R*Math.sin(a)*Math.cos(b),z:PLATE_Z+R+s.dustGap+s.gap,rotation:[a,b,0],lift:PLATE_Z+s.dustGap+s.gap+R*(1-Math.cos(a)*Math.cos(b))};
}
export function filmThickness(s,x,y){const c=sphere(s),r2=(x-c.x)**2+(y-c.y)**2;return s.dustGap+s.gap+r2/(c.R+Math.sqrt(c.R*c.R-r2));}
function intensity(s,c,x,y){
 if(!s.power||x*x+y*y>LENS_RADIUS**2)return 0;
 const r2=(x-c.x)**2+(y-c.y)**2;
 const t=s.dustGap+s.gap+r2/(c.R+Math.sqrt(c.R*c.R-r2));
 const n=s.fluid&&x<s.fluid.front?s.fluid.index:1;
 const phase=4*Math.PI*n*t/(s.wavelengthNm*1e-6),r=(s.glassIndex-n)/(s.glassIndex+n),q=r*r;
 return 2*q*(1-Math.cos(phase))/(1+q*q-2*q*Math.cos(phase));
}
export function reflectedIntensity(s,x,y){return intensity(s,sphere(s),x,y);}
export function positionReading(s){const resolution=s.instrument.readout==='mechanical'?.01:.001;return Math.round((s.x+20+s.zeroOffset-s.digitalZero)/resolution)*resolution;}
function gaussian(data,n,sigma){
 if(sigma<.25)return data;const radius=Math.min(Math.ceil(sigma*3),n/3|0),weights=[];let total=0;
 for(let i=-radius;i<=radius;i++){const w=Math.exp(-.5*(i/sigma)**2);weights.push(w);total+=w;}for(let i=0;i<weights.length;i++)weights[i]/=total;
 const tmp=new Float32Array(n*n),out=new Float32Array(n*n);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){let v=0;for(let k=-radius;k<=radius;k++)v+=data[y*n+Math.max(0,Math.min(n-1,x+k))]*weights[k+radius];tmp[y*n+x]=v;}
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){let v=0;for(let k=-radius;k<=radius;k++)v+=tmp[Math.max(0,Math.min(n-1,y+k))*n+x]*weights[k+radius];out[y*n+x]=v;}return out;
}
export function scopeImage(s,n=640){
 const data=new Float32Array(n*n),dx=FOV/n,c=sphere(s),gain=6.3*2**(s.fluid?.exposure??0);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const px=s.x+(x+.5-n/2)*dx,py=s.y-(y+.5-n/2)*dx;data[y*n+x] =intensity(s,c,px,py)+(s.power?.0025*(1+.4*Math.cos(px*.7)+.2*Math.sin(py*.9)):0);}
 // An incoherent Gaussian approximation to the objective PSF. The defocus
 // footprint comes from the actual objective travel and its numerical aperture.
 const sigma=Math.hypot(.003,.035*s.focus)/dx,blurred=gaussian(data,n,sigma),pixels=new Uint8ClampedArray(n*n);
 for(let i=0;i<pixels.length;i++)pixels[i]=Math.round(255*Math.min(1,.012+gain*blurred[i]));
 return {width:n,height:n,pixels,fov:FOV};
}
export function minimumPositions(image){
 const n=image.width,cy=Math.floor(n/2),line=new Float64Array(n);
 // The row is immediately below the horizontal reticle; the same chord is used
 // on both sides. Diameter-squared differences cancel a constant chord offset.
 for(let x=0;x<n;x++)for(let j=3;j<=5;j++)line[x]+=image.pixels[(cy+j)*n+x]/3;
 const minima=[];
 for(let x=3;x<n-3;x++)if(line[x]<=line[x-1]&&line[x]<line[x+1]&&line[x]<100){
  let sum=0,slope=0,curve=0;for(let j=-2;j<=2;j++){sum+=line[x+j];slope+=j*line[x+j];curve+=(j*j-2)*line[x+j];}
  const shift=curve>0?Math.max(-1,Math.min(1,-.7*slope/curve)):0;
  const at=x+shift;if(!minima.length||at-minima.at(-1)>3)minima.push(at);
 }
 return {line,minima};
}
export function diameterPlan(image,{centerWindow=.20,symmetrySpan=.28}={}){
 const {line,minima}=minimumPositions(image),n=image.width;let center=n/2,best=Infinity;
 // Find bilateral symmetry in the observed intensity, not the hidden sphere.
 for(let c=n*(.5-centerWindow);c<=n*(.5+centerWindow);c+=.25){let err=0,count=0;for(let d=8;d<n*symmetrySpan;d+=2){const l=c-d,r=c+d,li=Math.floor(l),ri=Math.floor(r);if(li<0||ri+1>=n)continue;const a=line[li]*(1-l+li)+line[li+1]*(l-li),b=line[ri]*(1-r+ri)+line[ri+1]*(r-ri);err+=(a-b)**2;count++;}if(err/count<best){best=err/count;center=c;}}
 const left=minima.filter(p=>p<center-8).reverse(),right=minima.filter(p=>p>center+8),pairs=Math.min(left.length,right.length);
 if(pairs<9)throw Error('Too few visible dark rings; focus or illumination must be corrected');
 // Absolute order is deliberately unnecessary because dust can shift the center.
 const inner=2,outer=Math.min(10,pairs-2),indices=[left[outer],left[inner],right[inner],right[outer]];
 return {offsets:indices.map(p=>(p+.5-n/2)*image.fov/n),orderDifference:outer-inner,center,error:best};
}
