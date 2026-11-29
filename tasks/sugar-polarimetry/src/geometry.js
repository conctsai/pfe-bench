// Native dimensions: mm, Z up. The fluid windows are exactly lengthMM apart.
const freeze = o => {
 if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); }
 return o;
};
export const G = freeze({
 angleMin: -24, angleMax: 60, coarseDegPerTurn: 3, fineDegPerTurn: 0.1,
 cells: ['blank', 'standard', 'sample'],
 fillGL: [0,50,100,150,200,null,null],
 fillNames: ['WATER','50 g/L','100 g/L','150 g/L','200 g/L','NATIVE','MIX'],
 table: {size: [1040, 600, 30], center: [550, 0, -15]},
 tubeRadius: 10, endCapRadius: 14, windowRadius: 8, beamRadius: 7.5, windowThicknessMM: 0.3,
 diaphragmThicknessMM: 0.008,
 stackFractions: [0.15,0.65,0.20],
 stackThicknessMM: [0.020,0.030],
 blendDegPerTurn: 0.08,
 stockGL:300,
 blendStation: {center:[265,225,66],screen:[250,216,100],control:[325,216,84]},
 layouts: {
  bench: {
   lengthMM: 200, lengthDM: 2.000,
   rail: {size: [780, 212, 24], center: [500, 80, 26]},
   body: {size: [478, 258, 98], center: [674, -167, 59], top: 108},
   screen: {center: [650, -112, 114], size: [354, 108]},
   source: [195, 85, 142], polarizer: [280, 85, 142],
   halfShade: [325, 85, 142], analyzer: [625, 85, 142],
   tubeCenter: [465, 85, 142], rowSpacing: 38,
   field: [745, 85, 219], fieldRadius: 28,
   controls: {
    detector: [864,-105,113], pump: [864,-195,112],
    blend: [325,216,84],
    composition: [325,247,84], spectrum: [392,-160,113],
    fill: [450,-236,113], temperature: [450,-160,113],
    coarse: [525, -242, 113], fine: [657, -242, 113], power: [793, -242, 113],
    blank: [551, -190, 112], standard: [650, -190, 112], sample: [749, -190, 112]
   }
  },
  module: {
   lengthMM: 100, lengthDM: 1.000,
   body: {size: [620, 370, 100], center: [580, -5, 60], top: 110},
   screen: {center: [709, 37, 116], size: [278, 122]},
   turret: [398, 76, 195], turretRadius: 48,
   source: [398, 28, 119], polarizer: [398, 28, 128],
   halfShade: [398, 28, 130.5], analyzer: [398, 28, 270],
   tubeCenter: [398, 28, 195],
   field: [398, 28, 321], fieldRadius: 25,
   controls: {
    detector: [868,38,115], pump: [868,-44,114],
    blend: [325,216,84],
    composition: [325,247,84], spectrum: [481,-55,115],
    fill: [540,-134,115], temperature: [540,-55,115],
    coarse: [622, -127, 115], fine: [729, -127, 115], power: [828, -127, 115],
    blank: [628, -56, 114], standard: [711, -56, 114], sample: [794, -56, 114]
   }
  }
 }
});
export const FRONT = freeze({horizontal: 12, vertical: 49, zoom: 1.04, target: [550, -25, 105]});
export const layout = state => G.layouts[state.variant];
const pose = (target, zoom, vertical = 72, horizontal = 0) => ({target: [...target], zoom, vertical, horizontal});
export const meterView = s => pose(layout(s).screen.center, s.variant === 'bench' ? 3.05 : 3.6);
export const measurementView = s => pose(s.variant === 'bench' ? [650, -162, 114] : [709, -24, 116], 2.95, 78);
export const opticsView = s => pose(layout(s).field, 7.3, 80);
export const cellsView = s => pose(s.variant === 'bench' ? [465, 88, 135] : [398, 67, 209], s.variant === 'bench' ? 3.7 : 4.3, s.variant === 'bench' ? 53 : 22, s.variant === 'bench' ? 12 : 24);
export const controlsView = s => pose(s.variant === 'bench' ? [650, -219, 113] : [727, -102, 115], 4.6, 78);
export const blendView = () => pose([250,216,100.1],4.9,78);

export function cellPositions(variant, selected, position = G.cells.indexOf(selected)) {
 const L = G.layouts[variant], k = position;
 if (variant === 'bench') return G.cells.map((_, i) =>
  [L.tubeCenter[0], L.tubeCenter[1] + (i - k) * L.rowSpacing, L.tubeCenter[2]]);
 return G.cells.map((_, i) => {
  const a = -Math.PI / 2 + (i - k) * 2 * Math.PI / 3;
  return [L.turret[0] + L.turretRadius * Math.cos(a),
   L.turret[1] + L.turretRadius * Math.sin(a), L.turret[2]];
 });
}
