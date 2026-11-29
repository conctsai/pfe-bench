// Buffered bipolar divider with a ratiometric residual converter. The D1
// input buffer precedes this network; its load does not draw specimen current.
export const COMPENSATOR=Object.freeze({
 reference:Object.freeze({min:-999.9,max:999.9,pitch:100,quantum:.1}),
 sensitivity:Object.freeze({min:0,max:3,pitch:6,quantum:1}),
 input:Object.freeze({min:0,max:2,pitch:6,quantum:1}),
 fullScalesPermille:Object.freeze([200,20,2,.2]),halfDivisions:20,
 inputs:Object.freeze(['D1','SHORT','STD'])
});
// Equal 2 mm travel sections of homogeneous 1450 ohm/square film.
// Section widths are 2900/R mm; shaft travel is 1 mm/revolution.
// Thus the 20-turn shaft counter is NOT the terminal-resistance fraction.
export const TRACK_SECTIONS=Object.freeze([550,650,750,850,950,1050,1150,1250,1350,1450]);
const cumulative=[0];
for(const R of TRACK_SECTIONS)cumulative.push(cumulative.at(-1)+R);
export const DIVIDER_CAL=Object.freeze({trackOhm:10000,loadOhm:4700,standardMV:500,
 trackRMinusOhm:Object.freeze(cumulative)});
export function trackResistanceOhm(dialPermille) {
 const travel=Math.max(0,Math.min(10,(dialPermille+1000)/200));
 const n=Math.min(9,Math.floor(travel));
 return DIVIDER_CAL.trackRMinusOhm[n]+(travel-n)*TRACK_SECTIONS[n];
}
// Regulated working sources, NOT the independently calibrated input standard.
// Fixed fixture values; no target RNG is used and no rail values are displayed.
const workingRails=Object.freeze({plusMV:1094,minusMV:1180});
export function loadedWiperMV(dialPermille,plusMV=workingRails.plusMV,minusMV=workingRails.minusMV) {
 const x=2*trackResistanceOhm(dialPermille)/DIVIDER_CAL.trackOhm-1;
 const s=(plusMV+minusMV)/2,b=(plusMV-minusMV)/2;
 const d=1+DIVIDER_CAL.trackOhm/(4*DIVIDER_CAL.loadOhm)*(1-x*x);
 return (b+s*x)/d;
}
export const voltageKeys=Object.freeze(['dialPermille','fullScalePermille','residualDivision','overload','inputLabel']);
export function compensatorReading(signalMV,dialPermille=0,sensitivity=0,inputMode=0) {
 const fullScalePermille=COMPENSATOR.fullScalesPermille[sensitivity];
 if(!Number.isFinite(fullScalePermille))throw Error('Invalid residual sensitivity');
 const inputLabel=COMPENSATOR.inputs[inputMode];
 if(!inputLabel)throw Error('Invalid input selection');
 const referenceMV=loadedWiperMV(dialPermille),scaleMV=(workingRails.plusMV+workingRails.minusMV)/2;
 const residualPermille=(signalMV-referenceMV)/scaleMV*1000;
 const boundMV=scaleMV*fullScalePermille/1000;
 const overload=signalMV>referenceMV+boundMV?1:signalMV<referenceMV-boundMV?-1:0;
 const residualDivision=Math.max(-20,Math.min(20,Math.round(residualPermille/fullScalePermille*20)));
 return {dialPermille,fullScalePermille,residualDivision:residualDivision||0,overload,inputLabel};
}
export function drawCompensator(c,r,H,row) {
 const w=c.canvas.width;
 row(c,`SHAFT DIAL  /  INPUT: ${r.inputLabel}`,`${r.dialPermille>=0?'+':''}${r.dialPermille.toFixed(1)}`,'‰',0,H,
  '0.1 ‰');
 const y=H;
 c.textAlign='left';c.font=`600 ${Math.min(H*.18,w*.055)}px sans-serif`;
 c.fillStyle='#183c35';c.fillText('RESIDUAL',w*.04,y+H*.13);
 c.textAlign='right';c.fillStyle=r.overload?'#a52019':'#183c35';
 c.fillText(r.overload?`OVER ${r.overload>0?'+':'−'}`:'IN RANGE',w*.96,y+H*.13);
 const left=w*.065,span=w*.87,cy=y+H*.44;
 for(let d=-20;d<=20;d++) {
  const x=left+(d+20)/40*span,lit=d===r.residualDivision;
  c.beginPath();c.arc(x,cy,lit?7:3.8,0,2*Math.PI);
  c.fillStyle=lit?(r.overload?'#b3241b':'#173e34'):'#849c8b';c.fill();
  c.strokeStyle='#355748';c.lineWidth=d%5===0?2:1;
  c.beginPath();c.moveTo(x,cy+10);c.lineTo(x,cy+(d%5===0?20:15));c.stroke();
  if(d%5===0) {
   c.textAlign='center';c.fillStyle='#183c35';c.font=`${Math.min(H*.16,w*.033)}px monospace`;
   c.fillText(d>0?'+'+d:String(d),x,y+H*.69);
  }
 }
 c.textAlign='left';c.font=`${Math.min(H*.15,w*.031)}px sans-serif`;c.fillStyle='#183c35';
 c.fillText(`FS ±${r.fullScalePermille} ‰`,w*.04,y+H*.90,w*.92);
}
