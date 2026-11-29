import {O} from './otdr-geometry.js';

// This is a real canvas texture on the instrument, not a screen-space overlay.
export const SCREEN={width:1536,height:787,plot:{x:110,y:130,w:1375,h:382}};
export function tracePoint(km,db) {
 const p=SCREEN.plot;
 return [p.x+km/O.rangeKm*p.w,p.y+(O.plotTopDb-db)/(O.plotTopDb-O.plotBottomDb)*p.h];
}
export function drawOtdrScreen(c,d) {
 if(d.metrology)return drawMetrologyScreen(c,d);
 const {width:w,height:h,plot:p}=SCREEN;
 c.fillStyle=d.power?'#e2eddf':'#c3cbc2';c.fillRect(0,0,w,h);
 const text=(s,x,y,size=26,color='#18392f',align='left')=>{
  c.fillStyle=color;c.font=`${size}px monospace`;c.textAlign=align;c.textBaseline='middle';c.fillText(s,x,y);
 };
 text(`OTDR  ${d.wavelengthNm} nm`,36,35,34);
 text(`${d.mode}  ${d.sweeps} sweeps${d.profile?'  '+d.direction:''}`,1498,35,d.profile?22:27,'#18392f','right');
 text(`${d.pulseNs} ns   n_g ${d.groupIndex.toFixed(3)}   LAUNCH ${d.launchKm.toFixed(3)} km`,36,78,26);
 text(d.connected?'LINK IN':'UNPLUGGED',1498,78,26,d.connected?'#21633f':'#95392d','right');
 text('RAW RETURN dB',p.x,110,23);
 text('10 log(Preturn / Plaunch)',1485,110,23,'#18392f','right');
 c.fillStyle='#f2f6ee';c.fillRect(p.x,p.y,p.w,p.h);
 c.fillStyle='#f3dfb0';c.fillRect(p.x,p.y,p.w*d.deadZoneKm/O.rangeKm,p.h);
 for(let db=O.plotBottomDb;db<=O.plotTopDb;db+=10) {
  const [x,y]=tracePoint(0,db);c.strokeStyle='#b1c4b5';c.lineWidth=1;
  c.beginPath();c.moveTo(x,y);c.lineTo(x+p.w,y);c.stroke();
  text(String(db),p.x-14,y,24,'#345247','right');
 }
 for(let km=0;km<=O.rangeKm;km+=.5) {
  const [x,y]=tracePoint(km,O.plotTopDb);c.strokeStyle='#b1c4b5';c.lineWidth=1;
  c.beginPath();c.moveTo(x,y);c.lineTo(x,y+p.h);c.stroke();
  text(km.toFixed(1),x,p.y+p.h+25,24,'#345247','center');
 }
 text('DISTANCE / km',p.x+p.w,p.y+p.h+59,24,'#18392f','right');
 text(`DZ ${d.deadZoneKm.toFixed(3)} km`,p.x+12,p.y+24,20,'#805b1e');
 c.save();c.beginPath();c.rect(p.x,p.y,p.w,p.h);c.clip();
 c.strokeStyle='#12694c';c.lineWidth=3;c.beginPath();let pen=false;
 d.samplesDb.forEach((db,i)=>{
  if(db===null){pen=false;return;}
  const [x,y]=tracePoint(i*O.sampleKm,db);
  if(pen)c.lineTo(x,y);else c.moveTo(x,y);pen=true;
 });c.stroke();
 for(const [name,v,color] of [['A',d.cursorA,'#ad392e'],['B',d.cursorB,'#285aad']]) {
  const [x]=tracePoint(v.distanceKm,0);
  c.strokeStyle=color;c.lineWidth=2;c.beginPath();c.moveTo(x,p.y);c.lineTo(x,p.y+p.h);c.stroke();
  text(name,x+8,p.y+51,29,color);
  if(v.returnDb!==null) {
   const [,y]=tracePoint(v.distanceKm,v.returnDb);c.fillStyle=color;
   c.beginPath();c.arc(x,y,5,0,2*Math.PI);c.fill();
  }
 }
 c.restore();c.strokeStyle='#577761';c.lineWidth=2;c.strokeRect(p.x,p.y,p.w,p.h);
 const readout=(name,v,x,color)=>{
  const value=v.returnDb===null?'--.--':v.returnDb.toFixed(2);
  text(`${name} ${v.distanceKm.toFixed(3)} km  ${value} dB`,x,615,32,color);
  text(`t ${v.flightUs.toFixed(2)} us   ${v.flag}`,x,654,24,color);
 };
 readout('A',d.cursorA,40,'#ad392e');readout('B',d.cursorB,803,'#285aad');
 text(`B-A ${d.deltaKm.toFixed(3)} km    A-B ${d.rawLossDb===null?'--.--':d.rawLossDb.toFixed(2)} dB  (RAW 2-WAY)`,40,708,31);
 text('10 dB / div    |    0.5 km / div    |    RAW RETURN',40,758,25);
}

