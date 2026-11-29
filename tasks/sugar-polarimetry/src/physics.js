// Optical angles are degrees, path length dm, concentration g/L.
export const OPTICS = Object.freeze({
 wavelengthNm: 589.3,
 temperatureC: 20.0,
 specificRotation: 66.47, // deg dm^-1 (g/mL)^-1, sucrose at the D line
 standardGL: 100.0,
 halfShadeDeg: 4.0,
 extinctionLeak: 0.0002,
 angleQuantumDeg: 0.01,
 intensityQuantumPct: 0.001,
 lampTauS: 1.2,
 detectorTauS: 0.18,
 concentrationToleranceGL: 1.5
});

export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const rad = degrees => degrees * Math.PI / 180;
export function quantize(x, quantum) {
 const v = Math.round(x / quantum) * quantum;
 return Object.is(v, -0) ? 0 : Number(v.toPrecision(12));
}

// c[g/L] / 1000 = c[g/mL]. This conversion is essential in Biot's law.
export function rotationDeg(concentrationGL, lengthDM,
 specificRotation = OPTICS.specificRotation) {
 return specificRotation * lengthDM * concentrationGL / 1000;
}

// Two adjacent half-shade fields, with polarizations separated by 2 beta.
// Analyzer angle is measured from extinction, not from transmission maximum.
export function halfShade(analyzerDeg, zeroDeg, sampleRotationDeg, lamp = 1) {
 const delta = analyzerDeg - zeroDeg - sampleRotationDeg;
 const field = a => lamp * (OPTICS.extinctionLeak +
  (1 - OPTICS.extinctionLeak) * Math.sin(rad(a)) ** 2);
 return {
  left: field(delta + OPTICS.halfShadeDeg),
  right: field(delta - OPTICS.halfShadeDeg)
 };
}

export function relax(previous, target, seconds, tau) {
 return target + (previous - target) * Math.exp(-seconds / tau);
}

// Exact response of a detector to an exponentially warming/cooling source.
// The optical geometry is fixed during a public wait action.
export function integrateLight(previous, transmission, lampBefore,
 lampTarget, seconds, sourceTauS=OPTICS.lampTauS) {
 const a = sourceTauS, b = OPTICS.detectorTauS;
 return previous * Math.exp(-seconds / b) +
  transmission * lampTarget * (1 - Math.exp(-seconds / b)) +
  transmission * (lampBefore - lampTarget) * a / (a - b) *
  (Math.exp(-seconds / a) - Math.exp(-seconds / b));
}

export function concentrationFromAngles(blank, standard, sample,
 standardGL = OPTICS.standardGL) {
 if (Math.abs(standard - blank) < OPTICS.angleQuantumDeg)
  throw Error('Standard rotation is unresolved');
 return standardGL * (sample - blank) / (standard - blank);
}

// Jones propagation through two stressed glass windows around the rotating
// solution. Real and imaginary vector pairs avoid adding fictitious angle offsets.
export function jonesHalfShade(analyzerDeg, zeroDeg, sampleRotationDeg, windows, lamp=1) {
 return layeredHalfShade(analyzerDeg, zeroDeg, [
  {window: windows[0]}, {rotationDeg: sampleRotationDeg}, {window: windows[1]}
 ], lamp);
}

