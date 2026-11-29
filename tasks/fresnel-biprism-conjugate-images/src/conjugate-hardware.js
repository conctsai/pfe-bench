import {THREE} from '../shared/stage.js';
import {C,micrometerGeometry} from './conjugate-geometry.js';
import {lensSag} from './conjugate-optics.js';

export function group(parent,pos=[0,0,0]) {
 const g=new THREE.Group();g.position.set(...pos);parent.add(g);return g;
}

export function convexGlass(stage,parent,material) {
 const vertices=[],indices=[],segments=96,rings=20;
 for(const side of [-1,1])for(let j=0;j<=rings;j++) {
  const r=C.glassRadius*j/rings;
  const x=side*(C.lensThickness/2-lensSag(r));
  for(let k=0;k<=segments;k++) {
   const a=2*Math.PI*k/segments;
   vertices.push(x,r*Math.cos(a),r*Math.sin(a));
  }
 }
 const stride=segments+1,layer=(rings+1)*stride;
 for(let side=0;side<2;side++)for(let j=0;j<rings;j++)for(let k=0;k<segments;k++) {
  const a=side*layer+j*stride+k,b=a+stride;
  if(side===0)indices.push(a,b,a+1,a+1,b,b+1);
  else indices.push(a,a+1,b,a+1,b+1,b);
 }
 for(let k=0;k<segments;k++) {
  const a=rings*stride+k,b=layer+a;
  indices.push(a,b,a+1,a+1,b,b+1);
 }
 const geo=new THREE.BufferGeometry();
 geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
 geo.setIndex(indices);geo.computeVertexNormals();
 const lens=stage.mesh(parent,geo,material,[0,0,C.axisZ]);lens.name='conjugate-convex-glass';
 return lens;
}

// Native micrometer, along Y. The sleeve's zero is at the drum edge when
// the reticle reaches its negative stop. This inward-reading head covers
// preceding sleeve divisions as it advances. The encoder and drum use the
// same displacement; no independent cosmetic dial angle.
export function buildMicrometer(stage,parent,hw) {
 const {box,cylinder,mesh,texture,materials:m}=stage;
 const x=24,z=80,zero=micrometerGeometry(C.scanMin).sleeveZeroY;
 box(parent,[13,8,12],[x,-27,z],m.black);
 box(parent,[9,8,30],[x,-27,59],m.black); // collar foot rests on the carriage
 const sleeve=cylinder(parent,4,27,[x,-41.5,z],m.steel,'y');
 sleeve.name='micrometer-sleeve';
 // Flat tangent engraving on the top of the fixed sleeve (0.5 mm pitch).
 for(let k=0;k<=12;k++) {
  const length=k%2?1.3:2.1;
  box(parent,[length,.045,.045],[x+length/2,zero+k*.5,z+4.04],m.ink);
  if(k%2===0)hw.print(parent,String(k/2),[.8,.85],[x-1,zero+k*.5,z+4.08]);
 }
 // One index at theta=0, exactly the zero-division meridian of the drum.
 box(parent,[.06,12,.04],[x,zero+5,z+4.06],m.ink);
 const spindle=cylinder(parent,1.4,36,[x,0,z],m.steel,'y');spindle.name='micrometer-spindle';
 const thimble=group(parent,[x,0,z]);thimble.name='micrometer-thimble';
 cylinder(thimble,6,18,[0,0,0],m.metal,'y');
 for(let k=0;k<40;k++) {
  const a=k*Math.PI/20;
  box(thimble,[.5,8,.5],[5.9*Math.sin(a),-4,5.9*Math.cos(a)],m.black);
 }
 // Cylindrical engraving. Positive readings rotate the drum negatively;
 // therefore the division at the fixed top index equals r mod 0.5 mm.
 const tex=texture(2000,256,c=>{
  c.fillStyle='#dce0d9';c.fillRect(0,0,2000,256);
  c.strokeStyle='#22353d';c.fillStyle='#22353d';c.textAlign='center';
  c.font='48px sans-serif';c.lineWidth=3;
  for(let k=0;k<50;k++) {
   const u=k/50*2000;
   c.beginPath();c.moveTo(u,0);c.lineTo(u,k%5===0?100:60);c.stroke();
   if(k%5===0)c.fillText(String(k),u,168);
  }
 });
 if(tex) {
  const pos=[],uv=[],index=[];
  for(let k=0;k<=200;k++)for(const end of [0,1]) {
   const a=k/200*2*Math.PI;
   pos.push(6.04*Math.sin(a),9-end*7,6.04*Math.cos(a));uv.push(k/200,1-end);
  }
  for(let k=0;k<200;k++)index.push(2*k,2*k+1,2*k+2,2*k+1,2*k+3,2*k+2);
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setIndex(index);geo.computeVertexNormals();
  mesh(thimble,geo,new THREE.MeshBasicMaterial({map:tex.texture,side:THREE.DoubleSide}));
 }
 const index=box(parent,[.14,3,.14],[x,zero+9.5,z+4.1],m.ink);index.name='micrometer-index';
 const slide=group(parent);slide.name='reticle-slide';
 // Its near face is exactly scanY-12, in contact with the spindle end.
 const contact=box(slide,[10,6,8],[x,-9,z],m.metal);contact.name='micrometer-contact';
 box(slide,[24,10,3],[12,-7,90],m.black);
 box(slide,[2,2,18],[1,-6,99],m.metal);
 for(const y of [-6,6])box(slide,[.7,.7,16],[0,y,C.axisZ],m.black);
 for(const dz of [-8,8])box(slide,[.7,12,.7],[0,0,C.axisZ+dz],m.black);
 const wire=box(slide,[.012,.006,14],[-.02,0,C.axisZ],m.ink);wire.name='micrometer-crosswire';
 // Fixed guides and a return spring act on the opposite side of the slide.
 for(const gx of [19,29])cylinder(parent,.9,30,[gx,0,z-3],m.steel,'y');
 box(parent,[12,2,8],[x,9,z],m.black);
 const spring=group(parent,[x,0,z]);
 for(let k=0;k<12;k++)stage.ring(spring,1.5,1.8,.3,[0,k,0],m.steel,'z').rotation.x=Math.PI/2;
 return {spindle,thimble,slide,contact,wire,spring,
  sync(scanY) {
   const q=micrometerGeometry(scanY);
   spindle.position.y=q.spindleCenterY;
   thimble.position.y=q.thimbleCenterY;thimble.rotation.y=q.angle;
   slide.position.y=scanY;
   spring.position.y=scanY-6;spring.scale.y=(14-scanY)/11;
  }};
}
