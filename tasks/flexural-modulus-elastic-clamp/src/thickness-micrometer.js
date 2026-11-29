import {THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {MICROMETER_DIGITS} from './thickness-image-reading.js';

export const H_MICROMETER=Object.freeze({pitchMM:.5,divisions:50,minMM:1,maxMM:9,
 sleeveStepMM:.5,sleeveZeroZ:40,sleeveRadiusMM:6,thimbleBoreMM:6.4});
export function thicknessScale(opening) {
 if(!Number.isFinite(opening)||opening<1||opening>9) throw Error('Invalid h screw travel');
 const turns=opening/.5;
 return {edgeZ:40+opening,angle:-2*Math.PI*turns,
  sleeveMM:Math.floor(opening*2)/2,division:(opening*100)%50};
}
// Curved, physical steel surfaces. Axial texture X is world Z, not a flat screen.
function surface(z0,z1,r0,r1) {
 const vertices=[],uv=[],indices=[],n=256;
 for(let i=0;i<=n;i++) {
  const phi=-Math.PI+i*2*Math.PI/n;
  for(let j=0;j<2;j++) {const r=j?r1:r0;vertices.push(-r*Math.sin(phi),-r*Math.cos(phi),j?z1:z0);uv.push(j,i/n);}
 }
 for(let i=0;i<n;i++) {const a=2*i;indices.push(a,a+1,a+2,a+2,a+1,a+3);}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
 g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();return g;
}
function number(c,n,x,y,cellX,cellY) {
 const text=String(n),width=(text.length*6-1)*cellX;
 [...text].forEach((d,j)=>MICROMETER_DIGITS[+d].forEach((row,iy)=>[...row].forEach((v,ix)=>{
  if(v==='1') c.fillRect(x-width/2+(j*6+ix)*cellX,y-3.5*cellY+iy*cellY,cellX,cellY);
 })));
}
export function addThicknessMicrometer(stage,{datum,deckZ,upperPad,lowerPad,frameMaterial}) {
 const {box,cylinder,mesh,ring,texture,materials:m}=stage,h=hardware(stage);
 const root=new THREE.Group();stage.root.add(root);root.position.set(...datum);root.name='hMicrometer';
 const name=(o,s)=>{o.name='hMicrometer'+s;return o;};
 const fixed=(s,size,pos,mat=frameMaterial)=>name(box(root,size,pos,mat),s);
 const base=deckZ-datum[2],height=20-(base+6),z=(20+base+6)/2;
 const foot=fixed('Foot',[14,20,6],[0,-4,base+3]);
 for(const x of [-4,4]) stage.bolt(root,[x,-4,base+6.6],1.5);
 const guides=[];
 for(const sign of [-1,1]) {
  guides.push(fixed('PostSide'+sign,[3,8,height],[sign*4.5,-10,z]));
  guides.push(fixed('PostLip'+sign,[1,2,height],[sign*2.5,-7,z]));
 }
 guides.push(fixed('PostBack',[6,2,height],[0,-13,z]));
 const arm=fixed('HeadArm',[12,10,6],[0,-9,23]);
 const nut=name(ring(root,2.4,6,6,[0,0,23],frameMaterial,'z'),'Nut');
 // The original lower contact has a separate, captured RUN-release slide.
 const anvilSlide=new THREE.Group();root.add(anvilSlide);anvilSlide.name='hMicrometerAnvilSlide';
 const anvilPlunger=name(box(anvilSlide,[6,4,16],[0,-10,0],m.steel),'AnvilPlunger');
 const anvilArm=name(box(anvilSlide,[4,8,3],[0,-6,0],m.metal),'AnvilArm');
 fixed('Plate',[14,.8,12],[0,-14.4,10]);
 for(const [text,zz] of [['h / 1–9 mm',13.8],['0.5 mm/rev',10],['0.01 mm/div',6.2]])
  h.print(root,text,[13,3],[0,-14.81,zz],'#eef1e6','y');

 const sleeveTexture=texture(2048,2048,c=>{
  c.fillStyle='#e1e3df';c.fillRect(0,0,2048,2048);c.fillStyle=c.strokeStyle='#152027';
  const x=mm=>(40+mm-26)/26*2048,y=phi=>1024-phi/(2*Math.PI)*2048;
  c.lineWidth=4;c.beginPath();c.moveTo(x(-2),1024);c.lineTo(x(9.5),1024);c.stroke();
  for(let i=0;i<=19;i++) {
   c.beginPath();c.moveTo(x(i/2),1024);c.lineTo(x(i/2),y(i%2?-.30:.33));c.stroke();
   if(i%2===0) number(c,i/2,x(i/2),y(.65),.13/26*2048,1.1/7/(2*Math.PI*6)*2048);
  }
 });
 const marked=tex=>tex?new THREE.MeshStandardMaterial({map:tex.texture,metalness:.1,roughness:.72}):m.steel;
 const inner=m.steel.clone();inner.side=THREE.BackSide;
 const sleeve=name(mesh(root,surface(26,52,6,6),marked(sleeveTexture)),'Sleeve');
 name(mesh(root,surface(26,52,2.4,2.4),inner),'SleeveBore');
 ring(root,2.4,6.1,.3,[0,0,25.85],m.metal,'z');ring(root,2.4,6,.1,[0,0,52.05],m.metal,'z');
 const thimble=new THREE.Group();root.add(thimble);thimble.name='hMicrometerThimble';
 const thimbleTexture=texture(1024,2048,c=>{
  c.fillStyle='#e1e3df';c.fillRect(0,0,1024,2048);c.fillStyle=c.strokeStyle='#152027';c.lineWidth=3;
  for(let n=0;n<50;n++) {
   const yy=((.5+n/50)%1)*2048;
   c.beginPath();c.moveTo(0,yy);c.lineTo((n%5===0?5:3)/8*1024,yy);c.stroke();
   if(n%5===0) number(c,n,6.2/8*1024,yy,.13/8*1024,1.1/7/(2*Math.PI*8)*2048);
  }
 });
 const bevel=name(mesh(thimble,surface(0,8,6.6,8.5),marked(thimbleTexture)),'Bevel');
 const shell=name(mesh(thimble,surface(8,26,8.5,8.5),m.metal),'Shell');
 name(mesh(thimble,surface(0,26,6.4,6.4),inner),'ThimbleBore');
 // The narrow blackened rim is a physical circumferential edge, not a reticle.
 name(mesh(thimble,surface(0,.07,6.6,6.616625),m.black),'Rim');
 ring(thimble,6.4,6.6,.1,[0,0,-.05],m.metal,'z');
 cylinder(thimble,8.5,2,[0,0,27],m.metal);
 cylinder(thimble,2.8,3,[0,0,29.5],m.steel);
 cylinder(thimble,5.5,8,[0,0,35],m.black);
 for(let i=0;i<32;i++) {
  const a=i*2*Math.PI/32;
  const ridge=box(thimble,[.3,.3,7],[5.5*Math.cos(a),5.5*Math.sin(a),35],m.metal);ridge.rotation.z=a;
 }
 const spindle=name(cylinder(root,2.4,64,[0,0,35],m.steel),'Spindle');
 stage.register('thickness',thimble,['turn']); // Exactly the real rotating surfaces.
 function update(opening,measuring) {
  const q=thicknessScale(opening);
  thimble.position.z=q.edgeZ;thimble.rotation.z=q.angle;
  spindle.position.z=35+opening;spindle.rotation.z=q.angle;
  anvilSlide.position.z=-1.5-(measuring?0:9);
 }
 const bounds=o=>new THREE.Box3().setFromObject(o);
 function clearances() {
  stage.root.updateWorldMatrix(true,true);
  const f=bounds(foot),p=bounds(anvilPlunger),a=bounds(anvilArm),lo=bounds(lowerPad),up=bounds(upperPad),s=bounds(spindle);
  const sl=bounds(sleeve),b=bounds(bevel),sh=bounds(shell),n=bounds(nut);
  return {
   hMicrometerSpindleSeatGap:Math.abs(s.min.z-up.max.z),
   hMicrometerAnvilSeatOverlap:Math.min(a.max.y,lo.max.y)-Math.max(a.min.y,lo.min.y),
   hMicrometerAnvilBottomGap:p.min.z-f.max.z,
   hMicrometerUpperArmGap:n.min.z-up.max.z,
   hMicrometerSleeveEngagement:Math.min(sl.max.z,sh.max.z)-Math.max(sl.min.z,b.min.z),
   hMicrometerThreadEngagement:Math.min(sl.max.z,s.max.z)-Math.max(sl.min.z,s.min.z)
  };
 }
 return {root,update,clearances};
}