export function layeredHalfShade(analyzerDeg, zeroDeg, layers, lamp=1) {
 const multiply=(m,v)=>[
  [m[0][0]*v[0][0]+m[0][1]*v[1][0],m[0][0]*v[0][1]+m[0][1]*v[1][1]],
  [m[1][0]*v[0][0]+m[1][1]*v[1][0],m[1][0]*v[0][1]+m[1][1]*v[1][1]]];
 const rotate=(v,a)=>multiply([[Math.cos(rad(a)),-Math.sin(rad(a))],[Math.sin(rad(a)),Math.cos(rad(a))]],v);
 const window=(v,w)=>{
  v=rotate(v,-w.axisDeg);
  const d=rad(w.retardanceDeg)/2,c=Math.cos(d),s=Math.sin(d);
  v=[[c*v[0][0]-s*v[0][1],s*v[0][0]+c*v[0][1]],
    [c*v[1][0]+s*v[1][1],-s*v[1][0]+c*v[1][1]]];
  return rotate(v,w.axisDeg);
 };
 const field=shade=>{
  const input=rad(zeroDeg+shade);
  let v=[[Math.cos(input),0],[Math.sin(input),0]];
  for (const layer of layers)
   v=layer.window ? window(v,layer.window) : rotate(v,layer.rotationDeg);
  const a=rad(analyzerDeg),re=-Math.sin(a)*v[0][0]+Math.cos(a)*v[1][0],im=-Math.sin(a)*v[0][1]+Math.cos(a)*v[1][1];
  return lamp*(OPTICS.extinctionLeak+(1-OPTICS.extinctionLeak)*(re*re+im*im));
 };
 // Orientation convention matches existing Malus fields for zero retardance.
 return {left:field(-OPTICS.halfShadeDeg),right:field(OPTICS.halfShadeDeg)};
}
// Incoherent spectral powers add after the noncommuting Jones train.
export const SPECTRUM = Object.freeze([
 Object.freeze({nm:589.3, power:0.24, tauS:1.2}),
 Object.freeze({nm:365.0, power:0.30, tauS:3.8}),
 Object.freeze({nm:253.7, power:0.46, tauS:6.2})
]);
export function spectralRotationDeg(c20, lengthDM, temperatureC, nm) {
 const resonanceNM=160;
 const dispersion=(OPTICS.wavelengthNm**2-resonanceNM**2)/(nm**2-resonanceNM**2);
 return thermalRotationDeg(c20,lengthDM,temperatureC)*dispersion;
}
// Equilibrium aqueous D-fructose is levorotatory and considerably more
// temperature-sensitive than sucrose. The two Drude dispersions are distinct.
export function sugarRotationDeg(composition,lengthDM,temperatureC,nm) {
 if(typeof composition==='number')
  return spectralRotationDeg(composition,lengthDM,temperatureC,nm);
 const delta=temperatureC-20,resonanceNM=145;
 const fructose=rotationDeg(composition[1]/(1+.0004*delta),lengthDM,
  -92.4*(1-.0052*delta))*
  (OPTICS.wavelengthNm**2-resonanceNM**2)/(nm**2-resonanceNM**2);
 return spectralRotationDeg(composition[0],lengthDM,temperatureC,nm)+fructose;
}
export function compoundFields(analyzerDeg,zeroDeg,front,rear,lengthDM,temperatureC,
 windows,diaphragm,orientationDeg=0,spectralPowers=SPECTRUM.map(s=>s.power)) {
 return stackFields(analyzerDeg,zeroDeg,[front,rear],[0.8,0.2],lengthDM,
  [temperatureC,temperatureC],windows,[diaphragm],orientationDeg,spectralPowers);
}
export function stackFields(analyzerDeg,zeroDeg,concentrations,fractions,lengthDM,
 temperaturesC,windows,diaphragms,orientationDeg=0,
 spectralPowers=SPECTRUM.map(s=>s.power)) {
 const fields=SPECTRUM.map((s,i)=>{
  const scale=OPTICS.wavelengthNm/s.nm;
  const glass=w=>({axisDeg:w.axisDeg+orientationDeg,retardanceDeg:w.retardanceDeg*scale});
  const layers=[{window:glass(windows[0])}];
  concentrations.forEach((c,j)=>{
   layers.push({rotationDeg:sugarRotationDeg(c,lengthDM*fractions[j],temperaturesC[j],s.nm)});
   if(j<diaphragms.length) {
    const d=diaphragms[j],t=(temperaturesC[j]+temperaturesC[j+1])/2;
    layers.push({window:{axisDeg:d.axisDeg+orientationDeg,
     retardanceDeg:360*0.00917*d.thicknessMM*1e6/s.nm*(1+0.00015*(t-20))}});
   }
  });
  layers.push({window:glass(windows[1])});
  return layeredHalfShade(analyzerDeg,zeroDeg,layers,spectralPowers[i]);
 });
 return {left:fields.reduce((sum,f)=>sum+f.left,0),
  right:fields.reduce((sum,f)=>sum+f.right,0),spectral:fields};
}

// Two needle-valve branches share the same finite-pressure pump and feed mixer.
export function blendFlow(opening) {
 const f=clamp(opening,0,1);
 const conductance=x=>1/(1+34/(0.035+x*x)**2);
 const water=conductance(1-f),stock=conductance(f)/1.55;
 const pressure=540/(1+8*(water+stock));
 return {water:pressure*water,stock:pressure*stock};
}

// Water and two concentrated sugar stocks share the pump pressure. Both
// stock needles move on the composition screw; the dilution needle is separate.
export function ternaryFlow(opening,composition) {
 const conductance=x=>1/(1+34/(.035+x*x)**2);
 const w=conductance(1-opening),s=conductance(opening*(1-composition))/1.55;
 const f=conductance(opening*composition)/1.72;
 const pressure=540/(1+8*(w+s+f));
 return {water:pressure*w,sucrose:pressure*s,fructose:pressure*f};
}

