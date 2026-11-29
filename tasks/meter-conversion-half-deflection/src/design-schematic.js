// A live contact diagram engraved/displayed on the routing unit. The external
// leads stay fixed; only the contact arms and energized paths change.
import {D} from './design-geometry.js';

export function makeSchematic(s, state) {
  const half = state.design === 'half-deflection';
  const tex = s.texture(1200, 760, () => {});
  const pos = [890, -231, 7], size = [258, 156];
  s.box(s.root, [264, 162, 2], [pos[0], pos[1], 5.8], s.materials.black);
  s.panel(s.root, size, pos, tex);
  let signature = '';
  return () => {
    const next = `${state.route}/${state.selectorPosition}/${state.power}`;
    if (!tex || next === signature) return;
    signature = next;
    const c = tex.canvas.getContext('2d');
    c.fillStyle = '#f4f0dd'; c.fillRect(0, 0, 1200, 760);
    c.lineWidth = 5; c.strokeStyle = '#243b48'; c.fillStyle = '#243b48';
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'bold 49px sans-serif';
    c.fillText(half ? 'TOTAL-CURRENT SHUNT CIRCUIT' : 'GANGED TRANSFER CONTACTS', 600, 60, 1140);
    const line = points => {c.beginPath(); points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke();};
    const dot = (x, y) => {c.beginPath(); c.arc(x, y, 8, 0, 2 * Math.PI); c.fill();};
    const circle = (x, y, text) => {c.beginPath(); c.arc(x, y, 40, 0, 2 * Math.PI); c.stroke(); c.fillText(text, x, y);};
    const box = (x, y, text) => {c.strokeRect(x - 63, y - 30, 126, 60); c.fillText(text, x, y);};
    c.font = '38px sans-serif';
    if (half) {
      circle(125, 330, 'E'); circle(300, 180, 'A');
      line([[125, 290], [125, 180], [260, 180]]);
      line([[340, 180], [420, 180]]); dot(420, 180); dot(500, 180);
      line([[420, 180], [490, state.route === 'open' ? 143 : 180]]);
      line([[500, 180], [980, 180]]); line([[125, 370], [125, 520], [980, 520]]);
      line([[640, 180], [640, 295]]); circle(640, 335, 'G'); line([[640, 375], [640, 520]]);
      dot(890, 180); dot(890, 260);
      line([[890, 260], [state.route === 'converted' ? 890 : 942, 188]]);
      line([[890, 260], [890, 304]]); box(890, 334, 'R'); line([[890, 364], [890, 520]]);
      c.fillText('A: LINE CURRENT STANDARD', 600, 600);
      c.fillText('G: MOVEMENT     R: RESISTANCE BOX', 600, 656);
    } else {
      circle(130, 352, 'E'); circle(280, 180, 'A');
      line([[130, 312], [130, 180], [240, 180]]);
      line([[320, 180], [380, 180], [380, 330]]); dot(380, 330);
      const ys = [220, 350, 480];
      const armY = ys[0] + state.selectorPosition / D.contactSpacing * 130;
      line([[380, 330], [495, armY]]);
      for (const y of ys) {dot(510, y); line([[510, y], [580, y]]); line([[940, y], [1020, y]]);}
      line([[1020, 220], [1020, 585], [130, 585], [130, 392]]);
      circle(750, 220, 'G'); line([[580, 220], [710, 220]]); line([[790, 220], [940, 220]]);
      box(750, 350, 'R'); line([[580, 350], [687, 350]]); line([[813, 350], [940, 350]]);
      box(660, 480, 'R'); circle(850, 480, 'G');
      line([[580, 480], [597, 480]]); line([[723, 480], [810, 480]]); line([[890, 480], [940, 480]]);
      c.strokeStyle = '#30758c'; c.fillStyle = '#30758c'; c.lineWidth = 4;
      line([[380, 180], [380, 150], [1110, 150], [1110, 260]]);
      dot(1110, 260); dot(1110, 330);
      line([[1110, 330], [state.route === 'converted' ? 1110 : 1163, 267]]);
      line([[1110, 330], [1110, 350]]); circle(1110, 390, 'V');
      line([[1110, 430], [1110, 500]]); dot(1110, 500); dot(1110, 570);
      line([[1110, 570], [state.route === 'converted' ? 1110 : 1163, 507]]);
      line([[1110, 570], [1110, 585], [1020, 585]]);
      c.fillStyle = '#243b48';
      c.font = '32px sans-serif'; c.fillText('G: MOVEMENT     R: RESISTANCE BOX', 600, 642);
      c.fillText('V: INPUT VOLTAGE STANDARD', 600, 697);
    }
    c.font = 'bold 31px sans-serif'; c.fillStyle = '#835427';
    c.fillText(`CONTACT: ${state.route.toUpperCase()}`, 600, 121);
    tex.texture.needsUpdate = true;
  };
}
