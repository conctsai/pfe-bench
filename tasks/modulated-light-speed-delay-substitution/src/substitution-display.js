import {D} from './substitution-geometry.js';

// Instrument markings only: geometry, calibration, units and specifications.
// Measurement reduction and suggested sequences do not belong on the bench.
export function substitutionPlateLines() {
 return [`c_air = ${D.airSpeedMps.toExponential(5)} m/s`];
}

// These digits are also the public read() values used by the reference.
export function drawSubstitutionScreen(c,r) {
 const w=c.canvas.width,h=c.canvas.height;
 c.fillStyle='#10252b';c.fillRect(0,0,w,h);c.textAlign='left';c.textBaseline='middle';
 const text=(s,x,y,size,color='#e0f4e4')=>{c.fillStyle=color;c.font=`${size}px monospace`;c.fillText(s,x,y);};
 text('f',42,41,29,'#9cb8c4');text('y',860,41,29,'#9cb8c4');
 text(r.frequencyMHz.toFixed(2)+' MHz',42,110,69);
 text(r.slideMm.toFixed(1)+' mm',860,110,69);
 text('SET '+r.slideSetMm.toFixed(1),860,176,29,'#9cb8c4');
 c.strokeStyle='#536f7b';c.lineWidth=2;c.beginPath();c.moveTo(36,208);c.lineTo(w-36,208);c.stroke();
 text('φ  '+r.mode,42,252,36,'#b4ccd2');
 text(r.phaseDeg===null?'---.--°':(r.mode==='REL'&&r.phaseDeg>=0?'+':'')+r.phaseDeg.toFixed(2)+'°',42,354,137,r.power?'#b8f7d0':'#728f86');
 text('RX '+r.signalMv+' mV',955,384,37);
 const cal=r.calibration;
 const px=42,py=523,pw=w-84,ph=h-615;
 c.fillStyle='#173740';c.fillRect(px,py,pw,ph);
 c.strokeStyle='#345460';c.lineWidth=1.3;
 for(let i=0;i<=8;i++){c.beginPath();c.moveTo(px+i*pw/8,py);c.lineTo(px+i*pw/8,py+ph);c.stroke();}
 for(let i=0;i<=4;i++){c.beginPath();c.moveTo(px,py+i*ph/4);c.lineTo(px+pw,py+i*ph/4);c.stroke();}
 if(r.phaseDeg!==null)for(const [phi,colour,amplitude] of [[0,'#eed078',.35],[r.phaseDeg*Math.PI/180,'#79dfd4',.35*Math.min(1,r.signalMv/850)]]) {
  c.strokeStyle=colour;c.lineWidth=4;c.beginPath();
  for(let i=0;i<=600;i++) {
   const x=px+pw*i/600,y=py+ph/2-ph*amplitude*Math.sin(4*Math.PI*i/600-phi);
   if(i===0)c.moveTo(x,y);else c.lineTo(x,y);
  }c.stroke();
 }
 text('1 kHz IF   0 — 2 ms',42,h-63,28,'#a1bfca');
 text('c_air = '+cal.airSpeedMps.toExponential(5)+' m/s',42,h-25,27,'#a1bfca');
}
