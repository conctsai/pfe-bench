// Official mechanical micrometer surfaces/graduations, remounted in this stage.
// No extra specimen, canvas, scale magnification, or solved-size display.
import {THREE} from '../shared/stage.js';
import {micrometerParts,mountParts,STATION,PITCH,TIP_R,TIP_LENGTH,V_ANGLE} from './micrometer-geometry.js';
// The V is two convex prisms. Use the exact collision vertices and explicitly
// triangulate all six faces; no decorative substitute for the contact surface.
function prism(vertices){
 const index=[0,1,2,0,2,3,4,6,5,4,7,6,0,4,5,0,5,1,1,5,6,1,6,2,2,6,7,2,7,3,3,7,4,3,4,0];
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices.flat(),3));g.setIndex(index);g.computeVertexNormals();return g;
}
function surface(x0,x1,r0,r1){
 const vertices=[],uv=[],index=[],n=256;
 for(let i=0;i<=n;i++){const phi=-Math.PI+i*2*Math.PI/n;for(let j=0;j<2;j++){const r=j?r1:r0;vertices.push(j?x1:x0,-r*Math.cos(phi),r*Math.sin(phi));uv.push(j,i/n);}}
 for(let i=0;i<n;i++){const a=2*i;index.push(a,a+1,a+2,a+2,a+1,a+3);}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(index);g.computeVertexNormals();return g;
}
export function makeMicrometerStation(stage,state){
 const {root,materials:m,box,cylinder,ring,mesh,texture,panel,register}=stage;
 for(const p of mountParts())if(!p.collisionOnly)box(root,p.size,p.pos,m[p.material]);
 const calibration={angle:String(V_ANGLE),tipDiameter:(2*TIP_R).toFixed(3)};
 const plate=texture(1400,160,c=>{c.fillStyle='#d4d9d8';c.fillRect(0,0,1400,160);c.fillStyle='#202a2d';c.textAlign='center';c.font='42px sans-serif';c.fillText('RAW AXIAL MICROMETER   0–25 mm',700,43);c.font='40px sans-serif';c.fillText('0.5 mm/rev     0.01 mm graduations',700,95);c.fillText('V '+calibration.angle+'°     FLAT PIN Ø'+calibration.tipDiameter+' mm',700,147);});
 const nameplate=panel(root,[66,7],[STATION[0]+14,STATION[1]-30.01,4],plate,'y');
 for(const dx of [-12,40])for(const dy of [-22,22])stage.bolt(root,[STATION[0]+dx,STATION[1]+dy,8.04],1.6);
 const rig=new THREE.Group();rig.position.set(STATION[0]+60,STATION[1],STATION[2]);rig.rotation.y=-Math.PI/2;root.add(rig);
 let lock;
 for(const p of micrometerParts().fixed){if(['frame','sleeve'].includes(p.tag))continue;if(p.tag==='v-anvil'){const material=m.steel.clone();material.side=THREE.DoubleSide;mesh(rig,prism(p.vertices),material);continue;}const o=cylinder(rig,p.r,p.length,p.pos,m[p.material],p.axis);if(p.tag==='lock'){lock=o;register('micrometer:lock',o,['turn']);}}
 const profile=new THREE.Shape(),a=Math.PI+.3,b=2*Math.PI-.3;
 for(let i=0;i<=48;i++){const t=a+(b-a)*i/48,x=10+36*Math.cos(t),z=64+36*Math.sin(t);if(i===0)profile.moveTo(x,z);else profile.lineTo(x,z);}
 for(let i=48;i>=0;i--){const t=a+(b-a)*i/48;profile.lineTo(10+27*Math.cos(t),64+27*Math.sin(t));}profile.closePath();const fg=new THREE.ExtrudeGeometry(profile,{depth:8,bevelEnabled:false});fg.translate(0,0,-4);fg.rotateX(Math.PI/2);mesh(rig,fg,m.blue);
 box(lock,[2.8,.45,.1],[0,0,2.55],m.ink);
 const sleeve=texture(2048,1024,c=>{c.fillStyle='#d4d9d8';c.fillRect(0,0,2048,1024);c.strokeStyle='#202a2d';c.fillStyle='#202a2d';c.lineWidth=3;c.font='42px sans-serif';c.textAlign='center';c.textBaseline='middle';const x=mm=>(45+mm-32)/39*2048,y=a=>512-a/(2*Math.PI)*1024;c.beginPath();c.moveTo(x(-2),512);c.lineTo(x(25.5),512);c.stroke();for(let n=0;n<=51;n++){const mm=n/2;c.beginPath();c.moveTo(x(mm),512);c.lineTo(x(mm),y(n%2===0?.33:-.30));c.stroke();if(n%10===0)c.fillText(n/2,x(mm),y(.65));}});
 const sm=sleeve?new THREE.MeshStandardMaterial({map:sleeve.texture,metalness:.45,roughness:.5,side:THREE.DoubleSide}):m.steel;
 const innerMetal=m.steel.clone();innerMetal.side=THREE.BackSide;
 mesh(rig,surface(32,71,6,6),sm,[0,0,60]).receiveShadow=false;mesh(rig,surface(32,71,3.35,3.35),innerMetal,[0,0,60]);ring(rig,3.35,6,.1,[32,0,60],m.steel,'x');ring(rig,3.35,6,.1,[71,0,60],m.steel,'x');
 const thimble=new THREE.Group();rig.add(thimble);register('micrometer:thimble',thimble,['turn']);
 const graduated=texture(1024,2048,c=>{c.fillStyle='#d4d9d8';c.fillRect(0,0,1024,2048);c.strokeStyle='#172126';c.fillStyle='#172126';c.lineWidth=3;c.font='46px sans-serif';c.textAlign='center';c.textBaseline='middle';for(let n=0;n<50;n++){const y=((.5-n/50+1)%1)*2048;for(const yy of [y-2048,y,y+2048]){c.beginPath();c.moveTo(0,yy);c.lineTo(n%5===0?470:300,yy);c.stroke();if(n%5===0)c.fillText(n,735,yy);}}});
 const tm=graduated?new THREE.MeshStandardMaterial({map:graduated.texture,metalness:.45,roughness:.5,side:THREE.DoubleSide}):m.metal;
 mesh(thimble,surface(45,53,6.6,8.5),tm).receiveShadow=false;mesh(thimble,surface(53,74,8.5,8.5),m.metal).receiveShadow=false;mesh(thimble,surface(45,74,6.4,6.4),innerMetal);ring(thimble,6.4,6.6,.12,[45,0,0],m.steel,'x');
 cylinder(thimble,8.5,3,[75.5,0,0],m.black,'x');cylinder(thimble,3,3,[78.5,0,0],m.steel,'x');
 const knurl=texture(1024,1024,c=>{c.fillStyle='#a5adb0';c.fillRect(0,0,1024,1024);c.strokeStyle='#67777d';c.lineWidth=3;for(let i=-1024;i<2048;i+=38)for(const sign of [-1,1]){c.beginPath();c.moveTo(0,i);c.lineTo(1024,i+sign*1024);c.stroke();}});
 if(knurl)mesh(thimble,surface(57,73,8.502,8.502),new THREE.MeshStandardMaterial({map:knurl.texture,metalness:.6,roughness:.55,side:THREE.DoubleSide}));
 const spindle=cylinder(rig,3.175,75-TIP_LENGTH,[0,0,60],m.steel,'x');
 const tip=cylinder(rig,TIP_R,TIP_LENGTH,[0,0,60],m.steel,'x');
 const ratchet=new THREE.Group();rig.add(ratchet);cylinder(ratchet,5.5,10,[85,0,0],m.black,'x');register('micrometer:ratchet',ratchet,['turn']);
 for(let i=0;i<36;i++){const a=i*Math.PI/18;const line=box(ratchet,[9,.23,.23],[85,-5.45*Math.cos(a),5.45*Math.sin(a)],m.metal);line.rotation.x=-a;}
 return {nameplate,calibration,update(){
  spindle.position.x=(75+TIP_LENGTH)/2+state.opening;spindle.rotation.x=2*Math.PI*(state.opening+state.zeroError)/PITCH;
  tip.position.x=TIP_LENGTH/2+state.opening;tip.rotation.x=spindle.rotation.x;
  thimble.position.set(state.opening+state.zeroError,0,60);thimble.rotation.x=2*Math.PI*(state.opening+state.zeroError)/PITCH;
  ratchet.position.set(state.opening+state.zeroError,0,60);ratchet.rotation.x=state.ratchetAngle;lock.rotation.z=state.locked?Math.PI/2:0;
 }};
}
