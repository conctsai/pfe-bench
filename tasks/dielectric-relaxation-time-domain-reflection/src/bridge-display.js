import {G} from './geometry.js';

// Apparatus markings are physical specifications, not a measurement recipe.
export const electrodeTravelLabel='ELECTRODE TRAVEL   0–12 mm';
export function bridgeFooter(status) {
 return status==='OPEN'?'CONTACT OPEN  /  AIR GAP':
  '0.01 pF  /  0.1 nS     •     0.18 s AVG';
}

export function drawBridgeDataPlate(c,variant) {
 const w=c.canvas.width,h=c.canvas.height;
 c.fillStyle='#ede6ce';c.fillRect(0,0,w,h);
 c.strokeStyle='#856b42';c.lineWidth=7;c.strokeRect(10,10,w-20,h-20);
 c.fillStyle='#233b41';c.strokeStyle='#233b41';c.textBaseline='middle';
 const text=(s,x,y,size,align='left')=>{
  c.font=`${size*h}px sans-serif`;c.textAlign=align;c.fillText(s,x*w,y*h);
 };
 const line=points=>{
  c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x*w,y*h):c.moveTo(x*w,y*h));c.stroke();
 };
 text('GUARDED CELL DATA  /  '+variant.toUpperCase(),.5,.071,.064,'center');
 text('Ø 32.00 mm   •   d 1.20 mm   •   vacuum C0 5.93 pF',.5,.171,.048,'center');
 c.lineWidth=2;line([[.032,.230],[.968,.230]]);
 text('CONTACTED CELL  /  PASSIVE EQUIVALENT',.5,.280,.042,'center');
 c.lineWidth=3;
 line([[.103,.350],[.858,.350]]);line([[.103,.633],[.858,.633]]);
 for(const y of [.350,.633]) {
  c.beginPath();c.arc(.098*w,y*h,.010*h,0,2*Math.PI);c.stroke();
 }
 text('HI',.049,.350,.035);text('LO',.049,.633,.035);
 function capacitor(x,label) {
  line([[x,.350],[x,.460]]);
  line([[x-.027,.460],[x+.027,.460]]);
  line([[x-.027,.502],[x+.027,.502]]);
  line([[x,.502],[x,.633]]);
  text(label,x+.043,.481,.046);
 }
 capacitor(.218,'Cs');capacitor(.427,'C∞');
 // One passive series R-C polarization branch; no time-constant formula.
 line([[.640,.350],[.640,.378],[.628,.390],[.652,.406],[.628,.422],
  [.652,.438],[.640,.450],[.640,.526]]);
 line([[.613,.526],[.667,.526]]);line([[.613,.567],[.667,.567]]);
 line([[.640,.567],[.640,.633]]);
 text('Rd',.683,.409,.043);text('Cd',.683,.550,.043);
 // The DC leakage is a separate parallel resistor, not a loss-peak hint.
 line([[.839,.350],[.839,.408],[.827,.421],[.851,.441],[.827,.461],
  [.851,.481],[.827,.501],[.851,.521],[.839,.535],[.839,.633]]);
 text('Rdc',.874,.475,.042);
 text('Cs: fixture '+G.strayPf.toFixed(2)+' pF   •   Rdc: DC leakage',.5,.691,.039,'center');
 c.lineWidth=2;line([[.032,.728],[.968,.728]]);
 text('f  '+G.frequencyMinKHz.toFixed(3)+'–'+G.frequencyMaxKHz.toFixed(3)+' kHz   •   resolution 1 Hz',.5,.775,.045,'center');
 text('Cp  0–1999.99 pF   •   Gp  0–19999.9 nS',.5,.852,.047,'center');
 text('Resolution 0.01 pF / 0.1 nS   •   100 mV rms   •   AVG 0.18 s',.5,.934,.040,'center');
}
