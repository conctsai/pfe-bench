import {createStage,THREE,project} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {SCOPE,KNOBS,SWITCHES,SOURCE_A,SOURCE_B,PICKUP,CURSOR} from './geometry.js';
import {CRT,featuresFromImage} from './crt-raster.js';
import {composeCrtImage} from './crt-display.js';
import {copyObserverCanvas,locateGraticule} from './camera-observation.js';
import {TIMES,VOLTS,settings} from './physics.js';
import {addCapacitorModule} from '../rlc-capacitor/assets.js';
export const FRONT={horizontal:8,vertical:9,zoom:2.15,target:[60,-70,120]};
export function makeRlcRenderer(canvas,s,world,renderSize){
 const capacitor=s.task==='rlc-capacitor';
 const st=createStage(canvas,renderSize?{renderSize}:undefined),{root,box,cylinder,materials:m,texture,panel,register}=st,h=hardware(st),knobs={},buttons={};
 const painted={buttons:{}};const cameraCopy=canvas&&canvas.dataset?.ulabBuildOnly!=='1'?document.createElement('canvas'):null;let observerFrame=null;
 st.scene.children.find(o=>o.isDirectionalLight)?.target.position.set(0,0,100);
 const dark=new THREE.MeshStandardMaterial({color:'#25333b',roughness:.65}),cream=new THREE.MeshStandardMaterial({color:s.instrument.kind==='analog'?'#d7d3bc':'#c4cdd2',roughness:.68});
 box(root,[1100,700,24],[0,70,-12],m.bench);
 // Rear support is an actual fixed bridge under the oscilloscope; sources fit below it.
 box(root,[340,150,10],[0,125,70],m.black);for(const x of [-155,155])box(root,[18,130,65],[x,125,32.5],m.black);
 function caseBody(center,size,color){const g=new THREE.Group();g.position.set(...center);g.rotation.x=Math.PI/2;root.add(g);h.housing(g,[size[0],size[2],size[1]],[0,0,0],color,5);return g;}
 caseBody(SCOPE.center,SCOPE.size,cream);box(root,[338,1,148],[0,-102,170],cream);
 for(const x of [-145,145])for(const y of [-70,170])cylinder(root,9,20,[x,y,85],m.rubber);
 for(const source of [SOURCE_A,SOURCE_B]){if(source===SOURCE_B)caseBody(source.center,source.size,dark);else{box(root,[150,180,6],[-92,-10,8],m.blue);box(root,[150,2,65],[-92,-101,42.5],m.blue);for(const x of [-166,-18])box(root,[2,178,65],[x,-10,42.5],m.blue);}for(const x of [-source.size[0]/2+12,source.size[0]/2-12])for(const y of [-60,60])cylinder(root,6,5,[source.center[0]+x,source.center[1]+y,2.5],m.rubber);}
 if(capacitor){
  caseBody(PICKUP.center,PICKUP.size,dark);box(root,[138,1,68],[245,-102,38],dark);box(root,[138,3,42],[245,-101,95],dark);
  void 0;
  // Only terminal identifiers and their physical connection map remain.
  void 0;
  // Neutral circuit connection table, not a worked inversion. Every arm has
  // an independent same-INPUT connection; no transfer function is printed.
  for(const [text,z]of [
   ['LINK       S         C+         C−',112],
   ['MEAS      Rs        X+         X−',106],
   ['REF       INPUT     INPUT       0',100],
   ['NEG         0         0       INPUT',94],
   ['CM        INPUT     INPUT     INPUT',88],
   ['X− / Rs    C+ / C−',80]
  ])h.print(root,text,[130,3.8],[245,-104,z],'#dce5e3','y');
 }
 // Ventilation slots and fasteners make rear/side views useful rather than empty shells.
 for(let j=0;j<18;j++){box(root,[1.5,100,.8],[-75+j*9,65,246.1],m.ink);box(root,[.8,2,72],[171.1,-25+j*10,175],m.ink);}
 for(const x of [-162,162])for(const z of [103,237])st.bolt(root,[x,-104,z],2,'y');
 for(const x of [-175,175]){box(root,[8,35,7],[x,58,237],m.black);cylinder(root,4,135,[x,75,170],m.black);}
 box(root,[350,7,8],[0,75,239],m.black);
 void 0;
 void 0;
 void 0;
 box(root,[116,4,94],SCOPE.screen,m.black);
 const screen=texture(CRT.width,CRT.height,()=>{});let raster=null;
 panel(root,SCOPE.grid,[-95,-107.1,180],screen,'y');
 box(root,[114,1,16],[-95,-106,129.5],m.black);
 const sweepDisplay=texture(1400,80,()=>{}),scaleDisplay=texture(1400,80,()=>{}),cursorDisplay=texture(1400,80,()=>{});
 for(const [tex,z]of [[sweepDisplay,134.5],[scaleDisplay,129.8],[cursorDisplay,124.8]])panel(root,[110,4.2],[-95,-107.3,z],tex,'y');
 if(capacitor)void 0;
 const knobLabel=(id,k)=>{
  if(k.kind){const vals=k.kind==='time'?TIMES:VOLTS,n=vals.length,a0=k.kind==='time'?-150:-90;
   vals.forEach((v,i)=>{const a=(a0+i*30)*Math.PI/180,x=k.p[0]+16*Math.sin(a),z=k.p[1]+16*Math.cos(a);h.print(root,String(v),[8,3.3],[x,-104.1,z],undefined,'y');const mark=box(root,[.4,.3,1.8],[k.p[0]+11.5*Math.sin(a),-104,k.p[1]+11.5*Math.cos(a)],m.ink);mark.rotation.y=a;});
   h.print(root,k.label,[43,4.5],[k.p[0],-104.2,237],undefined,'y');
  }else{const source=k.p[1]<80,dual=capacitor&&['focus','intensity'].includes(id),label=dual?(id==='focus'?'A':'B'):k.label;h.print(root,label,[source?31:35,source?3.3:3.7],[k.p[0],-104.2,k.p[1]+(dual?-11:11)],source?'#e1e7e7':undefined,'y');}
 };
 for(const [id,k]of Object.entries(KNOBS)){
  if(!capacitor&&PICKUP.trimIds.includes(id))continue;
  knobLabel(id,k);cylinder(root,2,6,[k.p[0],-103.5,k.p[1]],m.metal,'y');const knob=st.knob(root,[k.p[0],-108,k.p[1]],k.r,'y');const pointer=knob.children.at(-1);pointer.position.x=0;pointer.position.y=k.r*.58;pointer.scale.x=.12;pointer.scale.y=k.r*.68;knobs[id]=knob;register(id,knob,['turn']);
 }
 void 0;
 for(const [id,k]of Object.entries(SWITCHES)){
  if(!capacitor&&['calibration','cursor'].includes(id))continue;
  box(root,[21,4,10],[k.p[0],-103.2,k.p[1]],m.black);const b=new THREE.Group();b.position.set(k.p[0],-107,k.p[1]);root.add(b);box(b,[19,5,8],[0,0,0],m.black);register(id,b,['press']);
  const tex=texture(304,128,()=>{});panel(b,[17.5,6.5],[0,-2.6,0],tex,'y');buttons[id]=tex;h.print(root,k.label,[k.labelWidth??37,3.5],[k.p[0],-104,k.p[1]+9],k.p[1]<80?'#eff2eb':undefined,'y');
 }
 function utility(id,x,z,label){box(root,[25,4,10],[x,-103.2,z],m.black);const b=new THREE.Group();b.position.set(x,-107,z);root.add(b);box(b,[23,5,8],[0,0,0],m.black);register(id,b,['press']);const tex=texture(368,128,()=>{});panel(b,[21,6.5],[0,-2.6,0],tex,'y');buttons[id]=tex;h.print(root,label,[28,3.5],[x,-104,z+9],z<80?'#e1e7e7':undefined,'y');}
 utility('power',140,111,'POWER');utility('output',-145,25,'OUTPUT');if(s.instrument.kind==='digital')utility('run',-26,170,'ACQUIRE');
 function bnc(x,z,color){cylinder(root,4,7,[x,-104,z],m.metal,'y');cylinder(root,5.5,7,[x,-109,z],m.metal,'y');cylinder(root,3.5,3,[x,-114,z],color,'y');}
 bnc(-155,112,m.blue);bnc(-30,112,m.black);bnc(-25,16,m.blue);bnc(-70,16,m.black);bnc(-25,68,m.black);bnc(160,38,m.black);h.print(root,'CH1',[12,3],[-25,-103,28],'#e7edf0','y');h.print(root,'CH2',[12,3],[-70,-103,28],'#e7edf0','y');h.print(root,'IN',[10,3],[-25,-103,57],'#e7edf0','y');
 h.cable(root,[[-155,-117,112],[-181,-135,110],[-188,-145,55],[-170,-148,16],[-25,-148,16],[-25,-117,16]],m.blue,1.8);
 const probeLead=capacitor?[[-30,-117,112],[-14,-130,92],[0,-96,83],[182,-86,85],[292,-85,98],[329,-108,85],[330,-126,59],[308,-117,55]]
  :[[-30,-117,112],[-16,-136,91],[-42,-150,62],[-68,-145,35],[-70,-117,16]];
 h.cable(root,probeLead,m.rubber,1.8);
 if(capacitor){
  bnc(184,16,m.black);bnc(184,55,m.blue);bnc(308,55,m.black);
  h.print(root,'PICKUPS',[22,3],[190,-104,27],'#e1e7e7','y');
  h.print(root,'INPUT',[19,3],[190,-104,66],'#e1e7e7','y');
  h.print(root,'CH2 OUT',[23,3],[304,-104,66],'#e1e7e7','y');
  h.cable(root,[[-70,-117,16],[-72,-138,19],[-15,-228,18],[156,-228,18],[180,-148,19],[184,-117,16]],m.rubber,1.8);
  h.cable(root,[[-25,-117,68],[-2,-128,67],[5,-165,22],[174,-193,22],[194,-135,35],[184,-117,55]],m.blue,1.6);
 }h.cable(root,[[160,-117,38],[185,-150,38],[180,-185,26],[-8,-185,26],[-7,-135,68],[-25,-117,68]],m.rubber,1.8);
 // RLC board: separate coil, capacitor, shunt and native terminals beneath an open top.
 const copper=new THREE.MeshStandardMaterial({color:'#b66a38',metalness:.65,roughness:.38});
 cylinder(root,10,36,[-129,-48,31],m.black,'x');
 for(let j=0;j<30;j++)st.ring(root,10.1,11.5,.65,[-143+j*.95,-48,31],copper,'x');
 for(const x of [-150,-107]){box(root,[5,34,5],[x,-48,15],m.black);box(root,[4,5,16],[x,-48,24],m.black);}
 if(capacitor)addCapacitorModule(st,s.instrument.package);
 else{box(root,[24,18,30],[-77,-48,28],m.white);h.print(root,(s.circuit.C*1e6).toFixed(3)+' µF',[22,5],[-77,-57.1,30],undefined,'y');}
 box(root,[23,8,9],[-37,-48,21],m.white);h.print(root,'100.0 Ω',[22,4],[-37,-52.1,22],undefined,'y');
 for(const p of [[-151,-48,31],[-106,-48,31],...(!capacitor?[[-89,-48,20],[-65,-48,20]]:[]),[-49,-48,20],[-25,-48,20]])cylinder(root,2,5,p,m.metal,'x');
 h.cable(root,[[-151,-48,31],[-157,-70,31],[-157,-85,20]],m.blue,1.1);
 if(!capacitor){
  h.cable(root,[[-106,-48,31],[-99,-48,31],[-96,-48,20],[-89,-48,20]],m.rubber,1.1);
  h.cable(root,[[-65,-48,20],[-59,-48,20],[-49,-48,20]],m.rubber,1.1);
 }
 h.cable(root,[[-25,-48,20],[-25,-78,20],[-130,-78,20]],m.rubber,1.1);
 box(root,[45,14,1],[-128,-78,12],m.black);h.print(root,capacitor?'COIL':'L + R UNKNOWN',[43,5],[-128,-78,12.6],'#ebf0ec','z');
 void 0;
 h.print(root,capacitor?'CAP X  •  Rs 100.0 Ω':`C ${(s.circuit.C*1e6).toFixed(3)} µF  •  Rs 100.0 Ω`,[140,4],[-92,-103,45],'#ebf0ec','y');
 void 0;
 h.print(root,'50 Ω OUTPUT',[65,3],[110,-103,12],'#e1e7e7','y');
 box(root,[143,2,13],[80,-102,55],m.ink);const counter=texture(1430,130,()=>{});panel(root,[140,11],[80,-103.1,55],counter,'y');
 box(root,[125,2,13],[-95,-102,55],m.ink);const resistanceDisplay=texture(1250,130,()=>{});panel(root,[122,11],[-95,-103.1,55],resistanceDisplay,'y');
 function drawText(tex,text,color){if(!tex)return;const c=tex.canvas.getContext('2d');c.fillStyle='#172126';c.fillRect(0,0,c.canvas.width,c.canvas.height);c.fillStyle=color;c.textAlign='center';c.textBaseline='middle';c.font=Math.round(c.canvas.height*.56)+'px monospace';c.fillText(text,c.canvas.width/2,c.canvas.height/2,c.canvas.width-14);tex.texture.needsUpdate=true;}
 function cursorReadout(){
  const axis=capacitor?s.switches.cursor:'OFF';
  if(axis==='OFF')return {axis,a:null,b:null};
  return {axis,a:Number(s.cursors[axis][0].toFixed(2)),b:Number(s.cursors[axis][1].toFixed(2))};
 }
 function drawScreen(){
  raster=composeCrtImage(world.traces(),{kind:s.instrument.kind,power:s.power,focus:s.knobs.focus,intensity:s.knobs.intensity,cursor:cursorReadout()});
  if(!screen)return;
  const c=screen.canvas.getContext('2d'),image=c.createImageData(CRT.width,CRT.height);
  if(image?.data){image.data.set(raster.pixels);c.putImageData(image,0,0);}
  screen.texture.needsUpdate=true;
 }
 function update(){for(const [id,k]of Object.entries(KNOBS)){if(!knobs[id])continue;let angle;if(k.kind){const idx=Math.round(s.knobs[id]);angle=((k.kind==='time'?-150:-90)+30*idx)*Math.PI/180;}else angle=(capacitor&&['focus','intensity'].includes(id)?s.cursorShaft[id==='focus'?0:1]:id in s.shaftTurns?s.shaftTurns[id]:s.knobs[k.link??id]/k.rate)*Math.PI*2;h.spin(knobs[id],-angle);}
  for(const [id,tex]of Object.entries(buttons)){const text=id==='power'?(s.power?'ON':'OFF'):id==='output'?(s.output?'ON':'OFF'):id==='run'?(s.running?'RUN':'STOP'):s.switches[id];painted.buttons[id]=text;drawText(tex,text,id==='power'&&s.power?'#a4ee80':'#e5e6df');}
  painted.frequency=`${s.knobs.frequency.toFixed(1).padStart(7)} Hz`;painted.resistance=`${s.knobs.resistance.toFixed(1)} Ω ADD`;
  drawText(counter,painted.frequency,'#b6f09d');drawText(resistanceDisplay,painted.resistance,'#b6f09d');
  const acquisition=!s.power?'OFF':s.capture?.held?'WAIT / HOLD':s.instrument.kind==='digital'&&!s.running?'STOP':s.capture?.revision!==s.acquisitionRevision?'PERSIST':s.capture?.triggered?'TRIG':'AUTO';
  const cfg=settings(s),cur=cursorReadout(),signed=v=>(v>=0?'+':'')+v.toFixed(2);
  painted.acquisition=`${s.switches.mode} ${acquisition}  ${s.capture?.link??'MEAS'} / ${s.capture?.point??s.switches.channel2}`;
  drawText(sweepDisplay,painted.acquisition,'#c8decf');
  painted.scales=s.power?`CH1 ${cfg.v1} V/div  CH2 ${cfg.v2} V/div  ${cfg.time} ms/div`:'';
  painted.cursor=!s.power?'':cur.axis==='OFF'?'CURSORS OFF':`${cur.axis}  A ${signed(cur.a)}   B ${signed(cur.b)}  div`;
  drawText(scaleDisplay,painted.scales,'#dbe3e7');drawText(cursorDisplay,painted.cursor,'#f0d9ec');drawScreen();
 }
 // Author readback of physical panel markings only. No gains, circuit values,
 // fitted amplitudes or inferred impedances are exposed here.
 function visibleReadout(center,size,minHeight){
  if(!displayedView)return false;
  const [x,y,z]=center,points=[[x,y,z],...[-.45,.45].flatMap(a=>[-.4,.4].map(b=>[x+a*size[0],y,z+b*size[1]]))],uv=points.map(p=>project(displayedView,p));
  if(uv.some(p=>p.x<0||p.x>1||p.y<0||p.y>1))return false;
  const width=renderSize?.[0]??1280,height=renderSize?.[1]??720,ph=(Math.max(...uv.map(p=>p.y))-Math.min(...uv.map(p=>p.y)))*height,pw=(Math.max(...uv.map(p=>p.x))-Math.min(...uv.map(p=>p.x)))*width;
  if(ph<minHeight||pw<minHeight*size[0]/size[1]*.7)return false;
  return points.every((p,i)=>{const hit=st.focus(uv[i].x,uv[i].y);return hit&&Math.hypot(...hit.map((v,j)=>v-p[j]))<1.5;});
 }
 function readControl(id){
  if(!(id in painted.buttons))return null;
  const p=SWITCHES[id]?.p??({power:[140,111],output:[-145,25],run:[-26,170]})[id];
  if(!p||!visibleReadout([p[0],-109.6,p[1]],[id in SWITCHES?17.5:21,6.5],8))throw Error('Control state is not visibly readable: '+id);
  return painted.buttons[id];
 }
 function readPanel(instrument){
  if(painted.frequency===undefined)throw Error('No rendered panel markings');
  if(instrument==='source'){
   if(!visibleReadout([80,-103.1,55],[140,11],18))throw Error('Source counter is not visibly readable');
   return {frequency:parseFloat(painted.frequency)};
  }
  if(instrument==='tray'){
   if(!visibleReadout([-95,-103.1,55],[122,11],18))throw Error('Tray counter is not visibly readable');
   return {resistance:parseFloat(painted.resistance)};
  }
  if(instrument!=='scope')throw Error('Request one visible instrument, not a global panel');
  if(![134.5,129.8,124.8].every(z=>visibleReadout([-95,-107.3,z],[110,4.2],16)))throw Error('Scope readouts are not visibly readable');
  const scale=painted.scales.match(/CH1 ([\d.]+) V\/div\s+CH2 ([\d.]+) V\/div\s+([\d.]+) ms\/div/),cur=painted.cursor.match(/^([XY])\s+A ([+-]?[\d.]+)\s+B ([+-]?[\d.]+)\s+div$/),acq=painted.acquisition.match(/^(TIME|XY)\s+(.+?)\s+(MEAS|REF|NEG|CM)\s*\/\s*(SENSE|CAP)$/);
  if(!scale||!acq)throw Error('Scope readout is off or unreadable');
  return {v1:Number(scale[1]),v2:Number(scale[2]),time:Number(scale[3]),cursor:cur?{axis:cur[1],a:Number(cur[2]),b:Number(cur[3])}:{axis:'OFF',a:null,b:null},acquisition:{mode:acq[1],status:acq[2],link:acq[3],point:acq[4]}};
 }
 function audit(){
  root.updateWorldMatrix(true,true);let minimum=Infinity,count=0;
  root.traverse(o=>{if(o.geometry?.type!=='TubeGeometry')return;count++;const a=o.geometry.attributes.position,p=new THREE.Vector3();for(let j=0;j<a.count;j++){p.fromBufferAttribute(a,j).applyMatrix4(o.matrixWorld);minimum=Math.min(minimum,p.z);}});
  let cameraReadable=false,cameraChannels=0;
  if(observerFrame)try{const observed=featuresFromImage(locateGraticule(observerFrame));cameraReadable=true;cameraChannels=Number(!!observed.ch1)+Number(!!observed.ch2);}catch{}
  return {cable_meshes:count,minimum_cable_height_mm:minimum,cable_bench_penetration_mm:Math.max(0,-minimum),observer_frame_readable:cameraReadable,observer_channels_visible:cameraChannels};
 }
 let displayedView=null;
 function readGraticule(){
  if(!displayedView||painted.buttons.power!=='ON'||painted.buttons.mode!=='TIME')throw Error('No displayed TIME graticule');
  if(cameraCopy){if(!observerFrame)throw Error('No delivered observer frame');return featuresFromImage(locateGraticule(observerFrame));}
  const p=project(displayedView,[-145,-107.1,220]),q=project(displayedView,[-45,-107.1,140]),r=project(displayedView,[-150,-107.3,122]);
  const width=renderSize?.[0]??1280,height=renderSize?.[1]??720;
  if([p,q,r].some(v=>v.x<0||v.x>1||v.y<0||v.y>1)||Math.abs(q.x-p.x)*width<CRT.width||Math.abs(q.y-p.y)*height<CRT.height)throw Error('Author placement aid requires the full native raster and readout in view');
  if(s.instrument.kind==='analog'&&s.knobs.focus<.999)throw Error('Pixel placement requires a focused visible trace');
  // No-GPU unit verification only. The browser branch above has no access to
  // this native image or the CRT texture: it must use the delivered camera.
  if(canvas&&canvas.dataset?.ulabBuildOnly!=='1')throw Error('Cannot read the delivered observer frame');
  return featuresFromImage(raster);
 }
 return {...st,readControl,readPanel,readGraticule,nativeRaster:()=>raster,audit,render(view){update();st.render(view);displayedView=structuredClone(view);if(cameraCopy)observerFrame=copyObserverCanvas(canvas,cameraCopy);}};
}