export function measuredSurface(points,degree,xKey='s',yKey='f') {
 const xmin=Math.min(...points.map(p=>p[xKey])),xmax=Math.max(...points.map(p=>p[xKey]));
 const ymin=Math.min(...points.map(p=>p[yKey])),ymax=Math.max(...points.map(p=>p[yKey]));
 if(xmax===xmin||ymax===ymin)throw Error('Physical reference coordinates are unresolved');
 const powers=(x,y)=>Array.from({length:(degree+1)**2},(_,k)=>
  ((x-xmin)/(xmax-xmin))**Math.floor(k/(degree+1))*
  ((y-ymin)/(ymax-ymin))**(k%(degree+1)));
 const a=points.map(p=>[...powers(p[xKey],p[yKey]),...p.values]);
 const n=(degree+1)**2,width=a[0].length;
 if(a.length!==n)throw Error('Measured surface requires a complete independent grid');
 for(let j=0;j<n;j++) {
  let pivot=j;
  for(let i=j+1;i<n;i++)if(Math.abs(a[i][j])>Math.abs(a[pivot][j]))pivot=i;
  [a[j],a[pivot]]=[a[pivot],a[j]];
  if(Math.abs(a[j][j])<1e-14)throw Error('Physical reference grid is unresolved');
  const d=a[j][j];for(let k=j;k<width;k++)a[j][k]/=d;
  for(let i=0;i<n;i++)if(i!==j) {
   const f=a[i][j];for(let k=j;k<width;k++)a[i][k]-=f*a[j][k];
  }
 }
 return (x,y)=>{
  const weights=powers(x,y);
  return Array.from({length:width-n},(_,k)=>a.reduce((s,row,i)=>s+weights[i]*row[n+k],0));
 };
}

export function interpolateReading(points,c,key) {
 const bracket=points.findIndex((p,i)=>i<points.length-1&&c>=p.c&&c<=points[i+1].c);
 if(bracket<0)throw Error('Reading interpolation is outside measured standards');
 const start=clamp(bracket-1,0,points.length-4),local=points.slice(start,start+4);
 return local.reduce((sum,p,i)=>sum+p.values[key]*local.reduce((v,q,j)=>
  i===j?v:v*(c-q.c)/(p.c-q.c),1),0);
}
export function thermalRotationDeg(c20,lengthDM,temperatureC) {
 const delta=temperatureC-20;
 return rotationDeg(c20/(1+.0004*delta),lengthDM,OPTICS.specificRotation*(1-.00045*delta));
}

// Quasistatic play of a worm drive: reversing the input first takes up slack.
export function wormPlay(output, input, width) {
 return clamp(output, input - width / 2, input + width / 2);
}

// Uniform circular beam clipped by the displaced circular cell opening.
export function circularAperture(offset, beamRadius, apertureRadius) {
 const d = Math.abs(offset), r = beamRadius, R = apertureRadius;
 if (d >= r + R) return 0;
 if (d <= Math.abs(R - r)) return Math.min(1, R * R / (r * r));
 const a = Math.acos(clamp((d * d + r * r - R * R) / (2 * d * r), -1, 1));
 const b = Math.acos(clamp((d * d + R * R - r * r) / (2 * d * R), -1, 1));
 const lens = Math.sqrt(Math.max(0, (-d + r + R) * (d + r - R) * (d - r + R) * (d + r + R)));
 return (r * r * a + R * R * b - lens / 2) / (Math.PI * r * r);
}

export function photometerMV(irradiancePct, calibration) {
 const {offset, gain, quadratic} = calibration;
 return offset + gain * irradiancePct + quadratic * irradiancePct ** 2;
}

export function invertPhotometer(mv, calibration) {
 const {offset, gain, quadratic} = calibration;
 const v = mv - offset;
 if (Math.abs(quadratic) < 1e-9) return v / gain;
 const discriminant = gain * gain + 4 * quadratic * v;
 if (discriminant <= 0) throw Error('Unresolved photometer calibration');
 return 2 * v / (gain + Math.sqrt(discriminant));
}

export function calibratePhotometer(zero, four, ten) {
 const a = (four - zero) / 4, b = (ten - zero) / 10;
 const quadratic = (b - a) / 6;
 return {offset: zero, gain: a - 4 * quadratic, quadratic};
}

// Inverse interpolation uses only measured angle/concentration pairs.
export function inverseCalibration(points, angle) {
 const bracket = points.findIndex((p, i) =>
  i < points.length - 1 && angle >= p.angle && angle <= points[i + 1].angle);
 if (bracket < 0) throw Error('Unknown is outside observed standards');
 const start = clamp(bracket - 1, 0, points.length - 4);
 const local = points.slice(start, start + 4);
 return local.reduce((sum, p, i) => sum + p.c * local.reduce((weight, q, j) =>
  i === j ? weight : weight * (angle - q.angle) / (p.angle - q.angle), 1), 0);
}
