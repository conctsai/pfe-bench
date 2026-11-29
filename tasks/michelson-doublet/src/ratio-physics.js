import {G} from './ratio-geometry.js';
export const TAU=2*Math.PI;
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
// The orthogonally polarised lasers do not beat in either analyser channel.
// Each is split 50:50, reflected once per arm, and recombined 50:50. Matched
// glass plates cancel. Both wavelengths are in the same nondispersive medium.
export function modes(s,device,channel) {
 const lambda=(channel==='R'?G.referenceNm:device.wavelengthNm)*1e-6;
 const k=TAU/lambda, w0=G.waist, zR=Math.PI*w0*w0/lambda;
 const P=channel==='R'?device.referencePower:device.unknownPower;
 const screen=channel==='R'?G.screenR:G.screenX;
 return ['moving','fixed'].map(id=>{
  const arm=s.arms[id], L=id==='moving'?G.movingArm+s.q:G.fixedArm;
  const z=G.launch+2*L+screen, D=L+screen;
  const w2=w0*w0*(1+(z/zR)**2), curvature=k*z/(2*(z*z+zR*zR));
  return {k,z,D,w2,curvature,u:arm.tiltU,v:arm.tiltV,
   du:2*arm.tiltU*D,dv:2*arm.tiltV*D,
   A:s.sources[channel]&&arm.open?Math.sqrt(P/(2*Math.PI*w2)):0,
   // z is retained separately: subtract lengths before multiplying by k.
   offset:-Math.atan2(z,zR)-2*k*(arm.tiltU**2+arm.tiltV**2)*D};
 });
}
function transverse(m,u,v) {
 const r2=(u-m.du)**2+(v-m.dv)**2;
 return {amp:m.A*Math.exp(-r2/m.w2),phase:m.curvature*r2+2*m.k*(m.u*u+m.v*v)+m.offset};
}
export function irradiance(s,device,channel,u=0,v=0,complementary=false) {
 const [a,b]=modes(s,device,channel), A=transverse(a,u,v),B=transverse(b,u,v);
 const phase=a.k*(a.z-b.z)+A.phase-B.phase;
 return Math.max(0,A.amp*A.amp+B.amp*B.amp+(complementary?-2:2)*A.amp*B.amp*Math.cos(phase));
}
// Exact separability of Gaussian envelopes/phase reduces the square detector
// integral to two 5-point Gauss-Legendre quadratures (not a fringe formula).
const nodes=[-.906179845938664,-.538469310105683,0,.538469310105683,.906179845938664];
const weights=[.236926885056189,.478628670499366,.568888888888889,.478628670499366,.236926885056189];
export function detectorIrradiance(s,device,channel) {
 const [a,b]=modes(s,device,channel);
 function integral(axis) {
  const shift=axis==='u'?'du':'dv';let aa=0,bb=0,re=0,im=0;
  for(let i=0;i<5;i++) {
   const x=nodes[i]*G.aperture/2,weight=weights[i]/2;
   const da=x-a[shift],db=x-b[shift],ea=Math.exp(-da*da/a.w2),eb=Math.exp(-db*db/b.w2);
   const phase=a.curvature*da*da-b.curvature*db*db+2*a.k*(a[axis]-b[axis])*x;
   aa+=weight*ea*ea;bb+=weight*eb*eb;
   re+=weight*ea*eb*Math.cos(phase);im+=weight*ea*eb*Math.sin(phase);
  }
  return {aa,bb,re,im};
 }
 const U=integral('u'),V=integral('v'),phase=a.k*(a.z-b.z)+a.offset-b.offset;
 const re=U.re*V.re-U.im*V.im,im=U.re*V.im+U.im*V.re;
 return Math.max(0,a.A*a.A*U.aa*V.aa+b.A*b.A*U.bb*V.bb+2*a.A*b.A*(re*Math.cos(phase)-im*Math.sin(phase)));
}
export function photovoltage(s,device,channel) {
 // Irradiance [µW/mm²] × sensitive area × pick-off × A/W × ohms.
 return .004+detectorIrradiance(s,device,channel)*G.aperture**2*G.pdFraction*1e-6*G.responsivity*G.transimpedance;
}
export function fieldGrid(s,device,channel,count=160,width=16) {
 const [a,b]=modes(s,device,channel),u=[],v=[];
 function axis(x,axis) {
  const shift=axis==='u'?'du':'dv',da=x-a[shift],db=x-b[shift];
  return {ea:Math.exp(-da*da/a.w2),eb:Math.exp(-db*db/b.w2),
   dp:a.curvature*da*da-b.curvature*db*db+2*a.k*(a[axis]-b[axis])*x};
 }
 for(let i=0;i<count;i++){const x=(i/(count-1)-.5)*width;u.push(axis(x,'u'));v.push(axis(-x,'v'));}
 const phase=a.k*(a.z-b.z)+a.offset-b.offset,values=new Float32Array(count*count);
 for(let y=0;y<count;y++)for(let x=0;x<count;x++) {
  const A=a.A*u[x].ea*v[y].ea,B=b.A*u[x].eb*v[y].eb;
  values[y*count+x]=Math.max(0,A*A+B*B+2*A*B*Math.cos(phase+u[x].dp+v[y].dp));
 }
 return {values,count,width};
}
// Instantaneous drive integration with a finite inertia, gearing and play.
// The slight speed ripple is motor torque ripple, NOT an optical calibration.
export function moveStage(s,device,dt) {
 const duty=Math.max(0,(s.speed/100-.025)/.975);
 const ripple=1+.055*Math.sin(TAU*s.drive/(G.screwPitch/G.gearbox));
 const target=s.running?s.direction*device.motorGain*duty*ripple:0;
 const decay=Math.exp(-dt/G.motorTau),v0=s.velocity;
 s.velocity=target+(v0-target)*decay;
 s.drive+=target*dt+(v0-target)*G.motorTau*(1-decay);
 const candidate=clamp(s.q,s.drive-device.backlash/2,s.drive+device.backlash/2);
 s.q=clamp(candidate,-G.travel,G.travel);
 if(candidate<-G.travel||candidate>G.travel) {
  s.drive=s.q+Math.sign(candidate)*device.backlash/2;
  s.velocity=0;s.running=false;
 }
 s.limit=s.q<=-G.travel?-1:s.q>=G.travel?1:0;
}
export function sampleElectronics(s,device,dt,discriminate=true) {
 for(const channel of ['R','X']) {
  const p=s.detectors[channel],voltage=photovoltage(s,device,channel);
  p.voltage=voltage+(p.voltage-voltage)*Math.exp(-dt/G.detectorTau);
  p.baseline=p.voltage+(p.baseline-p.voltage)*Math.exp(-dt/G.acTau);
  p.ac=p.voltage-p.baseline;
  if(!discriminate)continue;
  // A hardware Schmitt discriminator: no phase, wavelength or mirror position
  // is consulted by the counter. Arming runs even when the common gate is shut.
  if(p.ac<-G.hysteresis)p.armed=true;
  if(p.armed&&p.ac>G.hysteresis) {
   p.armed=false;
   if(s.gate) {
    if(p.count<G.counterMax)p.count++;
    else p.overflow=true;
   }
  }
 }
}
export function mechanicalAudit(s) {
 const half=G.carriageSize[0]/2,inner=G.stopOffset-G.stopSize[0]/2;
 const gaps={left:s.q-half+inner,right:inner-s.q-half};
 let cellGap=Infinity;
 // Conservative oriented cell box AND the three protruding spherical seats.
 // The fixed arm reverses its local U tilt; backplate front is local x=15.
 for(const [id,a] of Object.entries(s.arms)) {
  const zAngle=(id==='fixed'?1:-1)*a.tiltU,cu=Math.cos(zAngle),su=Math.sin(zAngle),cv=Math.cos(a.tiltV),sv=Math.sin(a.tiltV);
  const c=Math.abs(cu*cv),extent=4*c+26*Math.abs(su)+26*Math.abs(cu*sv);
  let rear=4.3*c+extent;
  for(const [y,z] of [[-19,0],[10,17],[10,-17]])rear=Math.max(rear,9*cu*cv-su*y+cu*sv*z+1.6);
  cellGap=Math.min(cellGap,15-rear);
 }
 const penetration=Math.max(0,-gaps.left,-gaps.right,-cellGap);
 s.maxPenetration=Math.max(s.maxPenetration,penetration);
 return {max_penetration:penetration,max_recorded_penetration:s.maxPenetration,
  carriage_stop_clearance:gaps,mirror_backplate_clearance:cellGap,
  rail_bore_clearance:G.railBore-G.railRadius,lead_bore_clearance:G.screwBore-G.screwRadius,
  model:'constrained geared DC stage; independent Gaussian polarisation channels; sampled photodiode Schmitt counters'};
}
