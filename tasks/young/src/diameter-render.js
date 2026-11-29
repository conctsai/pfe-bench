import {THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {stationOrigin,PITCH,X_PITCH,Y_PITCH,micrometerSolids} from './diameter-geometry.js';
import {micrometerScale} from './diameter-reading.js';
function surface(x0,x1,r0,r1){
 const vertices=[],uv=[],index=[],n=256;
 for(let i=0;i<=n;i++){const phi=-Math.PI+i*2*Math.PI/n;for(let j=0;j<2;j++){const r=j?r1:r0;vertices.push(j?x1:x0,-r*Math.cos(phi),r*Math.sin(phi));uv.push(j,i/n);}}
 for(let i=0;i<n;i++){const a=2*i;index.push(a,a+1,a+2,a+2,a+1,a+3);}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(index);g.computeVertexNormals();return g;
}
export function addDiameterRenderer(stage,s){
 const {materials:m,box,cylinder,ring,mesh,texture,register}=stage,h=hardware(stage),root=new THREE.Group(),state=s.micrometer,spec=micrometerSolids();root.position.set(...stationOrigin(s));stage.root.add(root);
 const carriage=new THREE.Group(),body=new THREE.Group();root.add(carriage,body);
 const part=(p,parent)=>p.type==='box'?box(parent,p.size,p.pos,m[p.material]):cylinder(parent,p.r,p.length,p.pos,m[p.material],p.axis);
 let lock,xKnob,yKnob;
 for(const p of spec.base){const o=part(p,root);if(p.tag==='traverse'){yKnob=o;register('micrometer:traverse',o,['turn']);}}
 for(const p of spec.carrier){const o=part(p,carriage);if(p.tag==='cross'){xKnob=o;register('micrometer:cross',o,['turn']);}}
 for(const p of spec.fixed){if(['sleeve','frame'].includes(p.tag))continue;const o=part(p,body);if(p.tag==='lock'){lock=o;register('micrometer:lock',o,['turn']);}}
 const profile=new THREE.Shape(),a=Math.PI+.3,b=2*Math.PI-.6;
 for(let i=0;i<=48;i++){const t=a+(b-a)*i/48,x=10+36*Math.cos(t),y=4+36*Math.sin(t);if(i===0)profile.moveTo(x,y);else profile.lineTo(x,y);}
 for(let i=48;i>=0;i--){const t=a+(b-a)*i/48;profile.lineTo(10+27*Math.cos(t),4+27*Math.sin(t));}profile.closePath();const fg=new THREE.ExtrudeGeometry(profile,{depth:8,bevelEnabled:false});fg.translate(0,0,56);mesh(body,fg,m.blue);
 box(lock,[2.8,.45,.1],[0,0,2.55],m.ink);
 for(const [k,axis,r]of [[xKnob,'x',6],[yKnob,'y',7]])for(let i=0;i<32;i++){const a=i*Math.PI/16;box(k,axis==='x'?[7,.3,.3]:[.3,7,.3],axis==='x'?[0,r*Math.cos(a),r*Math.sin(a)]:[r*Math.cos(a),0,r*Math.sin(a)],m.metal);}
 // Fixed half-millimetre sleeve and 50 native thimble divisions (0.01 mm).
 // Continuous angular geometry, not a diameter-derived numerical display.
 const sleeve=texture(2048,1024,c=>{c.fillStyle='#e1e3df';c.fillRect(0,0,2048,1024);c.strokeStyle=c.fillStyle='#172126';c.lineWidth=3;c.font='42px sans-serif';c.textAlign='center';c.textBaseline='middle';const x=mm=>(45+mm-32)/39*2048,y=a=>512-a/(2*Math.PI)*1024;c.beginPath();c.moveTo(x(-2),512);c.lineTo(x(25.5),512);c.stroke();for(let n=0;n<=51;n++){const mm=n/2;c.beginPath();c.moveTo(x(mm),512);c.lineTo(x(mm),y(n%2===0?.33:-.30));c.stroke();if(n%10===0)c.fillText(n/2,x(n===0?-1.1:mm),y(.65));}});
 const sm=sleeve?new THREE.MeshStandardMaterial({map:sleeve.texture,metalness:.25,roughness:.55,side:THREE.DoubleSide}):m.steel,inner=m.steel.clone();inner.side=THREE.BackSide;
 mesh(body,surface(32,71,6,6),sm,[0,0,60]).receiveShadow=false;mesh(body,surface(32,71,3.35,3.35),inner,[0,0,60]);ring(body,3.35,6,.1,[32,0,60],m.steel,'x');ring(body,3.35,6,.1,[71,0,60],m.steel,'x');
 const thimble=new THREE.Group();body.add(thimble);register('micrometer:thimble',thimble,['turn']);
 const graduated=texture(1024,2048,c=>{c.fillStyle='#e1e3df';c.fillRect(0,0,1024,2048);c.strokeStyle=c.fillStyle='#172126';c.lineWidth=3;c.font='46px sans-serif';c.textAlign='center';c.textBaseline='middle';for(let n=0;n<50;n++){const y=((.5-n/50+1)%1)*2048;c.beginPath();c.moveTo(0,y);c.lineTo(n%5===0?470:300,y);c.stroke();if(n%5===0)c.fillText(n,735,y);}});
 const tm=graduated?new THREE.MeshStandardMaterial({map:graduated.texture,metalness:.25,roughness:.55,side:THREE.DoubleSide}):m.metal;
 mesh(thimble,surface(45,53,6.6,8.5),tm).receiveShadow=false;mesh(thimble,surface(53,74,8.5,8.5),m.metal).receiveShadow=false;mesh(thimble,surface(45,74,6.4,6.4),inner);ring(thimble,6.4,6.6,.12,[45,0,0],m.steel,'x');cylinder(thimble,8.5,3,[75.5,0,0],m.black,'x');cylinder(thimble,3,3,[78.5,0,0],m.steel,'x');
 const knurl=texture(1024,1024,c=>{c.fillStyle='#a5adb0';c.fillRect(0,0,1024,1024);c.strokeStyle='#67777d';c.lineWidth=3;for(let i=-1024;i<2048;i+=38)for(const sign of [-1,1]){c.beginPath();c.moveTo(0,i);c.lineTo(1024,i+sign*1024);c.stroke();}});
 if(knurl)mesh(thimble,surface(57,73,8.502,8.502),new THREE.MeshStandardMaterial({map:knurl.texture,metalness:.6,roughness:.55,side:THREE.DoubleSide}));
 const spindle=cylinder(body,3.175,75,[0,0,60],m.steel,'x'),ratchet=new THREE.Group();body.add(ratchet);cylinder(ratchet,5.5,10,[85,0,0],m.black,'x');register('micrometer:ratchet',ratchet,['turn']);
 for(let i=0;i<36;i++){const a=i*Math.PI/18;box(ratchet,[9,.23,.23],[85,-5.45*Math.cos(a),5.45*Math.sin(a)],m.metal).rotation.x=-a;}
 h.print(root,'MECHANICAL MICROMETER',[83,4.8],[80,120,5.01]);
 h.print(root,'0–25 mm    0.01 mm div.',[82,4.5],[80,113,5.01]);
 h.print(root,'SPINDLE 0.5 mm / rev',[80,4],[80,106,5.01]);
 h.print(root,'X 0.5 mm/rev    Y 2.5 mm/rev',[85,3.7],[80,99,5.01]);
 h.print(root,'Y',[8,4],[91,-29,4.05],'#e3e9e9');
 h.print(carriage,'X',[7,5],[113.01,0,21],'#27343d','x');
 h.print(body,'0–25 mm',[21,4],[10,-28,64.05],'#e3e9e9');
 return {scaleTarget:()=>[state.x+45+thimble.position.x,state.y-6.6,60],update(){
  const scale=micrometerScale(state);carriage.position.y=state.y;body.position.set(state.x,state.y,0);spindle.position.x=37.5+state.opening;spindle.rotation.x=2*Math.PI*(state.opening+state.zeroError)/PITCH;
  thimble.position.set(scale.edge-45,0,60);thimble.rotation.x=scale.angle;ratchet.position.set(scale.edge-45,0,60);ratchet.rotation.x=state.ratchetAngle;
  lock.rotation.z=state.locked?Math.PI/2:0;xKnob.rotation.x=state.x*2*Math.PI/X_PITCH;yKnob.rotation.y=state.y*2*Math.PI/Y_PITCH;
 }};
}
