// Electron transport: lengths mm, kinetic energies eV, velocities sqrt(eV).
// Time is scaled by sqrt(2e/me); field work is Ua*dx/L eV.
export const KB=8.617333262145e-5,ME_AMU=5.48579909065e-4;
export function random(seed){let t=seed>>>0;return ()=>{t=(t+0x6D2B79F5)>>>0;let x=t;x=Math.imul(x^(x>>>15),x|1);x^=x+Math.imul(x^(x>>>7),x|61);return ((x^(x>>>14))>>>0)/4294967296;};}
export function scatterDirection(ux,uy,uz,cos,phi){const speed=Math.hypot(ux,uy,uz),nx=ux/speed,ny=uy/speed,nz=uz/speed;let bx,by,bz;if(Math.abs(nx)<.9){const n=Math.hypot(ny,nz);bx=0;by=-nz/n;bz=ny/n;}else{const n=Math.hypot(nx,ny);bx=-ny/n;by=nx/n;bz=0;}const cx=ny*bz-nz*by,cy=nz*bx-nx*bz,cz=nx*by-ny*bx,sin=Math.sqrt(Math.max(0,1-cos*cos));return [speed*(nx*cos+sin*(bx*Math.cos(phi)+cx*Math.sin(phi))),speed*(ny*cos+sin*(by*Math.cos(phi)+cy*Math.sin(phi))),speed*(nz*cos+sin*(bz*Math.cos(phi)+cz*Math.sin(phi)))];}
export function hgCos(g,r){if(!g)return 2*r-1;const t=(1-g*g)/(1-g+2*g*r);return Math.max(-1,Math.min(1,(1+g*g-t*t)/(2*g)));}
export function timeToPlane(x,ux,A,target){const c=x-target;if(Math.abs(c)<1e-12&&((target===0&&ux<0)||(target>0&&ux>0)))return 0;if(Math.abs(A)<1e-15){const t=-c/ux;return t>1e-14?t:Infinity;}if(A>0&&ux>=0){if(c>=0)return Infinity;return -2*c/(ux+Math.sqrt(ux*ux-A*c));}if(A<0&&ux<=0&&c<=0)return Infinity;const a=A/4,D=ux*ux-4*a*c;if(D<0)return Infinity;const root=Math.sqrt(D),q=-.5*(ux+(ux>=0?root:-root)),t1=q/a,t2=q===0?Infinity:c/q;let t=Infinity;if(t1>1e-14)t=t1;if(t2>1e-14&&t2<t)t=t2;return t;}
export function shutterIntercept({ux,uy,uz,y,z,retarding,gap,distance,angle,radius,thickness=.12}){
 const theta=angle*Math.PI/180,nx=Math.cos(theta),nz=Math.sin(theta),A=-retarding/gap;
 const flight=2*gap/(ux+Math.sqrt(Math.max(0,ux*ux-retarding)));
 // Intersections with both faces of the rotating finite-thickness vacuum blade.
 for(const face of [-thickness/2,0,thickness/2]){
  const a=nx*A/4,b=nx*ux+nz*uz,c=-nx*distance+nz*z-face,roots=[];
  if(Math.abs(a)<1e-12){if(Math.abs(b)>1e-12)roots.push(-c/b);else if(Math.abs(c)<1e-10)roots.push(distance/Math.max(ux,1e-12));}
  else{const D=b*b-4*a*c;if(D>=0){const q=-.5*(b+Math.sign(b||1)*Math.sqrt(D));roots.push(q/a);if(q)roots.push(c/q);}}
  for(const t of roots)if(t>=0&&t<=flight){const x=ux*t+A*t*t/4-distance,yy=y+uy*t,zz=z+uz*t,v=-nz*x+nx*zz;if(yy*yy+v*v<=radius*radius)return true;}
 }
 return false;
}
export function transport({voltage,retarding=2.5,excitation=11,upperExcitations=[],densityGradient=0,length=40,radius=9,opticalDepth=300,elasticDepth=1.5,contact=0,temperature=1600,particles=4096,seed=1,gasMass=40,elasticAnisotropy=.8,inelasticAnisotropy=.98,collectorGap=8,gridPitch=.8,gridWire=.04,emitterRadius=.036,injection=1.5,shortcut=true,audit=false,voltageRipple=0,shutterAngle=90,shutterRadius=0,shutterDistance=collectorGap/2,shutterThickness=.12}){
 const rng=random(seed),Si=opticalDepth/length,Se=elasticDepth/length,thermal=KB*temperature;
 const levels=[{energy:excitation,strength:1},...upperExcitations],strength=levels.reduce((n,l)=>n+l.strength,0),densityBound=1+Math.abs(densityGradient)/2;
 let collected=0,grid=0,returned=0,wall=0,exhausted=0,events=0,inelastic=0,elastic=0,maxBalanceError=0,maxBelowThreshold=0,exitEnergySum=0;
 const excitationProfile=Array(40).fill(0),energyHistogram=Array(80).fill(0),channelEvents=levels.map(()=>0);
 for(let p=0;p<particles;p++){
  const A=(voltage-contact+Math.SQRT2*voltageRipple*Math.cos(2*Math.PI*rng()))/length;
  const er=emitterRadius*Math.sqrt(rng()),ea=2*Math.PI*rng();let x=0,y=er*Math.cos(ea),z=er*Math.sin(ea),ux=Math.sqrt(injection-thermal*Math.log(Math.max(1e-15,rng()))),rho=Math.sqrt(-thermal*Math.log(Math.max(1e-15,rng()))),angle=2*Math.PI*rng(),uy=rho*Math.cos(angle),uz=rho*Math.sin(angle),initial=ux*ux+uy*uy+uz*uz,loss=0;
  const maxSpeed=Math.sqrt(initial+Math.max(0,A*length));let finished=false;
  for(let k=0;k<20000;k++){
   events++;const below=shortcut&&ux*ux+uy*uy+uz*uz<excitation*(1-1e-12),majorant=densityBound*(below?Se*Math.sqrt(excitation):(Si*strength+Se)*maxSpeed);let dt=majorant>0?-Math.log(Math.max(1e-15,rng()))/majorant:1e8,exit='';
   const toGrid=timeToPlane(x,ux,A,length);if(toGrid>=0&&toGrid<dt){dt=toGrid;exit='grid';}
   if(below&&A>0){const tt=2*(Math.sqrt(Math.max(0,excitation-uy*uy-uz*uz))-ux)/A;if(tt>=0&&tt<dt){dt=tt;exit='threshold';}}
   const toCathode=timeToPlane(x,ux,A,0);if(toCathode>=0&&toCathode<dt){dt=toCathode;exit='return';}
   const vt=uy*uy+uz*uz,dot=y*uy+z*uz,disc=dot*dot+vt*(radius*radius-y*y-z*z),tw=vt>0?(-dot+Math.sqrt(Math.max(0,disc)))/vt:Infinity;if(tw>=0&&tw<dt){dt=tw;exit='wall';}
   x+=ux*dt+A*dt*dt/4;ux+=A*dt/2;y+=uy*dt;z+=uz*dt;
   const energy=ux*ux+uy*uy+uz*uz;if(audit)maxBalanceError=Math.max(maxBalanceError,Math.abs(initial+A*x-energy-loss));
   if(exit==='threshold')continue;
   if(exit){finished=true;if(exit==='grid'){grid++;exitEnergySum+=energy;energyHistogram[Math.min(79,Math.floor(energy))]++;if(ux*ux>=retarding){const travel=2*collectorGap/(ux+Math.sqrt(Math.max(0,ux*ux-retarding))),yf=y+uy*travel,zf=z+uz*travel,open=v=>gridWire===0||Math.abs(((v%gridPitch)+gridPitch)%gridPitch-gridPitch/2)>gridWire/2;const blocked=shutterRadius>0&&shutterIntercept({ux,uy,uz,y,z,retarding,gap:collectorGap,distance:shutterDistance,angle:shutterAngle,radius:shutterRadius,thickness:shutterThickness});if(yf*yf+zf*zf<radius*radius&&open(y)&&open(z)&&!blocked)collected++;}}else if(exit==='wall')wall++;else returned++;break;}
   const sigmas=levels.map(l=>energy>=l.energy?Si*l.strength*Math.sqrt(1-l.energy/energy):0),sigmaI=sigmas.reduce((a,b)=>a+b,0);
   const density=1+densityGradient*(x/length-.5),rate=density*(Se+sigmaI)*Math.sqrt(energy);if(rng()*majorant>=rate)continue;
   let choice=rng()*(Se+sigmaI)-Se,level=-1;
   if(choice>=0)for(let i=0;i<sigmas.length;i++){choice-=sigmas[i];if(choice<=0){level=i;break;}}
   const isInelastic=level>=0;let eAfter=energy;
   if(isInelastic){const lost=levels[level].energy;maxBelowThreshold=Math.max(maxBelowThreshold,lost-energy);eAfter-=lost;loss+=lost;inelastic++;channelEvents[level]++;excitationProfile[Math.max(0,Math.min(39,Math.floor(x/length*40)))]++;}else elastic++;
   const cos=hgCos(isInelastic?inelasticAnisotropy:elasticAnisotropy,rng()),phi=2*Math.PI*rng(),scale=Math.sqrt(Math.max(0,eAfter)/energy),v=scatterDirection(ux*scale,uy*scale,uz*scale,cos,phi),r=ME_AMU/(gasMass+ME_AMU);
   // Two-body elastic recoil after the excitation loss. Heavy atoms start at rest.
   const nx=r*ux*scale+(1-r)*v[0],ny=r*uy*scale+(1-r)*v[1],nz=r*uz*scale+(1-r)*v[2],recoil=eAfter-(nx*nx+ny*ny+nz*nz);loss+=Math.max(0,recoil);ux=nx;uy=ny;uz=nz;
  }
  if(!finished)exhausted++;
 }
 return {particles,exhausted,collected,transmission:collected/particles,grid,returned,wall,events,inelastic,elastic,maxBalanceError,maxBelowThreshold,exitMeanEnergy:grid?exitEnergySum/grid:0,excitationProfile,energyHistogram,channelEvents};
}

