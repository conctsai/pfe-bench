// Canvas textures on actual instrument surfaces. Every plotted ordinate is
// the same quantized, causal signal returned by the world's public display.
export function drawReflectionScreen(c,r) {
 if(r.minimal)return drawRawReflection(c,r);
 const w=c.canvas.width,h=c.canvas.height;
 c.fillStyle=r.power?'#0b2330':'#26343b';c.fillRect(0,0,w,h);
 const text=(s,x,y,size,color='#c9ede8',align='left')=>{
  c.fillStyle=r.power?color:'#718389';c.font=`${size*h}px monospace`;
  c.textAlign=align;c.textBaseline='middle';c.fillText(s,x*w,y*h);
 };
 text('PULSE REFLECTION BRIDGE  /  LOAD PLANE',.025,.053,.036);
 text(r.status,.975,.053,.036,r.status==='READY'?'#79e6ac':'#ffcb7b','right');
 text('T = '+r.widthUs.toFixed(3)+' µs',.025,.131,.057);
 text('A(T) = '+(r.incidentMv===null?'----':r.incidentMv.toFixed(4))+' mV  n='+r.sweeps,.975,.135,.033,'#9ebac5','right');
 text('REFLECTION AT t=T  Vr(T)',.025,.218,.033,'#87c3dd');
 text('D = A(T) − Vr(T)',.55,.218,.033,'#f9c77a');
 text(r.reflectedMv===null?'----.---- mV':r.reflectedMv.toFixed(4)+' mV',.025,.303,.068,'#d7f2ff');
 text(r.deficitUv===null?'------.- µV':r.deficitUv.toFixed(1)+' µV',.55,.303,.068,'#ffdc99');
 function chart(x0,x1,y0,y1,ymin,ymax,title,unit,lines) {
  const X=u=>(x0+(u+.15)/3*(x1-x0))*w;
  const Y=v=>(y1-(v-ymin)/(ymax-ymin)*(y1-y0))*h;
  c.strokeStyle='#345061';c.lineWidth=1.5;
  for(let i=0;i<=4;i++) {
   const y=y0+(y1-y0)*i/4;
   c.beginPath();c.moveTo(x0*w,y*h);c.lineTo(x1*w,y*h);c.stroke();
  }
  for(const u of [0,1,2]) {c.beginPath();c.moveTo(X(u),y0*h);c.lineTo(X(u),y1*h);c.stroke();}
  text(title,x0,y0-.048,.027,'#9ebac5');
  text(ymax.toPrecision(3)+' '+unit,x0+.006,y0+.030,.024,'#b0bdc5');
  text(ymin.toPrecision(2),x0+.006,y1-.025,.023,'#b0bdc5');
  for(const u of [0,1,2]) text((u*r.widthUs).toFixed(r.widthUs<1?3:0),X(u)/w,y1+.038,.027,'#c1d3dd','center');
  text('µs',x1,y1+.038,.026,'#c1d3dd','right');
  if(r.power) for(const [field,color,factor=1] of lines) {
   c.save();c.beginPath();c.rect(x0*w,y0*h,(x1-x0)*w,(y1-y0)*h);c.clip();
   c.strokeStyle=color;c.lineWidth=3.2;c.beginPath();
   r.trace.forEach((p,i)=>{const x=X(p.timeUs/r.widthUs),y=Y(p[field]*factor);if(i===0)c.moveTo(x,y);else c.lineTo(x,y);});
   c.stroke();c.restore();
  }
  c.setLineDash([7,5]);c.strokeStyle='#f6c975';c.lineWidth=1.5;
  c.beginPath();c.moveTo(X(1),y0*h);c.lineTo(X(1),y1*h);c.stroke();c.setLineDash([]);
 }
 chart(.026,.477,.443,.765,-100,1100,'INCIDENT (grey) / REFLECTED (blue)','mV',
  [['incidentMv','#8a99a6'],['reflectedMv','#79d2ed']]);
 const max=Math.max(1,...r.trace.map(p=>Math.abs(p.deficitUv)));
 const mult=max>2000?.001:1,range=10**Math.floor(Math.log10(max*mult));
 const ymax=Math.ceil(max*mult/range*1.15)*range;
 chart(.548,.972,.443,.765,-ymax,ymax,'OPEN-SUBTRACTED REFLECTION',mult===1?'µV':'mV',
  [['deficitUv','#f6c975',mult]]);
 text(r.medium+'  |  immersed '+r.immersionMm.toFixed(1)+'/60 mm',.025,.873,.034);
 text('LIFT '+r.descentMm.toFixed(1)+' → '+r.targetMm.toFixed(1)+' mm',.975,.873,.031,'#9ebac5','right');
 const help=r.notice||(r.status==='MOVING'?'MOTOR IN MOTION — actual immersion sets the signal':
  (r.rise1090Us?`INCIDENT RC EDGE 10–90: ${r.rise1090Us.toFixed(3)} µs | gate t=T`:'FWHM T; gate t=T. AVG 0.18 s'));
 text(help,.025,.949,.028,r.notice?'#ffb68e':'#99b2bb');
}

