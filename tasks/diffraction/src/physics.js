// Scalar paraxial Fresnel propagation. mm, micrometres only in labels, micro-W.
// No target answer or precomputed fringe location is used in these functions.
const TAU=2*Math.PI;
function fft(re,im,inverse=false){
 const n=re.length;for(let i=1,j=0;i<n;i++){let b=n>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]];}}
 for(let len=2;len<=n;len<<=1){const angle=(inverse?1:-1)*TAU/len,wr=Math.cos(angle),wi=Math.sin(angle);for(let i=0;i<n;i+=len){let ur=1,ui=0;for(let j=0;j<len/2;j++){const a=i+j,b=a+len/2,vr=re[b]*ur-im[b]*ui,vi=re[b]*ui+im[b]*ur;re[b]=re[a]-vr;im[b]=im[a]-vi;re[a]+=vr;im[a]+=vi;const t=ur*wr-ui*wi;ui=ur*wi+ui*wr;ur=t;}}}
 if(inverse)for(let i=0;i<n;i++){re[i]/=n;im[i]/=n;}
}
export function kernel(width,centre,waist,lambdaL,maxCoordinate=60){
 if(width<=0)return {width:0,re:new Float64Array(1),im:new Float64Array(1),dx:0,x0:0,lambdaL};
 let segments=Math.max(128,Math.ceil(10*width*(width/2+maxCoordinate)/lambdaL));segments+=segments%2;segments=Math.min(32768,segments);
 const dx=width/segments,x0=-width/2,re=new Float64Array(segments+1),im=new Float64Array(segments+1);
 for(let j=0;j<=segments;j++){const x=x0+j*dx,weight=dx/3*(j===0||j===segments?1:j%2?4:2),amp=Math.exp(-(((x-centre)/waist)**2))*weight,phase=Math.PI*x*x/lambdaL;re[j]=amp*Math.cos(phase);im[j]=amp*Math.sin(phase);}
 return {width,re,im,dx,x0,lambdaL};
}
export function intensity1D(k,position){
 if(!k.width)return 0;const phase=-TAU*position*k.dx/k.lambdaL,wr=Math.cos(phase),wi=Math.sin(phase);let ur=1,ui=0,re=0,im=0;
 for(let j=0;j<k.re.length;j++){re+=k.re[j]*ur-k.im[j]*ui;im+=k.re[j]*ui+k.im[j]*ur;const t=ur*wr-ui*wi;ui=ur*wi+ui*wr;ur=t;}return re*re+im*im;
}
// Chirp-z convolution evaluates the SAME quadrature on an arbitrary uniform
// output grid. It accelerates rendering without replacing the diffraction law.
export function intensityGrid(k,start,step,count){
 if(!k.width)return new Float64Array(count);const n=k.re.length;let size=1;while(size<2*n+count-2)size<<=1;
 const ar=new Float64Array(size),ai=new Float64Array(size),br=new Float64Array(size),bi=new Float64Array(size),alpha=step*k.dx/k.lambdaL,w0=TAU*start*k.dx/k.lambdaL;
 for(let j=0;j<n;j++){const phase=-w0*j-Math.PI*alpha*j*j,c=Math.cos(phase),s=Math.sin(phase);ar[j]=k.re[j]*c-k.im[j]*s;ai[j]=k.re[j]*s+k.im[j]*c;}
 for(let j=-(n-1);j<count;j++){const phase=Math.PI*alpha*j*j;br[j+n-1]=Math.cos(phase);bi[j+n-1]=Math.sin(phase);}
 fft(ar,ai);fft(br,bi);for(let j=0;j<size;j++){const a=ar[j],b=ai[j];ar[j]=a*br[j]-b*bi[j];ai[j]=a*bi[j]+b*br[j];}fft(ar,ai,true);
 return Float64Array.from({length:count},(_,j)=>ar[j+n-1]**2+ai[j+n-1]**2);
}
export function propagation(s,x=s.devices.detector.x){
 const {source,slit}=s.devices,L=x-slit.x,lambda=s.wavelengthNm*1e-6,t=slit.angle*Math.PI/180,c=Math.cos(t),sn=Math.sin(t),dy=source.y-slit.y,dz=source.z-slit.z;
 if(L<=0||source.x>=slit.x||!s.power)return null;
 const ll=lambda*L;
 return {L,lambda,c,sn,slit,u:kernel(s.width,dy*c+dz*sn,s.waist,ll,80),v:kernel(s.slitHeight,-dy*sn+dz*c,s.waist,ll,80),factor:2*s.sourcePower/(Math.PI*s.waist**2)/(ll*ll)};
}
export function irradiance(field,y,z){if(!field)return 0;const dy=y-field.slit.y,dz=z-field.slit.z;return field.factor*intensity1D(field.u,dy*field.c+dz*field.sn)*intensity1D(field.v,-dy*field.sn+dz*field.c);}
// Simpson area integration of the physical rectangular photodiode entrance.
export function detectorPower(s){
 const d=s.devices.detector,f=propagation(s);const stray=s.background+.000055*(d.y+s.scan)**2;
 if(!f)return stray;
 const w=s.detectorWidth,h=s.detectorHeight;let sum=0;const n=4,m=8;
 for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){const wi=i===0||i===n?1:i%2?4:2,wj=j===0||j===m?1:j%2?4:2;sum+=wi*wj*irradiance(f,d.y+s.scan-w/2+w*i/n,d.z-h/2+h*j/m);}
 return stray+sum*w*h/(9*n*m);
}
export function readMeter(s){const range=[.02,.2,2,20][s.range];return {value:s.meter,range,overload:s.meter>range,display:s.instrument.detector==='digital'?Math.round(s.meter*10000)/10000:s.meter};}
