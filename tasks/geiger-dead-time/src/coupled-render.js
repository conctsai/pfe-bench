import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {H,coupledClearance} from './coupled-geometry.js';
import {makeScope} from './scope-render.js';

export function makeCoupledRenderer(canvas,state,renderSize,readDisplay) {
 const stage=createStage(canvas,{renderSize}),h=hardware(stage);
 const {root,box,cylinder,ring,panel,texture,materials:m}=stage;
 const teal=stage.mat('#296761',.35,.45),ivory=stage.mat('#e5e9e5',.1,.7);
 const red=stage.mat('#ab4549',.2,.5),yellow=stage.mat('#d2ac38',.2,.5);
 const glass=stage.mat('#98b9b2',.05,.35);
 glass.transparent=true;glass.opacity=.12;glass.depthWrite=false;
 const label=(text,size,pos)=>h.print(root,text,size,pos,'#203f3b');
 box(root,[1320,580,28],[710,20,-14],m.bench);
 box(root,[1310,12,32],[710,307,-8],m.black);
 h.housing(root,H.counter.size,H.counter.center,teal,5);
 box(root,[464,374,2],[785,20,137],ivory);
 label('GM-240 / SCALER & HV SUPPLY',[415,12],[785,196,138.1]);
 h.housing(root,H.drive.size,H.drive.center,teal,4);
 box(root,[434,88,2],[323,-217,19],ivory);
 const caps={},dials={};
 for(const [id,pos] of Object.entries(H.controls)) {
  if(id.startsWith('scope'))continue;
  const p=[...pos],drive=['distance','shutter','aim'].some(s=>id.startsWith(s)),base=drive?20:138;
  if(['start','reset','power','input'].includes(id)) {
   cylinder(root,15,3,[p[0],p[1],base+1.5],m.metal);
   const cap=cylinder(root,12,5,p,id==='start'?teal:id==='input'?yellow:m.black);
   caps[id]=cap;stage.register(id,cap,['press']);
   h.print(cap,id==='start'?'START':id==='reset'?'ZERO':id==='input'?'IN':'I',
    [19,7],[0,0,2.6],'#ffffff');
   label(id==='input'?'GM / REF':id==='power'?'POWER':id==='reset'?'RESET':'START / STOP',
    [71,7],[p[0],p[1]-24,base+.1]);
  } else {
   cylinder(root,24,3,[p[0],p[1],base+1.5],m.metal);
   ring(root,23,25,2,[p[0],p[1],base+4],m.metal,'z');
   p[2]=base+10;
   const knob=h.dialKnob(root,p,22);dials[id]=knob;stage.register(id,knob,['turn']);
   const pitch=id==='gate'?'60 s/rev':id==='voltage'?'100 V/rev':id==='monitor'?'0 / 0.5 / 1 V / HV':
    id.startsWith('distance')?'20 mm/rev':id.startsWith('aim')?'15 deg/rev':'45 deg/rev';
   label(id==='gate'?'GATE':id==='voltage'?'HV SET':id==='monitor'?'MONITOR':
    `${id.endsWith('A')?'A':'B'} ${id.startsWith('distance')?'DIST':id.startsWith('aim')?'AIM':'IRIS'}`,
   [drive?69:100,7],[p[0],p[1]-34,base+.1]);
   label(pitch,[drive?69:102,6],[p[0],p[1]+33,base+.1]);
   for(let j=0;j<12;j++) {
    const angle=j*Math.PI/6;
    const tick=box(root,[.6,j%3?2:4,.1],[p[0]+28*Math.sin(angle),p[1]+28*Math.cos(angle),base+.2],m.ink);
    tick.rotation.z=-angle;
   }
  }
 }
 const [sx,sy,sz]=H.screen.center,[sw,sh]=H.screen.size;
 box(root,[sw+9,sh+9,3],[sx,sy,sz-2],m.black);
 const lcd=texture(1536,Math.round(1536*sh/sw),()=>{});
 panel(root,H.screen.size,H.screen.center,lcd);
 function drawLCD(r) {
  if(!lcd)return;
  const c=lcd.canvas.getContext('2d'),w=c.canvas.width,t=c.canvas.height;
  c.fillStyle=r.power?'#d4e8c5':'#7e9582';c.fillRect(0,0,w,t);
  c.fillStyle='#173b2d';c.textBaseline='middle';c.textAlign='left';
  if(!r.power){c.font=`${t*.15}px monospace`;c.fillText('POWER OFF',w*.25,t*.5);lcd.texture.needsUpdate=true;return;}
  c.font=`600 ${t*.075}px monospace`;
  c.fillText(`INPUT ${r.input}`,w*.03,t*.07);
  c.textAlign='right';c.fillText(r.status,w*.97,t*.07);
  c.textAlign='left';c.font=`${t*.09}px monospace`;c.fillText('N / counts',w*.03,t*.23);
  c.textAlign='right';c.font=`600 ${t*.22}px monospace`;
  c.fillText(r.overflow?'OVERFLOW':String(r.count).padStart(8,'0'),w*.97,t*.27,w*.67);
  c.textAlign='left';c.font=`${t*.09}px monospace`;
  c.fillText(`T ${r.time.toFixed(2)} s`,w*.03,t*.47);
  c.textAlign='right';c.fillText(`SET ${r.gateSeconds} s`,w*.97,t*.47);
  c.textAlign='left';c.fillText(`CLOCK ${r.clockS.toFixed(2)} s`,w*.03,t*.61);
  c.textAlign='right';c.fillText(`HV SET ${r.voltageV} V`,w*.97,t*.61);
  c.textAlign='left';c.font=`600 ${t*.1}px monospace`;
  c.fillText(`MON ${r.monitorMode}  ${r.monitorV.toFixed(4)} V`,w*.03,t*.76);
  c.font=`${t*.064}px monospace`;
  c.fillText(`A ${r.distanceAmm.toFixed(1)} mm / IRIS ${r.shutterAdeg.toFixed(1)} deg / AIM ${r.aimAdeg.toFixed(1)} deg`,w*.03,t*.875,w*.94);
  c.fillText(`B ${r.distanceBmm.toFixed(1)} mm / IRIS ${r.shutterBdeg.toFixed(1)} deg / AIM ${r.aimBdeg.toFixed(1)} deg`,w*.03,t*.955,w*.94);
  lcd.texture.needsUpdate=true;
 }

 function boredDisk(parent,outer,inner,offset,depth,pos,material) {
  const shape=new THREE.Shape();shape.absarc(0,0,outer,0,2*Math.PI,false);
  const hole=new THREE.Path();hole.absarc(offset,0,inner,0,2*Math.PI,true);shape.holes.push(hole);
  const geo=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments:48});
  geo.translate(0,0,-depth/2);
  return stage.mesh(parent,geo,material,pos);
 }
 h.housing(root,H.base.size,H.base.center,teal,4);
 box(root,[332,240,2],[323,72,45],ivory);
 // Side windows surround, rather than intersect, the full carriage travel.
 for(const x of [161,485])box(root,[3,218,143],[x,72,120],glass);
 box(root,[322,3,143],[323,182,120],glass);
 for(const x of [161,485])for(const y of [-34,182]) {
  box(root,[8,8,157],[x,y,126],m.metal);
  stage.bolt(root,[x,y,205],3);
 }
 box(root,[334,16,8],[323,174,208],m.black);
 const [wx,wy,wz]=H.window;
 cylinder(root,22,144,[wx,wy,wz+73],m.metal);
 ring(root,10,25,5,[wx,wy,wz+2.5],m.black,'z');
 cylinder(root,10,.2,[wx,wy,wz+.15],m.white);
 for(const z of [232,305]) {
  ring(root,22.3,28,8,[wx,wy,z],m.black,'z');
  box(root,[18,75,10],[wx,127,z],m.black);
  box(root,[16,18,95],[wx,174,257],m.metal);
 }
 cylinder(root,25,8,[wx,wy,339],m.black);
 label('G-M / END WINDOW',[122,9],[323,72,344]);
 label('SEALED CELL',[150,8],[323,-39,46]);
 const carriages=[],rotors=[],gimbals=[];
 for(const [id,sign,color] of [['A',-1,red],['B',1,yellow]]) {
  const x=wx+sign*H.sourceOffset,carriage=new THREE.Group();
  root.add(carriage);carriage.position.set(x,wy,wz-state['distance'+id+'mm']);
  const gimbal=new THREE.Group();carriage.add(gimbal);gimbals.push([id,sign,gimbal]);
  const sleeve=boredDisk(gimbal,H.pivotOuterRadius,H.pivotBoreRadius,0,12,[0,0,0],m.metal);
  sleeve.rotation.x=Math.PI/2;
  cylinder(carriage,H.pivotPinRadius,28,[0,0,0],m.steel,'y');
  for(const y of [-14,14])box(carriage,[6,3,24],[0,y,-10],m.metal);
  box(carriage,[6,28,3],[0,0,-22],m.metal);
  cylinder(gimbal,H.sourceRadius,.8,[0,0,2.8],color);
  ring(gimbal,8,10,1,[0,0,2.8],m.metal,'z');
  ring(carriage,H.collarInnerRadius,3.6,5,[0,18,0],m.metal,'z');
  boredDisk(gimbal,12,4,6,1,[-6,0,5.5],m.metal);
  boredDisk(gimbal,12,4,6,1,[-6,0,8.5],m.metal);
  const rotor=new THREE.Group();rotor.position.set(-6,0,7);gimbal.add(rotor);
  boredDisk(rotor,12,4,6,1,[0,0,0],m.black);
  cylinder(gimbal,4,.1,[0,0,H.activeHeight-.1],m.metal);
  cylinder(gimbal,H.activeRadius,.1,[0,0,H.activeHeight],color);
  stage.bolt(gimbal,[-6,0,9.3],1.7);
  cylinder(root,H.guideRadius,150,[x,wy+18,121],m.metal);
  for(const z of [48,195])box(root,[15,12,4],[x,wy+18,z],m.black);
  cylinder(root,1.8,150,[x-14,wy+18,121],m.steel);
  for(let j=0;j<60;j++)ring(root,1.8,2.2,.5,[x-14,wy+18,48+j*2.4],m.steel,'z');
  for(let d=25;d<=120;d+=5) {
   box(root,[d%10?4:7,.5,.5],[x+18,wy+18,wz-d],m.ink);
   if(d%20===0)h.print(root,String(d),[10,5],[x+26,wy+18,wz-d],'#203f3b','y');
  }
  carriages.push([id,carriage]);rotors.push([id,rotor]);
 }
 const hvTerminal=h.terminal(root,[573,25,138],m.black);
 const probeTerminal=h.terminal(root,[323,65,344],m.black);
 h.cable(root,[probeTerminal,[450,122,354],[526,102,252],hvTerminal],m.rubber,2.8);
 const refTerminal=h.terminal(root,[574,-106,138],yellow);
 box(root,[35,34,18],[524,-150,15],m.metal);
 label('1 kHz',[32,6],[524,-156,24.2]);
 const clockPort=h.terminal(root,[524,-139,24],yellow);
 h.cable(root,[refTerminal,[552,-127,82],[543,-132,36],clockPort],m.rubber,2);
 for(const [y,value] of [[-28,'0.5000 V'],[-74,'1.0000 V']]) {
  box(root,[35,34,18],[524,y,15],m.metal);
  label(value,[32,6],[524,y,24.2]);
  const port=h.terminal(root,[524,y+10,24],yellow);
  const input=h.terminal(root,[574,y,138],yellow);
  h.cable(root,[port,[546,y+10,34],[548,y,98],input],m.rubber,1.3);
 }
 for(const [x,edge,endX] of [[158,96,218],[488,500,428]]) {
  const terminal=h.terminal(root,[x,-171,20],m.black);
  const port=h.terminal(root,[endX,30,49],m.black);
  h.cable(root,[terminal,[edge,-170,32],[edge,-112,32],
   [edge,-55,52],[endX,-55,52],port],m.rubber,2);
 }
 // Traceable component ratings, independent of the unknown recovery time.
 const cert=readDisplay().certificate;
 box(root,[530,76,1.6],[802,-228,1.2],ivory);
 const plate=(v,y)=>label(v,[506,7],[802,-228+y,2.1]);
 plate(`HV PROBE: Vout/Vin = ${cert.dividerRatio.toFixed(9)}`,26);
 plate(`GM: K=${cert.kneeV.toFixed(3)} V  P=${cert.plateauV.toFixed(3)} V  S=${cert.slopeV.toFixed(3)} V`,14);
 plate('EFF clamp((U-K)/(P-K),0,1)^2 | RECOVERY exp((950 V-U)/S)',2);
 plate('A t1/2=3240 s | B t1/2=9360 s | IRIS 1 mm: A 2.5/mm, B 3.8/mm',-10);
 plate('SPOT r=0.5 mm | WINDOW r=10 mm | OFFSET 35 mm | IRIS r=4 mm e=6 mm',-22);
 const scope=makeScope(stage,h,readDisplay);
 let last='',maxPenetration=0;
 function sync() {
  const r=readDisplay(),key=JSON.stringify(r);
  if(key!==last){drawLCD(r);last=key;}
  scope.sync(state,r);
  for(const [id,g] of carriages)g.position.z=wz-state['distance'+id+'mm'];
  for(const [id,g] of rotors)g.rotation.z=(90-state['shutter'+id+'deg'])*Math.PI/180;
  for(const [id,sign,g] of gimbals)g.rotation.y=-sign*state['aim'+id+'deg']*Math.PI/180;
  for(const [id,knob] of Object.entries(dials)) {
   const turns=id==='gate'?state.gateSeconds/60:id==='monitor'?state.monitorMode/4:
    id==='voltage'?state.voltageV/100:id.startsWith('distance')?state[id+'mm']/20:
     state[id+'deg']/(id.startsWith('aim')?15:45);
   h.spin(knob,-turns*2*Math.PI);
  }
  for(const [id,cap] of Object.entries(caps)) {
   const down=id==='power'?state.power:id==='start'?state.running:id==='input'?state.input==='REF':false;
   cap.position.z=H.controls[id][2]-(down?1.5:0);
  }
  const clear=coupledClearance(state);
  const rotorGap=Math.min(...rotors.map(([,g])=>Math.min(g.position.z-.5-6,8-g.position.z-.5)));
  maxPenetration=Math.max(maxPenetration,0,-clear.minimum,-rotorGap);
 }
 const render=stage.render;
 return {...stage,render(view){sync();render(view);},audit(){return {
  clearance_mm:coupledClearance(state),max_recorded_penetration:maxPenetration,
  source_travel_mm:[25,120],shutter_travel_deg:[0,90],aim_travel_deg:[-65,65],
  scope:'Swept dial caps, pressed buttons, iris/cover gaps, guide bores, carriage travel, source window and floor. Fixed fasteners and bonded cable endpoints excluded.'
 };}};
}
