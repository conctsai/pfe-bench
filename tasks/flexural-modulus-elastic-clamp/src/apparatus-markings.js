// Physical plates contain construction, calibration and instrument specifications only.
// Analysis equations, root values and operating recipes belong to the human guides.
import {P} from './protocol-geometry.js';

export const plateLegends = Object.freeze({
 elastic:[
  'EC-1 / GUIDED SUPPORT + FORCE BRIDGE',
  `SUPPORT CAL: k_z = ${P.springNM} N/m    M0 = ${P.movingMassG.toFixed(2)} g`,
  'M0: effective moving shoe + live guide mass',
  'DC BRIDGE: +/-2.000 N    REC: GRAVITY-TARED FORCE',
  'ADC: 0.01 mN    1024 S/s    MEMORY: 4096 samples / 4.000 s',
  'GUIDE TRAVEL: +/-2 mm    DRAW TRAVEL: 0.000-0.800 mm',
  'TARED BALANCE: 0.01 g    GRAVITY CAL: 9.80665 m/s²'
 ],
 tip:[
  'TM-1 / RIGID SUPPORT + SPLIT SLEEVE',
  'SLEEVE CENTRE: a from root datum    CARRIAGE: 250-325 mm',
  'AIR FORCE: 0.020-0.250 mN    APPLICATION: x = 0.50 L',
  'PHOTODIODE: 0-5 V    LIGHT SHEET: 0.5 mm    x = 0.96 L',
  'ADC: 0.001 V    2048 S/s    MEMORY: 2048 samples / 1.000 s',
  'GATE z: -3 to +6 mm from clamp axis    POSITION ENC: 0.1 mm',
  'TARED BALANCE: 0.01 g    GRAVITY CAL: 9.80665 m/s²'
 ],
 legacy:[
  'NJU / FB-08    FLEXIBLE THREADS + ROLLER CUFFS',
  'DDS: 70-900 Hz    FORCE: 0.2-2 mN @ GAP 1 mm',
  'CAP: X pk 0-50 µm    RES: 0.001 µm',
  'BALANCE: 0.01 g    GRAVITY CAL: 9.80665 m/s²',
  'L, b, h: mm    h: VERTICAL    ENDS: FREE',
  'CUFFS: UNEQUAL / UNRATED    OPEN: 4 mm'
 ]
});

function ink(c) {
 c.fillStyle='#dce0d4';c.fillRect(0,0,c.canvas.width,c.canvas.height);
 c.fillStyle='#233b43';c.strokeStyle='#233b43';c.textBaseline='middle';c.lineWidth=4;
 const text=(s,x,y,size=32,align='left')=>{
  c.font=`${size>=44?'bold ':''}${size}px sans-serif`;c.textAlign=align;c.fillText(s,x,y);
 };
 const line=(x1,y1,x2,y2)=>{c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();};
 const arrow=(x1,y1,x2,y2,both=false)=>{
  line(x1,y1,x2,y2);
  const head=(x,y,angle)=>{line(x,y,x-12*Math.cos(angle-.45),y-12*Math.sin(angle-.45));
   line(x,y,x-12*Math.cos(angle+.45),y-12*Math.sin(angle+.45));};
  const a=Math.atan2(y2-y1,x2-x1);head(x2,y2,a);if(both) head(x1,y1,a+Math.PI);
 };
 return {text,line,arrow};
}

