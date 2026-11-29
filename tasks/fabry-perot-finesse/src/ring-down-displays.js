import {RD} from './ring-down-geometry.js';
export function text(c,s,x,y,size=26,color='#b9cece',align='left'){
 c.font=`${size}px monospace`;c.textAlign=align;c.textBaseline='middle';c.fillStyle=color;c.fillText(s,x,y);
}
export function drawRingScope(c,r){
 const S=RD.scope;c.fillStyle='#0c1c27';c.fillRect(0,0,S.width,S.height);
 c.fillStyle='#203642';c.fillRect(0,0,S.width,66);
 text(c,'LIVE PD  '+r.liveV.toFixed(3)+' V',28,34,36,'#f4e1a0');
 text(c,'DRIVE '+(r.driveOn?'ON':'OFF'),661,34,32,r.driveOn?'#9be0b6':'#afbec5');
 const status={empty:'IDLE',armed:'ARMED / CH2 FALL',recording:'ACQUIRING',ready:'STOP / STORED'}[r.record.status];
 text(c,status,1650,34,32,'#9bdfcb','right');
 text(c,'CH1  TRANSMISSION / V   (10 MHz)',S.plotX,107,27,'#f8d76c');
 text(c,'CH2  GATE / V   (1 V = ON)',920,107,27,'#72d6e8');
 for(let v=0;v<=4;v++){
  const y=S.plotY+S.plotH*(1-v/S.maxV);c.strokeStyle='#344c59';c.lineWidth=1;c.beginPath();c.moveTo(S.plotX,y);c.lineTo(S.plotX+S.plotW,y);c.stroke();
  text(c,String(v),S.plotX-20,y,27,'#b9cece','right');
 }
 const start=r.record.startUs,span=r.record.timebaseUs*10;
 for(let i=0;i<=10;i++){
  const x=S.plotX+i*S.plotW/10;c.strokeStyle='#344c59';c.beginPath();c.moveTo(x,S.plotY);c.lineTo(x,S.plotY+S.plotH);c.stroke();
  const t=start+i*span/10;text(c,Number(t.toFixed(2)).toString(),x,S.plotY+S.plotH+29,25,'#b9cece','center');
 }
 const zero=S.plotX-start/span*S.plotW;c.strokeStyle='#88a5b8';c.setLineDash([7,6]);c.beginPath();c.moveTo(zero,S.plotY);c.lineTo(zero,S.plotY+S.plotH);c.stroke();c.setLineDash([]);
 text(c,'T',zero,S.plotY-17,23,'#80d0db','center');
 function trace(rows,color){
  c.strokeStyle=color;c.lineWidth=2.5;c.beginPath();let connected=false;
  rows.forEach((row,i)=>{if(row===null){connected=false;return;}const x=S.plotX+i*S.plotW/(RD.samples-1),y=S.plotY+row;if(connected)c.lineTo(x,y);else c.moveTo(x,y);connected=true;});c.stroke();
 }
 trace(r.record.gateRows,'#68c5e0');trace(r.record.rows,'#ffd878');
 if(r.record.rows.length){
  const x=S.plotX+(r.cursor.tUs-start)/span*S.plotW;
  if(x>=S.plotX&&x<=S.plotX+S.plotW){c.strokeStyle='#b4e6ed';c.lineWidth=1.5;c.beginPath();c.moveTo(x,S.plotY);c.lineTo(x,S.plotY+S.plotH);c.stroke();}
 }else{
  text(c,r.record.status==='armed'?'WAITING FOR FALLING EDGE':'IDLE',S.plotX+S.plotW/2,318,30,'#7b929f','center');
  text(c,'CH2 / FALL / '+r.record.triggerV.toFixed(2)+' V',S.plotX+S.plotW/2,374,25,'#7b929f','center');
 }
 c.fillStyle='#172c39';c.fillRect(1245,155,410,415);
 text(c,'TIME CURSOR',1273,189,29,'#89dbea');
 text(c,r.cursor.tUs.toFixed(2)+' us',1630,246,46,'#e2f5f5','right');
 text(c,'CH1',1273,309,27,'#ffd878');text(c,r.cursor.volts===null?'--- V':r.cursor.volts.toFixed(3)+' V',1630,353,45,'#ffd878','right');
 text(c,'CH2',1273,415,26,'#72d6e8');text(c,r.cursor.gateVolts===null?'--- V':r.cursor.gateVolts.toFixed(3)+' V',1630,455,34,'#72d6e8','right');
 text(c,'Saved trig '+r.record.triggerV.toFixed(2)+' V fall',1273,488,22,'#72d6e8');
 text(c,'Saved '+r.record.timebaseUs.toFixed(2)+' us/div',1273,516,25);
 text(c,'dt '+(r.record.stepUs*1000).toFixed(1)+' ns / '+r.record.rows.length+' pts',1273,550,23);
 text(c,'TIME FROM CH2 FALL / us',S.plotX+S.plotW/2,653,30,'#c3d7db','center');
 text(c,'NEXT '+r.timebaseUs.toFixed(2)+' us/div',1273,613,25);
 text(c,'TRIG '+r.triggerV.toFixed(2)+' V  FALL',1273,656,25,'#72d6e8');
}
export function drawLengthReadout(c,r){
 c.fillStyle='#15322f';c.fillRect(0,0,1000,300);
 text(c,'TRAVEL '+r.encoderMm.toFixed(1)+' mm',22,40,44,'#e2f2c9');
 text(c,r.carriageMoving?'TRAVERSING':'ENCODER 0.1 mm',974,42,25,'#bdcfbb','right');
 const x=col=>56+col/1000*888;
 c.strokeStyle='#79988c';c.beginPath();c.moveTo(56,103);c.lineTo(944,103);c.stroke();
 for(let mm=0;mm<=600;mm+=50){const px=x(mm/600*1000);c.beginPath();c.moveTo(px,95);c.lineTo(px,111);c.stroke();text(c,String(mm),px,131,20,'#9ebcaf','center');}
 for(const m of r.lengthImage.marks){
  const px=x(m.column);c.strokeStyle='#e8c77b';c.lineWidth=3;c.beginPath();c.moveTo(px,80);c.lineTo(px,115);c.stroke();text(c,m.name,px,75,22,'#f1d893','center');
 }
 const px=x(r.lengthImage.pointerColumn);c.fillStyle='#83d9df';c.beginPath();c.moveTo(px,98);c.lineTo(px-8,86);c.lineTo(px+8,86);c.fill();
 text(c,'Set '+r.traverseSetMm.toFixed(1)+' mm',22,189,32,'#bad7ce');
 text(c,'FIDUCIAL MICROSCOPE',22,237,23,'#afcabe');
 text(c,r.lengthImage.reticle?'Fiducial '+r.lengthImage.reticle.name:'No fiducial in reticle',22,275,25,'#f0d393');
 c.fillStyle='#09201e';c.fillRect(533,166,432,128);
 text(c,'RETICLE  +/-5 mm',746,181,20,'#b6cec0','center');
 for(let mm=-5;mm<=5;mm++){
  const xx=750+mm*40;c.strokeStyle='#597d71';c.lineWidth=1;c.beginPath();c.moveTo(xx,239);c.lineTo(xx,255);c.stroke();
 }
 c.strokeStyle='#80d9df';c.lineWidth=2;c.beginPath();c.moveTo(750,200);c.lineTo(750,276);c.moveTo(558,232);c.lineTo(943,232);c.stroke();
 if(r.lengthImage.reticle){const xx=750+r.lengthImage.reticle.offsetPixels;c.strokeStyle='#f0d393';c.lineWidth=3;c.beginPath();c.moveTo(xx,202);c.lineTo(xx,269);c.stroke();}
 text(c,'0',750,283,19,'#80d9df','center');
}
export function drawTuneReadout(c,r){
 c.fillStyle='#203441';c.fillRect(0,0,1000,184);
 text(c,'PZT BIAS '+(r.tuneV>=0?'+':'')+r.tuneV.toFixed(3)+' V',25,42,47,'#e4e9ce');
 text(c,r.settling?'SETTLING':'FINE DRIVER',974,43,28,'#a6c4bf','right');
 text(c,'PD '+r.liveV.toFixed(3)+' V',25,115,43,'#f0d17e');
 text(c,'GATE '+r.gateV.toFixed(3)+' V',530,114,39,'#87d8e4');
 text(c,'No calibrated displacement scale on piezo bias',25,163,24,'#a2bfc2');
}
