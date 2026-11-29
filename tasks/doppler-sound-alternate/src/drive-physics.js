import {G} from './geometry.js';
import {clamp} from './physics.js';
import {number} from '../shared/validate.js';

// Fixed controller calibration, shared by every specimen. A regulated linear
// drive has a friction offset, back EMF and a quadratic load term:
// U = U_f + K_e u + K_load u². This is a command calibration, not a new
// dynamical kernel: physics.js still integrates acceleration, service braking
// and finite-travel contacts. RUN/STOP is separate from the voltage command.
export const DRIVE = Object.freeze({
 minV: 1, maxV: 10, defaultV: 2, voltsPerTurn: .5,
 frictionV: .8, emfVPerMps: 1.25, loadVPerMps2: .35
});

export function speedForDrive(volts) {
 number(volts, DRIVE.minV, DRIVE.maxV, 'drive voltage');
 const load = volts - DRIVE.frictionV;
 const u = 2 * load / (DRIVE.emfVPerMps + Math.sqrt(
  DRIVE.emfVPerMps ** 2 + 4 * DRIVE.loadVPerMps2 * load));
 return clamp(u, G.speedMin, G.speedMax);
}

// Backwards-compatible engineering initialization. This is never a public
// speed control: the actual knob and its native readout remain in volts.
export function driveForInitialSpeed(speed) {
 number(speed, G.speedMin, G.speedMax, 'initial.targetSpeed');
 return DRIVE.frictionV + DRIVE.emfVPerMps * speed +
  DRIVE.loadVPerMps2 * speed * speed;
}

export function turnDrive(volts, turns) {
 number(volts, DRIVE.minV, DRIVE.maxV, 'drive voltage');
 number(turns, -Number.MAX_VALUE, Number.MAX_VALUE, 'turns');
 return clamp(volts + turns * DRIVE.voltsPerTurn, DRIVE.minV, DRIVE.maxV);
}
