import {createStage,THREE,project} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {fixedParts,carriageParts,stiffCarriageParts,massZ,HEIGHT,PULLEY_RADIUS,activeEnd,LEADER_LENGTH} from './geometry.js';
import {displacement,sag,nativeFrequency} from './physics.js';
export const fractionalDialAngle=frequency=>(frequency%1)*2*Math.PI;
export const FRONT={horizontal:8,vertical:18,zoom:.9,target:[575,0,-5]};
export function makeStringRenderer(canvas,s,renderSize){
 const stiff=s.task==='string-stiffness',coated=s.instrument.specimen==='coated';
 const st=createStage(canvas,renderSize?{renderSize}:undefined),{root,materials:m,box,cylinder,ring:baseRing,mesh,texture,panel,register}=st,h=hardware(st),ring=(parent,inner,outer,length,pos,mat,axis)=>{const o=baseRing(parent,inner,outer,length,pos,mat,axis==='y'?'z':axis);if(axis==='y')o.rotation.x=Math.PI/2;return o;},gold=new THREE.MeshStandardMaterial({color:'#c79e3f',metalness:.75,roughness:.3}),red=new THREE.MeshStandardMaterial({color:'#b53931',roughness:.5});
 st.scene.traverse(o=>{if(o.isDirectionalLight&&o.castShadow){o.target.position.set(570,0,0);Object.assign(o.shadow.camera,{left:-900,right:900,top:800,bottom:-800});o.shadow.normalBias=.08;}});
 function part(parent,f){
  return f.size?box(parent,f.size,f.p,m[f.material??'black']):cylinder(parent,f.r,f.length,f.p,m[f.material],'y');
 }
 for(const f of fixedParts(stiff))part(root,f);
 for(const x of [165,435])for(const y of [-240,-140])cylinder(root,7,7,[x,y,-296.5],m.rubber);
 for(const x of [45,1095])for(const y of [-55,55]){cylinder(root,20,8,[x,y,-295],m.rubber);st.bolt(root,[x,y,25],3);}
 const ruler=texture(4096,140,c=>{c.fillStyle='#eee9d8';c.fillRect(0,0,4096,140);c.strokeStyle='#252b2d';c.fillStyle='#252b2d';c.textAlign='center';for(let mm=0;mm<=1000;mm++){const x=mm/1000*4096;c.lineWidth=mm%10===0?2:1;c.beginPath();c.moveTo(x,0);c.lineTo(x,mm%10===0?65:mm%5===0?47:28);c.stroke();if(mm%50===0){c.font='36px sans-serif';c.fillText(String(mm+70),x,112);}}c.font='30px sans-serif';c.fillText('mm',3970,112);});panel(root,[1000,22],[570,-38,174.6],ruler);
 const grid=texture(4096,480,c=>{c.fillStyle='#e9e8dc';c.fillRect(0,0,4096,480);for(let mm=-35;mm<=35;mm++){const y=240-mm/70*480;c.strokeStyle=mm%5===0?'#a3aaa5':'#d3d5cd';c.lineWidth=mm%5===0?2:1;c.beginPath();c.moveTo(0,y);c.lineTo(4096,y);c.stroke();}for(let mm=0;mm<=950;mm+=10){const x=mm/950*4096;c.strokeStyle=mm%50===0?'#a3aaa5':'#d3d5cd';c.beginPath();c.moveTo(x,0);c.lineTo(x,480);c.stroke();}c.fillStyle='#525f5e';c.font='30px sans-serif';c.fillText('mm',24,32);});panel(root,[950,70],[550,72.35,200],grid,'y');
 h.print(root,'g = 9.80665 m/s²',[125,12],[235,-64.2,15],'#d9e2df','y');
 const carriage=new THREE.Group();root.add(carriage);for(const f of (stiff?stiffCarriageParts(0):carriageParts(0)))part(carriage,f);register('carriage',carriage,['pick']);
 const shaft=cylinder(carriage,3.5,44,[0,18,180],m.steel,'y');ring(carriage,3.65,7,12,[0,38,180],m.metal,'y');
 const wheel=new THREE.Group();wheel.name='string-pulley-wheel';wheel.position.z=180;carriage.add(wheel);ring(wheel,3.65,19.3,3.8,[0,0,0],m.black,'y');for(const y of [-2.7,2.7])ring(wheel,3.65,22,1,[0,y,0],gold,'y');ring(wheel,3.65,8,7,[0,0,0],m.steel,'y');for(let i=0;i<4;i++){const a=i*Math.PI/2;st.bolt(wheel,[12*Math.cos(a),-3.3,12*Math.sin(a)],1,'y');}
 const lock=st.knob(carriage,[-41,-72,37],7,'y');register('lock',lock,['turn']);
 const cursor=box(carriage,[.7,22,.4],[stiff?-LEADER_LENGTH:0,-38,175.62],red);cursor.userData.ignoreRay=true;
 if(stiff){
  cylinder(carriage,.38,LEADER_LENGTH,[-LEADER_LENGTH/2,0,HEIGHT],m.white,'x');
  for(const [parent,x]of [[root,100],[carriage,-LEADER_LENGTH]]){
   for(const y of [-9.1,9.1])cylinder(parent,2.55,1.1,[x,y,HEIGHT],gold,'y');
   cylinder(parent,2,4,[x,0,HEIGHT],m.black,'y');
  }
 }
 const mass=new THREE.Group();root.add(mass);cylinder(mass,14,30,[0,0,0],gold);cylinder(mass,6,6,[0,0,18],m.steel);ring(mass,2.1,3.1,1,[0,0,24],m.steel,'y');h.print(mass,(s.mass*1000).toFixed(0)+' g',[23,12],[0,-14.2,0],'#eee1ba','y');
 const fixedCurve=new THREE.CatmullRomCurve3(Array.from({length:20},(_,i)=>{const a=Math.PI/2-i*Math.PI/38;return new THREE.Vector3(20*Math.cos(a),0,180+20*Math.sin(a));})),arc=mesh(carriage,new THREE.TubeGeometry(fixedCurve,40,.45,8,false),m.white);
 let tail=mesh(root,new THREE.CylinderGeometry(.45,.45,1,8),m.white);tail.geometry.rotateX(Math.PI/2);
 const stringMat=new THREE.MeshStandardMaterial({color:stiff?(coated?'#a54d2e':'#4c6273'):'#b54d2f',roughness:stiff?.47:.85,metalness:stiff&&!coated?.55:0}),lineMat=new THREE.LineBasicMaterial({color:stiff?(coated?'#ad5a39':'#385e78'):'#a25132',transparent:true,opacity:stiff?.038:.025,depthWrite:false});const wave=new THREE.Group();root.add(wave);const N=320,basis=Array.from({length:N+1},(_,i)=>Array.from({length:32},(_,n)=>Math.sin((n+1)*Math.PI*i/N))),at=(q,i)=>{let z=0;for(let n=0;n<32;n++)z+=q[n]*basis[i][n];return z*1000;};
 const main=mesh(wave,new THREE.BufferGeometry(),stringMat),trailGeometry=new THREE.BufferGeometry(),trailPositions=new Float32Array(129*N*6);trailGeometry.setAttribute('position',new THREE.BufferAttribute(trailPositions,3));const trail=new THREE.LineSegments(trailGeometry,lineMat);trail.userData.ignoreRay=true;wave.add(trail);
 const driverStem=cylinder(root,1.5,30,[145,0,176],m.steel),driverBead=cylinder(root,2.5,3,[145,0,200],m.steel,'y');ring(root,1.65,4.5,8,[145,0,150],m.black,'z');
 const ptex=texture(1024,280,()=>{}),frequencyPanel=panel(root,[190,50],[268,-260.6,-217],ptex,'y');
 const controls={};for(const [id,pos,r]of [['power',[183,-266,-267],10],['coarse',[278,-267,-267],10],['frequency',[357,-267,-267],15],['drive',[423,-267,-267],10]]){controls[id]=st.knob(root,pos,r,'y');register(id,controls[id],[id==='power'?'press':'turn']);}
 // One-sided indices make the moving shaft direction observable without a
 // 180-degree ambiguity. The mechanical numeral ring is a separate geared part.
 for(const [id,knob,r]of [...Object.entries(controls).map(([id,k])=>[id,k,id==='frequency'?15:10]),['lock',lock,7]]){const mark=knob.children.at(-1);mark.scale.x=.45;mark.position.x=r*.45;mark.name='string-turn-marker-'+(id==='frequency'?'frequency-shell':id);}
 for(const [text,x,w]of [['⏻',183,14],['FREQ',278,35],['FINE',357,30],['LEVEL',423,33]])h.print(root,text,[w,9],[x,-260.7,x===357&&s.instrument.frequency==='mechanical'?-291:-246],'#d3dce0','y');
 for(const x of [153,447])for(const z of [-286,-185])st.bolt(root,[x,-261.2,z],2,'y');
 const dial=texture(512,512,c=>{c.clearRect(0,0,512,512);c.fillStyle='#dedfce';c.beginPath();c.arc(256,256,250,0,Math.PI*2);c.fill();c.fillStyle='#293332';c.strokeStyle='#293332';c.textAlign='center';c.textBaseline='middle';for(let i=0;i<100;i++){const a=(i*3.6-90)*Math.PI/180,r=i%10===0?178:i%5===0?190:206;c.lineWidth=i%10===0?3:1.5;c.beginPath();c.moveTo(256+r*Math.cos(a),256+r*Math.sin(a));c.lineTo(256+230*Math.cos(a),256+230*Math.sin(a));c.stroke();if(i%10===0){c.font='26px sans-serif';c.fillText(i,256+152*Math.cos(a),256+152*Math.sin(a));}}});
 const fineDial=panel(root,[43,43],[357,-272,-267],dial,'y'),needle=box(root,[.8,.8,7],[357,-273,-245],red);if(fineDial){fineDial.visible=s.instrument.frequency==='mechanical';fineDial.material.transparent=true;fineDial.material.depthWrite=false;fineDial.castShadow=false;}needle.visible=s.instrument.frequency==='mechanical';
 const fineHub=cylinder(root,7,4,[357,-274,-267],m.black,'y');register('frequency',fineHub,['turn']);box(fineHub,[4,.24,.7],[2.7,-2.12,0],m.white).name='string-turn-marker-frequency';
 for(const dx of [0,6]){cylinder(root,3,6,[400+dx,-117,-220],m.rubber,'y');h.cable(root,[[400+dx,-114,-220],[420+dx,-95,-200],[180+dx,-95,45],[150+dx,-45,90],[145+dx,-32,90]],m.rubber,1.4);}
 let lastKey='',lastWave='';
 function update(){
  carriage.position.x=s.endX;wheel.rotation.y=-(s.endX-800)/PULLEY_RADIUS;mass.position.set(s.endX+20,0,massZ(s));const bottom=massZ(s)+27;tail.position.set(s.endX+20,0,(180+bottom)/2);tail.scale.set(1,1,180-bottom);
  const key=[s.time,s.endX,s.mu,s.mass].join();if(key!==lastWave){lastWave=key;const length=activeEnd(s)-100,rest=Array.from({length:N+1},(_,i)=>HEIGHT+sag(s,i/N));const points=[];for(let i=0;i<=N;i++){const u=i/N;points.push(new THREE.Vector3(100+u*length,0,rest[i]+at(s.q,i)));}
   main.geometry.dispose();main.geometry=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),N,s.radius??.45,6,false);main.userData.ignoreRay=true;
   let offset=0;for(let j=0;j<129;j++){const q=s.exposure[j]??s.q;let previous=HEIGHT;for(let i=1;i<=N;i++){const u=i/N,z=rest[i]+at(q,i);trailPositions[offset++]=100+(i-1)/N*length;trailPositions[offset++]=0;trailPositions[offset++]=previous;trailPositions[offset++]=100+u*length;trailPositions[offset++]=0;trailPositions[offset++]=z;previous=z;}}trailGeometry.attributes.position.needsUpdate=true;trailGeometry.computeBoundingSphere();
   const z=HEIGHT+sag(s,45/length)+displacement(s.q,45/length);driverBead.position.z=z;driverStem.position.z=(148+z)/2;driverStem.scale.z=(z-148)/30;
  }
  const displayKey=[s.frequency,s.power].join();if(ptex&&displayKey!==lastKey){lastKey=displayKey;const c=ptex.canvas.getContext('2d');c.fillStyle=s.instrument.frequency==='digital'?'#adbdac':'#e7e7d9';c.fillRect(0,0,1024,280);c.fillStyle='#263a31';c.textAlign='center';c.textBaseline='middle';c.font='142px monospace';if(s.instrument.frequency==='digital'){if(s.power)c.fillText(nativeFrequency(s).toFixed(2),455,128);}else{const digits=String(Math.floor(s.frequency)).padStart(3,'0');for(let i=0;i<3;i++){c.fillStyle='#414746';c.fillRect(260+i*140,42,130,174);c.fillStyle='#f0eee0';c.fillRect(266+i*140,48,118,162);c.fillStyle='#26332d';c.fillText(digits[i],325+i*140,134);}}c.font='48px sans-serif';c.fillText('Hz',860,134);ptex.texture.needsUpdate=true;}
  if(fineDial)fineDial.rotation.z=fractionalDialAngle(s.frequency);
  for(const [id,angle]of [['frequency',-s.frequency*2*Math.PI],['coarse',-s.frequency/20*2*Math.PI],['drive',-s.drive/.005*2*Math.PI],['power',s.power?-Math.PI/2:0]])controls[id].quaternion.copy(controls[id].userData.baseQuaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),angle));
  fineHub.rotation.y=s.frequency*2*Math.PI;
  lock.quaternion.copy(lock.userData.baseQuaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),-s.locked*2*Math.PI));
 }
 return {...st,render(view){update();st.render(view);},controlPoint(id,view){if(id==='carriage'){const p=project(view,[s.endX-40,-55,42.1]);if(st.hit(p.x,p.y)?.id===id)return p;}return st.controlPoint(id,view);}};
}
