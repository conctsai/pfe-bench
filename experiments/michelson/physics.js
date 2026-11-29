import {groupDelayTerms,sourceCoherence} from '../michelson-linewidth/coherence.js';

// Scalar paraxial propagation of a Gaussian mode through the two unfolded arms.
// Lengths are millimetres, powers microwatts; angles are radians. A mirror tilt
// supplies a 2 theta phase ramp at its actual axial location, propagated to the
// screen with the Fresnel shift theorem. No fringe index is stored in the world.
export const FINE_PITCH=.01,COARSE_PITCH=.5;
export const DOUBLET_CENTER_NM=590;
export const DOUBLET_RANGE_NM=[.2,1.2];
const TAU=2*Math.PI;
export function gaussian(s,arm,u,v,complementary=false){
 if(!s.power||!s.arms[arm].open)return {re:0,im:0,intensity:0};
 const m=s.arms[arm],L=arm==='moving'?140+s.coarse+s.q:130,z=200+2*L+s.screenDistance,D=L+s.screenDistance;
 const lambda=s.wavelengthNm*1e-6,k=TAU/lambda,zR=Math.PI*s.waist*s.waist/lambda,w2=s.waist*s.waist*(1+(z/zR)**2),invR=z/(z*z+zR*zR),du=u-2*m.tiltU*D,dv=v-2*m.tiltV*D;
 // Each arm receives half the source power and transmits half at recombination.
 const A=Math.sqrt(s.sourcePower/(2*Math.PI*w2))*Math.exp(-(du*du+dv*dv)/w2);
 const phase=k*z+k*(du*du+dv*dv)*invR/2-Math.atan2(z,zR)+2*k*(m.tiltU*u+m.tiltV*v)-2*k*(m.tiltU*m.tiltU+m.tiltV*m.tiltV)*D+(arm==='fixed'&&complementary?Math.PI:0);
 const result={re:A*Math.cos(phase),im:A*Math.sin(phase),intensity:A*A,w2,phase,centre:[2*m.tiltU*D,2*m.tiltV*D],length:z};
 if(s.linewidthNm!==undefined){
  const {origin,curvature}=groupDelayTerms(z,zR,k,D,m.tiltU,m.tiltV);
  result.delay=origin+curvature*(du*du+dv*dv)+2*(m.tiltU*u+m.tiltV*v);
 }
 return result;
}
function portIrradiance(s,u,v,complementary=false,coherence=null){
 const a=gaussian(s,'moving',u,v,complementary),b=gaussian(s,'fixed',u,v,complementary);
 if(!coherence)return (a.re+b.re)**2+(a.im+b.im)**2;
 const direct=a.intensity+b.intensity;
 if(!a.intensity||!b.intensity)return direct;
 return direct+2*coherence(a.delay-b.delay)*(a.re*b.re+a.im*b.im);
}

