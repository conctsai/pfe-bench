import {createStage,THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {quaternion} from '../../core/geometry.js';
import {solids,PITCH} from './geometry.js';
import {digitalReadout} from './reading.js';
export const FRONT={horizontal:20,vertical:25,zoom:5.3,target:[35,-10,35]};
function hull(vertices){
 const center=vertices.reduce((s,p)=>s.map((x,i)=>x+p[i]/vertices.length),[0,0,0]),positions=[];
 for(const face of [[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]]){
  const [a,b,c]=face.map(i=>new THREE.Vector3(...vertices[i])),normal=b.clone().sub(a).cross(c.clone().sub(a));if(normal.dot(a.clone().sub(new THREE.Vector3(...center)))<0)face.reverse();
  for(const i of [face[0],face[1],face[2],face[0],face[2],face[3]])positions.push(...vertices[i]);
 }const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.computeVertexNormals();return g;
}
function surface(x0,x1,r0,r1){
 const vertices=[],uv=[],index=[],n=256;
 for(let i=0;i<=n;i++){const phi=-Math.PI+i*2*Math.PI/n;for(let j=0;j<2;j++){const r=j?r1:r0;vertices.push(j?x1:x0,-r*Math.cos(phi),r*Math.sin(phi));uv.push(j,i/n);}}
 for(let i=0;i<n;i++){const a=2*i;index.push(a,a+1,a+2,a+2,a+1,a+3);}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(index);g.computeVertexNormals();return g;
}
export function makeMicrometerRenderer(canvas,s,renderSize){
 const stage=createStage(canvas,{renderSize}),{root,materials:m,box,cylinder,ring,mesh,texture,panel,register}=stage,h=hardware(stage),spec=solids(s.instrument.kind);
 stage.scene.traverse(o=>{if(o.isDirectionalLight&&o.castShadow){Object.assign(o.shadow.camera,{left:-160,right:160,top:160,bottom:-160});o.target.position.set(35,0,40);o.shadow.bias=-.0002;o.shadow.normalBias=.035;}});
 function part(p,parent=root){const o=p.type==='box'?box(parent,p.size,p.pos,m[p.material]):p.type==='cylinder'?cylinder(parent,p.r,p.length,p.pos,m[p.material],p.axis):mesh(parent,hull(p.vertices),m[p.material]);return o;}
 let lock,supportKnob;
 for(const p of spec.fixed){if(['sleeve','frame'].includes(p.tag))continue;const o=part(p);if(p.tag==='lock'){lock=o;register('lock',o,['turn']);}if(p.tag==='support-knob'){supportKnob=o;register('support',o,['turn']);}if(['zero','power'].includes(p.tag))register(p.tag,o,['press']);}
 const profile=new THREE.Shape(),a=Math.PI+.3,b=2*Math.PI-.3;
 for(let i=0;i<=48;i++){const t=a+(b-a)*i/48,x=10+36*Math.cos(t),z=64+36*Math.sin(t);if(i===0)profile.moveTo(x,z);else profile.lineTo(x,z);}
 for(let i=48;i>=0;i--){const t=a+(b-a)*i/48;profile.lineTo(10+27*Math.cos(t),64+27*Math.sin(t));}profile.closePath();const fg=new THREE.ExtrudeGeometry(profile,{depth:8,bevelEnabled:false});fg.translate(0,0,-4);fg.rotateX(Math.PI/2);mesh(root,fg,m.blue);
 box(lock,[2.8,.45,.1],[0,0,2.55],m.ink); // Native screw slot makes rotation visible.
 // Sleeve marks are fixed engravings. The thimble moves and rotates over them.
 const sleeve=texture(2048,1024,c=>{c.fillStyle='#d4d9d8';c.fillRect(0,0,2048,1024);if(s.instrument.kind==='digital')return;c.strokeStyle='#202a2d';c.fillStyle='#202a2d';c.lineWidth=3;c.font='42px sans-serif';c.textAlign='center';c.textBaseline='middle';const x=mm=>(45+mm-32)/39*2048,y=a=>512-a/(2*Math.PI)*1024;c.beginPath();c.moveTo(x(-2),512);c.lineTo(x(25.5),512);c.stroke();for(let n=0;n<=51;n++){const mm=n/2; c.beginPath();c.moveTo(x(mm),512);c.lineTo(x(mm),y(n%2===0?.33:-.30));c.stroke();if(n>=0&&n%10===0)c.fillText(n/2,x(mm),y(.65));}});
 const sm=sleeve?new THREE.MeshStandardMaterial({map:sleeve.texture,metalness:.45,roughness:.5,side:THREE.DoubleSide}):m.steel;
 const innerMetal=m.steel.clone();innerMetal.side=THREE.BackSide;
 mesh(root,surface(32,71,6,6),sm,[0,0,60]).receiveShadow=false;mesh(root,surface(32,71,3.35,3.35),innerMetal,[0,0,60]);ring(root,3.35,6,.1,[32,0,60],m.steel,'x');ring(root,3.35,6,.1,[71,0,60],m.steel,'x');
 const thimble=new THREE.Group();root.add(thimble);register('thimble',thimble,['turn']);
 const graduated=texture(1024,2048,c=>{c.fillStyle='#d4d9d8';c.fillRect(0,0,1024,2048);c.strokeStyle='#172126';c.fillStyle='#172126';c.lineWidth=3;c.font='46px sans-serif';c.textAlign='center';c.textBaseline='middle';if(s.instrument.kind==='mechanical')for(let n=0;n<50;n++){const y=((.5-n/50+1)%1)*2048;c.beginPath();c.moveTo(0,y);c.lineTo(n%5===0?470:300,y);c.stroke();if(n%5===0)c.fillText(n,735,y);}});
 const tm=graduated?new THREE.MeshStandardMaterial({map:graduated.texture,metalness:.45,roughness:.5,side:THREE.DoubleSide}):m.metal;
 mesh(thimble,surface(45,53,6.6,8.5),tm).receiveShadow=false;mesh(thimble,surface(53,74,8.5,8.5),m.metal).receiveShadow=false;mesh(thimble,surface(45,74,6.4,6.4),innerMetal);ring(thimble,6.4,6.6,.12,[45,0,0],m.steel,'x');
 cylinder(thimble,8.5,3,[75.5,0,0],m.black,'x');cylinder(thimble,3,3,[78.5,0,0],m.steel,'x');
 // Recessed knurl grooves, contained inside the solid's 8.5 mm envelope.
 const knurl=texture(1024,1024,c=>{c.fillStyle='#a5adb0';c.fillRect(0,0,1024,1024);c.strokeStyle='#67777d';c.lineWidth=3;for(let i=-1024;i<2048;i+=38){for(const sign of [-1,1]){c.beginPath();c.moveTo(0,i);c.lineTo(1024,i+sign*1024);c.stroke();}}});
 if(knurl)mesh(thimble,surface(57,73,8.502,8.502),new THREE.MeshStandardMaterial({map:knurl.texture,metalness:.6,roughness:.55,side:THREE.DoubleSide}));
 const spindle=cylinder(root,3.175,75,[0,0,60],m.steel,'x');
 const ratchet=new THREE.Group();root.add(ratchet);cylinder(ratchet,5.5,10,[85,0,0],m.black,'x');register('ratchet',ratchet,['turn']);
 for(let i=0;i<36;i++){const a=i*Math.PI/18;const line=box(ratchet,[9,.23,.23],[85,-5.45*Math.cos(a),5.45*Math.sin(a)],m.metal);line.rotation.x=-a;}
 const rests=[];for(const p of spec.support)rests.push({part:p,object:part(p)});
 const wire=new THREE.Group();root.add(wire);const wm=new THREE.MeshStandardMaterial({color:s.instrument.material==='copper'?'#b8764c':'#c4cbd0',metalness:.8,roughness:.28});mesh(wire,new THREE.CylinderGeometry(s.diameter/2,s.diameter/2,s.length,128),wm);register('wire',wire,['pick']);
 let display=null;
 if(s.instrument.kind==='digital'){
  display=texture(768,256,()=>{});const screen=panel(root,[24,9],[30,-20.05,63],display,'y');if(screen)screen.castShadow=false;
  for(const [id,x,label]of [['zero',23,'ZERO'],['power',36,'ON']])h.print(root,label,[6,1.6],[x,-20.08,50.9],'#cbd5d9','y');
 }
 h.print(root,'0–25 mm',[14,3],[7,-4.06,33],'#d5e0e5','y');
 for(const x of [-2,22])for(const y of [-7,7])stage.bolt(root,[x,y,4.08],1.6);
 function update(){
  wire.position.set(s.pose.x,s.pose.y,s.pose.z);wire.quaternion.set(...quaternion(s.pose));spindle.position.x=37.5+s.opening;spindle.rotation.x=2*Math.PI*(s.opening+s.zeroError)/PITCH;
  thimble.position.set(s.opening+s.zeroError,0,60);thimble.rotation.x=2*Math.PI*(s.opening+s.zeroError)/PITCH;ratchet.position.set(s.opening+s.zeroError,0,60);ratchet.rotation.x=s.ratchetAngle;
  for(const {part:p,object:o}of rests){if(p.tag==='support-stem'){o.scale.z=Math.max(.1,s.supportTop-6);o.position.z=(s.supportTop+2)/2;}else o.position.z=p.pos[2]+s.supportTop;}
  lock.rotation.z=s.locked?Math.PI/2:0;supportKnob.rotation.y=s.supportTop*Math.PI;
  if(display){const c=display.canvas.getContext('2d');c.fillStyle='#b3c5af';c.fillRect(0,0,768,256);if(s.power){c.fillStyle='#182c23';c.font='bold 142px monospace';c.textAlign='right';c.fillText(digitalReadout(s),660,185);c.font='36px sans-serif';c.fillText('mm',745,220);}display.texture.needsUpdate=true;}
 }
 return {...stage,render(view){update();stage.render(view);}};
}
