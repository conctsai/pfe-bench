import {G} from './geometry.js';
import {junctionBridge} from './junction.js';

// Manufactured CuNi44 (constantan) thermal-isolation pair, not target-RNG draws.
// Resistivity near room temperature: 0.49 micro-ohm m; AWG42 diameter: 63.5 um.
// The winding is dry. Neglecting the alloy's small TCR is explicit in the guide.
export const LEAD = Object.freeze({
 resistivityOhmM: 4.9e-7,
 diameterM: 63.5e-6,
 shuntOhm: .02,
 shuntLimitOhm: .05,
 // Encapsulated parallel conditioner. Identified by the physical NTC isolator.
 linearizerOhm: 15000,
 spool: Object.freeze({x:535,y:85,radius:34,top:174,turns:7,pitch:9,pairSpacing:4})
});

function wirePath(second) {
 const c=LEAD.spool, offset=second?c.pairSpacing:0;
 const points=second
  ? [[354,66,332],[361,105,342],[458,182,335],[584,181,236],[582,112,199]]
  : [[306,66,332],[307,109,347],[439,175,341],[574,168,236],[575,113,193]];
 const samples=c.turns*64;
 for(let i=0;i<=samples;i++) {
  const theta=2*Math.PI*c.turns*i/samples;
  points.push([c.x+c.radius*Math.cos(theta),c.y+c.radius*Math.sin(theta),
   c.top-c.pitch*c.turns*i/samples+offset]);
 }
 points.push(...(second
  ? [[584,97,111],[589,193,152],[655,219,155],[673,200,126]]
  : [[578,96,107],[580,185,140],[616,208,151],[643,200,126]]));
 return Object.freeze(points.map(p=>Object.freeze(p)));
}

// Centerlines in mm; the renderer uses precisely these piecewise-linear paths.
export const LEAD_PATHS=Object.freeze([wirePath(false),wirePath(true)]);
export function wireLengthM(points) {
 return points.slice(1).reduce((length,p,i)=>length+Math.hypot(
  p[0]-points[i][0],p[1]-points[i][1],p[2]-points[i][2]),0)/1000;
}
export const leadPairOhm=LEAD.resistivityOhmM
 * LEAD_PATHS.reduce((length,p)=>length+wireLengthM(p),0)
 / (Math.PI*(LEAD.diameterM/2)**2);

// Probe end: conditioner remains across the two nodes when the NTC link opens.
// SHUNT joins the same two nodes. No calibration or correction is done by a switch.
export function linearProbeCircuit(ntcOhm, shortClosed=false, ntcConnected=true) {
 if (!(ntcOhm>0) || !Number.isFinite(ntcOhm)) throw Error('Invalid NTC resistance');
 const elementOhm=1/((ntcConnected?1/ntcOhm:0)+1/LEAD.linearizerOhm
  +(shortClosed?1/LEAD.shuntOhm:0));
 const armOhm=leadPairOhm+elementOhm;
 // Two-node loaded Wheatstone bridge, solved by its conductance matrix.
 const g=1/G.r0Ohm,gd=1/G.detectorLoadOhm;
 const a=g+1/armOhm+gd,b=2*g+gd,drive=G.sourceV*g;
 const determinant=a*b-gd*gd;
 const armV=drive*(b+gd)/determinant;
 const referenceV=drive*(a+gd)/determinant;
 const detectorV=armV-referenceV;
 const armCurrentA=armV/armOhm,elementV=armCurrentA*elementOhm;
 return {
  armOhm,armV,referenceV,armCurrentA,elementV,voltageMV:1000*detectorV,
  ntcPowerW:ntcConnected?elementV**2/ntcOhm:0,
  leadPowerW:armCurrentA**2*leadPairOhm,
  shuntPowerW:shortClosed?elementV**2/LEAD.shuntOhm:0,
  linearizerPowerW:elementV**2/LEAD.linearizerOhm,
  detectorPowerW:detectorV**2/G.detectorLoadOhm,
  standardPowerW:((G.sourceV-armV)**2+(G.sourceV-referenceV)**2+referenceV**2)/G.r0Ohm,
  sourceCurrentA:(2*G.sourceV-armV-referenceV)/G.r0Ohm
 };
}

// Current apparatus: the series junction and physically selected input shunt.
// The original linear bridge above is retained as a historical physics primitive.
export function probeCircuit(ntcOhm,shortClosed=false,ntcConnected=true,
 ambientC=G.ambientDefaultC,input='bridge') {
 if(!(ntcOhm>0) || !Number.isFinite(ntcOhm))throw Error('Invalid NTC resistance');
 const elementOhm=1/((ntcConnected?1/ntcOhm:0)+1/LEAD.linearizerOhm
  +(shortClosed?1/LEAD.shuntOhm:0));
 const armOhm=leadPairOhm+elementOhm;
 const circuit=junctionBridge(armOhm,input,ambientC);
 const elementV=circuit.armCurrentA*elementOhm;
 return {...circuit,armOhm,elementV,
  ntcPowerW:ntcConnected?elementV**2/ntcOhm:0,
  leadPowerW:circuit.armCurrentA**2*leadPairOhm,
  shuntPowerW:shortClosed?elementV**2/LEAD.shuntOhm:0,
  linearizerPowerW:elementV**2/LEAD.linearizerOhm
 };
}
