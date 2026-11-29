import {T} from './transit-geometry.js';
const val=(x,n=3)=>x===null?'—':x.toFixed(n);
export function drawTransitScope(c,d){
 const w=c.canvas.width,h=c.canvas.height;
 c.fillStyle='#0c2630';c.fillRect(0,0,w,h);c.textAlign='left';c.textBaseline='middle';
 c.fillStyle='#c1dbdf';c.font=`600 ${h*.038}px sans-serif`;
 c.fillText('DUAL TRACE  /  EXT TRIGGER: GATE',w*.025,h*.046);
 c.textAlign='right';c.font=`${h*.030}px monospace`;c.fillStyle='#eddfab';c.fillText(d.scopeStatus,w*.975,h*.047);
 c.textAlign='left';c.fillStyle='#e6d16e';c.font=`${h*.029}px monospace`;
 c.fillText('CH1 RF ENV  0.25 V/div',w*.025,h*.105);
 c.fillStyle='#83e9c5';c.fillText('CH2 +1 PD  0.25 V/div',w*.405,h*.105);
 c.textAlign='right';c.fillStyle='#bfd9df';c.fillText(val(d.timebaseUs,2)+' µs/div',w*.975,h*.105);
 c.font=`${h*.026}px monospace`;c.textAlign='left';c.fillStyle='#a5c6cd';
 c.fillText(`100 MS/s   12 bit   X(acq) ${val(d.captureMm,2)} mm`,w*.025,h*.151);
 c.textAlign='right';c.fillText(`ACQ ${d.scopeSequence}`,w*.975,h*.151);
 const x0=w*.064,x1=w*.974,y0=h*.193,y1=h*.688,dy=(y1-y0)/9;
 const base1=y0+4*dy,base2=y0+8.6*dy,min=-d.timebaseUs,max=9*d.timebaseUs;
 const x=t=>x0+(t-min)/(max-min)*(x1-x0);
 c.fillStyle='#091e27';c.fillRect(x0,y0,x1-x0,y1-y0);
 for(let i=0;i<=10;i++){
  const px=x0+(x1-x0)*i/10;c.strokeStyle=i===1?'#729299':'#2d505c';c.lineWidth=i===1?2.3:1.2;
  c.beginPath();c.moveTo(px,y0);c.lineTo(px,y1);c.stroke();
  c.font=`${h*.025}px monospace`;c.fillStyle='#b6cfd4';c.textAlign='center';
  if(i%2===0||i===1)c.fillText(((i-1)*d.timebaseUs).toFixed(d.timebaseUs%1?1:0),px,y1+h*.027);
 }
 for(let i=0;i<=9;i++){
  c.strokeStyle='#23434f';c.lineWidth=1;c.beginPath();c.moveTo(x0,y0+i*dy);c.lineTo(x1,y0+i*dy);c.stroke();
 }
 c.textAlign='right';c.fillStyle='#b6cfd4';c.fillText('µs',x1,y1+h*.057);
 for(const [base,color,label] of [[base1,'#f1d374','1'],[base2,'#82ebc2','2']]){
  c.strokeStyle=color;c.lineWidth=1;c.setLineDash([6,8]);c.beginPath();c.moveTo(x0,base);c.lineTo(x1,base);c.stroke();c.setLineDash([]);
  c.fillStyle=color;c.textAlign='center';c.font=`600 ${h*.030}px monospace`;c.fillText(label,x0-w*.024,base);
 }
 c.save();c.beginPath();c.rect(x0,y0,x1-x0,y1-y0);c.clip();
 if(d.scope){
  for(const [samples,base,color] of [[d.scope.rf,base1,'#f2d16d'],[d.scope.pd,base2,'#80efc0']]){
   c.strokeStyle=color;c.lineWidth=3;c.lineJoin='round';c.beginPath();let started=false;
   for(let i=0;i<samples.length;i++){
    if(samples[i]===null)break;
    const t=d.scope.minUs+i*d.scope.sampleUs;if(t<min-d.scope.sampleUs||t>max+d.scope.sampleUs)continue;
    const px=x(t),py=base-(samples[i]/4095*T.detector.fullScaleV)/T.scope.voltsPerDiv*dy;
    if(!started){c.moveTo(px,py);started=true;}else c.lineTo(px,py);
   }c.stroke();
  }
 }
 for(const [t,color,label] of [[d.cursorAUs,'#efa782','A'],[d.cursorBUs,'#b7bcff','B']]){
  c.strokeStyle=color;c.lineWidth=2;c.setLineDash([9,5]);c.beginPath();c.moveTo(x(t),y0);c.lineTo(x(t),y1);c.stroke();c.setLineDash([]);
  c.fillStyle=color;c.font=`600 ${h*.027}px monospace`;c.textAlign='left';c.fillText(label,x(t)+6,y0+h*.022);
 }
 c.restore();
 c.textAlign='left';c.font=`600 ${h*.034}px monospace`;
 const outside=t=>t<min||t>max?' OUT':'';
 c.fillStyle='#efa782';c.fillText(`A ${val(d.cursorAUs,2)} µs${outside(d.cursorAUs)}   1: ${val(d.aRfV)} V   2: ${val(d.aPdV)} V`,w*.025,h*.806);
 c.fillStyle='#b7bcff';c.fillText(`B ${val(d.cursorBUs,2)} µs${outside(d.cursorBUs)}   1: ${val(d.bRfV)} V   2: ${val(d.bPdV)} V`,w*.025,h*.875);
 c.fillStyle='#c8dedc';c.font=`${h*.027}px monospace`;
 c.fillText(`B−A ${val(d.deltaUs,2)} µs    PK1 ${val(d.peakRfV)} V    PK2 ${val(d.peakPdV)} V`,w*.025,h*.949);
}
