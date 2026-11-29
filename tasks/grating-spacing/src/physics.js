import {throughLens,clamp} from '../optics/physics.js';
import {add,mul,sub,dot,unit,cross,telescope,collimator,table,GLASS,FOCAL_DISTANCE,FIELD_MM} from './geometry.js';
export function intersectPlane(origin,direction,center,normal){const den=dot(direction,normal);if(Math.abs(den)<1e-10)return null;const t=dot(sub(center,origin),normal)/den;return t>1e-7?add(origin,mul(direction,t)):null;}
export function diffract(direction,normal,period,groove,wavelengthMm,spacingMm,order){const a=dot(direction,period)+order*wavelengthMm/spacingMm,b=dot(direction,groove),q=1-a*a-b*b;if(q<0)return null;return add(add(mul(period,a),mul(groove,b)),mul(normal,Math.sign(dot(direction,normal))*Math.sqrt(q)));}
export function reflect(direction,normal){return sub(direction,mul(normal,2*dot(direction,normal)));}
const sinc=x=>Math.abs(x)<1e-10?1:Math.sin(x)/x;
export function efficiency(order,duty=.45){return duty*duty*sinc(Math.PI*order*duty)**2;}
function plateHit(ray,g,face=0){const center=add(g.center,mul(g.normal,face)),p=intersectPlane(ray.origin,ray.direction,center,g.normal);if(!p)return null;const q=sub(p,g.center);return Math.abs(dot(q,g.side))<=14&&Math.abs(dot(q,g.up))<=15?p:null;}
function detectorHit(ray,t){const traced=throughLens(ray.origin,ray.direction,t.lens,GLASS);if(!traced)return null;const p=intersectPlane(traced.origin,traced.direction,t.reticle,t.axis);if(!p)return null;const d=sub(p,t.reticle);return [dot(d,t.side),dot(d,t.up)];}
function pupil(count){return Array.from({length:count},(_,i)=>{const r=Math.sqrt((i+.5)/count)*GLASS.aperture*.96,a=i*2.399963229728653;return [r*Math.cos(a),r*Math.sin(a)];});}
function deposit(image,n,p,q,weight){
 if(!p||!q)return;const scale=n/FIELD_MM,a=[n/2+p[0]*scale-.5,n/2-p[1]*scale-.5],b=[n/2+q[0]*scale-.5,n/2-q[1]*scale-.5];
 if(Math.max(a[0],b[0])<-3||Math.min(a[0],b[0])>n+3||Math.max(a[1],b[1])<-3||Math.min(a[1],b[1])>n+3)return;
 const steps=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1]))),w=weight/steps;
 for(let k=0;k<=steps;k++){const u=k/steps,x=a[0]+(b[0]-a[0])*u,y=a[1]+(b[1]-a[1])*u,ix=Math.floor(x),iy=Math.floor(y);for(const dy of [0,1])for(const dx of [0,1])if(ix+dx>=0&&ix+dx<n&&iy+dy>=0&&iy+dy<n)image[(iy+dy)*n+ix+dx]+=w*(dx?x-ix:1-x+ix)*(dy?y-iy:1-y+iy);}
}
function blur(image,n,sigma=.8){const radius=Math.ceil(sigma*3),kernel=[];let sum=0;for(let i=-radius;i<=radius;i++){const v=Math.exp(-i*i/(2*sigma*sigma));kernel.push(v);sum+=v;}for(let i=0;i<kernel.length;i++)kernel[i]/=sum;const tmp=new Float32Array(n*n),out=new Float32Array(n*n);for(let y=0;y<n;y++)for(let x=0;x<n;x++){let v=0;for(let k=-radius;k<=radius;k++)if(x+k>=0&&x+k<n)v+=image[y*n+x+k]*kernel[k+radius];tmp[y*n+x]=v;}for(let y=0;y<n;y++)for(let x=0;x<n;x++){let v=0;for(let k=-radius;k<=radius;k++)if(y+k>=0&&y+k<n)v+=tmp[(y+k)*n+x]*kernel[k+radius];out[y*n+x]=v;}return out;}
export function scopeImage(s,{size=512,pupils=37,heights=17,widths=3}={}){
 const n=size,image=new Float32Array(n*n),g=table(s),t=telescope(s),c=collimator(s),samples=pupil(pupils),scale=n/FIELD_MM;
 if(s.power&&s.slitWidth>0){
  for(let wx=0;wx<widths;wx++)for(const [py,pz]of samples){
   const aim=add(c.objective,add(mul(c.axis,-GLASS.thickness/2),add(mul(c.side,py),mul(c.up,pz)))),columns=Array.from({length:7},()=>[]);
   for(let j=0;j<heights;j++){
    const origin=add(c.slit,add(mul(c.side,s.slitWidth*((wx+.5)/widths-.5)),mul(c.up,s.slitHeight*(j/(heights-1)-.5)))),ray=throughLens(origin,unit(sub(aim,origin)),c.lens,GLASS),point=ray&&plateHit(ray,g);
    for(let m=-3;m<=3;m++){
     if(!point){columns[m+3].push(null);continue;}const direction=diffract(ray.direction,g.normal,g.side,g.up,s.wavelength*1e-6,1/s.instrument.lines,m);
     if(!direction||dot(direction,t.axis)<.98){columns[m+3].push(null);continue;}
     columns[m+3].push(detectorHit({origin:add(point,mul(direction,1e-5)),direction},t));
    }
   }
   for(let m=-3;m<=3;m++)for(let j=1;j<heights;j++)deposit(image,n,columns[m+3][j-1],columns[m+3][j],efficiency(m)*s.slitHeight/(heights-1)*scale/(widths*pupils));
  }
 }
 if(s.autolamp){
  const backward={...t.lens,angles:[0,s.telePitch,s.theta+180]};
  for(const [py,pz]of samples)for(const axis of [t.side,t.up]){const hits=[];
   for(let j=0;j<17;j++){
    const origin=add(t.reticle,mul(axis,1.6*(j/16-.5))),aim=add(t.objective,add(mul(t.axis,GLASS.thickness/2),add(mul(t.side,py),mul(t.up,pz)))),out=throughLens(origin,unit(sub(aim,origin)),backward,GLASS),point=out&&plateHit(out,g,-Math.sign(dot(out.direction,g.normal))*.75);
    if(!point){hits.push(null);continue;}const direction=reflect(out.direction,g.normal);hits.push(dot(direction,t.axis)>.98?detectorHit({origin:add(point,mul(direction,1e-5)),direction},t):null);
   }
   const fresnel=((GLASS.index-1)/(GLASS.index+1))**2;
   for(let j=1;j<hits.length;j++)deposit(image,n,hits[j-1],hits[j],20*.25*fresnel*1.6/16*scale/pupils);
  }
 }
 const smoothed=blur(image,n,.8),pixels=new Uint8ClampedArray(n*n);for(let i=0;i<pixels.length;i++)pixels[i]=Math.round(clamp(3+255*20*smoothed[i],0,255));return {width:n,height:n,pixels,fieldMm:FIELD_MM};
}
export function imageCentroid(image){let weight=0,x=0,y=0,x2=0;const n=image.width;for(let j=0;j<n;j++)for(let i=0;i<n;i++){if(Math.abs(i-n/2)<2||Math.abs(j-n/2)<2)continue;const q=Math.max(0,image.pixels[j*n+i]-8);weight+=q;x+=q*(i+.5);y+=q*(j+.5);x2+=q*(i+.5)**2;}if(weight<1000)return null;return {x:x/weight,y:y/weight,width:Math.sqrt(Math.max(0,x2/weight-(x/weight)**2)),flux:weight,offsetX:(x/weight-n/2)*image.fieldMm/n,offsetY:(n/2-y/weight)*image.fieldMm/n};}
export function imageSharpness(image){const p=image.pixels,n=image.width;let gradient=0,power=0;for(let y=Math.floor(n*.37);y<n*.63;y++)for(let x=Math.floor(n*.37);x<n*.63;x++){if(Math.abs(x-n/2)<3||Math.abs(y-n/2)<3)continue;const q=Math.max(0,p[y*n+x]-8);power+=q*q;gradient+=(p[y*n+x+1]-p[y*n+x-1])**2+(p[(y+1)*n+x]-p[(y-1)*n+x])**2;}return power?gradient/power:0;}