function drawMetrologyScreen(c,d) {
 const {width:w,height:h,plot:p}=SCREEN;
 c.fillStyle=d.power?'#e2eddf':'#c3cbc2';c.fillRect(0,0,w,h);
 const text=(s,x,y,size=25,color='#18392f',align='left')=>{
  c.fillStyle=color;c.font=`${size}px monospace`;c.textAlign=align;c.textBaseline='middle';c.fillText(s,x,y);
 };
 text(`850 nm  ${d.direction}  ${d.input}`,36,32,31);
 text(d.mode,1498,32,29,'#18392f','right');
 text(`${d.pulseNs} ns  n_g 1.496  LEAD 0.500 km`,36,73,25);
 text(d.connected?'LINK IN':'UNPLUGGED',1498,73,25,'#18392f','right');
 text('RECEIVER / V',p.x,108,23);
 text('NOMINAL DISTANCE / km',1485,108,23,'#18392f','right');
 c.fillStyle='#f2f6ee';c.fillRect(p.x,p.y,p.w,p.h);
 const point=(km,mv)=>[p.x+km/5*p.w,p.y+(1920-mv)/1600*p.h];
 for(let mv=320;mv<=1920;mv+=200){
  const [x,y]=point(0,mv);c.strokeStyle='#b1c4b5';c.lineWidth=1;
  c.beginPath();c.moveTo(x,y);c.lineTo(x+p.w,y);c.stroke();
  text((mv/1000).toFixed(2),p.x-14,y,23,'#345247','right');
 }
 for(let km=0;km<=5;km+=.5){
  const [x,y]=point(km,1920);c.beginPath();c.moveTo(x,y);c.lineTo(x,y+p.h);c.stroke();
  text(km.toFixed(1),x,p.y+p.h+24,23,'#345247','center');
 }
 c.save();c.beginPath();c.rect(p.x,p.y,p.w,p.h);c.clip();
 c.strokeStyle='#12694c';c.lineWidth=3;c.beginPath();let pen=false;
 d.waveformMv.forEach((mv,i)=>{if(mv===null){pen=false;return;}const [x,y]=point(i*.005,mv);if(pen)c.lineTo(x,y);else c.moveTo(x,y);pen=true;});c.stroke();
 for(const [id,v,color]of [['A',d.cursorA,'#ad392e'],['B',d.cursorB,'#285aad']]){
  const [x]=point(v.distanceKm,1000);c.strokeStyle=color;c.lineWidth=2;
  c.beginPath();c.moveTo(x,p.y);c.lineTo(x,p.y+p.h);c.stroke();text(id,x+8,p.y+25,27,color);
 }
 c.restore();
 for(const [id,v,x,color]of [['A',d.cursorA,36,'#ad392e'],['B',d.cursorB,796,'#285aad']]){
  text(`${id} ${v.distanceKm.toFixed(3)} km  ${v.returnMv===null?'-.----':(v.returnMv/1000).toFixed(4)} V`,x,572,31,color);
  text(`${v.flightUs.toFixed(2)} us  ${v.flag}`,x,610,24,color);
 }
 text(`T1 ${d.temperatureC.toFixed(1)} C  T2 ${d.receiverTemperatureC.toFixed(1)} C  R ${d.radiusMm.toFixed(1)} mm`,36,647,25);
 text(`SET T ${d.temperatureSetC.toFixed(1)} C / R ${d.radiusSetMm.toFixed(1)} mm   LD ${d.monitorDb?.toFixed(2)??'--'} dB`,36,681,25);
 text(`SHOT T1 ${d.captureTemperatureC?.toFixed(1)??'--'} C / T2 ${d.captureReceiverTemperatureC?.toFixed(1)??'--'} C / R ${d.captureRadiusMm?.toFixed(1)??'--'} mm`,36,714,24);
 text(`I / I0 ${d.referenceDb.toFixed(2)} dB`,36,754,25);
}
