import {H} from './traction-geometry.js';

const num=(x,n=3)=>x===null||x===undefined?'—':x.toFixed(n);
export function drawScope(c,r,state) {
 const W=c.canvas.width,Y=c.canvas.height;c.save();c.scale(W/2000,Y/920);
 c.fillStyle='#dce9da';c.fillRect(0,0,2000,920);c.fillStyle='#173a37';
 const force=state.design==='horizontal-force';
 const text=(s,x,y,size=43,color='#173a37')=>{c.fillStyle=color;c.font=`${size}px monospace`;c.textAlign='left';c.fillText(s,x,y);};
 text(force?'FORCE + LINEAR ENCODER':'PULLEY + LINEAR ENCODER',40,57,48);
 text(r.recordStatus,1680,57,48,r.recordStatus==='REC'?'#b4372c':'#173a37');
 text(force?`F ${num(r.forceN)} N    N ${num(r.normalN)} N    x ${num(r.rulerMm,1)} mm`:
  `M ${num(r.massG,1)} g   m ${num(r.hangerMassG,1)} g   x ${num(r.rulerMm,1)} mm`,40,120,43);
 const span=force?8:r.recordedSeconds<=1.2?1.2:r.recordedSeconds<=2?2:r.recordedSeconds<=4?4:8;
 const x0=135,x1=1210,y0=725,y1=232,max=force?5:2000;
 const xx=t=>x0+(x1-x0)*t/span, yy=v=>y0-(y0-y1)*v/max;
 c.strokeStyle='#9cbbb0';c.lineWidth=2;
 for(let i=0;i<=4;i++) {
  const y=y0-(y0-y1)*i/4;c.beginPath();c.moveTo(x0,y);c.lineTo(x1,y);c.stroke();
  text(String(max*i/4),12,y+12,33);
 }
 for(let i=0;i<=4;i++) {
  const t=span*i/4,x=xx(t);c.beginPath();c.moveTo(x,y1);c.lineTo(x,y0);c.stroke();
  text(t.toFixed(force?0:1),x-14,y0+41,33);
 }
 text(force?'F / N':'v / mm s⁻¹',20,201,37);text('t / s',1080,815,35);
 c.strokeStyle='#285a67';c.lineWidth=3;c.strokeRect(x0,y1,x1-x0,y0-y1);
 c.save();c.beginPath();c.rect(x0,y1,x1-x0,y0-y1);c.clip();
 c.strokeStyle=force?'#ad4934':'#235fa3';c.lineWidth=4;c.beginPath();let started=false;
 for(const a of state.samples) {
  const t=force?a.t:a.speedTime,v=force?a.forceN:a.speedMmS;
  if(v===null||v===undefined)continue;
  if(!started){c.moveTo(xx(t),yy(v));started=true;}else c.lineTo(xx(t),yy(v));
 }
 c.stroke();
 const p=r.cursor;
 if(p){const t=force?p.t:p.speedTime;if(t!==null){c.strokeStyle='#2f655e';c.lineWidth=2;c.setLineDash([12,8]);c.beginPath();c.moveTo(xx(t),y1);c.lineTo(xx(t),y0);c.stroke();c.setLineDash([]);}}
 c.restore();
 if(force) {
  text('PEAK HOLD',1300,238,40);
  text(`${num(r.peakN)} N`,1300,310,69,'#a13e2c');
  text(`@ ${num(r.peakTime,3)} s`,1300,373,39);
  text('INPUT  0–10 N',1300,444,38);
  text('ADC   0.005 N',1300,505,38);
  text('N: TARED DECK',1300,566,37);
  text(`M ${num(r.massG,1)} g`,1300,629,43);
  text('x RES  0.1 mm',1300,692,36);
 } else {
  text('2048 count/rev',1290,238,36);
  text(`n ${p?.counts??'—'}`,1290,302,46);
  text(`v ${num(p?.speedMmS,1)}`,1290,372,54,'#235fa3');
  text('mm/s  (50 ms)',1290,427,34);
  text(`tᵥ ${num(p?.speedTime,3)} s`,1290,491,40);
  text(p?.contact??'READY',1290,565,39);
  text('x RES  0.1 mm',1290,627,36);
  text('R = 25.00 mm',1290,689,38);
 }
 text(`CURSOR  t ${num(p?.t,3)} s   x ${num(p?.xMm,1)} mm`,40,848,45);
 text(force?`F ${num(p?.forceN)} N    v(${num(p?.speedTime,3)} s) ${num(p?.speedMmS,1)} mm/s`:
  `Δt = 0.005 s     ${r.stringStatus}     ${r.samples} samples`,40,907,38);
 c.restore();
}

export function drawDrive(c,r) {
 const w=c.canvas.width,h=c.canvas.height;c.fillStyle='#dce9da';c.fillRect(0,0,w,h);c.fillStyle='#163c37';
 c.font=`${h*.21}px monospace`;c.textAlign='left';
 c.fillText(`q ${r.carriageMm.toFixed(1)} mm`,w*.03,h*.25);
 c.fillText(`SET ${r.speedSettingMmS.toFixed(1)} mm/s`,w*.03,h*.56);
 c.fillText(r.driveStatus,w*.03,h*.86);
}
