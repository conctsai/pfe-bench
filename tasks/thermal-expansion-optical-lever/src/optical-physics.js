// Optical lever: lengths in mm, angles in radians. No thermal target here.
import {clamp} from './physics.js';

function finite(x, name) {
 if (typeof x !== 'number' || !Number.isFinite(x)) throw Error('Invalid ' + name);
 return x;
}
function positive(x, name) {
 finite(x, name);
 if (x <= 0) throw Error('Invalid ' + name);
 return x;
}

/*
Two rear knife feet define the Y pivot axis. The third foot is b mm away
in the rigid lever plane. It slides on the flat rod cap as the lever tips:
   h = b sin(theta), x = -b cos(theta).
Gravity maintains unilateral contact, except at the lower travel stop.
Never shorten the rod or clip a reading to conceal upper-stop interference.
*/
export function leverContact({rodTopZ, pivotZ, baselineMm, rodX,
 capRadiusMm = 8, minLiftMm = -1, maxLiftMm = 2, weightN = .18}) {
 for (const [v, n] of [[rodTopZ,'rod top'],[pivotZ,'pivot'],[rodX,'rod X'],
  [minLiftMm,'lower stop'],[maxLiftMm,'upper stop']]) finite(v, n);
 positive(baselineMm, 'baseline'); positive(capRadiusMm, 'cap radius');
 positive(weightN, 'lever weight');
 if (minLiftMm >= maxLiftMm || Math.max(Math.abs(minLiftMm), Math.abs(maxLiftMm)) >= baselineMm)
  throw Error('Invalid lever travel');
 const demandMm = rodTopZ - pivotZ;
 if (demandMm > maxLiftMm + 1e-9) throw Error('Lever travel exhausted: solid interference');
 const liftMm = clamp(demandMm, minLiftMm, maxLiftMm);
 const thetaRad = Math.asin(liftMm / baselineMm);
 const footX = -baselineMm * Math.cos(thetaRad);
 if (Math.abs(footX - rodX) > capRadiusMm) throw Error('Third foot missed the rod cap');
 const footZ = pivotZ + liftMm;
 return {
  thetaRad, footX, footZ, liftMm,
  contact: demandMm >= minLiftMm,
  gapMm: Math.max(0, footZ - rodTopZ),
  remainingTravelMm: maxLiftMm - liftMm,
  // Centre of mass is one third of the baseline forward of the rear feet.
  forceN: demandMm >= minLiftMm ? weightN / 3 : 0,
 };
}

/* The collimated incident ray is (-1,0,0), aimed at the fixed pivot centre.
Mirror normal n=(cos(theta),0,-sin(theta)); r=i-2(i.n)n. The screen is
x=D, and its engraved scale increases DOWN from the incident-ray datum.
*/
export function reflectedSpot(thetaRad, distanceMm) {
 finite(thetaRad, 'mirror angle'); positive(distanceMm, 'optical distance');
 const n = [Math.cos(thetaRad), 0, -Math.sin(thetaRad)];
 const incident = [-1, 0, 0];
 const dot = -n[0];
 const direction = incident.map((v, i) => v - 2 * dot * n[i]);
 if (direction[0] <= 1e-9) throw Error('Reflected ray does not reach the ruler');
 const scaleMm = -distanceMm * direction[2] / direction[0];
 return {normal: n, incident, direction, scaleMm};
}

// Inversion uses ONLY readings/engraved dimensions, not a private sample.
export function liftFromScale(scaleMm, distanceMm, baselineMm, receiverPitchDeg=0) {
 finite(scaleMm, 'scale reading'); positive(distanceMm, 'optical distance');
 positive(baselineMm, 'baseline'); finite(receiverPitchDeg,'receiver pitch');
 const phi=receiverPitchDeg*Math.PI/180;
 const run=distanceMm+scaleMm*Math.sin(phi);
 if(run<=0)throw Error('Receiving scale behind mirror');
 return baselineMm * Math.sin(.5 * Math.atan2(scaleMm*Math.cos(phi),run));
}
export function coefficientFromReadings(cold, hot) {
 const dT = hot.temperatureC - cold.temperatureC;
 if (!(Math.abs(dT) > .5)) throw Error('Insufficient measured temperature interval');
 positive(cold.L0mm, 'specimen length');
 if (cold.L0mm !== hot.L0mm || cold.baselineMm !== hot.baselineMm)
  throw Error('Measurements are from different assemblies');
 return 1e6 * (liftFromScale(hot.scaleMm, hot.distanceMm, hot.baselineMm, hot.receiverPitchDeg??0)
  - liftFromScale(cold.scaleMm, cold.distanceMm, cold.baselineMm, cold.receiverPitchDeg??0)) / (cold.L0mm * dT);
}