export function drawProtocolPlate(c,elastic,{cartridge=false,rootFixture='rigid'}={}) {
 const {text,line,arrow}=ink(c),words=[...(elastic?plateLegends.elastic:plateLegends.tip)];
 if(elastic&&cartridge) words[1]=`UNRATED SPRING CARTRIDGE    M0 = ${P.movingMassG.toFixed(2)} g`;
 if(!elastic&&rootFixture==='flexure') words[0]='TM-1 / ROTATIONAL FLEXURE + SPLIT SLEEVE';
 text(words[0],42,45,48);
 text('SIDE VIEW / SCHEMATIC',1130,101,28);
 const root=420,tip=1655,y=217;
 // A root datum and a straight specimen, with an explicit free end.
 c.fillStyle='#bd8846';c.fillRect(root,y-9,tip-root,18);c.fillStyle='#233b43';
 line(root,286,root,319);line(tip,246,tip,319);arrow(root,305,tip,305,true);
 text('L',1040,330,30,'center');text('FREE END',tip,145,30,'right');
 if(elastic) {
  c.strokeRect(352,170,68,99);c.fillRect(122,151,18,117);
  for(const h of [179,243]) line(140,h,352,h);
  // Zig-zag spring and vertical degree-of-freedom arrow are purely mechanical.
  line(198,248,198,267);
  const spring=[[198,267],[183,276],[213,291],[183,306],[213,321],[198,330]];
  c.beginPath();spring.forEach(([x,z],i)=>i?c.lineTo(x,z):c.moveTo(x,z));c.stroke();line(198,330,198,344);
  line(163,344,233,344);for(let x=169;x<234;x+=16) line(x,344,x-10,356);
  arrow(297,174,297,265,true);text('z',273,158,30);
  text('COMPLIANT TRANSLATION',44,384,30);
  text('ROTATION RESTRAINED',420,115,32);
  c.strokeRect(tip-20,y+16,42,9);arrow(tip,281,tip,y+32);
  text('DRAW POINT',1514,264,27,'right');
  text(cartridge?'RECTANGULAR / b ACROSS, h VERTICAL':'RECTANGULAR STRIP / b, h',905,260,29,'center');
 } else {
  if(rootFixture==='flexure') {
   c.strokeRect(354,184,66,66);line(328,164,410,240);line(328,265,410,192);
   line(319,161,319,267);
  } else {
   c.fillRect(354,164,66,111);
   for(let z=174;z<282;z+=18) line(323,z+12,354,z-12);
  }
  text('TRANSLATION LOCKED',45,374,30);text(rootFixture==='flexure'?'ROTATIONAL FLEXURE':'ROTATION RESTRAINED',420,115,32);
  const a=root+(tip-root)*.77,force=root+(tip-root)*.50,light=root+(tip-root)*.96;
  c.fillStyle='#bd8846';c.fillRect(a-20,y-38,40,76);c.strokeRect(a-20,y-38,40,76);c.fillStyle='#233b43';
  text('M',a+49,y-31,32,'center');line(a+21,y-29,a+32,y-29);
  line(root,132,root,163);arrow(root,137,a,137,true);text('a',(root+a)/2,114,30,'center');
  arrow(force,274,force,y+15);text('AIR',force,287,26,'center');
  c.strokeStyle='#287a78';line(light,y-52,light,y+49);c.strokeStyle='#233b43';
  text('OPTICAL PLANE',1452,369,28,'center');line(light,y+49,1510,349);
  text('ROUND ROD / d',845,260,28,'center');
 }
 line(40,412,1760,412);
 words.slice(1).forEach((s,i)=>text(s,42,453+i*57,i===0?38:32));
}

export function drawLegacyPlate(c,compact=false) {
 const {text,line,arrow}=ink(c),words=plateLegends.legacy;
 text(compact?'NJU / FB-08M    FLEXIBLE THREADS + ROLLER CUFFS':words[0],30,29,34);
 const left=84,right=553,y=142;
 c.fillStyle='#bd8846';c.fillRect(left,y-5,right-left,10);c.fillStyle='#233b43';
 for(const [x,label] of [[204,'S1'],[432,'S2']]) {
  line(x,85,x,y+7);line(x-27,84,x+27,84);text(label,x,64,25,'center');
  c.strokeRect(x-17,y-14,34,28);line(x+17,y-14,x+30,y-28);
 }
 text('FREE',left,116,24,'center');text('FREE',right,116,24,'center');
 arrow(122,194,122,y+9);arrow(320,194,320,y+9);
 text('END',122,208,23,'center');text('CENTRE',320,208,23,'center');
 text('CUFF ROTATION / LOCK - OPEN',310,247,23,'center');
 line(603,59,603,249);
 words.slice(1).forEach((s,i)=>text(s,627,73+i*41,27));
}
