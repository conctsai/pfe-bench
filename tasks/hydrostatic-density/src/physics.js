import {G} from './geometry.js';

export const METROLOGY = Object.freeze({
  tau: 0.18,
  minimum: -50,
  maximum: 500,
  digitalStep: 0.1,
  analogStep: 0.5,
  offsetSpan: 32,
  accuracy: Object.freeze({
    digital: Object.freeze({solid: 0.015, liquid: 0.02}),
    analog: Object.freeze({solid: 0.03, liquid: 0.04})
  })
});

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const tankArea = G.insideWidth * G.insideDepth;

export function halfExtents(specimen) {
  return specimen.kind === 'cylinder'
    ? [specimen.radius, specimen.radius]
    : [specimen.width / 2, specimen.depth / 2];
}

export function sectionArea(specimen) {
  return specimen.kind === 'cylinder'
    ? Math.PI * specimen.radius ** 2
    : specimen.width * specimen.depth;
}

export function specimenVolume(specimen) {
  return sectionArea(specimen) * specimen.height;
}

// Bounds use the same specimen dimensions consumed by rendering.
export function apertureBounds(specimen, index) {
  const [hx, hy] = halfExtents(specimen);
  return {
    minX: G.tankX[index] - G.insideWidth / 2 + hx,
    maxX: G.tankX[index] + G.insideWidth / 2 - hx,
    depthClearance: G.insideDepth / 2 - hy
  };
}

export function tankAt(x, specimen) {
  return G.tankX.findIndex((_, i) => {
    const b = apertureBounds(specimen, i);
    return b.depthClearance >= 0 && x >= b.minX && x <= b.maxX;
  });
}

export function traversePosition(x, z, requested) {
  if (z <= G.rimZ + G.traverseClearance) return x;
  return clamp(requested, G.xMin, G.xMax);
}

export function hoistPosition(x, requested, specimen) {
  const z = clamp(requested, G.zMin, G.zMax);
  // No lateral snapping: an unaligned specimen stops on the rim plane.
  return tankAt(x, specimen) < 0 ? Math.max(z, G.rimZ) : z;
}

// Quasistatic finite reservoir: B(level-fill) = A*clamp(level-z,0,h).
export function immersion(specimen, z, fill) {
  const area = sectionArea(specimen);
  if (!(area > 0 && area < tankArea && specimen.height > 0)) {
    throw Error('Invalid sample cross-section');
  }
  const displaced = clamp(
    area * (fill - z) / (1 - area / tankArea),
    0, specimenVolume(specimen)
  );
  return {level: fill + displaced / tankArea, displaced};
}

export function massGrams(density, volumeMM3) {
  return density * volumeMM3 / 1e6;
}

export function apparentLoad(massG, density, displacedMM3) {
  return massG - massGrams(density, displacedMM3);
}

export function settle(indication, target, seconds) {
  // expm1 preserves small explicit time steps.
  return indication + (target - indication) *
    -Math.expm1(-seconds / METROLOGY.tau);
}

export function nativeIndication(gaugeG, variant) {
  const step = variant === 'digital'
    ? METROLOGY.digitalStep : METROLOGY.analogStep;
  const bounded = clamp(gaugeG, METROLOGY.minimum, METROLOGY.maximum);
  return Number((Math.round(bounded / step) * step).toFixed(1));
}

// Real paid-out stainless suspension: its dry weight, buoyancy and contact-line
// force all reach the load cell. Water surface tension is N/m, lengths are mm.
export function suspensionLoad(z, height, level, density, gamma, immersed) {
 const tip = z + height, area = Math.PI * G.wireRadius ** 2;
 const dryWeight = massGrams(G.wireDensity, area * (G.cableTop-tip));
 const wet = immersed ? Math.max(0, level-tip) : 0;
 const buoyancy = massGrams(density, area * wet);
 const contact = wet>0 ? 1000 * (2*Math.PI*G.wireRadius/1000)*gamma/9.80665 : 0;
 return dryWeight - buoyancy + contact;
}

export function bathWithWire(specimen,z,fill,attached) {
 const tip=z+specimen.height,wireArea=Math.PI*G.wireRadius**2;
 const bodyArea=sectionArea(specimen);
 const volume=level=>(attached?bodyArea*clamp(level-z,0,specimen.height):0)+wireArea*clamp(level-tip,0,G.cableTop-tip);
 let lo=fill,hi=G.rimZ;
 for(let i=0;i<60;i++){const mid=(lo+hi)/2;if(tankArea*(mid-fill)>volume(mid))hi=mid;else lo=mid;}
 const level=(lo+hi)/2;
 return {level,displaced:attached?bodyArea*clamp(level-z,0,specimen.height):0,wireDisplaced:wireArea*clamp(level-tip,0,G.cableTop-tip)};
}

export function waterDensity(temperature) {
 return 1000 * (1 - (temperature + 288.9414) /
  (508929.2 * (temperature + 68.12963)) * (temperature - 3.9863) ** 2);
}

export function thermalDensity(rho20, beta, temperature) {
 return rho20 / (1 + beta * (temperature - G.referenceTemperature));
}

export function expandedSpecimen(specimen, beta, temperature) {
 const scale = Math.cbrt(1 + beta * (temperature - G.referenceTemperature));
 return {...specimen, radius:specimen.radius*scale, width:specimen.width*scale,
  depth:specimen.depth*scale, height:specimen.height*scale, scale};
}

export function bridgeReading(load, temperature, calibration) {
 const dt = temperature - G.referenceTemperature;
 return G.temperatureZero*dt + (1+G.temperatureGain*dt) *
  (calibration.zero + calibration.gain*load + calibration.curvature*load*load);
}

export function normalizeBridge(reading, temperature) {
 const dt = temperature - G.referenceTemperature;
 return (reading-G.temperatureZero*dt)/(1+G.temperatureGain*dt);
}

export function inverseBridge(reading, calibration) {
 const y = reading-calibration.zero;
 return 2*y/(calibration.gain+
  Math.sqrt(calibration.gain**2+4*calibration.curvature*y));
}

export function suspensionForce(tip, level, density, gamma, immersed) {
 const area = Math.PI*G.wireRadius**2;
 const length = G.cableTop-tip;
 const wet = immersed ? clamp(level-tip,0,length) : 0;
 const buoyancy = massGrams(density,area*wet) +
  massGrams(G.airDensity,area*(length-wet));
 const capillary = wet>0 ? 1000*2*Math.PI*G.wireRadius/1000*gamma/9.80665 : 0;
 return massGrams(G.wireDensity,area*length)-buoyancy+capillary;
}

export function transferPose(from, to, elapsed) {
 const u=clamp(elapsed/3,0,1), high=Math.max(from.z,to.z);
 // The high endpoint already clears the rims; lifting farther would enter the wire.
 if(u<.25)return {x:from.x,z:from.z+(high-from.z)*u/.25};
 if(u<.75)return {x:from.x+(to.x-from.x)*(u-.25)/.5,z:high};
 return {x:to.x,z:high+(to.z-high)*(u-.75)/.25};
}

export function boxClearance(a,b) {
 return Math.max(...a.pos.map((v,i)=>
  Math.abs(v-b.pos[i])-(a.size[i]+b.size[i])/2));
}
