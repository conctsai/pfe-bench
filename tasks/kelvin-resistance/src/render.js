import {contactAudit} from './contacts.js';
import {createStage,THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {SOURCE,METER,SAMPLE,CONTROLS,DIAL,face,checkGeometry} from './geometry.js';
import {meterReading} from './physics.js';

const radians=Math.PI/180;
const {arc:arcAngle,radius:dialRadius}=DIAL;

function casework(stage,h,shape,material){
 const {root,box,bolt,materials:m}=stage;
 const shell=new THREE.Group();shell.position.set(shape.x,shape.y,shape.z);shell.rotation.x=Math.PI/2;root.add(shell);
 const [w,d,hh]=shape.size;
 h.housing(shell,[w,hh,d],[0,0,0],material,9);
 box(root,[w-12,1.8,hh-12],[shape.x,face(shape)-.3,shape.z],m.black);
 for(const dx of [-w/2+22,w/2-22])for(const dy of [-d/2+23,d/2-23])
  box(root,[24,27,5],[shape.x+dx,shape.y+dy,2.5],m.rubber);
 for(const x of [-w/2+14,w/2-14])for(const z of [-hh/2+14,hh/2-14])
  bolt(root,[shape.x+x,face(shape)-1.45,shape.z+z],2.3,'y');
 for(let i=0;i<8;i++)box(root,[w*.32,1.2,.5],[shape.x,shape.y-11+i*4,shape.z+hh/2+.15],m.ink);
}

function selector(stage,parent,position){
 const {cylinder,mesh,materials:m}=stage;
 const base=new THREE.Group();base.position.set(...position);parent.add(base);
 cylinder(base,9.5,6,[0,4,0],m.metal,'y');
 mesh(base,new THREE.SphereGeometry(5.3,28,16),m.steel);
 const handle=new THREE.Group();base.add(handle);
 cylinder(handle,2.5,12,[0,-6,0],m.steel,'y');
 cylinder(handle,4.5,6,[0,-13,0],m.rubber,'y');
 return {base,handle};
}

function sampleModule(stage,h,s,colors){
 const {root,box,bolt,materials:m}=stage;
 const {center,size,posts,y}=SAMPLE;
 h.housing(root,[size[0],size[1],size[2]],center,m.black,9);
 box(root,[252,94,2],[center[0],center[1],30.3],colors.insulation);
 for(const x of [posts[0]-18,posts[3]+18])for(const dy of [-35,35])bolt(root,[x,y+dy,32],2.5);
 const [forceP,senseP,senseN,forceN]=posts;
 for(const [x0,x1] of [[forceP,senseP],[senseN,forceN]])box(root,[x1-x0+12,23,5],[(x1+x0)/2,y,34],colors.copper);
 if(s.instrument.sample==='strip'){
  box(root,[senseN-senseP,15,3.6],[(senseP+senseN)/2,y,35.8],colors.resistive);
  for(const x of [senseP+9,senseN-9])for(const dy of [-5,5])bolt(root,[x,y+dy,38],1.8);
 }else{
  h.housing(root,[senseN-senseP-10,31,20],[(senseP+senseN)/2,y,45],colors.ceramic,4);
  for(const x of [-24,-12,0,12,24])box(root,[1.9,24,.6],[(senseP+senseN)/2+x,y,55.6],colors.insulation);
 }

 return posts.map((x,i)=>{
  const color=[colors.forceP,colors.senseP,colors.senseN,colors.forceN][i];
  h.print(root,['I+','V+','V−','I−'][i],[22,9],[x,y-27,31.5],'#d8e7e5');
  return h.terminal(root,[x,y,38],color);
 });
}

function dialArtwork(c,voltage){
 const w=c.canvas.width,h=c.canvas.height,mm=w/158;
 c.fillStyle='#eee9d9';c.fillRect(0,0,w,h);c.translate(w/2,h*77/88);c.scale(mm,mm);
 const xy=(r,a)=>[r*Math.sin(a),-r*Math.cos(a)];
 c.textAlign='center';c.textBaseline='middle';
 for(let i=-50;i<=50;i++){
  const n=i/50,a=n*arcAngle,major=i%25===0;
  c.beginPath();c.moveTo(...xy(dialRadius-(major?5:i%5===0?3.4:1.9),a));c.lineTo(...xy(dialRadius,a));
  c.lineWidth=major?.45:.24;c.strokeStyle='#283b3d';c.stroke();
  if(major){
   c.font='4.9px sans-serif';c.fillStyle='#263b3b';
   c.fillText(voltage?String(n*100):String(n),...xy(70.5,a));
   if(voltage){c.fillStyle='#79463d';c.fillText(String(n*300),...xy(53.8,a));}
  }
 }
 c.fillStyle='#233738';c.font='6.5px sans-serif';c.fillText(voltage?'mV':'A',0,-19);

}

function makeDial(stage,h,s,x,key){
 const {root,box,cylinder,texture,panel,materials:m}=stage,y=face(METER)-1.35,z=106;
 const analog=s.instrument.kind==='analog',voltage=key==='voltage';
 box(root,[164,4,94],[x,y-1.5,z],m.ink);
 const image=texture(1264,704,c=>{if(analog)dialArtwork(c,voltage);});
 const dial=panel(root,[DIAL.faceWidth,DIAL.faceHeight],[x,y-4.35,z],image,'y');if(dial)dial.castShadow=false;
 if(analog){
  const pivot=new THREE.Group();pivot.position.set(x,y-4.35-DIAL.faceToNeedle,z-DIAL.pivotOffset);root.add(pivot);
  const needleMaterial=new THREE.MeshStandardMaterial({color:'#a83e30',roughness:.53});
  box(pivot,[.78,DIAL.needleDepth,dialRadius+3],[0,0,(dialRadius-3)/2],needleMaterial);
  cylinder(pivot,3.9,.95,[0,-.4,0],m.ink,'y');
  for(const dx of [-75,75])h.print(root,'•',[3,3],[x+dx,y-4,z-38],'#304748','y');
  return ()=>{pivot.rotation.y=arcAngle*s.meters[key].position;};
 }
 let last='';
 return reading=>{
  if(!image)return;
  const value=reading[key],digits=value===null?'OL':value.toFixed(voltage?2:4);
  const label=voltage?'mV':'A',next=digits+label;
  if(next===last)return;
  last=next;
  const c=image.canvas.getContext('2d');c.fillStyle='#132d2b';c.fillRect(0,0,1264,704);
  c.fillStyle='#cdeada';c.font='210px monospace';c.textAlign='center';c.textBaseline='middle';c.fillText(digits,632,304);
  c.font='86px sans-serif';c.fillText(label,632,556);image.texture.needsUpdate=true;
 };
}

export function makeKelvinRenderer(canvas,s,renderSize){
 const stage=createStage(canvas,renderSize?{renderSize}:undefined),h=hardware(stage);
 const {root,materials:m,box,cylinder,ring,knob,register}=stage;
 const material=(color,roughness=.55,metalness=0)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
 const colors={forceP:material('#a84631'),forceN:material('#31383a'),senseP:material('#465d83'),senseN:material('#777385'),
  copper:material('#bb794c',.32,.62),resistive:material('#d1c9a3',.35,.71),insulation:material('#334342'),ceramic:material('#e5ddc4',.7)};
 box(root,[955,590,24],[0,37,-12],m.bench);
 casework(stage,h,SOURCE,material('#3f5457',.45,.45));
 casework(stage,h,METER,material(s.instrument.kind==='analog'?'#504b44':'#415257',.47,.42));
 const controls={};
 for(const id of ['drive','range']){
  controls[id]=knob(root,CONTROLS[id].position,CONTROLS[id].radius-1,'y');
  const index=controls[id].children.at(-1);index.position.set(0,CONTROLS[id].radius*.52,4.6);index.rotation.z=Math.PI/2;index.scale.x=.48;
  register(id,controls[id],['turn']);
 }
 for(const id of ['polarity','mode','reference']){
  controls[id]=selector(stage,root,CONTROLS[id].position);
  register(id,controls[id].base,['press']);
 }
 const power=new THREE.Group();power.position.set(...CONTROLS.power.position);root.add(power);
 cylinder(power,8.3,5,[0,1,0],m.steel,'y');cylinder(power,6.8,5,[0,-2,0],m.rubber,'y');register('power',power,['press']);
 const powerLamp=new THREE.MeshStandardMaterial({color:'#546151',emissive:'#000000',roughness:.44});
 cylinder(root,3.2,2,[-289,face(SOURCE)-2.1,67],powerLamp,'y');
 ring(root,3.2,4.4,1,[-289,face(SOURCE)-2.3,67],m.metal,'z').rotation.x=Math.PI/2;
 const sourceLabel=(text,x,z,w=29)=>h.print(root,text,[w,9],[x,face(SOURCE)-1.3,z],'#dbe6e4','y');
 const meterLabel=(text,x,z,w=30)=>h.print(root,text,[w,9],[x,face(METER)-1.3,z],'#dbe6e4','y');
 sourceLabel('X / STD',-267,125,48);sourceLabel('LEVEL',-230,37,43);sourceLabel('0',-255,61,9);sourceLabel('1',-205,61,9);
 sourceLabel('−',-178,91,13);sourceLabel('+',-138,91,13);sourceLabel('⏻',-289,25,16);
 meterLabel('2W',31,29,23);meterLabel('4W',86,29,23);meterLabel('100',178,27,22);meterLabel('300',234,27,22);
 const [p0,p1,p2,p3]=sampleModule(stage,h,s,colors);
 const forceP=h.terminal(root,[-278,24,126],colors.forceP),forceN=h.terminal(root,[-168,24,126],colors.forceN);
 const senseP=h.terminal(root,[91,27,162],colors.senseP),senseN=h.terminal(root,[180,27,162],colors.senseN);
 h.cable(root,[forceP,[-278,50,142],[-250,90,90],[-208,117,49],[-159,129,52],p0],colors.forceP,3.5);
 h.cable(root,[forceN,[-171,63,141],[-177,164,84],[-131,219,57],[-27,237,53],[61,193,57],p3],colors.forceN,3.5);
 h.housing(root,[116,84,20],[204,145,12],m.black,5);
 box(root,[100,68,2],[204,145,23],colors.insulation);
 box(root,[68,12,3],[204,139,26],colors.resistive);
 for(const x of [166,242])box(root,[20,20,4],[x,139,26],colors.copper);
 const standardP=h.terminal(root,[166,139,31],colors.forceP);
 const standardN=h.terminal(root,[242,139,31],colors.forceN);
 h.print(root,'50.000 mΩ',[96,12],[204,173,24.2],'#d8e7e5');
 const referenceP=h.terminal(root,[-298,-63,126],colors.forceP);
 const referenceN=h.terminal(root,[-139,-63,126],colors.forceN);
 h.cable(root,[referenceP,[-330,58,156],[-330,236,72],[166,243,58],standardP],colors.forceP,2.3);
 h.cable(root,[referenceN,[-118,61,156],[290,68,82],[291,151,52],standardN],colors.forceN,2.3);
 const probeGroups={},probeWires={};let lastProbe='';
 for(const [id,color] of [['plus',colors.senseP],['minus',colors.senseN]]){
  const g=new THREE.Group();root.add(g);probeGroups[id]=g;
  box(g,[20,12,8],[0,0,8],color);cylinder(g,2,8,[0,0,0],m.steel,'z');
  box(g,[5,16,3],[0,0,15],m.rubber);h.print(g,id==='plus'?'V+':'V−',[13,7],[0,0,12.2],'#ecf1ed');
  register('probe-'+id,g,['pick']);const w=new THREE.Group();root.add(w);probeWires[id]=w;
 }
 function syncProbes(){
  const key=JSON.stringify(s.probes);if(key===lastProbe)return;lastProbe=key;
  for(const [id,end,color] of [['plus',senseP,colors.senseP],['minus',senseN,colors.senseN]]){
   const p=s.probes[id],g=probeGroups[id];g.visible=s.manualContacts;g.position.set(...p.position);g.rotation.set((p.pitch??0)*radians,(p.roll??0)*radians,(p.yaw??0)*radians);
   const w=probeWires[id];while(w.children.length){const c=w.children[0];c.traverse(o=>o.geometry?.dispose());w.remove(c);}
   const target=s.manualContacts?[p.position[0],p.position[1],p.position[2]+13]:id==='plus'?p1:p2;
   h.cable(w,[end,[end[0],end[1]+45,end[2]+35],[target[0],target[1]-35,Math.max(target[2]+25,70)],target],color,2.1);
  }
 }

 const thermometer=stage.texture(1400,240,()=>{});
 const thermometerFace=stage.panel(root,[252,30],[SAMPLE.center[0],SAMPLE.y+40,31.7],thermometer);if(thermometerFace)thermometerFace.castShadow=false;
 const drawI=makeDial(stage,h,s,44,'current'),drawV=makeDial(stage,h,s,216,'voltage');
 function update(){syncProbes();
  h.spin(controls.drive,(.5-s.level)*260*radians);
  h.spin(controls.range,(s.range===100?57:-57)*radians);
  controls.polarity.handle.rotation.z=s.polarity*.40;
  controls.mode.handle.rotation.z=(s.mode==='4W'?1:-1)*.40;
  powerLamp.color.set(s.power?'#94bd7c':'#455448');powerLamp.emissive.set(s.power?'#34542b':'#000000');
  controls.reference.handle.rotation.z=(s.reference?1:-1)*.40;
  const reading=meterReading(s);
  if(thermometer){const c=thermometer.canvas.getContext('2d');c.fillStyle='#132d2b';c.fillRect(0,0,1400,240);c.fillStyle='#cdeada';c.textAlign='center';c.textBaseline='middle';c.font='73px sans-serif';c.fillText('X '+reading.sampleTemperatureC.toFixed(2)+' °C   L '+reading.leadTemperatureC.toFixed(2)+' °C',700,120);thermometer.texture.needsUpdate=true;}
  drawI(reading);drawV(reading);
 }
 return {...stage,render(view){update();stage.render(view);},audit:()=>{const a=checkGeometry(s.instrument.kind==='analog');const p=contactAudit(s.probes);return {...a,max_penetration:Math.max(a.max_penetration,p),max_recorded_penetration:Math.max(a.max_recorded_penetration,p)};}};
}
