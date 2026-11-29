import {THREE} from '../shared/stage.js';
import {RTD_CERT} from './rtd-circuit.js';
export function installRtdUI(stage,s){
 if(!s.rtd)return {update(){}};
 const {root,texture,panel,register}=stage,knobs={};
 for(const [id,x]of [['hot',-90],['cup',0]]){
  const g=stage.knob(root,[x,-165,9],6,'y');register(id+'Select',g,['turn']);knobs[id]=g;
  // Neutral control identifiers, not numerical settings hidden from the image.
  const label=texture(240,80,c=>{c.fillStyle='#25313a';c.fillRect(0,0,240,80);c.fillStyle='#e0e5d7';c.font='46px sans-serif';c.textAlign='center';c.fillText(id==='hot'?'H SELECT':'C SELECT',120,58);});
  panel(root,[28,7],[x+25,-158.35,8],label,'y');
 }
 const tex=texture(1600,1000,c=>{
  c.fillStyle='#ece7d7';c.fillRect(0,0,1600,1000);c.strokeStyle='#596264';c.lineWidth=4;c.strokeRect(14,14,1572,972);
  c.fillStyle='#243946';c.textAlign='left';c.font='68px sans-serif';c.fillText('PT100 • TWO-WIRE',45,94);
  c.font='54px monospace';
  for(const [i,line]of [
   'R0 100.000 Ω (calibrated)',
   'A 3.9083×10⁻³ °C⁻¹',
   'B −5.775×10⁻⁷ °C⁻²',
   'STD H,C 100.000 ±0.001 Ω',
   'SELECT ↻ PT / SHORT / 100 / OPEN',
   'ADC 0.001 mV; input ≥1 GΩ',
   'EXCITATION 0.20 V nom; duty 1%'
  ].entries())c.fillText(line,45,185+i*83);
  // Actual circuit topology; V spans the two-wire branch, not the load alone.
  c.strokeStyle='#243946';c.lineWidth=5;
  c.beginPath();c.moveTo(170,805);c.lineTo(280,805);c.stroke();c.strokeRect(280,779,140,52);
  c.beginPath();c.moveTo(420,805);c.lineTo(1160,805);c.lineTo(1160,900);c.lineTo(170,900);c.stroke();
  c.fillStyle='#ece7d7';for(const [x,y,w,h]of [[700,793,160,24],[700,888,160,24],[1092,822,136,50]]){c.fillRect(x,y,w,h);c.strokeRect(x,y,w,h);}
  c.beginPath();c.moveTo(170,805);c.lineTo(170,900);c.stroke();c.beginPath();c.arc(170,852,31,0,2*Math.PI);c.fill();c.stroke();
  c.beginPath();c.moveTo(575,805);c.lineTo(575,900);c.stroke();c.beginPath();c.arc(575,852,32,0,2*Math.PI);c.fillStyle='#ece7d7';c.fill();c.stroke();
  c.fillStyle='#243946';c.font='44px sans-serif';c.textAlign='center';c.fillText('E',128,834);c.fillText('Rs',350,767);c.fillText('lead',800,784);c.fillText('LOAD',1160,859);c.fillText('lead',800,938);c.fillText('V',575,867);c.fillText('0',128,916);
 });
 panel(root,[133,83],RTD_CERT.face,tex,'z');
 return {update(){for(const [id,g]of Object.entries(knobs))g.quaternion.copy(g.userData.baseQuaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),-s.rtd[id].position*Math.PI/2));}};
}
