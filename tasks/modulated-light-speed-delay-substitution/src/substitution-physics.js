import {D,thicknessMm,sampleCenterY} from './substitution-geometry.js';
import {clamp,wrap360,settlePhasor} from './physics.js';

// Normal incidence through parallel faces: the *air length replaced*, not an
// added free-space path. The transverse part of the bolted roof is unchanged.
export const airPathMeters=()=> (2*(D.optics.mirrorX-D.optics.entryX)+D.optics.separationMm)/1000;
export function flightTimeS(passes,medium) {
 if(!(medium.speedMps>0)||passes<0||passes>2)throw Error('Unphysical propagation');
 const replaced=passes*thicknessMm()/1000;
 return (airPathMeters()-replaced)/D.airSpeedMps+replaced/medium.speedMps+medium.fixedDelayNs*1e-9;
}

// A collimated, uniformly illuminated 2 mm slit. The roof maps the outbound
// transverse coordinate u to -u on return. Partition its aperture at actual
// slab edges, then integrate detected intensity-envelope phasors (not angles).
export function rayWeights(slideMm) {
 const O=D.optics,cy=sampleCenterY(slideMm),half=D.sample.widthMm/2,r=O.beamHalfWidthMm;
 const out=O.axisY-O.separationMm/2,back=O.axisY+O.separationMm/2;
 const cuts=[-r,r,...[cy-half,cy+half].flatMap(y=>[y-out,back-y])]
  .map(x=>clamp(x,-r,r)).sort((a,b)=>a-b);
 const weights=[0,0,0];
 for(let j=1;j<cuts.length;j++) {
  const u=(cuts[j]+cuts[j-1])/2;
  const passes=Number(Math.abs(out+u-cy)<half)+Number(Math.abs(back-u-cy)<half);
  weights[passes]+=(cuts[j]-cuts[j-1])/(2*r);
 }
 return weights;
}
export function substitutionPhasor(slideMm,frequencyMHz,power,medium) {
 if(!power)return {i:0,q:0};
 if(!(frequencyMHz>0))throw Error('Unphysical modulation frequency');
 const weights=rayWeights(slideMm),z={i:0,q:0};
 // Modulation-frequency capacitive feedthrough from TX to RX. Its finite
 // branch delay and RC roll-off are independent of the translated slab.
 // Add voltages before phase detection, rather than adding a phase bias.
 if(medium.pickupVoltage) {
  const omega=2*Math.PI*frequencyMHz*1e6,rc=omega*medium.pickupRcNs*1e-9;
  const a=medium.pickupVoltage/Math.sqrt(1+rc*rc);
  const phi=omega*medium.pickupDelayNs*1e-9+medium.pickupOffsetDeg*Math.PI/180-Math.atan(rc);
  z.i=a*Math.cos(phi);z.q=a*Math.sin(phi);
 }
 // Non-dispersive transparent slab: normal-incidence Fresnel power loss at
// each face, plus Beer-Lambert loss. Optical etalon fringes are averaged out.
 const n=D.airSpeedMps/medium.speedMps,R=((n-1)/(n+1))**2;
 for(let p=0;p<=2;p++) {
  const voltage=.85*weights[p]*(1-R)**(2*p)*Math.exp(-medium.attenuationPm*p*thicknessMm()/1000);
  const angle=wrap360(360*frequencyMHz*1e6*flightTimeS(p,medium)+medium.offsetDeg)*Math.PI/180;
  z.i+=voltage*Math.cos(angle);z.q+=voltage*Math.sin(angle);
 }
 return z;
}

// Force-limited, critically damped position servo on a keyed screw slide.
// F = k(q-y) - b y'; y'' = F/m. Driver speed limiting represents the finite
// pulse rate of the 5 mm lead screw. Bumpers impose unilateral hard contact.
export function slideStep(positionMm,velocityMmS,setMm,dt) {
 const S=D.slide;
 const force=clamp(S.stiffnessNm*(setMm-positionMm)/1000-S.dampingNsM*velocityMmS/1000,-S.maxForceN,S.maxForceN);
 let velocity=clamp(velocityMmS+force/S.massKg*1000*dt,-S.maxSpeedMmS,S.maxSpeedMmS);
 let position=positionMm+(velocityMmS+velocity)*.5*dt;
 if(position<=S.minMm){position=S.minMm;velocity=Math.max(0,velocity);}
 if(position>=S.maxMm){position=S.maxMm;velocity=Math.min(0,velocity);}
 return {position,velocity};
}
export function integrateSubstitution(current,setMm,frequencyMHz,power,medium,seconds,maxDt=.002) {
 if(!Number.isFinite(seconds)||seconds<0)throw Error('Invalid time');
 const n=Math.max(1,Math.ceil(seconds/maxDt)),dt=seconds/n;
 let {position,velocity,phasor}=current;
 for(let j=0;j<n;j++) {
  const old=position,next=slideStep(position,velocity,setMm,dt);
  position=next.position;velocity=next.velocity;
  // Midpoint optical forcing + exact RC evolution over each small substep.
  phasor=settlePhasor(phasor,substitutionPhasor((old+position)/2,frequencyMHz,power,medium),dt);
 }
 return {position,velocity,phasor};
}
