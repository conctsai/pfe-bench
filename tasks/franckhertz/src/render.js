import {createStage,THREE} from '../shared/stage.js';import {hardware} from '../shared/hardware.js';import {BODY,KNOBS,BUTTONS,TUBE} from './geometry.js';import {RANGES,VOLTAGE_CHANNELS,CURRENT_CHANNELS} from './world.js';
export function needleVector(value,max,w,height){const angle=(-150+120*Math.max(-.03,Math.min(1.03,value/max)))*Math.PI/180;return [283*Math.cos(angle)*w/768,-283*Math.sin(angle)*height/480];}
export const rotaryAngle=(id,s)=>id==='input'?(135-90*s.knobs.input)*Math.PI/180:id==='range'||id==='selector'?(135-45*s.knobs[id])*Math.PI/180:id==='shutter'?-s.knobs.shutter*Math.PI/180:-s.shafts[id]*2*Math.PI;
export const FRONT={horizontal:12,vertical:18,zoom:1.45,target:[-20,0,135]};
// Bake static opaque triangles into material batches, leaving controls and moving parts intact.
export function batchStaticGeometry(root,moving){
 const excluded=new Set(moving),groups=new Map();root.updateWorldMatrix(true,true);
 const inverse=root.matrixWorld.clone().invert();
 root.traverse(o=>{
  if(!o.isMesh||o.isInstancedMesh||Array.isArray(o.material)||o.material.transparent||o.material.map)return;
  for(let p=o;p;p=p.parent)if(excluded.has(p)||!p.visible||p.userData.control||p.userData.ignoreRay)return;
  if(Object.keys(o.geometry.attributes).sort().join()!=='normal,position,uv')return;
  const key=[o.material.id,o.castShadow,o.receiveShadow].join();
  if(!groups.has(key))groups.set(key,[]);groups.get(key).push(o);
 });
 let removed=0,batches=0;
 for(const objects of groups.values()){
  if(objects.length<2)continue;
  const sources=objects.map(o=>o.geometry.clone().applyMatrix4(inverse.clone().multiply(o.matrixWorld)));
  const geometry=new THREE.BufferGeometry();
  for(const name of ['position','normal','uv']){
   const size=sources[0].attributes[name].itemSize,total=sources.reduce((n,g)=>n+g.attributes[name].array.length,0);
   const data=new Float32Array(total);let offset=0;
   for(const g of sources){data.set(g.attributes[name].array,offset);offset+=g.attributes[name].array.length;}
   geometry.setAttribute(name,new THREE.BufferAttribute(data,size));
  }
  const count=sources.reduce((n,g)=>n+(g.index?.count??g.attributes.position.count),0),indices=new Uint32Array(count);
  let offset=0,vertex=0;
  for(const g of sources){
   for(let i=0;i<(g.index?.count??g.attributes.position.count);i++)indices[offset++]=vertex+(g.index?g.index.getX(i):i);
   vertex+=g.attributes.position.count;g.dispose();
  }
  geometry.setIndex(new THREE.BufferAttribute(indices,1));
  const merged=new THREE.Mesh(geometry,objects[0].material);
  merged.castShadow=objects[0].castShadow;merged.receiveShadow=objects[0].receiveShadow;root.add(merged);
  for(const o of objects)o.parent.remove(o);
  removed+=objects.length;batches++;
 }
 return {removed,batches,drawCallsSaved:removed-batches};
}
export function makeFranckhertzRenderer(canvas,s,read,renderSize=[1280,720]){
 const st=createStage(canvas,{renderSize}),{root,materials:m,box,cylinder,mesh,texture,panel,register}=st,h=hardware(st),ring=(p,i,o,l,pos,mat,axis)=>{const v=st.ring(p,i,o,l,pos,mat,axis==='y'?'z':axis);if(axis==='y')v.rotation.x=Math.PI/2;return v;};
 const red=new THREE.MeshStandardMaterial({color:'#9d3b34',roughness:.55}),glass=new THREE.MeshPhysicalMaterial({color:'#cae4e8',transparent:true,opacity:.13,roughness:.08,metalness:0,side:THREE.DoubleSide,depthWrite:false}),heater=new THREE.MeshStandardMaterial({color:'#55423b',emissive:'#d93710',emissiveIntensity:0,roughness:.65});
 const shadowLights=[];
 st.scene.traverse(o=>{if(o.isDirectionalLight&&o.castShadow){o.target.position.set(-20,0,80);Object.assign(o.shadow.camera,{left:-700,right:700,top:650,bottom:-650});o.shadow.normalBias=.08;o.shadow.mapSize.set(1024,1024);o.shadow.autoUpdate=false;o.shadow.needsUpdate=true;shadowLights.push(o);}});
 box(root,[1000,570,30],[0,25,-15],m.bench);for(const x of [-170,310])for(const y of [-70,70])cylinder(root,12,10,[x,y,5],m.rubber);
 box(root,[4,180,280],[-188,0,150],m.black);box(root,[4,180,280],[328,0,150],m.black);box(root,[520,180,4],[70,0,288],m.black);box(root,[520,180,4],[70,0,12],m.black);box(root,[520,4,280],[70,88,150],m.black);
 const shape=new THREE.Shape();shape.moveTo(-260,-140);shape.lineTo(260,-140);shape.lineTo(260,140);shape.lineTo(-260,140);shape.closePath();for(const k of [...Object.entries(KNOBS).filter(([id])=>!['shutter','inlet'].includes(id)).map(([,k])=>k),BUTTONS.power]){const hole=new THREE.Path();hole.absarc(k.p[0]-70,k.p[2]-150,3.2,0,2*Math.PI,true);shape.holes.push(hole);}const fg=new THREE.ExtrudeGeometry(shape,{depth:3,bevelEnabled:false,curveSegments:24});fg.rotateX(Math.PI/2);mesh(root,fg,m.black,[70,-87,150]);
 box(root,[108,174,232],[-415,0,126],m.black);
 for(const x of [-462,-368])for(const z of [18,234])st.bolt(root,[x,-88,z],2,'y');
 for(let z=140;z<230;z+=12)box(root,[.3,58,5],[-469.2,26,z],m.metal);
 cylinder(root,16,70,[-415,53,265],m.metal,'z');
 cylinder(root,18,5,[-415,53,302.5],m.steel,'z');
 h.print(root,'X',[18,18],[-415,36.5,269],'#253b35','y');
 h.cable(root,[[-415,53,305],[-414,53,315],[-300,75,315],[-210,75,150],[-215,30,127]],m.metal,1.8);
 ring(root,1.8,4,5,[-215,30,127],m.metal,'x');
 ring(root,2.4,4.2,5,[-345,30,127],m.metal,'x');
 h.cable(root,[[-345,30,127],[-345,30,70],[-295,95,45],[-310,130,34],[-385,115,34],[-415,72,62]],m.rubber,3.2);
 for(const x of [-181,321])for(const z of [20,280])st.bolt(root,[x,-90.7,z],2,'y');for(let x=-130;x<260;x+=20)box(root,[10,60,.2],[x,22,290.2],m.ink);
 // Identical grip ridges share one draw call while retaining their exact hit surfaces.
 function grip(pos,r){
  const g=new THREE.Group();g.position.set(...pos);g.rotation.x=Math.PI/2;root.add(g);
  cylinder(g,r,7,[0,0,0],m.black);cylinder(g,r-1,1,[0,0,4],m.metal);
  const ridges=new THREE.InstancedMesh(new THREE.BoxGeometry(1.1,1.2,6),m.black,36),pose=new THREE.Object3D();
  for(let i=0;i<36;i++){const a=i*Math.PI/18;pose.position.set(r*Math.cos(a),r*Math.sin(a),0);pose.rotation.z=a;pose.updateMatrix();ridges.setMatrixAt(i,pose.matrix);}
  ridges.castShadow=ridges.receiveShadow=true;g.add(ridges);
  box(g,[r*1.35,.8,.2],[0,0,4.6],m.ink);g.userData.baseQuaternion=g.quaternion.clone();return g;
 }
 const knobObjects={};for(const [id,k]of Object.entries(KNOBS)){if(id!=='shutter'){cylinder(root,3,14,[k.p[0],-92,k.p[2]],m.steel,'y');ring(root,3.2,7,3,[k.p[0],-91.5,k.p[2]],m.metal,'y');}const knob=grip(k.p,k.r);register(id,knob,['turn']);knobObjects[id]=knob;if(id==='range'||id==='selector'||id==='input'){const pointer=knob.children.at(-1);pointer.position.x=k.r*.55;pointer.scale.x=.42;}}
 for(const [id,text]of [['acceleration','Ua'],['fine','FINE'],['heater','Uf'],['retarding','Ur'],['range','RANGE'],['zero','0'],['ripple','AC RMS'],['inlet','INLET']])h.print(root,text,[id==='range'?38:30,9],[KNOBS[id].p[0],-90.4,id==='range'?14:id==='ripple'||id==='inlet'?125:55],'#d7dfe1','y');
 const buttons={};for(const [id,k]of Object.entries(BUTTONS)){cylinder(root,3,15,[k.p[0],-92,k.p[2]],m.steel,'y');ring(root,3.2,k.r+2,3,[k.p[0],-91.5,k.p[2]],m.metal,'y');const g=new THREE.Group();g.position.set(...k.p);root.add(g);cylinder(g,k.r,4,[0,0,0],id==='power'?red:m.black,'y');register(id,g,['press']);buttons[id]=g;}
 for(const [id,text]of [['power','⏻']])h.print(root,text,[id==='power'?12:36,9],[BUTTONS[id].p[0],-90.5,BUTTONS[id].p[2]+15],'#d5dfe0','y');
 h.print(root,'PUMP',[32,9],[-415,-90.5,55],'#d5dfe0','y');
 const pressureTex=texture(640,480,()=>{}),pressureFace=panel(root,[82,62],[-415,-92,187],pressureTex,'y');
 if(pressureFace)pressureFace.castShadow=false;
 function drawPressure(){if(!pressureTex)return;const c=pressureTex.canvas.getContext('2d');c.fillStyle='#b7c7b6';c.fillRect(0,0,640,480);c.fillStyle='#233b31';c.textAlign='center';c.textBaseline='middle';c.font='96px monospace';c.fillText(read().pressurePa.toFixed(2),320,200);c.font='54px sans-serif';c.fillText('p / Pa',320,380);pressureTex.texture.needsUpdate=true;}
 for(let i=0;i<4;i++){const a=(135-i*45)*Math.PI/180;h.print(root,String(RANGES[i]),[19,7],[208+26*Math.cos(a),-90.6,34+26*Math.sin(a)],'#dbe4e2','y');}h.print(root,'nA',[16,7],[250,-90.6,54],'#dbe4e2','y');
 for(let i=0;i<VOLTAGE_CHANNELS.length;i++){const a=(135-i*45)*Math.PI/180;h.print(root,VOLTAGE_CHANNELS[i],[31,7],[-15+40*Math.cos(a),-90.6,205+40*Math.sin(a)],'#dbe4e2','y');}
 for(let i=0;i<CURRENT_CHANNELS.length;i++){const a=(135-i*90)*Math.PI/180;h.print(root,CURRENT_CHANNELS[i],[24,7],[-15+25*Math.cos(a),-90.6,34+25*Math.sin(a)],'#dbe4e2','y');}
 h.print(root,'I INPUT',[42,6],[-15,-90.6,63],'#dbe4e2','y');
 h.print(root,'Vm INPUT',[64,9],[-15,-90.6,270],'#dbe4e2','y');
 const rippleTex=texture(1200,600,()=>{}),rippleFace=panel(root,[104,140],[-125,-90.7,212],rippleTex,'y');
 if(rippleFace)rippleFace.castShadow=false;
 function drawRipple(){if(!rippleTex)return;const c=rippleTex.canvas.getContext('2d');c.fillStyle='#ece9dc';c.fillRect(0,0,1200,600);c.fillStyle='#263b35';c.strokeStyle='#263b35';c.textAlign='center';c.textBaseline='middle';
  c.font='48px sans-serif';c.fillText('Ua / V rms',600,80);
  const r=read().ripple,cy=550,R=350;
  for(let i=0;i<=40;i++){const a=(-150+120*i/40)*Math.PI/180,major=i%5===0;c.lineWidth=major?4:2;c.beginPath();c.moveTo(600+(R-(major?40:20))*Math.cos(a),cy+(R-(major?40:20))*Math.sin(a));c.lineTo(600+R*Math.cos(a),cy+R*Math.sin(a));c.stroke();if(major){c.font='40px sans-serif';c.fillText((i/5).toFixed(0),600+(R+48)*Math.cos(a),cy+(R+48)*Math.sin(a));}}
  const a=(-150+120*r/8)*Math.PI/180;c.strokeStyle='#9d3b34';c.lineWidth=7;c.beginPath();c.moveTo(600,cy);c.lineTo(600+R*.95*Math.cos(a),cy+R*.95*Math.sin(a));c.stroke();c.fillStyle='#263b35';c.beginPath();c.arc(600,cy,14,0,2*Math.PI);c.fill();rippleTex.texture.needsUpdate=true;
 }
 const glassTex=texture(512,720,()=>{}),glassFace=panel(root,[74,132],[95,-90.7,212],glassTex,'y');if(glassFace)glassFace.castShadow=false;
 function drawGlass(){if(!glassTex)return;const c=glassTex.canvas.getContext('2d'),T=read().glassC;c.fillStyle='#dbe2da';c.fillRect(0,0,512,720);c.fillStyle='#253b35';c.textAlign='center';c.textBaseline='middle';c.font='40px sans-serif';c.fillText('GLASS / C',256,55);c.font='53px monospace';c.fillText(T.toFixed(1),256,137);
  c.fillStyle='#919e98';c.fillRect(224,220,40,415);c.fillStyle='#9d3b34';const height=415*Math.max(0,Math.min(1,T/180));c.fillRect(224,635-height,40,height);
  c.strokeStyle='#253b35';for(let t=0;t<=180;t+=10){const y=635-415*t/180;c.lineWidth=t%20?1:3;c.beginPath();c.moveTo(278,y);c.lineTo(t%20?300:312,y);c.stroke();if(t%20===0){c.fillStyle='#253b35';c.font='25px monospace';c.fillText(String(t),359,y);}}glassTex.texture.needsUpdate=true;
 }
 const meters={};for(const [id,x,z,w,height,max,unit]of [['acceleration',-125,100,100,64,80,'V'],['heater',-15,100,100,64,7,'V'],['retarding',95,100,100,64,40,'V'],['current',218,212,150,130,20,'nA']]){
  box(root,[w+4,1.5,height+4],[x,-91,z],m.metal);const tex=texture(768,480,()=>{}),face=panel(root,[w,height],[x,-92,z],tex,'y');if(face)face.castShadow=false;const needle=box(root,[50,.35,.5],[x,-92.7,z],red),pivot=cylinder(root,1.5,.8,[x,-92.8,z-height*.375],m.black,'y');needle.visible=pivot.visible=s.instrument.meter==='analog';meters[id]={tex,x,z,w,height,max,unit,needle,pivot};
 }
 box(root,[160,80,12],[-280,30,6],m.black);for(const x of [-325,-235]){box(root,[12,24,97],[x,30,60.5],m.metal);ring(root,13.2,18,8,[x,30,127],m.black,'x');for(const dy of [-26,26])st.bolt(root,[x,30+dy,13],2);}
 function envelope(radius){const points=[];for(let j=0;j<=24;j++){const a=j/24*Math.PI/2;points.push(new THREE.Vector2(radius*Math.sin(a),-52-radius*Math.cos(a)));}points.push(new THREE.Vector2(radius,52));for(let j=1;j<=24;j++){const a=Math.PI/2+j/24*Math.PI/2;points.push(new THREE.Vector2(radius*Math.sin(a),52-radius*Math.cos(a)));}const g=new THREE.LatheGeometry(points,96);g.rotateZ(-Math.PI/2);const o=mesh(root,g,glass,TUBE.center);o.castShadow=false;}
 envelope(13);envelope(11);
 cylinder(root,3,.8,[TUBE.cathode-.4,30,127],m.steel,'x');const patch=mesh(root,new THREE.CircleGeometry(.036,24),m.ink,[TUBE.cathode+.01,30,127]);patch.rotation.y=Math.PI/2;
 const coilPoints=[];for(let j=0;j<=300;j++){const t=j/300;coilPoints.push(new THREE.Vector3(TUBE.cathode-5+t*4,30+1.2*Math.cos(t*16*Math.PI),127+1.2*Math.sin(t*16*Math.PI)));}mesh(root,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coilPoints),320,.08,8,false),heater);
 ring(root,9,9.8,.6,[TUBE.grid,30,127],m.steel,'x');for(let k=-11;k<=10;k++){const d=(k+.5)*TUBE.gridPitch,length=2*Math.sqrt(9*9-d*d);cylinder(root,TUBE.gridWire/2,length,[TUBE.grid,30+d,127],m.steel,'z');cylinder(root,TUBE.gridWire/2,length,[TUBE.grid,30,127+d],m.steel,'y');}
 cylinder(root,9,.5,[TUBE.collector+.25,30,127],m.metal,'x');for(const [x,y,top]of [[TUBE.cathode,30,124],[TUBE.cathode-4,28,125.8],[TUBE.grid,30,117.2],[TUBE.collector,30,118]]){cylinder(root,.55,top-22,[x,y,(top+22)/2],m.steel,'z');ring(root,.6,2.2,5,[x,y,113],glass,'z');}h.cable(root,[[-314,28,125.8],[-315,30,125.8],[-315,31.2,127]],m.steel,.15);
 const blade=new THREE.Group();blade.position.set(TUBE.shutter,30,127);root.add(blade);cylinder(blade,TUBE.shutterRadius,TUBE.shutterThickness,[0,0,0],m.metal,'x');
 cylinder(root,.5,67,[TUBE.shutter,6.5,127],m.steel,'y');ring(root,.7,3,6,[TUBE.shutter,16,127],m.metal,'y');
 box(root,[34,3,34],[TUBE.shutter,-18,127],m.black);
 const shutterDial=texture(400,400,c=>{c.fillStyle='#222d2d';c.fillRect(0,0,400,400);c.fillStyle='#dbe4e2';c.strokeStyle='#dbe4e2';c.textAlign='center';c.textBaseline='middle';for(let a=0;a<=90;a+=5){const t=a*Math.PI/180;c.beginPath();c.moveTo(200+135*Math.cos(t),200+135*Math.sin(t));c.lineTo(200+(a%15?148:160)*Math.cos(t),200+(a%15?148:160)*Math.sin(t));c.stroke();if(a%45===0){c.font='25px sans-serif';c.fillText(String(a),200+181*Math.cos(t),200+181*Math.sin(t));}}c.font='27px sans-serif';c.fillText('BEAM / deg',200,45);});panel(root,[34,34],[TUBE.shutter,-20,127],shutterDial,'y');
 cylinder(root,1.2,4,[-234,30,141],m.metal);h.cable(root,[[-234,30,143],[-229,31,151],[-211,62,155],[-193,89,155]],m.rubber,.6);
 box(root,[26,1,20],[-280,-10.5,22],m.white);h.print(root,'X',[17,16],[-280,-11.1,22],'#26333a','y');
 for(let i=0;i<4;i++){const x=-310+i*20;cylinder(root,4,6,[x,-12,8],i===1?red:m.black,'y');const to=-155+i*28;cylinder(root,4,7,[to,94,65],m.black,'y');h.cable(root,[[x,-16,8],[x,-40,15],[-210,-70,20],[-212,120,45],[to,125,65],[to,98,65]],i===1?red:m.rubber,1.5);}
 const batching=batchStaticGeometry(root,[...Object.values(knobObjects),...Object.values(buttons),blade,...Object.values(meters).flatMap(a=>[a.needle,a.pivot])]);
 let last='',lastHardware='';
 function drawMeter(id,value){const a=meters[id];if(!a.tex)return;const c=a.tex.canvas.getContext('2d'),max=id==='current'?RANGES[Math.round(s.knobs.range)]:a.max,digital=s.instrument.meter==='digital';c.fillStyle=digital?'#b7c7b6':'#ece9dc';c.fillRect(0,0,768,480);c.fillStyle='#233b31';c.strokeStyle='#233b31';c.textAlign='center';c.textBaseline='middle';
  if(digital){if(s.power){c.font=id==='current'?'122px monospace':'128px monospace';c.fillText(value===null?'OL':value.toFixed(2),384,206);c.font='52px sans-serif';c.fillText(id==='current'?'I / nA':({acceleration:'Vm',heater:'Uf',retarding:'Ur'}[id])+' / V',384,375);}}
  else{const cy=420,r=290,start=-150*Math.PI/180,end=-30*Math.PI/180,div=id==='acceleration'?80:id==='current'?100:50;for(let n=0;n<=div;n++){const angle=start+(end-start)*n/div,major=n%(div/5)===0,inner=major?r-28:r-14;c.lineWidth=major?3:1.5;c.beginPath();c.moveTo(384+inner*Math.cos(angle),cy+inner*Math.sin(angle));c.lineTo(384+r*Math.cos(angle),cy+r*Math.sin(angle));c.stroke();if(major){c.font='32px sans-serif';c.fillText((max*n/div).toFixed(max<10?1:0),384+(r+35)*Math.cos(angle),cy+(r+35)*Math.sin(angle));}}const raw=value??max*1.03,[dx,dz]=needleVector(raw,max,a.w,a.height),length=Math.hypot(dx,dz);a.needle.scale.x=length/50;a.needle.position.set(a.x+dx/2,-92.7,a.z-a.height*.375+dz/2);a.needle.rotation.y=-Math.atan2(dz,dx);c.fillStyle='#233b31';c.font='40px sans-serif';c.fillText(id==='current'?'I / nA':({acceleration:'Vm',heater:'Uf',retarding:'Ur'}[id])+' / V',384,382);}
  a.tex.texture.needsUpdate=true;
 }
 function update(){const hardwareKey=[s.power,s.pump,...Object.keys(KNOBS).map(id=>rotaryAngle(id,s))].join();
  if(hardwareKey!==lastHardware){lastHardware=hardwareKey;for(const id of Object.keys(KNOBS)){const angle=rotaryAngle(id,s);knobObjects[id].quaternion.copy(knobObjects[id].userData.baseQuaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),angle));}blade.rotation.y=-s.knobs.shutter*Math.PI/180;buttons.power.position.y=BUTTONS.power.p[1]+(s.power?2:0);buttons.pump.position.y=BUTTONS.pump.p[1]+(s.pump?2:0);for(const light of shadowLights)light.shadow.needsUpdate=true;}
  heater.emissiveIntensity=Math.max(0,(s.temperature-800)/1100)*2;
  const values=read(),key=JSON.stringify(values);if(key!==last){last=key;for(const id of Object.keys(meters))drawMeter(id,id==='acceleration'?values.voltage:values[id]);drawRipple();drawGlass();drawPressure();}
 }
 return {...st,batching,render(view){update();st.render(view);}};
}