// Isothermal gas throughput in Pa L/s, with pressure work from measured heating.
export function advanceGas({pressure,temperature,oldTemperature,inlet,pump,seconds,volume=.0451}){
 const conductance=.0022*inlet**3,source=40*Math.exp(2200*(1/400-1/temperature));
 // A 4.8 mm bore, 320 mm hose is in series with the 3 L/s pump.
 const molecular=.042*Math.sqrt(temperature/300),viscous=.00093*(temperature/300)**(-.7);
 const throughput=p=>{
  if(!pump)return 0;
  const demand=molecular*p+viscous*p*p,a=3+molecular;
  const downstream=2*demand/(a+Math.sqrt(a*a+4*viscous*demand));
  return 3*downstream;
 };
 const rate=p=>(conductance*(source-p)+1e-6-throughput(Math.max(0,p)))/volume;
 let p=pressure*temperature/oldTemperature,t=0;
 while(t<seconds-1e-12){
  const h=Math.min(.025,seconds-t),a=rate(p),b=rate(p+a*h/2),c=rate(p+b*h/2),d=rate(p+c*h);
  p=Math.max(0,p+h*(a+2*b+2*c+d)/6);t+=h;
 }
 return p;
}

export function heaterPower(T,V){const R=6*(1+.0045*(T-300));return V*V/R-.00008*(T-300)-.35*2.3e-6*5.670374419e-8*(T**4-300**4);}
export function advanceHeater(T,V,seconds,initialVoltage=V){const C=.006,voltage=t=>V+(initialVoltage-V)*Math.exp(-t/.04);let t=0;while(t<seconds-1e-12){const dt=Math.min(.025,seconds-t),a=heaterPower(T,voltage(t))/C,b=heaterPower(T+a*dt/2,voltage(t+dt/2))/C,c=heaterPower(T+b*dt/2,voltage(t+dt/2))/C,d=heaterPower(T+c*dt,voltage(t+dt))/C;T+=(a+2*b+2*c+d)*dt/6;t+=dt;}return T;}
export function emittedCurrent(T){return 1.2e6*4e-9*T*T*Math.exp(-4.5/(KB*T))*1e9;} // nA, Richardson-Dushman

