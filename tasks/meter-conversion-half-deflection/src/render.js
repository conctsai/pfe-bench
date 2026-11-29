import {createStage, THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G, FRONT} from './geometry.js';

export {FRONT};

export function meterView() {
 return {horizontal:0, vertical:78, zoom:3.9, target:[570,40,78]};
}
export function standardView() {
 return {horizontal:0, vertical:78, zoom:4.1, target:[275,45,70]};
}
export function wiringView() {
 return {horizontal:0, vertical:83, zoom:1.65, target:[580,-90,55]};
}

export function makeRenderer(canvas, state, renderSize) {
 const s=createStage(canvas,{renderSize}), h=hardware(s);
 const {root,materials:m}=s;
 const series=state.variant==='voltmeter';
 const C={
  supply:[275,25,38], meter:[570,30,41], resistor:[870,25,38],
  switch:[570,-240,32],
  sp:[210,-80,66], sn:[350,-80,66],
  mp:[465,-75,72], mn:[675,-75,72],
  rp:[795,-75,66], rn:[945,-75,66],
  common:[505,-210,56], direct:[570,-210,56], converted:[635,-210,56],
  dial:[570,45,79.15], pivot:[570,5,82]
 };
 const red=s.mat('#b43a36',.12,.48);
 const navy=s.mat('#29485c',.45,.36);
 const ivory=s.mat('#f5f0dc',0,.77);
 const brass=s.mat('#ad9256',.72,.31);
 const green=s.mat('#2d805e',.15,.5);

 // All dimensions in mm. Feet finish at the bench top, z=4.
 s.box(root,[1050,650,30],[590,-65,-11],m.bench);
 s.box(root,[1040,9,25],[590,-386,-8],navy);
 h.print(root,'ELECTRICAL MEASUREMENTS',[240,12],[585,-355,4.3]);
 h.housing(root,[245,250,56],C.supply,navy);
 h.housing(root,[270,260,62],C.meter,m.black);
 h.housing(root,[240,250,56],C.resistor,navy);
 h.housing(root,[220,110,48],C.switch,m.black);

 // Thin inset faceplates remain clear of the rotary controls.
 s.box(root,[221,225,1],[275,25,66.5],ivory);
 s.box(root,[244,233,1],[570,30,72.5],ivory);
 s.box(root,[216,225,1],[870,25,66.5],ivory);
 s.box(root,[200,90,1],[570,-240,56.5],ivory);
 h.print(root,'DC SOURCE / STANDARDS',[184,11],[275,127,67.2]);
 h.print(root,'MOVING COIL',[162,11],[570,145,73.2]);
 h.print(root,series?'SERIES MULTIPLIER':'PARALLEL SHUNT',
  [188,11],[870,127,67.2]);
 h.print(root,'RANGE', [58,8],[535,-24,79.4]);
 h.print(root,series?`${G.voltTargetV.toFixed(3)} V`:
  `${(G.ampTargetUA/1000).toFixed(3)} mA`,
  [75,10],[610,-24,79.4]);

 // Native standards: values come only from the world's circuit state.
 function display(pos,size) {
  s.box(root,[size[0]+8,size[1]+8,3],[pos[0],pos[1],pos[2]-1.7],m.black);
  const tex=s.texture(768,384,()=>{});
  s.panel(root,size,pos,tex);
  let previous='';
  return lines=>{
   const signature=JSON.stringify(lines);
   if(!tex||signature===previous)return;
   previous=signature;
   const c=tex.canvas.getContext('2d'), w=tex.canvas.width, ht=tex.canvas.height;
   c.fillStyle='#cad8bb';c.fillRect(0,0,w,ht);
   const row=ht/lines.length;
   lines.forEach(([label,value],i)=>{
    const y=i*row;
    c.fillStyle='#34483b';c.textAlign='left';c.textBaseline='middle';
    c.font=`${Math.round(row*.22)}px sans-serif`;
    c.fillText(label,25,y+row*.27);
    c.font=`${Math.round(row*.45)}px monospace`;c.textAlign='right';
    c.fillText(value,w-24,y+row*.69,w-45);
    if(i){c.strokeStyle='#99aa90';c.beginPath();c.moveTo(18,y);c.lineTo(w-18,y);c.stroke();}
   });
   tex.texture.needsUpdate=true;
  };
 }
 const standards=display([275,53,70],[192,109]);
 const resistance=display([870,82,70],[179,49]);
 h.print(root,'0–6 V', [58,9],[262,-48,67.3]);
 h.print(root,'VOLTAGE',[77,10],[262,-61,67.3]);
 const voltage=h.dialKnob(root,[262,-17,72],22);
 s.register('voltage',voltage,['turn']);
 const power=h.toggle(root,[361,-28,69]);
 s.register('power',power.base,['press']);
 h.print(root,'POWER',[43,9],[361,-57,67.3]);
 const lamp=s.cylinder(root,3.4,1.4,[361,3,68],m.black);
 const lampOn=s.mat('#78c596',.1,.35);
 const rx=h.dialKnob(root,[870,5,72],27);
 s.register('resistance',rx,['turn']);
 h.print(root,'Rx  /  Ω',[90,11],[870,-41,67.3]);
 h.print(root,series?`0–${G.seriesMax} Ω`:`0–${G.shuntMax} Ω`,
  [116,9],[870,-57,67.3]);

 // Engraved circular knob graduations, physically outside the grips.
 function knobTicks(x,y,z,r) {
  for(let i=0;i<40;i++){
   const a=i*Math.PI/20, long=i%5===0;
   const tick=s.box(root,[long?4:2,.65,.2],
    [x+r*Math.cos(a),y+r*Math.sin(a),z],m.ink);
   tick.rotation.z=a;
  }
 }
 knobTicks(262,-17,67.3,29);
 knobTicks(870,5,67.3,35);

 // Open, recessed meter face. No glass obscures the actual moving hand.
 s.box(root,[238,178,5],[570,45,76.5],m.black);
 s.box(root,[226,166,.5],[570,45,79],ivory);
 const dial=s.texture(1130,830,c=>{
  const W=1130,H=830,scale=5;
  const xy=(x,y)=>[(x+113)*scale,(128-y)*scale];
  c.fillStyle='#f5f0dc';c.fillRect(0,0,W,H);
  const path=(radius,start,end)=>{
   c.beginPath();
   for(let i=0;i<=100;i++){
    const a=(start+(end-start)*i/100)*Math.PI/180;
    const p=xy(radius*Math.cos(a),5+radius*Math.sin(a));
    i?c.lineTo(...p):c.moveTo(...p);
   }
   c.stroke();
  };
  c.strokeStyle='#25323b';c.lineWidth=2.3;path(99,150,30);
  for(let d=0;d<=100;d+=2){
   const a=(150-1.2*d)*Math.PI/180,major=d%10===0;
   const p=xy(98*Math.cos(a),5+98*Math.sin(a));
   const q=xy((major?89:94)*Math.cos(a),5+(major?89:94)*Math.sin(a));
   c.lineWidth=major?3:1.8;c.beginPath();c.moveTo(...p);c.lineTo(...q);c.stroke();
   if(major){
    const t=xy(79*Math.cos(a),5+79*Math.sin(a));
    c.font='38px sans-serif';c.textAlign='center';c.textBaseline='middle';
    c.fillStyle='#17252e';c.fillText(String(d),...t);
   }
  }
  c.fillStyle='#3b4549';c.textAlign='center';c.font='24px sans-serif';
  c.fillText('DIVISIONS',...xy(0,48));
  c.font='20px sans-serif';c.fillText('DC    ⎓',...xy(0,35));
 });
 s.panel(root,[226,166],[570,45,79.3],dial);
 // Raised bezel only around the perimeter; needle never enters these rails.
 for(const x of [454,686])s.box(root,[6,178,8],[x,45,82],brass);
 for(const y of [-41,131])s.box(root,[226,6,8],[570,y,82],brass);
 const needle=new THREE.Group();needle.position.set(...C.pivot);root.add(needle);
 s.box(needle,[92,1.25,.6],[49,0,0],red);
 s.box(needle,[13,3,.9],[-10,0,0],m.black);
 s.cylinder(root,6,3,[570,5,82.5],m.black);
 s.cylinder(root,3.1,.7,[570,5,84.35],brass);
 h.print(root,'0–100',[58,8],[570,-10,79.45]);
 // Decorative zero-adjust screw is not an actionable control.
 s.bolt(root,[570,-69,73],4.5);
 h.print(root,'+', [9,9],[465,-53,73.3],'#9a2828');
 h.print(root,'−', [9,9],[675,-53,73.3]);

 // A real switching unit: fixed wiring and a moving selector, not disappearing leads.
 const selector=h.toggle(root,[570,-257,59]);
 s.register('route',selector.base,['press']);
 h.print(root,'DIRECT',[58,9],[518,-275,57.3]);
 h.print(root,'CONVERTED',[74,9],[627,-275,57.3]);
 h.print(root,series?'RANGE SELECTOR':'SHUNT SELECTOR',
  [152,9],[570,-230,57.3]);

 const terminals={};
 for(const [id,p] of Object.entries({
  sp:C.sp,sn:C.sn,mp:C.mp,mn:C.mn,rp:C.rp,rn:C.rn,
  common:C.common,direct:C.direct,converted:C.converted
 }))terminals[id]=h.terminal(root,p,['sn','mn','rn'].includes(id)?m.black:red);
 h.print(root,'+', [10,9],[210,-59,67.3],'#9a2828');
 h.print(root,'−', [10,9],[350,-59,67.3]);
 for(const [id,text] of [['common','C'],['direct','D'],['converted','X']]){
  const p=C[id];h.print(root,text,[10,8],[p[0],p[1]+15,57.3]);
 }
 // Each cable rises vertically from a binding post, then travels in free air.
 function lead(a,b,via,color=red) {
  const p=terminals[a],q=terminals[b];
  h.cable(root,[p,[p[0],p[1],p[2]+14],...via,
   [q[0],q[1],q[2]+14],q],color,2.2);
 }
 lead('sn','mn',[[350,-135,96],[415,-167,96],[675,-135,96]],m.black);
 if(series){
  lead('sp','direct',[[210,-170,105],[240,-325,105],[570,-325,105]]);
  lead('sp','rp',[[210,-112,128],[745,-112,128],[795,-112,116]]);
  lead('rn','converted',[[945,-165,102],[740,-185,102],[635,-180,90]]);
  lead('common','mp',[[485,-160,88],[465,-125,92]]);
 }else{
  lead('sp','mp',[[210,-117,108],[430,-117,108]]);
  lead('mp','converted',[[465,-120,126],[615,-145,126],[635,-175,92]]);
  lead('common','rp',[[505,-175,108],[750,-155,108],[795,-115,102]]);
  lead('mn','rn',[[675,-115,91],[915,-115,91]],m.black);
 }
 // Native switch contact diagram; only its contact arm changes with route.
 const diagram=s.texture(600,100,()=>{});
 s.panel(root,[108,18],[570,-190,57.35],diagram);
 let lastRoute=null;
 function updateSwitch(){
  if(lastRoute===state.route)return;lastRoute=state.route;
  if(!diagram)return;
  const c=diagram.canvas.getContext('2d');
  c.clearRect(0,0,600,100);c.strokeStyle='#27343d';c.lineWidth=4;
  const dot=(x,y)=>{c.beginPath();c.arc(x,y,7,0,Math.PI*2);c.stroke();};
  dot(70,65);dot(370,23);dot(530,65);
  c.beginPath();c.moveTo(70,65);
  c.lineTo(state.route==='converted'?519:359,state.route==='converted'?65:23);
  c.stroke();
  if(!series){
   c.font='22px sans-serif';c.fillStyle='#27343d';c.fillText('OPEN',320,95);
  }
  diagram.texture.needsUpdate=true;
 }

 let maximum=0;
 const needleBounds=new THREE.Box3();
 function recordClearance(){
  root.updateWorldMatrix(true,true);
  needleBounds.setFromObject(needle);
  const b=needleBounds;
  // Meter rail inside faces and dial surface, plus rotary underside clearances.
  const gaps=[
   b.min.x-457,683-b.max.x,b.min.y-(-38),128-b.max.y,b.min.z-79.3,
   voltage.position.z-3.5-67,rx.position.z-3.5-67
  ];
  maximum=Math.max(maximum,...gaps.map(g=>Math.max(0,-g)));
 }
 function update(){
  const finite=(v)=>Number.isFinite(v)?v:0;
  standards([
   ['SOURCE',`${finite(state.sourceV).toFixed(4)} V`],
   ['TOTAL CURRENT',`${finite(state.currentUA).toFixed(1)} µA`],
   ['LOAD TERMINALS',`${finite(state.terminalV).toFixed(4)} V`]
  ]);
  resistance([['RESISTANCE',`${finite(state.resistanceOhm).toFixed(1)} Ω`]]);
  // Clockwise viewed from above. Winding values are accumulated revolutions.
  h.spin(voltage,-2*Math.PI*finite(state.winding?.voltage));
  h.spin(rx,-2*Math.PI*finite(state.winding?.resistance));
  power.lever.rotation.x=state.power?-.28:.28;
  selector.lever.rotation.y=state.route==='converted'?.34:-.34;
  lamp.material=state.power?lampOn:m.black;
  needle.rotation.z=(150-120*finite(state.fraction))*Math.PI/180;
  updateSwitch();recordClearance();
 }
 update();
 return {
  ...s,
  render(view){update();s.render(view);},
  audit(){
   recordClearance();
   return {
    max_recorded_penetration:maximum,
    scope:'mm; moving needle against dial and bezel, rotary grips against faceplates. '+
     'Fixed binding-post/cable attachments and intentional switch/shaft joints excluded; '+
     'not a general scene collision audit.'
   };
  }
 };
}
