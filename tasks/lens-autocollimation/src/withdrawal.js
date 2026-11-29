// Captive slide geometry drafted with gpt-6-astra and fitted locally.
// optics/withdrawal.js
import {THREE} from '../shared/stage.js';

// radius: outer radius / half-width of the existing optical housing.
// The caller puts only the optical head on `head`; the old saddle stays on top.
// Turn integration: update(currentDistance + turns * knob.userData.pitch).
export function addWithdrawal(stage, top, {id, radius, stroke = 120}) {
  if (!Number.isFinite(radius) || radius <= 6 ||
      !Number.isFinite(stroke) || stroke < 0) {
    throw new RangeError('Withdrawal requires radius > 6 and stroke >= 0');
  }

  const {materials: m, box, cylinder, ring, mesh, register} = stage;
  const R = radius, pitch = 10;
  const guideY = R + 11, screwY = R + 25;
  const bottom = -R - 6, upper = stroke + R + 6;
  const rodR = 2.5, boreR = rodR + .15, collarR = 5.5;
  const fixed = new THREE.Group(), head = new THREE.Group();
  const screw = new THREE.Group();
  fixed.name = `${id}:withdraw-fixed`;
  head.name = `${id}:withdraw-head`;
  screw.name = `${id}:withdraw-screw`;
  top.add(fixed, head);
  fixed.add(screw);
  screw.position.y = screwY;

  // Audit shapes use their actual THREE frame, including its moving transform.
  // Annuli remain annuli: these are NOT filled-cylinder collision substitutes.
  // Small helical thread details are excluded from these simple audit shapes.
  const solidShapes = [];
  function B(frame, size, position, material = m.metal) {
    solidShapes.push({type: 'box', frame, size, position});
    return box(frame, size, position, material);
  }
  function C(frame, radius, height, position, material = m.steel) {
    solidShapes.push({type: 'cylinder', frame, radius, height, position,
      axis: 'z'});
    return cylinder(frame, radius, height, position, material, 'z');
  }
  function A(frame, innerRadius, outerRadius, height, position,
             material = m.metal) {
    solidShapes.push({type: 'annulus', frame, innerRadius, outerRadius,
      height, position, axis: 'z'});
    return ring(frame, innerRadius, outerRadius, height, position,
      material, 'z');
  }

  // Back straps touch the bearing caps but do not fill their bores.
  // Lower strap occupies z=[-R-6,-R-2], overlapping the existing stem/saddle.
  const strapLength = screwY + guideY;
  for (const z of [bottom + 2, upper - 2]) {
    B(fixed, [4, strapLength, 4], [8, (screwY - guideY) / 2, z]);
    for (const y of [-guideY, guideY]) {
      A(fixed, rodR, 6.5, 4, [0, y, z]);
    }
    A(fixed, 3.15, 7, 4, [0, screwY, z]);
  }

  for (const sign of [-1, 1]) {
    const y = sign * guideY;
    C(fixed, rodR, upper - bottom, [0, y, (bottom + upper) / 2]);

    // Stationary stop sleeves end at -4 and stroke+4.
    // The 8 mm moving collars therefore contact stops exactly at 0/stroke.
    const stopLength = R - 2;
    A(fixed, boreR, 4.5, stopLength,
      [0, y, (-4 + bottom + 4) / 2]);
    A(fixed, boreR, 4.5, stopLength,
      [0, y, (stroke + 4 + upper - 4) / 2]);

    A(head, boreR, collarR, 8, [0, y, 0]);
    // Each ear overlaps the housing edge and collar exterior, not its bore.
    B(head, [8, 7.5, 6], [0, sign * (R + 2.75), 0]);
  }

  // Outboard nut bridge: no member crosses the optical aperture.
  const bridgeStart = guideY + 4.5, bridgeEnd = screwY - 5;
  B(head, [8, bridgeEnd - bridgeStart, 6],
    [0, (bridgeStart + bridgeEnd) / 2, 0]);
  A(head, 3.15, 6, 10, [0, screwY, 0], m.black);
  for (const z of [-4.5, 4.5]) {
    A(head, 3.15, 6.5, 1, [0, screwY, z]);
  }

  // Actual helical screw and complementary internal nut thread.
  function thread(frame, y, lo, hi, radius, phase, tubeRadius) {
    if (hi <= lo) return;
    const curve = new THREE.Curve();
    curve.getPoint = (t, target = new THREE.Vector3()) => {
      const z = lo + t * (hi - lo);
      const a = 2 * Math.PI * (z - bottom) / pitch + phase;
      return target.set(radius * Math.cos(a), y + radius * Math.sin(a), z);
    };
    const segments = Math.max(32, Math.ceil((hi - lo) / pitch * 32));
    mesh(frame, new THREE.TubeGeometry(curve, segments, tubeRadius, 8, false),
      m.steel);
  }
  C(screw, 2.4, upper - bottom + 12,
    [0, 0, (bottom + upper) / 2 + 4]);
  thread(screw, 0, bottom + 4, upper - 4, 2.65, 0, .35);
  thread(head, screwY, -4, 4, 3, Math.PI, .3);

  // Captive thrust washers immediately outside the stationary bearing caps.
  for (const z of [bottom - 1, upper + 1]) {
    C(screw, 4.5, 2, [0, 0, z], m.metal);
  }
  const knob = stage.knob(screw, [0, 0, upper + 9], 9, 'z');
  register(id + ':withdraw', knob, ['turn']);
  Object.assign(knob.userData, {pitch, travel: [0, stroke], axis: 'z'});

  // Analytic two-guide bearing constraint, not an unconstrained draggable body.
  function update(distance) {
    if (!Number.isFinite(distance)) throw new TypeError('Finite distance required');
    const d = Math.max(0, Math.min(stroke, distance));
    head.position.set(0, 0, d);
    head.quaternion.identity();
    screw.rotation.set(0, 0, -2 * Math.PI * d / pitch);
    return d;
  }
  update(0);
  return {head, knob, update, solidShapes};
}