// Passive electrometer: nA through GOhm gives V; GOhm*nF gives seconds.
export function advanceCollector({drop,current,voltage,conductivity,linear,quadratic,resistance,capacitance,seconds}){
 let equilibrium=drop;
 for(let i=0;i<8;i++){
  const v=voltage-equilibrium,leak=conductivity*(linear*v+quadratic*v*Math.abs(v));
  const slope=1/resistance+conductivity*(linear+2*quadratic*Math.abs(v));
  equilibrium+=(current+leak-equilibrium/resistance)/slope;
 }
 const slope=1/resistance+conductivity*(linear+2*quadratic*Math.abs(voltage-equilibrium));
 return equilibrium+(drop-equilibrium)*Math.exp(-seconds*slope/capacitance);
}

// Native voltmeter ADC with offset, gain and quadratic integral nonlinearity.
export const voltageIndicator=(voltage,c)=>c.offset+c.gain*voltage+c.curvature*voltage*voltage;
// Uses three live, quantized source-standard readings, never private ADC coefficients.
export function recoverAcceleration(indicated,standards) {
 const [zero,low,high]=standards.map(s=>s.indicatedV);
 const d1=low-zero,d3=high-zero;
 const curvature=(d3-3*d1)/2400,gain=(d1-400*curvature)/20,value=indicated-zero;
 if(Math.abs(curvature)<1e-12)return value/gain;
 return 2*value/(gain+Math.sqrt(gain*gain+4*curvature*value));
}
export function recoverCurrent(indicated,standards){
 const [zero,low,high]=standards.map(s=>s.indicatednA),d1=low-zero,d2=high-zero;
 const curvature=(d2-4*d1)/48,gain=(d1-4*curvature)/2,value=indicated-zero;
 if(Math.abs(curvature)<1e-12)return value/gain;
 return 2*value/(gain+Math.sqrt(gain*gain+4*curvature*value));
}
