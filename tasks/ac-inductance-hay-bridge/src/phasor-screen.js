// Oscilloscope pixels are drawn from the SAME quantized acquisition used by read().
// No circuit model or specimen parameter is accessible in this module.
export function paintScope(ctx,cv,state) {
 const r=state.scope,m=r.measurement,W=cv.width,H=cv.height;
 ctx.fillStyle='#07151e';ctx.fillRect(0,0,W,H);
 const colors=['#ffda52','#57e7f2'];
 const text=(s,x,y,size=44,color='#d5e6ed',align='left')=>{
  ctx.font=`${size}px monospace`;ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(s,x,y);
 };
 const scale=v=>v<1?(v*1000).toFixed(0)+' mV':v.toFixed(0)+' V';
 text('CH1  '+scale(r.vdiv[0])+'/div',65,52,49,colors[0]);
 text('CH2  '+scale(r.vdiv[1])+'/div',790,52,49,colors[1]);
 text('M  '+r.timeDivUS+' µs/div',1510,52,46);
 text(state.running?(r.triggered?'RUN  •  TRIG CH1 ↑ 0 V':'RUN  •  AUTO / ACQUIRING'):'STOP  •  FROZEN RECORD',65,112,38,state.running?'#96edbc':'#ff9690');
 text((1/r.dtS/1e3).toFixed(1)+' kSa/s  •  14 bit',W-60,112,37,'#b2c9d3','right');
 const g={x:130,y:166,w:1900,h:740},zero=g.y+g.h/2;
 ctx.fillStyle='#0c202c';ctx.fillRect(g.x,g.y,g.w,g.h);
 ctx.lineWidth=2;ctx.strokeStyle='#2c4551';
 for(let i=0;i<=10;i++) {
  const x=g.x+g.w*i/10;ctx.beginPath();ctx.moveTo(x,g.y);ctx.lineTo(x,g.y+g.h);ctx.stroke();
 }
 for(let i=0;i<=8;i++) {
  const y=g.y+g.h*i/8;ctx.beginPath();ctx.moveTo(g.x,y);ctx.lineTo(g.x+g.w,y);ctx.stroke();
  if(i%2===0)text(String(4-i),g.x-28,y,34,'#8ba6b3','right');
 }
 ctx.strokeStyle='#527181';ctx.lineWidth=3;
 ctx.beginPath();ctx.moveTo(g.x,zero);ctx.lineTo(g.x+g.w,zero);ctx.stroke();
 for(let i=0;i<=50;i++) {
  const x=g.x+g.w*i/50;ctx.beginPath();ctx.moveTo(x,zero-6);ctx.lineTo(x,zero+6);ctx.stroke();
 }
 if(r.triggered) {
  const x=g.x+.2*g.w;
  ctx.fillStyle='#a8dbab';ctx.beginPath();ctx.moveTo(x-13,g.y-20);ctx.lineTo(x+13,g.y-20);ctx.lineTo(x,g.y-3);ctx.fill();
 }
 for(let ch=0;ch<2;ch++) {
  ctx.save();ctx.beginPath();ctx.rect(g.x,g.y,g.w,g.h);ctx.clip();
  ctx.strokeStyle=colors[ch];ctx.lineWidth=4;ctx.lineJoin='round';ctx.beginPath();
  r.values[ch].forEach((v,i)=>{
   const x=g.x+g.w*i*r.dtS/r.spanS,y=zero-v/r.vdiv[ch]*g.h/8;
   if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);
  });ctx.stroke();ctx.restore();
  if(r.clipped[ch])text('CH'+(ch+1)+' CLIP',g.x+g.w-25,g.y+35+ch*47,40,colors[ch],'right');
 }
 if(!r.complete&&state.running) {
  const x=g.x+g.w*Math.max(0,r.values[0].length-1)*r.dtS/r.spanS;
  ctx.strokeStyle='#9fb7be';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x,g.y);ctx.lineTo(x,g.y+g.h);ctx.stroke();
 }
 const ms=r.timeDivUS>=500;
 for(let i=0;i<=10;i+=2) {
  const t=(i-(r.triggered?2:0))*r.timeDivUS/(ms?1000:1);
  text(t.toFixed(ms?1:0),g.x+g.w*i/10,g.y+35,32,'#8ba6b3','center');
 }
 text(ms?'ms':'µs',W-35,g.y+35,32,'#8ba6b3','right');
 const volts=ch=>m.valid?m.rmsV[ch].toFixed(4)+' V':'— — —';
 text('CH1 RMS  '+volts(0),70,1008,55,colors[0]);
 text('CH2 RMS  '+volts(1),1130,1008,55,colors[1]);
 text('f  '+(m.valid?m.frequencyHz.toFixed(2)+' Hz':'— — —'),70,1100,53);
 text('CH2 lag  '+(m.valid?m.lagUS.toFixed(2)+' µs':'— — —'),1130,1100,52);
 text(m.valid?'SINE FIT   φ2−φ1 = '+m.phaseDeg.toFixed(2)+'°   •   DC / DC':m.reason,
  70,1193,43,m.valid?'#a6c2d0':'#ffd19b');
 text('t = '+r.endS.toFixed(5)+' s',W-65,1250,28,'#718f9c','right');
}
