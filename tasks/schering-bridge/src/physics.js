import {G} from './geometry.js';
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const quantize=(x,q)=>Number((Math.round(x/q)*q).toPrecision(12)) || 0;
const add=(a,b)=>[a[0]+b[0],a[1]+b[1]];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]];
const mul=(a,b)=>[a[0]*b[0]-a[1]*b[1],a[0]*b[1]+a[1]*b[0]];
const div=(a,b)=>{const d=b[0]*b[0]+b[1]*b[1];return [(a[0]*b[0]+a[1]*b[1])/d,(a[1]*b[0]-a[0]*b[1])/d];};
const neg=a=>[-a[0],-a[1]];
const abs2=a=>a[0]*a[0]+a[1]*a[1];

// Partial-pivot complex Gaussian elimination; no balance formula is used here.
function solve(matrix,rhs) {
 const a=matrix.map((row,i)=>[...row.map(z=>[...z]),[...rhs[i]]]);
 for(let col=0;col<a.length;col++) {
  let pivot=col;
  for(let k=col+1;k<a.length;k++)if(abs2(a[k][col])>abs2(a[pivot][col]))pivot=k;
  [a[col],a[pivot]]=[a[pivot],a[col]];
  if(abs2(a[col][col])<1e-30)throw Error('Singular bridge');
  const p=a[col][col];
  for(let j=col;j<=a.length;j++)a[col][j]=div(a[col][j],p);
  for(let k=0;k<a.length;k++)if(k!==col) {
   const f=a[k][col];
   for(let j=col;j<=a.length;j++)a[k][j]=sub(a[k][j],mul(f,a[col][j]));
  }
 }
 return a.map(row=>row.at(-1));
}

export function specimenImpedance(capacitanceNF,seriesOhm,frequencyHz=G.frequencyHz) {
 return [seriesOhm,-1/(2*Math.PI*frequencyHz*capacitanceNF*1e-9)];
}

// RMS phasors, source referenced to 0 degrees. S is the loaded supply node.
// S--(Rx in series with Cx)--A--((R3 + r) || Cp)--0
// S-----------Cs-----------B--(R4 || C4)--0 ; detector A--B.
// The optional residual is a passive arm network, NOT detector offset.
export function bridgeNodes(specimen,r3Ohm,c4NF,power=true,arm={seriesOhm:0,parallelPF:0},fixture=null) {
 const w=2*Math.PI*G.frequencyHz;
 if(fixture&&!['return','source'].includes(fixture.mode))throw Error('Invalid guard potential');
 const core=div([1,0],specimenImpedance(specimen.capacitanceNF,specimen.seriesOhm));
 const yf=fixture?[1/fixture.ohm,w*fixture.parallelPF*1e-12]:[0,0];
 const yx=fixture?.mode==='source'?add(core,yf):core;
 const ys=[0,w*G.standardNF*1e-9];
 const bare3=[1/(r3Ohm+arm.seriesOhm),w*arm.parallelPF*1e-12];
 const y3=fixture?.mode==='return'?add(bare3,yf):bare3;
 const y4=[1/G.fixedOhm,w*c4NF*1e-9];
 const yd=[1/G.detectorOhm,w*G.detectorPF*1e-12],yg=[1/G.sourceOhm,0];
 const matrix=[
  [add(add(yg,yx),ys),neg(yx),neg(ys)],
  [neg(yx),add(add(yx,y3),yd),neg(yd)],
  [neg(ys),neg(yd),add(add(ys,y4),yd)]
 ];
 const excitation=power?G.sourceVrms:0;
 const [source,a,b]=solve(matrix,[[excitation/G.sourceOhm,0],[0,0],[0,0]]);
 const difference=sub(a,b);
 const specimenCurrent=mul(core,sub(source,a));
 const sourceCurrent=mul(yg,sub([excitation,0],source));
 const guardVoltage=sub(a,fixture?.mode==='source'?source:[0,0]);
 return {source,a,b,difference,specimenCurrent,sourceCurrent,
  specimenWatts:abs2(specimenCurrent)*specimen.seriesOhm,
  fixtureWatts:fixture?abs2(guardVoltage)/fixture.ohm:0};
}

// The scalar detector is a separate physical stage in detector-physics.js.
