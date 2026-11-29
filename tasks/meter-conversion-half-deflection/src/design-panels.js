// Shared drawing primitives for the two NEW benches, not legacy presentation.
import {THREE} from '../shared/stage.js';
import {D, DESIGNS} from './design-geometry.js';

export function makeDisplay(s, pos, size) {
  const {root, materials: m} = s;
  s.box(root, [size[0] + 7, size[1] + 7, 3], [pos[0], pos[1], pos[2] - 1.7], m.black);
  const tex = s.texture(1000, Math.round(1000 * size[1] / size[0]), () => {});
  s.panel(root, size, pos, tex);
  let previous = '';
  return lines => {
    const signature = JSON.stringify(lines);
    if (!tex || previous === signature) return;
    previous = signature;
    const c = tex.canvas.getContext('2d'), W = tex.canvas.width, H = tex.canvas.height;
    c.fillStyle = '#d1dec2'; c.fillRect(0, 0, W, H);
    const row = H / lines.length;
    lines.forEach(([label, value], i) => {
      c.fillStyle = '#304333'; c.textAlign = 'left'; c.textBaseline = 'middle';
      c.font = `${row * .21}px sans-serif`; c.fillText(label, 22, row * (i + .23), W - 44);
      c.font = `${row * .44}px monospace`; c.textAlign = 'right';
      c.fillText(value, W - 22, row * (i + .69), W - 44);
    });
    tex.texture.needsUpdate = true;
  };
}

export function makeMovement(s, h, ivory, brass, red, range) {
  const {root, materials: m} = s;
  s.box(root, [238, 178, 5], [580, 45, 76.5], m.black);
  s.box(root, [226, 166, .5], [580, 45, 79], ivory);
  const dial = s.texture(1356, 996, c => {
    const scale = 6, xy = (x, y) => [(x + 113) * scale, (128 - y) * scale];
    c.fillStyle = '#f6f1de'; c.fillRect(0, 0, 1356, 996);
    c.strokeStyle = '#22303b'; c.fillStyle = '#22303b';
    c.lineWidth = 2.6; c.beginPath();
    for (let i = 0; i <= 100; i++) {
      const a = (150 - 1.2 * i) * Math.PI / 180;
      const p = xy(99 * Math.cos(a), 5 + 99 * Math.sin(a));
      i ? c.lineTo(...p) : c.moveTo(...p);
    }
    c.stroke();
    for (let d = 0; d <= 100; d += 2) {
      const a = (150 - 1.2 * d) * Math.PI / 180, major = d % 10 === 0;
      c.lineWidth = major ? 3.5 : 2;
      c.beginPath(); c.moveTo(...xy(98 * Math.cos(a), 5 + 98 * Math.sin(a)));
      c.lineTo(...xy((major ? 89 : 94) * Math.cos(a), 5 + (major ? 89 : 94) * Math.sin(a))); c.stroke();
      if (major) {
        c.font = '44px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(String(d), ...xy(78 * Math.cos(a), 5 + 78 * Math.sin(a)));
      }
    }
    c.textAlign = 'center'; c.font = '29px sans-serif'; c.fillText('DIVISIONS', ...xy(0, 44));
    c.font = '25px sans-serif'; 
  });
  s.panel(root, [226, 166], D.dial, dial);
  for (const x of [464, 696]) s.box(root, [6, 178, 8], [x, 45, 82], brass);
  for (const y of [-41, 131]) s.box(root, [226, 6, 8], [580, y, 82], brass);
  const needle = new THREE.Group(); needle.position.set(...D.pivot); root.add(needle);
  s.box(needle, [92, .75, .6], [49, 0, 0], red);
  s.box(needle, [13, 3, .9], [-10, 0, 0], m.black);
  s.cylinder(root, 6, 3, [580, 5, 82.5], m.black);
  s.cylinder(root, 3, .7, [580, 5, 84.35], brass);
  
  h.print(root, range, [82, 10], [628, -26, 79.5]);
  return needle;
}

// Native equipment ratings only. Measurement steps and derivations belong in
// the operator guide and reference captions, never on an apparatus texture.
export function equipmentPlate(s, design, pos, size) {
  const spec = DESIGNS[design];
  const ratings = [
    ['DESIGNATED RANGE', spec.range],
    ['RESISTANCE BOX', `0–${spec.resistanceMax} Ω`],
    ['CURRENT STANDARD', '0–1999.9 µA'],
    ['SELECTOR', `${spec.modes.length} POSITION / 4 POLE`],
  ];
  s.box(s.root, [size[0] + 6, size[1] + 6, 2], [pos[0], pos[1], pos[2] - 1.2], s.materials.black);
  const tex = s.texture(1200, 740, c => {
    c.fillStyle = '#f4f0dd'; c.fillRect(0, 0, 1200, 740);
    c.fillStyle = '#183348'; c.textAlign = 'center';
    c.font = 'bold 52px sans-serif'; c.fillText('DC METER BENCH', 600, 88);
    c.font = '38px sans-serif';
    c.fillText(design === 'half-deflection' ? 'SHUNT CIRCUIT UNIT' : 'TRANSFER CIRCUIT UNIT', 600, 153);
    c.fillRect(45, 196, 1110, 3);
    ratings.forEach(([label, value], i) => {
      const y = 274 + i * 104;
      c.textAlign = 'left'; c.font = '32px sans-serif'; c.fillText(label, 45, y);
      c.textAlign = 'right'; c.font = '39px monospace'; c.fillText(value, 1155, y + 41);
    });
  });
  s.panel(s.root, size, pos, tex);
}
