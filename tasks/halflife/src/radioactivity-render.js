import {createStage,THREE,project} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,plateParts,staticParts,sourceParts,detectorParts,leafParts} from '../radioactivity/geometry.js';
import {leafPose,nativeCount,nativeTime} from '../radioactivity/physics.js';
export const FRONT={horizontal:-17,vertical:29,zoom:1.08,target:[330,0,105]};
export function makeRadioactivityRenderer(canvas,s,presentation={}){
 const stage=createStage(canvas),{root,materials:m,box,cylinder,ring,mesh,texture,panel,register}=stage,h=hardware(stage),lead=new THREE.MeshStandardMaterial({color:'#565e65',metalness:.62,roughness:.55}),sample=new THREE.MeshStandardMaterial({color:'#80939d',metalness:.74,roughness:.3}),glass=new THREE.MeshPhysicalMaterial({color:'#c5e0dc',transparent:true,opacity:.16,roughness:.12,side:THREE.DoubleSide,depthWrite:false}),ink=new THREE.MeshBasicMaterial({color:'#233036'});
 stage.scene.traverse(o=>{if(o.isDirectionalLight&&o.castShadow){o.target.position.set(350,0,80);Object.assign(o.shadow.camera,{left:-800,right:800,top:450,bottom:-450});o.shadow.normalBias=.12;}});
 function part(parent,f){if(f.type==='hull'||f.tag==='fastener-envelope')return null;if(f.type==='box')return box(parent,f.size,f.pos,f.material==='lead'?lead:f.material==='sample'?sample:m[f.material]);return cylinder(parent,f.r,f.length,f.pos,m[f.material],f.axis??'z');}
 for(const f of staticParts())if(!['counter','knob-envelope'].includes(f.tag))part(root,f);
 const rule=texture(2048,128,c=>{c.fillStyle='#e6e5de';c.fillRect(0,0,2048,128);c.fillStyle=c.strokeStyle='#29383f';for(let mm=0;mm<=800;mm+=5){const x=24+mm*2.5;c.lineWidth=mm%50===0?2:1;c.beginPath();c.moveTo(x,8);c.lineTo(x,mm%50===0?65:38);c.stroke();if(mm%50===0){c.font='34px sans-serif';c.textAlign='center';c.fillText(mm,x,108);}}});panel(root,[820,14],[360,-18.2,6.8],rule,'y');
 const source=new THREE.Group();root.add(source);for(const f of sourceParts())if(f.tag!=='hinge-control')part(source,f);ring(source,6,30,15,[7.5,0,120],m.metal,'x');ring(source,6,24,12,[21,0,120],m.steel,'x');cylinder(source,3.7,.2,[.11,0,120],lead,'x');
 h.print(source,'γ',[16,18],[-4,-30.1,120],'#daa84e','y');const sourceHandle=stage.knob(source,[40,-30,163],8,'z');register('shutter',sourceHandle,['turn']);register('source',source,['pick']);
 const leaf=new THREE.Group();root.add(leaf);box(leaf,G.leafSize,G.leafCenter,lead);ring(leaf,4.2,6.2,60,[0,0,0],m.black,'z');for(const z of [-24,24])stage.bolt(leaf,[3.55,35,z],1.8,'x');
 const detector=new THREE.Group();root.add(detector);let detectorObjects=[];for(const f of detectorParts(s)){if(f.type==='hull'||f.tag.endsWith('knob'))continue;detectorObjects.push({f,object:part(detector,f)});}ring(detector,5.15,8,40,[40,0,44],m.black,'z');
 const head=new THREE.Group();detector.add(head);ring(head,30.2,36,80,[40,0,0],lead,'x');ring(head,22.5,36,4,[-2,0,0],lead,'x');
 const window=mesh(head,new THREE.CircleGeometry(G.windowR,96),glass,[-.15,0,0]);window.rotation.y=Math.PI/2;window.castShadow=false;window.receiveShadow=false;
 ring(head,22.5,30,1,[0,0,0],m.steel,'x');for(let u=-18;u<=18;u+=6){const width=2*Math.sqrt(G.windowR**2-u*u);box(head,[.25,.3,width],[-.4,u,0],m.metal);box(head,[.25,width,.3],[-.4,0,u],m.metal);}void 0;
 const height=stage.knob(detector,[40,-25,52],8,'y'),lateral=stage.knob(detector,[40,-56,s.detector.z-40],8,'y');register('detector:height',height,['turn']);register('detector:lateral',lateral,['turn']);register('detector',detector,['pick']);
 const plates={};for(const p of Object.values(s.plates)){const g=new THREE.Group();root.add(g);for(const f of plateParts(p.thickness))part(g,f);const label=h.print(g,'S '+p.id,[14,12],[-5.1,0,160],'#e1e7eb','x');if(label)label.scale.x=-1;h.print(g,'S '+p.id,[14,12],[5.1,0,160],'#e1e7eb','x');for(const y of [-39,39])for(const z of [80,160])stage.bolt(g,[-5.55,y,z],1.6,'x');register(p.id,g,['pick']);plates[p.id]=g;}
 // Hollow case with guarded readout openings; the external collider is its
 // inaccessible enclosure, not a solid volume occupied by rolling digits.
 for(const [size,pos]of [[[280,100,3],[320,-184,103.5]],[[280,100,3],[320,-184,1.5]],[[3,100,105],[181.5,-184,52.5]],[[3,100,105],[458.5,-184,52.5]],[[280,3,105],[320,-135.5,52.5]]])box(root,size,pos,m.black);
 const face=texture(1400,525,c=>{c.fillStyle='#29343d';c.fillRect(0,0,1400,525);if(s.instrument.counter==='mechanical'){for(let i=0;i<6;i++)c.clearRect((212.5+i*21-180-7)*5,(105-76-3.5)*5,70,35);}else c.clearRect(60,56,730,185);c.clearRect(845,40,500,250);c.fillStyle='#d0dce0';c.textAlign='center';c.font='40px sans-serif';c.fillText('N',430,42);c.fillText('t',1095,31);c.font='30px sans-serif';c.fillText(s.instrument.counter==='mechanical'?'×100':'counts',430,278);});const frontPanel=panel(root,[280,105],[320,-234.12,52.5],face,'y');if(frontPanel)frontPanel.material.alphaTest=.1;
 const displays={count:texture(1000,200,()=>{}),time:texture(640,280,()=>{}),voltage:texture(440,140,()=>{})};
 if(s.instrument.counter==='digital')panel(root,[140,31],[265,-234.3,76],displays.count,'y');
 panel(root,[52,15],[385,-234.35,43.5],displays.voltage,'y');
 const reels=[];
 if(s.instrument.counter==='mechanical'){
  const reelTex=texture(2048,256,c=>{c.fillStyle='#d9d6cb';c.fillRect(0,0,2048,256);for(let n=0;n<10;n++){c.save();c.translate((n+.5)*2048/10,128);c.rotate(Math.PI/2);c.fillStyle='#17272c';c.font='bold 176px monospace';c.textAlign='center';c.textBaseline='middle';c.fillText(String(n),0,0);c.restore();}}),material=canvas?new THREE.MeshStandardMaterial({map:reelTex.texture,roughness:.52}):m.white;
  for(let i=0;i<6;i++){const g=new THREE.CylinderGeometry(9,9,15,96,1,true);g.rotateZ(Math.PI/2);reels.push(mesh(root,g,material,[212.5+i*21,-226,76]));ring(root,8.9,9.5,1,[202+i*21,-226,76],m.black,'x');}
 }
 const clockHands={};
 if(s.instrument.timer==='digital')panel(root,[86,38],[399,-234.3,76],displays.time,'y');
 else{
  const dial=texture(800,800,c=>{c.fillStyle='#e8e5d8';c.fillRect(0,0,800,800);c.fillStyle=c.strokeStyle='#24343c';c.textAlign='center';c.textBaseline='middle';for(let n=0;n<600;n++){const a=n*Math.PI/300-Math.PI/2,r=n%50===0?285:n%10===0?307:327;c.lineWidth=n%50===0?3:1;c.beginPath();c.moveTo(400+r*Math.cos(a),400+r*Math.sin(a));c.lineTo(400+348*Math.cos(a),400+348*Math.sin(a));c.stroke();if(n%50===0){c.font='43px sans-serif';c.fillText(String(n/10),400+260*Math.cos(a),400+260*Math.sin(a));}}c.font='34px sans-serif';c.fillText('s / min',400,540);});
  cylinder(root,27,3,[400,-232.5,76],m.black,'y');const circle=mesh(root,new THREE.CircleGeometry(25,96),canvas?new THREE.MeshBasicMaterial({map:dial.texture}):m.white,[400,-234.2,76]);circle.rotation.x=Math.PI/2;
  for(const [id,length,mat]of [['seconds',22,m.ink],['minutes',13,m.blue]]){const g=new THREE.Group();g.position.set(400,-234.8,76);root.add(g);box(g,[.7,.4,length],[0,0,length/2],mat);clockHands[id]=g;}cylinder(root,1.7,1,[400,-235,76],m.black,'y');
 }
 const controls={};for(const [id,x,r]of [['power',210,9],['run',270,6],['reset',320,6],['voltage',385,9]]){const g=stage.knob(root,[x,-241,25],r,'y');controls[id]=g;register(id,g,[id==='voltage'?'turn':'press']);void 0;}
 for(const x of [187,453])for(const z of [7,98])stage.bolt(root,[x,-235,z],1.7,'y');
 const cert=texture(1000,500,c=>{c.fillStyle='#e8e2cf';c.fillRect(0,0,1000,500);c.fillStyle='#233c49';c.textAlign='left';c.font='54px sans-serif';c.font='58px monospace';if(presentation.task==='halflife'){}else{c.fillText('S A   '+s.plates.A.thickness.toFixed(2)+' mm',42,176);c.fillText('S B   '+s.plates.B.thickness.toFixed(2)+' mm',42,276);}c.fillText('τ     '+(s.deadTime*1e6).toFixed(1)+' µs',42,386);});box(root,[125,62,2],[105,-170,1],m.metal);panel(root,[122,59],[105,-170,2.1],cert,'z');
 const cable=mesh(root,new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(600,0,120),new THREE.Vector3(660,50,95),new THREE.Vector3(650,130,20),new THREE.Vector3(420,110,20),new THREE.Vector3(420,-133,55)]),96,1.6,8),m.rubber);cable.userData.ignoreRay=true;cable.castShadow=false;
 let last='',lastDetector='';
 function update(){
  source.position.x=s.source.x;sourceHandle.quaternion.copy(sourceHandle.userData.baseQuaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),-s.shutter*Math.PI/180));const lp=leafPose(s);leaf.position.set(...lp.pivot);leaf.quaternion.copy(lp.q);
  detector.position.x=s.detector.x;head.position.set(0,s.detector.y,s.detector.z);const parts=detectorParts(s);for(const o of detectorObjects){const f=parts.find(p=>p.tag===o.f.tag);if(o.object){o.object.position.set(...f.pos);if(f.tag==='post')o.object.scale.z=f.length/o.f.length;}}
  lateral.position.z=s.detector.z-40;height.quaternion.copy(height.userData.baseQuaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),-(s.detector.z-120)/5*Math.PI*2));lateral.quaternion.copy(lateral.userData.baseQuaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),-s.detector.y/2*Math.PI*2));
  for(const [id,g]of Object.entries(plates)){const p=s.plates[id].pose;g.position.set(p.x,p.y,p.z);g.rotation.set(p.pitch*Math.PI/180,p.yaw*Math.PI/180,p.roll*Math.PI/180);}
  const detectorKey=JSON.stringify(s.detector);if(detectorKey!==lastDetector){lastDetector=detectorKey;const d=s.detector,path=new THREE.CatmullRomCurve3([new THREE.Vector3(d.x+81,d.y,d.z),new THREE.Vector3(d.x+125,d.y+30,d.z+10),new THREE.Vector3(d.x+115,130,20),new THREE.Vector3(420,110,20),new THREE.Vector3(420,-133,55)]);cable.geometry.dispose();cable.geometry=new THREE.TubeGeometry(path,96,1.6,8);}
  controls.power.quaternion.copy(controls.power.userData.baseQuaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),s.power?Math.PI/2:0));controls.voltage.quaternion.copy(controls.voltage.userData.baseQuaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),-s.voltage/100*Math.PI*2));
  const N=nativeCount(s),time=nativeTime(s),key=JSON.stringify([N,time,s.voltage,s.power,s.running]);if(key!==last){last=key;
   for(const [id,value]of [['count',String(N).padStart(8,'0')],['time',time.toFixed(2)+' s'],['voltage',s.voltage.toFixed(1)+' V']]){const d=displays[id];if(d){const c=d.canvas.getContext('2d'),w=d.canvas.width,h=d.canvas.height;c.fillStyle='#b8c4ac';c.fillRect(0,0,w,h);if(s.power||id==='voltage'){c.fillStyle='#1b352a';c.textAlign='center';c.textBaseline='middle';c.font=(id==='count'?150:id==='time'?108:78)+'px monospace';c.fillText(value,w/2,h/2);}d.texture.needsUpdate=true;}}
   if(reels.length){const digits=String(Math.floor(N/100)).padStart(6,'0');for(let i=0;i<6;i++)reels[i].rotation.x=(Number(digits[i])+.5)*Math.PI*2/10+Math.PI/2;}
   if(clockHands.seconds){clockHands.seconds.rotation.y=time/60*Math.PI*2;clockHands.minutes.rotation.y=time/3600*Math.PI*2;}
  }
 }
 return {...stage,render(view){update();stage.render(view);},controlPoint(id,view){if(!plates[id])return stage.controlPoint(id,view);const g=plates[id];g.updateWorldMatrix(true,true);const p=project(view,new THREE.Vector3(-5.2,0,171).applyMatrix4(g.matrixWorld).toArray());for(const [dx,dy]of [[0,0],[-.003,0],[.003,0],[0,-.003],[0,.003]])if(stage.hit(p.x+dx,p.y+dy)?.id===id)return{x:p.x+dx,y:p.y+dy};return stage.controlPoint(id,view);}};
}
