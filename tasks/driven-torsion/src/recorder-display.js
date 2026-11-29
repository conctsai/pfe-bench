import {G} from './geometry.js';

// Native time/voltage graticule: the two curves and both cursor dots use the
// same ADC samples. There is no angle decoder or amplitude processor here.
export const chart={left:.105,right:.96,top:.28,bottom:.745};
export function chartPoint(timeSeconds,voltage,rangeVPerDiv,width,height) {
 return {
  x:width*(chart.left+(chart.right-chart.left)*timeSeconds/G.recorder.windowSeconds),
  y:height*((chart.top+chart.bottom)/2-(voltage-G.recorder.centerV)*
   (chart.bottom-chart.top)/(G.recorder.verticalDivisions*rangeVPerDiv))
 };
}
export function drawRecorder(c,q,samples) {
 const w=c.canvas.width,h=c.canvas.height;
 const left=w*chart.left,right=w*chart.right,top=h*chart.top,bottom=h*chart.bottom;
 const range=q.rangeVPerDiv,limit=range*G.recorder.verticalDivisions/2,center=G.recorder.centerV;
 const colors={voltageA:'#98f3ce',voltageB:'#c6b0ff'};
 c.fillStyle='#10272e';c.fillRect(0,0,w,h);
 c.textBaseline='middle';c.textAlign='left';
 c.fillStyle='#b7d7d7';c.font=`bold ${h*.041}px sans-serif`;
 c.fillText('DT / COUPLED INPUTS A,B',w*.04,h*.052);
 c.textAlign='right';c.fillStyle=q.recordMode==='HOLD'?'#ffd787':'#a9e7cb';
 c.font=`bold ${h*.041}px sans-serif`;
 c.fillText(`${q.recordMode} | ${q.sourceMode} | DRIVE ${q.status}`,w*.96,h*.052);
 c.textAlign='left';c.fillStyle='#edfae0';c.font=`${h*.053}px monospace`;
 c.fillText(`DRIVE f ${q.frequencyHz.toFixed(3)} Hz`,w*.04,h*.135);
 c.fillText(`τ ${q.torqueMnM.toFixed(2)} mN m`,w*.65,h*.135);
 c.fillStyle=q.recordStatus==='MIXED'||q.recordStatus==='STOP'?'#ffbf84':'#a9c9cc';
 c.font=`${h*.035}px sans-serif`;
 const f=q.recordFrequencyHz===null?'—':q.recordFrequencyHz.toFixed(3);
 const torque=q.recordTorqueMnM===null?'—':q.recordTorqueMnM.toFixed(2);
 const origin=q.originSeconds===null?'—':q.originSeconds.toFixed(2);
 c.fillText(`REC ${q.recordSource??'—'}  |  drive ${f} Hz  |  τ ${torque} mN m  |  ${q.recordStatus}  |  t₀ ${origin} s`,w*.04,h*.212);
 c.fillStyle='#d0dfdd';c.font=`${h*.035}px sans-serif`;c.fillText('V',w*.025,h*.258);
 for(const [label,color,x] of [['A',colors.voltageA,.22],['B',colors.voltageB,.32]]) {
  c.strokeStyle=color;c.lineWidth=3;c.beginPath();c.moveTo(w*(x-.03),h*.257);c.lineTo(w*(x-.008),h*.257);c.stroke();
  c.fillStyle=color;c.fillText(label,w*x,h*.257);
 }
 if(q.recordSource==='REF'&&q.referenceOriginAgeSeconds!==null) {
  c.textAlign='right';c.fillStyle='#ffda82';c.font=`${h*.030}px sans-serif`;
  c.fillText(`REF .500 Hz / .500 Vpk  •  age₀ ${q.referenceOriginAgeSeconds.toFixed(3)} s`,right,h*.257);
 }
 for(let i=0;i<=50;i++) {
  const x=left+(right-left)*i/50;
  c.strokeStyle=i%5===0?'#47717a':'#254951';c.lineWidth=i%5===0?1.5:.75;
  c.beginPath();c.moveTo(x,top);c.lineTo(x,bottom);c.stroke();
 }
 for(let i=0;i<=40;i++) {
  const y=top+(bottom-top)*i/40;
  c.strokeStyle=i===20?'#78999c':i%5===0?'#47717a':'#254951';
  c.lineWidth=i===20?1.8:i%5===0?1.5:.75;
  c.beginPath();c.moveTo(left,y);c.lineTo(right,y);c.stroke();
  if(i%10===0) {
   c.textAlign='right';c.fillStyle='#c8d9d8';c.font=`${h*.034}px monospace`;
   c.fillText(Number((center+limit*(1-i/20)).toFixed(2)),left-w*.012,y);
  }
 }
 c.strokeStyle='#9ab9bc';c.lineWidth=1.5;c.strokeRect(left,top,right-left,bottom-top);
 c.textAlign='center';c.fillStyle='#cededc';c.font=`${h*.035}px monospace`;
 for(let i=0;i<=10;i+=2)c.fillText(String(i),left+(right-left)*i/10,h*.781);
 c.textAlign='right';c.font=`${h*.033}px sans-serif`;c.fillText('t / s',right,h*.824);
 c.save();c.beginPath();c.rect(left,top,right-left,bottom-top);c.clip();
 for(const channel of ['voltageA','voltageB']) {
  c.strokeStyle=colors[channel];c.lineWidth=2.5;c.lineJoin='round';c.beginPath();
  for(let i=0;i<samples.length;i++) {
   const p=chartPoint(i*G.recorder.sampleSeconds,samples[i][channel],range,w,h);
   if(i===0)c.moveTo(p.x,p.y);else c.lineTo(p.x,p.y);
  }
  c.stroke();
 }
 const cursor=chartPoint(q.cursorSeconds,center,range,w,h);
 c.strokeStyle='#ffda82';c.lineWidth=2;c.setLineDash([8,5]);
 c.beginPath();c.moveTo(cursor.x,top);c.lineTo(cursor.x,bottom);c.stroke();c.setLineDash([]);
 for(const voltage of [q.cursorA_V,q.cursorB_V])if(voltage!==null) {
  const p=chartPoint(q.cursorSeconds,voltage,range,w,h);
  c.fillStyle='#ffda82';c.beginPath();c.arc(p.x,p.y,4,0,2*Math.PI);c.fill();
 }
 c.restore();
 if(samples.some(p=>['voltageA','voltageB'].some(k=>Math.abs(p[k]-center)>limit))) {
  c.textAlign='right';c.fillStyle='#ffd787';c.font=`bold ${h*.032}px sans-serif`;
  c.fillText('OVER RANGE',right-w*.01,top+h*.035);
 }
 c.textAlign='left';c.fillStyle='#ffda82';c.font=`${h*.042}px monospace`;
 const v=x=>x===null?'—':x.toFixed(3)+' V';
 c.fillText(`CURSOR ${q.cursorSeconds.toFixed(2)} s   A ${v(q.cursorA_V)}   B ${v(q.cursorB_V)}`,w*.04,h*.867);
 c.fillStyle='#b2ccce';c.font=`${h*.035}px sans-serif`;
 c.fillText(`${range.toFixed(2)} V/div   ·   1.00 s/div   ·   100 Sa/s   ·   SPAN ${q.spanSeconds.toFixed(2)} s`,w*.04,h*.958);
}