function drawRawReflection(c,r){
 const w=c.canvas.width,h=c.canvas.height;c.fillStyle='#0b2330';c.fillRect(0,0,w,h);
 const text=(s,x,y,z,color='#c9ede8')=>{c.font=`${z*h}px monospace`;c.fillStyle=color;c.textAlign='left';c.textBaseline='middle';c.fillText(s,x*w,y*h);};
 text(`T ${r.widthUs.toFixed(3)} µs`,.025,.06,.044);text(r.status,.80,.06,.040,'#ffc879');
 const q=r.cursor;text(q.timeUs===null?'CURSOR —':`t ${q.timeUs.toFixed(4)} µs`,.025,.16,.060);text(q.incidentMv===null?'A —':`A ${q.incidentMv.toFixed(2)} mV`,.32,.16,.054);text(q.bridgeUv===null?'U —':`U ${q.bridgeUv.toFixed(1)} µV`,.68,.16,.054,'#ffdc99');
 function plot(x0,x1,field,max,title,color){
  const xx=t=>(x0+(t/r.captureWidthUs+.15)/3*(x1-x0))*w,yy=v=>(.78-(v+max)/(2*max)*.43)*h;
  c.strokeStyle='#345061';c.lineWidth=1;for(let i=0;i<=4;i++){const y=(.35+.43*i/4)*h;c.beginPath();c.moveTo(x0*w,y);c.lineTo(x1*w,y);c.stroke();text((max*(1-i/2)).toFixed(0),x0+.005,.35+.43*i/4,.021);}
  for(const u of [0,1,2]){const x=xx(u*r.captureWidthUs);c.beginPath();c.moveTo(x,.35*h);c.lineTo(x,.78*h);c.stroke();text((u*r.captureWidthUs).toFixed(3),x/w-.012,.825,.023);}
  text(title,x0,.29,.028);c.save();c.beginPath();c.rect(x0*w,.35*h,(x1-x0)*w,.43*h);c.clip();c.strokeStyle=color;c.lineWidth=3;c.beginPath();r.trace.forEach((p,i)=>{const x=xx(p.timeUs),y=yy(p[field]);if(i)c.lineTo(x,y);else c.moveTo(x,y);});c.stroke();
  if(q.timeUs!==null){const x=xx(q.timeUs);c.strokeStyle='#c7dce8';c.beginPath();c.moveTo(x,.35*h);c.lineTo(x,.78*h);c.stroke();}c.restore();
 }
 plot(.025,.477,'incidentMv',1100,'INCIDENT / mV','#79d2ed');plot(.55,.975,'bridgeUv',2000,'BRIDGE PORT / µV','#ffdc99');
 const channel=id=>({PROBE:1,ZERO:2,STANDARD:3}[id]??id);
 text(`INPUT ${channel(r.input)}`, .025,.90,.033);text(`LIFT ${r.descentMm.toFixed(1)} → ${r.targetMm.toFixed(1)} mm`,.59,.90,.032);
 text(r.notice||`TRACE ${channel(r.captureInput)} | T ${r.captureWidthUs.toFixed(3)} µs`,.025,.96,.030);
}
