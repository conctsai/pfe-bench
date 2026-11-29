// Mechanical lengths are millimetres; dynamics converts them to SI explicitly.
const freeze = o => { if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); } return o; };
export const G = freeze({
 gravitation:6.67430e-11, // m^3 kg^-1 s^-2
 thetaLimit:.014,       // rad, probe spheres meet the four stop pins
 carrierPitch:15,       // degrees per handwheel revolution
 carrierSpeed:8,        // degrees/s during manual source travel
 kickVelocity:.00009,   // rad/s from a short electrostatic impulse
 step:.20,             // maximum integration step, s
 positionQuantum:.001, // CCD centroid, mm
 timeQuantum:.1,       // event timer, s
 angleQuantum:.01,     // carrier encoder, degrees
 answerRelative:.035,
 answerAbsolute:.025,  // kg
 table:{size:[1120,620,28],center:[590,5,-14]},
 knob:{radius:19,bottomClearance:2},
 sourceStop:{movingRadius:3,fixedRadius:4,orbitOffset:16}, // mm, tangent sector stops
 layouts:{
  bench:{
   a:60,b:55,probeRadius:8.5,probeMass:.022,rodMass:.0005,rodRadius:.7,
   mirrorInertia:1.5e-8,sourceRadius:31,
   pivot:[310,85,158],opticalLength:650,
   deckZ:28,rotorBottom:53,rotorThickness:8,rotorInner:29,pierRadius:25,
   cellHalfX:80,cellHalfY:18,cellHalfZ:23,wall:2,
   towerTop:380,
   console:{center:[747,-128,63],size:[420,216,100],top:113},
   screenHeight:70,screenWidth:92,
   controls:{source:[613,-178,124],kick:[795,-178,120],record:[895,-178,120]},
   face:[747,-89,116],plate:[318,-159,32],
  },
  module:{
   a:48,b:44,probeRadius:7,probeMass:.012,rodMass:.00035,rodRadius:.65,
   mirrorInertia:8e-9,sourceRadius:25,
   pivot:[345,92,157],opticalLength:420,
   deckZ:72,rotorBottom:80,rotorThickness:7,rotorInner:23,pierRadius:20,
   cellHalfX:63,cellHalfY:15,cellHalfZ:21,wall:2,
   towerTop:300,
   console:{center:[590,6,41],size:[736,380,62],top:72},
   screenHeight:62,screenWidth:82,
   controls:{source:[551,-124,83],kick:[686,-124,79],record:[805,-124,79]},
   face:[690,-35,75],plate:[344,-112,75],
  }
 }
});
export const layout = variant => G.layouts[variant];
export const sourceRadius = variant => Math.hypot(layout(variant).a,layout(variant).b);
export const carrierLimits = variant => {
 const p=layout(variant), a=Math.atan2(p.b,p.a)*180/Math.PI;
 return [a,180-a]; // Switch around the BACK, never through the test spheres.
};
export const inertia = variant => {
 const p=layout(variant),a=p.a/1000,r=p.probeRadius/1000;
 return 2*p.probeMass*(a*a+2*r*r/5)+p.rodMass*a*a/3+p.mirrorInertia;
};
export const FRONT = freeze({horizontal:16,vertical:42,zoom:1.05,target:[590,15,135]});
