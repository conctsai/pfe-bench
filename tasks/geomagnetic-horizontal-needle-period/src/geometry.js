// Mechanical coordinates in mm, Z up. Coil radius is the mean winding radius.
const freeze = o => {
 if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); }
 return o;
};
export const G = freeze({
 mu0: 4 * Math.PI * 1e-7,
 currentMinA: 0, currentMaxA: .60, currentPitchA: .05,
 currentQuantumA: .0001,
 azimuthMinDeg: -30, azimuthMaxDeg: 30, azimuthPitchDeg: 4,
 azimuthQuantumDeg: .1, angleQuantumDeg: .1,
 sourceTauS: .16, needleOmega: 3.8, needleDamping: .72,
 toleranceAbsUT: .7, toleranceRel: .025,
 table: {size:[1020,620,28],center:[580,20,-14]},
 forms: {
  bench: {
   title:'TG-20  SINGLE COIL', turns:20, radiusM:.140, separationM:0,
   coilCenter:[405,55,202], base:{size:[350,354,26],center:[405,45,23]},
   source:{size:[264,296,84],center:[790,5,50]},
   compassRadius:91, compassZ:200,
   currentFace:[790,67,94], angleFace:[405,-91,43],
   controls:{current:[790,-22,98],power:[715,-65,97],reverse:[865,-65,97],azimuth:[520,-93,44]},
   plaque:[790,126,95]
  },
  module: {
   title:'HM-24  HELMHOLTZ MODULE', turns:24, radiusM:.110, separationM:.110,
   coilCenter:[467,77,244], base:{size:[610,370,106],center:[575,20,59]},
   source:null, compassRadius:74, compassZ:242,
   currentFace:[752,60,114], angleFace:[475,-96,114],
   controls:{current:[752,-30,118],power:[693,-85,117],reverse:[811,-85,117],azimuth:[609,-99,117]},
   plaque:[749,151,115]
  }
 }
});
export const FRONT = freeze({horizontal:12,vertical:48,zoom:1.06,target:[584,28,125]});
export const layout = state => G.forms[state.variant];