// A time-averaging detector cannot resolve the optical beat between the two
// source lines. Each line interferes with itself and contributes half power.
function lines(s){
 return [-.5,.5].map(offset=>({...s,wavelengthNm:s.wavelengthNm+offset*s.separationNm,sourcePower:s.sourcePower/2}));
}
export function irradiance(s,u,v,complementary=false){
 if(s.separationNm===undefined)return portIrradiance(s,u,v,complementary,s.linewidthNm===undefined?null:sourceCoherence(s));
 return lines(s).reduce((sum,line)=>sum+portIrradiance(line,u,v,complementary),0);
}
function sampleDetector(s){
 // A 0.10 mm square sensitive area on the incident side of the observation
 // head, upstream of the front viewing reticle (ideal thin observation plane).
 const phaseAcross=.1*4*Math.PI/(s.wavelengthNm*1e-6)*Math.max(Math.abs(s.arms.moving.tiltU-s.arms.fixed.tiltU),Math.abs(s.arms.moving.tiltV-s.arms.fixed.tiltV));const N=Math.max(8,2*Math.ceil(phaseAcross*4/Math.PI));let total=0;const weight=i=>i===0||i===N?1:i%2?4:2;const coherence=s.linewidthNm===undefined?null:sourceCoherence(s);for(let i=0;i<=N;i++)for(let j=0;j<=N;j++)total+=weight(i)*weight(j)*portIrradiance(s,-.05+.1*i/N,-.05+.1*j/N,false,coherence);return total/(9*N*N);
}
export function detectorSignal(s){
 if(s.separationNm===undefined)return sampleDetector(s)+s.dark;
 return lines(s).reduce((sum,line)=>sum+sampleDetector(line),s.dark);
}
export function positionReading(s){const x=s.instrument.readout==='digital'?s.coarse+s.q-s.zero:s.coarse+s.drive;const resolution=s.instrument.readout==='digital'?.000001:.0001;return Math.round(x/resolution)*resolution;}
export function positionWindow(s){return s.instrument.readout==='digital'?positionReading(s):Math.floor((s.coarse+s.drive+1e-10)*100)/100;}
export function powerReading(s){return Math.round(s.meter*10000)/10000;}
export function estimateWavelength(samples){
 if(samples.length<12)throw Error('Too few observations');const ys=samples.map(x=>x.power),mid=(Math.max(...ys)+Math.min(...ys))/2,crossings=[];
 for(let i=1;i<samples.length;i++){const a=samples[i-1],b=samples[i];if(a.power<mid&&b.power>=mid){const f=(mid-a.power)/(b.power-a.power);crossings.push(a.position+(b.position-a.position)*f);}}
 if(crossings.length<8)throw Error('Insufficient observed fringe periods');const n=crossings.length,mean=(n-1)/2,xmean=crossings.reduce((a,b)=>a+b,0)/n;let top=0,bottom=0;for(let i=0;i<n;i++){top+=(i-mean)*(crossings[i]-xmean);bottom+=(i-mean)**2;}const period=top/bottom;
 return {wavelengthNm:2e6*period,period,crossings};
}
function monochromeGrid(s,count,width,screenBlur=0){
 const fields=[];
 const coherence=s.linewidthNm===undefined?null:sourceCoherence(s);
 for(const id of ['moving','fixed']){
  const m=s.arms[id],L=id==='moving'?140+s.coarse+s.q:130,z=200+2*L+s.screenDistance,D=L+s.screenDistance,lambda=s.wavelengthNm*1e-6,k=TAU/lambda,zR=Math.PI*s.waist*s.waist/lambda,w2=s.waist*s.waist*(1+(z/zR)**2),invR=z/(z*z+zR*zR),A=s.power&&m.open?Math.sqrt(s.sourcePower/(2*Math.PI*w2)):0;
  const constant=k*z-Math.atan2(z,zR)-2*k*(m.tiltU*m.tiltU+m.tiltV*m.tiltV)*D,U=new Float64Array(count*2),V=new Float64Array(count*2);
  const slopes=screenBlur?{u:new Float64Array(count),v:new Float64Array(count)}:null;
  const delays=coherence?{u:new Float64Array(count),v:new Float64Array(count),...groupDelayTerms(z,zR,k,D,m.tiltU,m.tiltV)}:null;
  for(let i=0;i<count;i++){
   const p=(i/(count-1)-.5)*width;
   for(const [array,theta,offset,scale,axis] of [[U,m.tiltU,constant,A,'u'],[V,m.tiltV,0,1,'v']]){
    const d=p-2*theta*D,amp=scale*Math.exp(-d*d/w2),phase=k*d*d*invR/2+2*k*theta*p+offset;
    array[2*i]=amp*Math.cos(phase);
    array[2*i+1]=amp*Math.sin(phase);
    if(slopes)slopes[axis][i]=k*(d*invR+2*theta);
    if(delays)delays[axis][i]=delays.curvature*d*d+2*theta*p;
   }
  }
  fields.push({U,V,slopes,delays});
 }
 if(screenBlur||coherence){
  // Ground glass has finite spatial resolution. Over its small Gaussian
  // point spread, the broad beam envelope is locally constant and each
  // arm's phase is locally linear. Attenuate only the interference term.
  const [a,b]=fields,result=new Float64Array(count*count);
  const transfer=axis=>screenBlur?a.slopes[axis].map((v,i)=>Math.exp(-.5*(screenBlur*(v-b.slopes[axis][i]))**2)):new Float64Array(count).fill(1);
  const u=transfer('u'),v=transfer('v');
  const du=coherence?a.delays.u.map((d,i)=>d-b.delays.u[i]+a.delays.origin-b.delays.origin):null;
  const dv=coherence?a.delays.v.map((d,i)=>d-b.delays.v[i]):null;
  for(let y=0;y<count;y++){
   const iy=count-1-y,j=2*iy;
   for(let x=0;x<count;x++){
    const i=2*x;
    const ar=a.U[i]*a.V[j]-a.U[i+1]*a.V[j+1],ai=a.U[i]*a.V[j+1]+a.U[i+1]*a.V[j];
    const br=b.U[i]*b.V[j]-b.U[i+1]*b.V[j+1],bi=b.U[i]*b.V[j+1]+b.U[i+1]*b.V[j];
    const contrast=coherence?coherence(du[x]+dv[iy]):1;
    result[y*count+x]=ar*ar+ai*ai+br*br+bi*bi+2*u[x]*v[iy]*contrast*(ar*br+ai*bi);
   }
  }
  return result;
 }
 const result=new Float64Array(count*count);for(let y=0;y<count;y++)for(let x=0;x<count;x++){let re=0,im=0;for(const f of fields){const ux=f.U[2*x],uy=f.U[2*x+1],vx=f.V[2*(count-1-y)],vy=f.V[2*(count-1-y)+1];re+=ux*vx-uy*vy;im+=ux*vy+uy*vx;}result[y*count+x]=re*re+im*im;}return result;
}

export function fieldGrid(s,count,width,screenBlur=0){
 if(s.separationNm===undefined)return monochromeGrid(s,count,width,screenBlur);
 const [first,second]=lines(s).map(line=>monochromeGrid(line,count,width,screenBlur));
 for(let i=0;i<first.length;i++)first[i]+=second[i];
 return first;
}

export function screenImage(s){
 const spectrum=s.separationNm!==undefined||s.linewidthNm!==undefined,count=spectrum?1024:600,width=82;
 const field=fieldGrid(s,count,width,spectrum?.05:0),gray=new Uint8ClampedArray(field.length);
 for(let i=0;i<field.length;i++){
  const intensity=field[i];
  gray[i]=spectrum?24+210*intensity/(intensity+2):36+215*(1-Math.exp(-intensity*.8));
 }
 return {gray,count,width};
}
