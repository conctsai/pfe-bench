import {createStage,THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {SCOPE,KNOBS,SWITCHES,SOURCE_A,SOURCE_B} from './geometry.js';
import {TIMES,VOLTS,settings} from './physics.js';
export const FRONT={horizontal:8,vertical:9,zoom:2.65,target:[0,-70,125]};
export function makeHysteresisRenderer(canvas,s,world,renderSize){
 const st=createStage(canvas,{renderSize}),{root,box,cylinder,materials:m,texture,panel,register}=st,h=hardware(st),knobs={},buttons={};
 st.scene.children.find(o=>o.isDirectionalLight)?.target.position.set(0,0,100);
 const dark=new THREE.MeshStandardMaterial({color:'#25333b',roughness:.65}),cream=new THREE.MeshStandardMaterial({color:s.instrument.kind==='analog'?'#d7d3bc':'#c4cdd2',roughness:.68});
 box(root,[1100,700,24],[0,70,-12],m.bench);
 // Rear support is an actual fixed bridge under the oscilloscope; sources fit below it.
 box(root,[340,150,10],[0,125,70],m.black);for(const x of [-155,155])box(root,[18,130,65],[x,125,32.5],m.black);
 function caseBody(center,size,color){const g=new THREE.Group();g.position.set(...center);g.rotation.x=Math.PI/2;root.add(g);h.housing(g,[size[0],size[2],size[1]],[0,0,0],color,5);return g;}
 caseBody(SCOPE.center,SCOPE.size,cream);box(root,[338,1,148],[0,-102,170],cream);
 for(const x of [-145,145])for(const y of [-70,170])cylinder(root,9,20,[x,y,85],m.rubber);
 for(const source of [SOURCE_A,SOURCE_B]){if(source===SOURCE_B)caseBody(source.center,source.size,dark);else{box(root,[150,180,6],[-92,-10,8],m.blue);box(root,[150,2,65],[-92,-101,42.5],m.blue);for(const x of [-166,-18])box(root,[2,178,65],[x,-10,42.5],m.blue);}for(const x of [-source.size[0]/2+12,source.size[0]/2-12])for(const y of [-60,60])cylinder(root,6,5,[source.center[0]+x,source.center[1]+y,2.5],m.rubber);}
 // Ventilation slots and fasteners make rear/side views useful rather than empty shells.
 for(let j=0;j<18;j++){box(root,[1.5,100,.8],[-75+j*9,65,246.1],m.ink);box(root,[.8,2,72],[171.1,-25+j*10,175],m.ink);}
 for(const x of [-162,162])for(const z of [103,237])st.bolt(root,[x,-104,z],2,'y');
 for(const x of [-175,175]){box(root,[8,35,7],[x,58,237],m.black);cylinder(root,4,135,[x,75,170],m.black);}
 box(root,[350,7,8],[0,75,239],m.black);
 h.print(root,s.instrument.kind==='analog'?'ULAB BH-A  •  ANALOG CRT':'ULAB BH-D  •  DIGITAL STORAGE',[124,5],[-95,-105,237],undefined,'y');
 h.print(root,'CH1: CURRENT   •   CH2: PICKUP / RC',[128,4],[-95,-105,128],undefined,'y');
 h.print(root,'XY: CH1 → X, CH2 → Y',[95,3.4],[-95,-107.2,224],'#d3dcd6','y');
 box(root,[116,4,94],SCOPE.screen,m.black);
 const screen=texture(1200,960,()=>{});panel(root,SCOPE.grid,[-95,-107.1,180],screen,'y');
 const knobLabel=(id,k)=>{
  if(k.kind){const vals=k.kind==='time'?TIMES:VOLTS,n=vals.length,a0=k.kind==='time'?-150:-90;
   vals.forEach((v,i)=>{const a=(a0+i*30)*Math.PI/180,x=k.p[0]+16*Math.sin(a),z=k.p[1]+16*Math.cos(a);h.print(root,String(v),[8,3.3],[x,-104.1,z],undefined,'y');const mark=box(root,[.4,.3,1.8],[k.p[0]+11.5*Math.sin(a),-104,k.p[1]+11.5*Math.cos(a)],m.ink);mark.rotation.y=a;});
   h.print(root,k.label,[43,4.5],[k.p[0],-104.2,237],undefined,'y');
  }else{const source=k.p[1]<80;h.print(root,k.label,[source?31:35,source?3.3:3.7],[k.p[0],-104.2,k.p[1]+11],source?'#e1e7e7':undefined,'y');}
 };
 for(const [id,k]of Object.entries(KNOBS)){
  knobLabel(id,k);cylinder(root,2,6,[k.p[0],-103.5,k.p[1]],m.metal,'y');const knob=st.knob(root,[k.p[0],-108,k.p[1]],k.r,'y');const pointer=knob.children.at(-1);pointer.position.x=0;pointer.position.y=k.r*.58;pointer.scale.x=.12;pointer.scale.y=k.r*.68;knobs[id]=knob;register(id,knob,['turn']);
 }
 h.print(root,'CCW: VAR     CW: CAL',[33,2.8],[50,-105,158],undefined,'y');
 for(const [id,k]of Object.entries(SWITCHES)){
  box(root,[21,4,10],[k.p[0],-103.2,k.p[1]],m.black);const b=new THREE.Group();b.position.set(k.p[0],-107,k.p[1]);root.add(b);box(b,[19,5,8],[0,0,0],m.black);register(id,b,['press']);
  const tex=texture(304,128,()=>{});panel(b,[17.5,6.5],[0,-2.6,0],tex,'y');buttons[id]=tex;h.print(root,k.label,[37,3.5],[k.p[0],-104,k.p[1]+9],k.p[1]<80?'#eff2eb':undefined,'y');
 }
 function utility(id,x,z,label){box(root,[25,4,10],[x,-103.2,z],m.black);const b=new THREE.Group();b.position.set(x,-107,z);root.add(b);box(b,[23,5,8],[0,0,0],m.black);register(id,b,['press']);const tex=texture(368,128,()=>{});panel(b,[21,6.5],[0,-2.6,0],tex,'y');buttons[id]=tex;h.print(root,label,[28,3.5],[x,-104,z+9],undefined,'y');}
 utility('power',140,111,'POWER');utility('output',-145,25,'OUTPUT');if(s.instrument.kind==='digital')utility('run',-26,170,'ACQUIRE');
 function bnc(x,z,color){cylinder(root,4,7,[x,-104,z],m.metal,'y');cylinder(root,5.5,7,[x,-109,z],m.metal,'y');cylinder(root,3.5,3,[x,-114,z],color,'y');}
 bnc(-155,112,m.blue);bnc(-30,112,m.black);bnc(-25,16,m.blue);bnc(-70,16,m.black);bnc(-25,68,m.black);bnc(160,38,m.black);h.print(root,'CH1',[12,3],[-25,-103,28],'#e7edf0','y');h.print(root,'CH2',[12,3],[-70,-103,28],'#e7edf0','y');h.print(root,'IN',[10,3],[-25,-103,57],'#e7edf0','y');
 h.cable(root,[[-155,-117,112],[-181,-135,110],[-188,-145,55],[-170,-148,16],[-25,-148,16],[-25,-117,16]],m.blue,1.8);
 h.cable(root,[[-30,-117,112],[-16,-136,91],[-42,-150,62],[-68,-145,35],[-70,-117,16]],m.rubber,1.8);h.cable(root,[[160,-117,38],[185,-150,38],[180,-185,10],[-8,-185,10],[-7,-135,68],[-25,-117,68]],m.rubber,1.8);
 // Toroidal sample: calibrated geometry and two independent 200-turn windings.
 const radius=s.coil.length/(2*Math.PI)*1000,w=s.coil.radialWidth*1000,height=s.coil.height*1000,center=[-95,-20,39];
 st.ring(root,radius-w/2,radius+w/2,height,center,m.metal,'z');
 for(const side of [-1,1]){box(root,[7,10,8],[-95+side*radius,-20,15],m.black);st.bolt(root,[-95+side*radius,-20,11.7],2);}
 function winding(turns,start,end,color){const points=[];for(let j=0;j<=turns*20;j++){const f=j/(turns*20),angle=start+(end-start)*f,phase=2*Math.PI*turns*f,c=Math.cos(phase),sn=Math.sin(phase),rr=radius+2*Math.sign(c)*Math.abs(c)**.25,z=21*Math.sign(sn)*Math.abs(sn)**.25;points.push(new THREE.Vector3(center[0]+rr*Math.cos(angle),center[1]+rr*Math.sin(angle),center[2]+z));}const material=new THREE.MeshStandardMaterial({color,metalness:.45,roughness:.4});st.mesh(root,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),turns*20,.14,6,false),material);return [points[0].toArray(),points.at(-1).toArray()];}
 const primary=winding(s.coil.N1,.10,Math.PI-.10,'#b95135'),secondary=winding(s.coil.N2,Math.PI+.10,2*Math.PI-.10,'#bba343');
 h.cable(root,[primary[0],[-58,-15,28],[-34,-80,28],[-25,-101,68]],m.rubber,.7);
 h.cable(root,[primary[1],[-132,-15,28],[-145,-71,18]],m.rubber,.7);
 h.cable(root,[secondary[0],[-136,-28,30],[-136,-77,23],[-81.5,-77,23]],m.blue,.7);
 h.cable(root,[secondary[1],[-55,-25,30],[-33,-40,23],[-33,-64,23]],m.blue,.7);
 box(root,[20,8,8],[-145,-75,18],m.white);h.print(root,'1 Ω',[18,3],[-145,-79.1,18],undefined,'y');
 box(root,[22,8,7],[-70,-77,20],m.white);box(root,[14,14,18],[-40,-64,23],m.white);h.print(root,'1 µF',[12,4],[-40,-71.1,23],undefined,'y');
 h.cable(root,[[-59,-77,20],[-51,-77,20],[-47,-64,23]],m.rubber,.7);h.cable(root,[[-47,-64,23],[-52,-86,20],[-70,-101,16]],m.rubber,.7);h.cable(root,[[-145,-71,18],[-145,-84,20],[-25,-84,20],[-25,-101,16]],m.blue,.7);h.cable(root,[[-145,-79,18],[-145,-88,12],[-25,-88,12]],m.rubber,.7);
 h.print(root,'N1 200   •   N2 200',[130,4],[-92,-103,70],'#ebf0ec','y');
 h.print(root,'l 0.200 m   •   A 100.0 mm²',[140,3.4],[-92,-103,45],'#ebf0ec','y');
 h.print(root,'Rs 1.000 Ω   C 1.000 µF',[65,3],[-120,-103,13],'#ebf0ec','y');
 h.print(root,'AC CURRENT DRIVER',[161,5],[80,-103,67],'#e1e7e7','y');
 box(root,[143,2,13],[80,-102,55],m.ink);const counter=texture(1430,130,()=>{});panel(root,[140,11],[80,-103.1,55],counter,'y');
 box(root,[125,2,13],[-95,-102,55],m.ink);const resistanceDisplay=texture(1250,130,()=>{});panel(root,[122,11],[-95,-103.1,55],resistanceDisplay,'y');
 function drawText(tex,text,color){if(!tex)return;const c=tex.canvas.getContext('2d');c.fillStyle='#172126';c.fillRect(0,0,c.canvas.width,c.canvas.height);c.fillStyle=color;c.textAlign='center';c.textBaseline='middle';c.font='70px monospace';c.fillText(text,c.canvas.width/2,c.canvas.height/2,c.canvas.width-14);tex.texture.needsUpdate=true;}
 function drawScreen(){if(!screen)return;const c=screen.canvas.getContext('2d'),w=1200,ht=960,dx=w/10,dy=ht/8;
  c.fillStyle=s.instrument.kind==='analog'?'#082319':'#101d27';c.fillRect(0,0,w,ht);if(s.instrument.kind==='digital'&&!s.power){screen.texture.needsUpdate=true;return;}c.lineWidth=1.4;c.strokeStyle='#356452';
  for(let x=0;x<=10;x++){c.beginPath();c.moveTo(x*dx,0);c.lineTo(x*dx,ht);c.stroke();}for(let y=0;y<=8;y++){c.beginPath();c.moveTo(0,y*dy);c.lineTo(w,y*dy);c.stroke();}
  c.strokeStyle='#62816e';c.lineWidth=2.5;c.beginPath();c.moveTo(0,4*dy);c.lineTo(w,4*dy);c.moveTo(5*dx,0);c.lineTo(5*dx,ht);c.stroke();c.lineWidth=1.3;
  for(let i=0;i<=50;i++){c.beginPath();c.moveTo(i*dx/5,4*dy-7);c.lineTo(i*dx/5,4*dy+7);c.stroke();}for(let i=0;i<=40;i++){c.beginPath();c.moveTo(5*dx-7,i*dy/5);c.lineTo(5*dx+7,i*dy/5);c.stroke();}
  if(s.power){c.save();c.beginPath();c.rect(0,0,w,ht);c.clip();const blur=(1-s.knobs.focus)*9;
   for(const trace of world.traces()){c.globalAlpha=trace.alpha*(.2+.75*s.knobs.intensity);c.strokeStyle=trace.color;c.lineWidth=s.instrument.kind==='analog'?2+blur*.35:2.5;c.shadowColor=trace.color;c.shadowBlur=s.instrument.kind==='analog'?2+blur:0;c.beginPath();trace.points.forEach(([x,y],i)=>{const px=(x+5)*dx,py=(4-y)*dy;if(i)c.lineTo(px,py);else c.moveTo(px,py);});c.stroke();if(trace.points.length&&trace.points.every(p=>Math.abs(p[0]-trace.points[0][0])+Math.abs(p[1]-trace.points[0][1])<.002)){const p=trace.points[0];c.fillStyle=trace.color;c.beginPath();c.arc((p[0]+5)*dx,(4-p[1])*dy,3,0,2*Math.PI);c.fill();}}c.restore();
   if(s.instrument.kind==='digital'){const cfg=settings(s),acq=s.switches.mode==='XY'?'FREE':s.capture.triggered?'TRIG':s.switches.triggerMode==='NORMAL'?'WAIT':'AUTO';c.fillStyle='#d3e4ec';c.font='23px monospace';c.textAlign='left';c.fillText(`${s.running?'RUN':'STOP'}  ${acq}  1024 / 12 bit  ${s.switches.mode}`,10,29);c.fillText(`CH1 ${cfg.v1} V/div   CH2 ${cfg.v2} V/div   ${cfg.time} ms/div`,10,ht-12);}
  }screen.texture.needsUpdate=true;
 }
 function update(){for(const [id,k]of Object.entries(KNOBS)){let angle;if(k.kind){const idx=Math.round(s.knobs[id]);angle=((k.kind==='time'?-150:-90)+30*idx)*Math.PI/180;}else angle=(id in s.shaftTurns?s.shaftTurns[id]:s.knobs[k.link??id]/k.rate)*Math.PI*2;h.spin(knobs[id],-angle);}
  for(const [id,tex]of Object.entries(buttons))drawText(tex,id==='power'?(s.power?'ON':'OFF'):id==='output'?(s.output?'ON':'OFF'):id==='run'?(s.running?'RUN':'STOP'):s.switches[id],id==='power'&&s.power?'#a4ee80':'#e5e6df');
  drawText(counter,`${s.knobs.frequency.toFixed(1)} Hz  ${s.knobs.amplitude.toFixed(3)} A`,'#b6f09d');drawText(resistanceDisplay,`${(s.knobs.resistance/1000).toFixed(1)} kΩ INT`,'#b6f09d');drawScreen();
 }
 return {...st,render(view){update();st.render(view);}};
}
