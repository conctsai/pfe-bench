import {createStage,THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {SCOPE,scopeKnobs,SWITCHES,SOURCE_A,SOURCE_B,SOURCE_CABLE,SOURCE_CABLE_RADIUS,PROBE1_CABLE,PROBE2_CABLE,CAP_PROBE2_CABLE,TERMINATED_PROBE2_CABLE} from './geometry.js';
import {TIMES,VOLTS,settings} from './physics.js';
import {nativePanel} from './calibration.js';
import {createNativeReadout} from './native-readout.js';
import {batchStaticFixtures} from './static-batch.js';
import {addCapacitorModule} from '../rlc-capacitor/assets.js';
export const FRONT={horizontal:8,vertical:9,zoom:2.15,target:[40,-70,118]};
export function makeRlcRenderer(canvas,s,world,renderSize){
 const capacitor=s.task==='rlc-capacitor',KNOBS=scopeKnobs(s.task,s.instrument.kind),limited=s.task==='rlc'&&s.instrument.kind==='analog';
 const st=createStage(canvas,renderSize?{renderSize}:undefined),{root,box,cylinder,materials:m,texture,panel,register}=st,h=hardware(st),knobs={},buttons={};
 const keyLight=st.scene.children.find(o=>o.isDirectionalLight);
 keyLight?.target.position.set(0,0,100);
 // Fixed fixture shadows do not depend on camera or acquired trace values.
 // Recompute them whenever a knob actually rotates; retain full native geometry.
 if(keyLight){keyLight.shadow.autoUpdate=false;keyLight.shadow.needsUpdate=true;}
 const knobAngles={},ridgeInstances=[];
 // Same 36 ridge meshes/transforms, one instanced draw per knob. This does not
 // simplify their geometry or ray-castable envelope; it avoids per-frame draw overhead.
 function instanceRidges(knob){
  const ridges=knob.children.slice(2,-1);if(ridges.length!==36)throw Error('Unexpected native knob ridge geometry');
  const mesh=new THREE.InstancedMesh(ridges[0].geometry,ridges[0].material,ridges.length);
  ridges.forEach((r,i)=>{r.updateMatrix();mesh.setMatrixAt(i,r.matrix);knob.remove(r);});
  mesh.instanceMatrix.needsUpdate=true;mesh.castShadow=true;mesh.receiveShadow=true;mesh.computeBoundingBox?.();mesh.computeBoundingSphere?.();knob.add(mesh);ridgeInstances.push(mesh);
 }
 const dark=new THREE.MeshStandardMaterial({color:'#25333b',roughness:.65}),cream=new THREE.MeshStandardMaterial({color:s.instrument.kind==='analog'?'#d7d3bc':'#c4cdd2',roughness:.68});
 box(root,[1100,700,24],[0,70,-12],m.bench);
 // Rear support is an actual fixed bridge under the oscilloscope; sources fit below it.
 box(root,[340,150,10],[0,125,70],m.black);for(const x of [-155,155])box(root,[18,130,65],[x,125,32.5],m.black);
 function caseBody(center,size,color){const g=new THREE.Group();g.position.set(...center);g.rotation.x=Math.PI/2;root.add(g);h.housing(g,[size[0],size[2],size[1]],[0,0,0],color,5);return g;}
 caseBody(SCOPE.center,SCOPE.size,cream);box(root,[338,1,148],[0,-102,170],cream);
 for(const x of [-145,145])for(const y of [-70,170])cylinder(root,9,20,[x,y,85],m.rubber);
 for(const source of [SOURCE_A,SOURCE_B]){if(source===SOURCE_B)caseBody(source.center,source.size,dark);else{box(root,[150,180,6],[-92,-10,8],m.blue);box(root,[150,2,65],[-92,-101,42.5],m.blue);for(const x of [-166,-18])box(root,[2,178,65],[x,-10,42.5],m.blue);}for(const x of [-source.size[0]/2+12,source.size[0]/2-12])for(const y of [-60,60])cylinder(root,6,5,[source.center[0]+x,source.center[1]+y,2.5],m.rubber);}
 if(limited){
  // Generator service annex shares the oscillator bus within the joined housing.
  // Its front-mounted potentiometers and their hit envelopes are the same meshes.
  caseBody([244,-10,40],[132,180,70],dark);box(root,[12,110,60],[176,-10,40],dark);
  for(const x of [190,298])for(const y of [-65,55])cylinder(root,6,5,[x,y,2.5],m.rubber);
  h.print(root,'RAMP / SINE CONVERTER',[122,5],[244,-103,67],'#e1e7e7','y');
  h.print(root,'90°/V   ·   COMPARATOR 0 V',[120,3.5],[244,-103,58],'#e1e7e7','y');
  h.print(root,'TRIANGLE → SINE / CMP → OUTPUT',[120,3],[244,-103,10],'#e1e7e7','y');
 }
 // Ventilation slots and fasteners make rear/side views useful rather than empty shells.
 for(let j=0;j<18;j++){box(root,[1.5,100,.8],[-75+j*9,65,246.1],m.ink);box(root,[.8,2,72],[171.1,-25+j*10,175],m.ink);}
 for(const x of [-162,162])for(const z of [103,237])st.bolt(root,[x,-104,z],2,'y');
 for(const x of [-175,175]){box(root,[8,35,7],[x,58,237],m.black);cylinder(root,4,135,[x,75,170],m.black);}
 box(root,[350,7,8],[0,75,239],m.black);
 h.print(root,s.instrument.kind==='analog'?'ULAB RLC-A  •  ANALOG CRT':'ULAB RLC-D  •  DIGITAL STORAGE',[124,5],[-95,-105,237],undefined,'y');
 h.print(root,capacitor?'CH1: INPUT   •   CH2: SENSE / CAP':'CH1: INPUT  •  CH2: SENSE / CAP / INPUT',[capacitor?128:138,4],[-95,-105,128],undefined,'y');
 if(!capacitor&&s.instrument.kind==='analog'){
  h.print(root,'BUFFERED · BASE CAL: CH1 ±3% / CH2 DC ±3%',[128,4.5],[-95,-105,231.5],undefined,'y');
  // Plaque fixed to the top lip of the source housing (bottom z=73).
  // The conditioner itself is enclosed in the scope; these are specifications.
  box(root,[160,3,32],[80,-102,89],dark);
  h.print(root,'CH2 TRACKING FOLLOWER',[153,4.5],[80,-103.6,85],'#e1e7e7','y');
  h.print(root,'10 nF  ·  22 µA  ·  ±10 V',[153,4],[80,-103.6,78],'#e1e7e7','y');
 }
 if(s.instrument.kind==='analog'){
 }
 h.print(root,'XY: CH1 → X, CH2 → Y',[95,3.4],[-95,-107.2,224],'#d3dcd6','y');
 box(root,[116,4,94],SCOPE.screen,m.black);
 const screen=texture(1200,960,()=>{});panel(root,SCOPE.grid,[-95,-107.1,180],screen,'y');
 const knobLabel=(id,k)=>{
  if(k.trim){
   h.print(root,k.label,[37,3.3],[k.p[0],-104.2,k.p[1]+20],'#e1e7e7','y');
   for(let i=0;i<=8;i++){
    const a=(-120+30*i)*Math.PI/180,x=k.p[0]+10*Math.sin(a),z=k.p[1]+10*Math.cos(a);
    const mark=box(root,[.35,.3,1.5],[x,-104,z],m.white);mark.rotation.y=a;
    if(i%4===0){const v=k.min+(k.max-k.min)*i/8;h.print(root,v.toFixed(1),[7,3],[k.p[0]+14*Math.sin(a),-104.2,k.p[1]+14*Math.cos(a)],'#e1e7e7','y');}
   }
  }else if(k.kind){const vals=k.kind==='time'?TIMES:VOLTS,n=vals.length,a0=k.kind==='time'?-150:-90;
   vals.forEach((v,i)=>{const a=(a0+i*30)*Math.PI/180,x=k.p[0]+16*Math.sin(a),z=k.p[1]+16*Math.cos(a);h.print(root,String(v),[8,3.3],[x,-104.1,z],undefined,'y');const mark=box(root,[.4,.3,1.8],[k.p[0]+11.5*Math.sin(a),-104,k.p[1]+11.5*Math.cos(a)],m.ink);mark.rotation.y=a;});
   h.print(root,k.label,[43,4.5],[k.p[0],-104.2,237],undefined,'y');
  }else{const source=k.p[1]<80;h.print(root,k.label,[source?31:35,source?3.3:3.7],[k.p[0],-104.2,k.p[1]+11],source?'#e1e7e7':undefined,'y');}
 };
 for(const [id,k]of Object.entries(KNOBS)){
  knobLabel(id,k);cylinder(root,2,6,[k.p[0],-103.5,k.p[1]],m.metal,'y');const knob=st.knob(root,[k.p[0],-108,k.p[1]],k.r,'y');const pointer=knob.children.at(-1);pointer.position.x=0;pointer.position.y=k.r*.58;pointer.scale.x=.12;pointer.scale.y=k.r*.68;instanceRidges(knob);knobs[id]=knob;register(id,knob,['turn']);
 }
 h.print(root,'CCW: VAR     CW: CAL',[33,2.8],[50,-105,158],undefined,'y');
 if(KNOBS.balance)h.print(root,'±20%   CW +',[31,3.5],[-18,-105,203],undefined,'y');
 if(KNOBS.compensation)h.print(root,'CW: C +',[28,3],[-18,-105,147],undefined,'y');
 for(const [id,k]of Object.entries(SWITCHES)){
  box(root,[21,4,10],[k.p[0],-103.2,k.p[1]],m.black);const b=new THREE.Group();b.position.set(k.p[0],-107,k.p[1]);root.add(b);box(b,[19,5,8],[0,0,0],m.black);register(id,b,['press']);
  const tex=texture(304,128,()=>{});panel(b,[17.5,6.5],[0,-2.6,0],tex,'y');buttons[id]=tex;h.print(root,k.label,[37,3.5],[k.p[0],-104,k.p[1]+9],k.p[1]<80?'#eff2eb':undefined,'y');
 }
 function utility(id,x,z,label){box(root,[25,4,10],[x,-103.2,z],m.black);const b=new THREE.Group();b.position.set(x,-107,z);root.add(b);box(b,[23,5,8],[0,0,0],m.black);register(id,b,['press']);const tex=texture(368,128,()=>{});panel(b,[21,6.5],[0,-2.6,0],tex,'y');buttons[id]=tex;h.print(root,label,[28,3.5],[x,-104,z+9],z<80?'#eff2eb':undefined,'y');}
 utility('power',140,111,'POWER');utility('output',-145,25,'OUTPUT');if(s.instrument.kind==='digital')utility('run',-26,170,'ACQUIRE');
 function bnc(x,z,color){cylinder(root,4,7,[x,-104,z],m.metal,'y');cylinder(root,5.5,7,[x,-109,z],m.metal,'y');cylinder(root,3.5,3,[x,-114,z],color,'y');}
 bnc(-155,112,m.blue);bnc(-30,112,m.black);bnc(-25,16,m.blue);bnc(-70,16,m.black);bnc(-25,68,m.black);bnc(160,38,m.black);h.print(root,'CH1',[12,3],[-25,-103,28],'#e7edf0','y');h.print(root,'CH2',[12,3],[-70,-103,28],'#e7edf0','y');h.print(root,'IN',[10,3],[-25,-103,57],'#e7edf0','y');
 h.cable(root,PROBE1_CABLE,m.blue,1.8);
 const probeLead=capacitor?CAP_PROBE2_CABLE:PROBE2_CABLE;
 h.cable(root,probeLead,m.rubber,1.8);h.cable(root,SOURCE_CABLE,m.rubber,SOURCE_CABLE_RADIUS);
 // RLC board: separate coil, capacitor, shunt and native terminals beneath an open top.
 const copper=new THREE.MeshStandardMaterial({color:'#b66a38',metalness:.65,roughness:.38});
 cylinder(root,10,36,[-129,-48,31],m.black,'x');
 for(let j=0;j<30;j++)st.ring(root,10.1,11.5,.65,[-143+j*.95,-48,31],copper,'x');
 for(const x of [-150,-107]){box(root,[5,34,5],[x,-48,15],m.black);box(root,[4,5,16],[x,-48,24],m.black);}
 if(capacitor)addCapacitorModule(st,s.instrument.package);
 else{box(root,[24,18,30],[-77,-48,28],m.white);h.print(root,'C',[22,5],[-77,-57.1,30],undefined,'y');}
 box(root,[23,8,9],[-37,-48,21],m.white);h.print(root,'100.0 Ω',[22,4],[-37,-52.1,22],undefined,'y');
 for(const p of [[-151,-48,31],[-106,-48,31],...(!capacitor?[[-89,-48,20],[-65,-48,20]]:[]),[-49,-48,20],[-25,-48,20]])cylinder(root,2,5,p,m.metal,'x');
 h.cable(root,[[-151,-48,31],[-157,-70,31],[-157,-85,20]],m.blue,1.1);
 if(!capacitor){
  h.cable(root,[[-106,-48,31],[-99,-48,31],[-96,-48,20],[-89,-48,20]],m.rubber,1.1);
  h.cable(root,[[-65,-48,20],[-59,-48,20],[-49,-48,20]],m.rubber,1.1);
 }
 h.cable(root,[[-25,-48,20],[-25,-78,20],[-130,-78,20]],m.rubber,1.1);
 box(root,[45,14,1],[-128,-78,12],m.black);h.print(root,capacitor?'COIL':'L + R UNKNOWN',[43,5],[-128,-78,12.6],'#ebf0ec','z');
 h.print(root,'SERIES RLC',[130,5],[-92,-103,70],'#ebf0ec','y');
 h.print(root,capacitor?'CAP X  •  Rs 100.0 Ω':'C  •  Rs 100.0 Ω',[140,4],[-92,-103,45],'#ebf0ec','y');
 h.print(root,'FUNCTION GENERATOR',[161,5],[80,-103,67],'#e1e7e7','y');
 h.print(root,'50 Ω OUTPUT',[65,3],[110,-103,12],'#e1e7e7','y');
 box(root,[143,2,13],[80,-102,55],m.ink);const counter=texture(1430,130,()=>{});panel(root,[140,11],[80,-103.1,55],counter,'y');
 box(root,[125,2,13],[-95,-102,55],m.ink);const resistanceDisplay=texture(1250,130,()=>{});panel(root,[122,11],[-95,-103.1,55],resistanceDisplay,'y');
 // Re-upload a native texture only when its actual displayed contents change.
 // Camera motion changes projection, not the physical panel or stored waveform.
 function drawText(tex,text,color){if(!tex||tex.lastText===text&&tex.lastColor===color)return;tex.lastText=text;tex.lastColor=color;const c=tex.canvas.getContext('2d');c.fillStyle='#172126';c.fillRect(0,0,c.canvas.width,c.canvas.height);c.fillStyle=color;c.textAlign='center';c.textBaseline='middle';c.font='70px monospace';c.fillText(text,c.canvas.width/2,c.canvas.height/2,c.canvas.width-14);tex.texture.needsUpdate=true;}
 let screenState=[];
 function drawScreen(){if(!screen)return;
  const next=[s.capture,s.power,s.running,s.switches.mode,s.switches.trace,s.switches.coupling1,s.switches.coupling2,s.switches.triggerMode,...['time','volts1','volts2','variable','balance','vertical','horizontal','focus','intensity'].map(k=>s.knobs[k])];
  if(next.every((v,i)=>v===screenState[i]))return;screenState=next;
  const c=screen.canvas.getContext('2d'),w=1200,ht=960,dx=w/10,dy=ht/8;
  c.fillStyle=s.instrument.kind==='analog'?'#082319':'#101d27';c.fillRect(0,0,w,ht);if(s.instrument.kind==='digital'&&!s.power){screen.texture.needsUpdate=true;return;}c.lineWidth=1.4;c.strokeStyle='#356452';
  for(let x=0;x<=10;x++){c.beginPath();c.moveTo(x*dx,0);c.lineTo(x*dx,ht);c.stroke();}for(let y=0;y<=8;y++){c.beginPath();c.moveTo(0,y*dy);c.lineTo(w,y*dy);c.stroke();}
  c.strokeStyle='#62816e';c.lineWidth=2.5;c.beginPath();c.moveTo(0,4*dy);c.lineTo(w,4*dy);c.moveTo(5*dx,0);c.lineTo(5*dx,ht);c.stroke();c.lineWidth=1.3;
  for(let i=0;i<=50;i++){c.beginPath();c.moveTo(i*dx/5,4*dy-7);c.lineTo(i*dx/5,4*dy+7);c.stroke();}for(let i=0;i<=40;i++){c.beginPath();c.moveTo(5*dx-7,i*dy/5);c.lineTo(5*dx+7,i*dy/5);c.stroke();}
  if(s.power){c.save();c.beginPath();c.rect(0,0,w,ht);c.clip();const blur=(1-s.knobs.focus)*9;
   for(const trace of world.traces()){c.globalAlpha=trace.alpha*(.2+.75*s.knobs.intensity);c.strokeStyle=trace.color;c.lineWidth=s.instrument.kind==='analog'?2+blur*.35:2.5;c.shadowColor=trace.color;c.shadowBlur=s.instrument.kind==='analog'?2+blur:0;c.beginPath();trace.points.forEach(([x,y],i)=>{const px=(x+5)*dx,py=(4-y)*dy;if(i)c.lineTo(px,py);else c.moveTo(px,py);});c.stroke();}c.restore();
   if(s.instrument.kind==='digital'){const cfg=settings(s),acq=s.switches.mode==='XY'?'FREE':s.capture.triggered?'TRIG':s.switches.triggerMode==='NORMAL'?'WAIT':'AUTO';c.fillStyle='#d3e4ec';c.font='23px monospace';c.textAlign='left';c.fillText(`${s.running?'RUN':'STOP'}  ${acq}  1024 / 12 bit  ${s.switches.mode}`,10,29);c.fillText(`CH1 ${cfg.v1} V/div   CH2 ${cfg.v2} V/div   ${cfg.time} ms/div`,10,ht-12);}
  }screen.texture.needsUpdate=true;
 }
 function update(){for(const [id,k]of Object.entries(KNOBS)){let angle;if(k.trim){angle=(-120+240*(s.knobs[id]-k.min)/(k.max-k.min))*Math.PI/180;}else if(k.kind){const idx=Math.round(s.knobs[id]);angle=((k.kind==='time'?-150:-90)+30*idx)*Math.PI/180;}else angle=(id in s.shaftTurns?s.shaftTurns[id]:s.knobs[k.link??id]/k.rate)*Math.PI*2;if(knobAngles[id]!==angle){h.spin(knobs[id],-angle);knobAngles[id]=angle;if(keyLight)keyLight.shadow.needsUpdate=true;}}
  for(const [id,tex]of Object.entries(buttons))drawText(tex,id==='power'?(s.power?'ON':'OFF'):id==='output'?(s.output?'ON':'OFF'):id==='run'?(s.running?'RUN':'STOP'):s.switches[id],id==='power'&&s.power?'#a4ee80':'#e5e6df');
  const panelValues=nativePanel(s);
  drawText(counter,`${panelValues.frequency.toFixed(1).padStart(7)} Hz`,'#b6f09d');drawText(resistanceDisplay,`${panelValues.addedResistance.toFixed(1)} Ω ADD`,'#b6f09d');drawScreen();
 }
 // Preserve exact fixture geometry while reducing software-WebGL draw calls.
 if(limited)batchStaticFixtures(root);
 const native=createNativeReadout(s,st,canvas,()=>world.traces());
 return {...st,native,render(view){update();st.render(view);},destroy(){ridgeInstances.forEach(m=>m.dispose());st.destroy();}};
}
