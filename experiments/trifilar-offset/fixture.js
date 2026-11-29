import {THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {OFFSETS,RAIL_ANGLE,LEAD,CARRIAGE,RODS,STOP_LENGTH,STOP_CENTRES,DOCK,VANE} from './geometry.js';

function threadMesh(first,last,hand){
 const positions=[],indices=[],n=Math.ceil((last-first)/LEAD*24);
 const profile=[[-.36,2.12],[-.12,2.5],[.12,2.5],[.36,2.12]];
 for(let i=0;i<=n;i++){
  const x=first+(last-first)*i/n,a=hand*2*Math.PI*x/LEAD;
  for(const [dx,r] of profile)positions.push(x+dx,r*Math.cos(a),r*Math.sin(a));
 }
 for(let i=0;i<n;i++)for(let j=0;j<4;j++){
  const a=4*i+j,b=4*i+(j+1)%4,c=b+4,d=a+4;
  indices.push(a,b,c,a,c,d);
 }
 const end=4*n;
 indices.push(0,2,1,0,3,2,end,end+1,end+2,end,end+2,end+3);
 const geo=new THREE.BufferGeometry();
 geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 geo.setIndex(indices);
 geo.computeVertexNormals();
 return geo;
}

export function makeOffsetFixture(stage,assembly,s,z0){
 const {root,materials:m,mesh,box,cylinder,ring,knob,bolt,texture,panel,register}=stage,h=hardware(stage);
 const frame=new THREE.Group();
 frame.rotation.z=RAIL_ANGLE;
 assembly.add(frame);
 const caseMat=new THREE.MeshStandardMaterial({
  color:s.instrument.case==='black'?'#3a414a':'#c4ccd0',metalness:.68,roughness:.35
 });
 const fixtureMat=new THREE.MeshStandardMaterial({color:'#507386',metalness:.51,roughness:.47});
 function bore(parent,length,pos,material){
  const {width,height}=CARRIAGE;
  const shape=new THREE.Shape();
  shape.moveTo(-height/2,-width/2);shape.lineTo(height/2,-width/2);
  shape.lineTo(height/2,width/2);shape.lineTo(-height/2,width/2);shape.closePath();
  for(const [y,r] of [[-RODS.side,RODS.radius],[0,RODS.screw],[RODS.side,RODS.radius]]){
   const path=new THREE.Path();
   path.absarc(0,y,r+RODS.clearance,0,2*Math.PI,true);
   shape.holes.push(path);
  }
  const g=new THREE.ExtrudeGeometry(shape,{depth:length,bevelEnabled:false,curveSegments:36});
  g.translate(0,0,-length/2);
  g.rotateY(Math.PI/2);
  return mesh(parent,g,material,pos);
 }
 for(const y of [-RODS.side,RODS.side])cylinder(frame,RODS.radius,200,[0,y,CARRIAGE.z],m.steel,'x');
 const shaft=new THREE.Group();
 shaft.position.z=CARRIAGE.z;
 frame.add(shaft);
 cylinder(shaft,2.12,213,[0,0,0],m.steel,'x');
 mesh(shaft,threadMesh(-86,-24,1),m.metal);
 mesh(shaft,threadMesh(24,86,-1),m.metal);
 const wheels=[],carriages=[];
 for(const sign of [-1,1]){
  const k=knob(frame,[sign*107,0,CARRIAGE.z],9,'x');
  if(sign<0){k.rotateY(Math.PI);k.userData.baseQuaternion=k.quaternion.clone();}
  register(sign<0?'offset':'offset:rear',k,['turn']);
  wheels.push({k,sign});
  for(const x of STOP_CENTRES){
   box(frame,[STOP_LENGTH,52,6],[sign*x,0,7],fixtureMat);
   bore(frame,STOP_LENGTH,[sign*x,0,CARRIAGE.z],fixtureMat);
   for(const y of [-22,22])bolt(frame,[sign*x,y,24.65],1.6);
  }
  const carrier=new THREE.Group();
  frame.add(carrier);
  const cradle=new THREE.Group();
  cradle.position.z=3;
  carrier.add(cradle);
  carriages.push({carrier,cradle,sign});
  bore(carrier,CARRIAGE.length,[0,0,CARRIAGE.z],fixtureMat);
  // The central riser clears the stop fasteners and the handwheel even at
  // the ends of travel, where the circular specimen seat overhangs them.
  box(carrier,[16,43,3],[0,0,25.5],fixtureMat);
  cylinder(cradle,32,4,[0,0,26],m.metal);
  cylinder(cradle,32,1,[0,0,28.5],m.steel);
  cylinder(cradle,30,26,[0,0,42],caseMat);
  cylinder(cradle,29.7,1,[0,0,55.5],m.steel);
  ring(cradle,30.12,33,2,[0,0,30],m.black,'z');
  for(let i=0;i<4;i++){
   const a=(i+.5)*Math.PI/2;
   cylinder(cradle,1.3,4,[31.6*Math.cos(a),31.6*Math.sin(a),27],m.steel);
   bolt(cradle,[31.6*Math.cos(a),31.6*Math.sin(a),31.55],1.4);
  }
  ring(cradle,7.2,7.5,.03,[0,0,56.03],m.ink,'z');
  box(cradle,[12,.32,.03],[0,0,56.05],m.ink);
  box(cradle,[.32,12,.03],[0,0,56.05],m.ink);
  box(carrier,[1.2,10,1.4],[0,-29,12],m.steel);
  box(carrier,[1.2,1.6,5.7],[0,-34,9.85],m.ink);
 }
 // Both indicators are physically attached to the sleeves and follow the lead screw.
 const scale=texture(1600,128,c=>{
  c.fillStyle='#e4e5dd';c.fillRect(0,0,1600,128);
  c.fillStyle='#263945';c.strokeStyle='#263945';c.lineWidth=1.6;c.font='30px sans-serif';c.textAlign='center';
  for(let x=-80;x<=80;x++){
   const px=(x+80)*10;
   c.beginPath();c.moveTo(px,0);c.lineTo(px,x%5===0?44:20);c.stroke();
   if(x%10===0)c.fillText(Math.abs(x),Math.max(23,Math.min(1577,px)),80);
   if(Math.abs(x)===OFFSETS[0]||Math.abs(x)===OFFSETS[1])c.fillText(Math.abs(x)===OFFSETS[0]?'A':'B',px,119);
  }
 });
 box(frame,[165,14,2],[0,-35,5],m.black);
 const ruler=panel(frame,[160,13],[0,-35,6.18],scale);
 if(ruler){ruler.material.polygonOffset=true;ruler.material.polygonOffsetFactor=-1;ruler.material.polygonOffsetUnits=-2;ruler.castShadow=false;}
 // A radial dock tongue enters a real receiver only at the azimuth datum.
 for(const sign of [-1,1])box(assembly,[2.2,15,6],[sign*3.2,-123,DOCK.z],m.steel);
 box(assembly,[9,7,3],[0,-118,5.5],fixtureMat);
 const supportZ=z0+DOCK.z;
 box(root,[45,37,7],[0,-178,3.5],m.black);
 cylinder(root,6,supportZ-7,[0,-174,(supportZ+7)/2],m.steel);
 box(root,[20,20,16],[0,-174,supportZ],fixtureMat);
 const boltGuide=knob(root,[0,-188,supportZ],9,'y');
 register('dock',boltGuide,['turn']);
 const tongue=box(root,[DOCK.width,DOCK.length,5],[0,DOCK.y,supportZ],m.steel);
 cylinder(root,2.2,40,[0,-166,supportZ],m.steel,'y');
 // Photogate: the vane on the pointer moves between the lenses, outside the rotor rim.
 box(assembly,[19,2,2],[130,0,4.8],m.black);
 box(assembly,[7,VANE.width,15],[VANE.radius,0,12],m.ink);
 for(const sign of [-1,1]){
  box(root,[12,2.2,9],[136,sign*20.4,z0+5],m.rubber);
  box(root,[7,11,12],[VANE.radius+sign*11,0,z0+14],m.black);
  cylinder(root,2.2,1.5,[VANE.radius+sign*7,0,z0+14],m.blue,'x');
 }
 box(root,[33,9,5],[139,0,z0+27],fixtureMat);
 for(const x of [127,149])box(root,[5,6,9],[x,0,z0+22.5],fixtureMat);
 cylinder(root,5,z0+26,[157,0,(z0+26)/2],m.steel);
 box(root,[27,33,6],[157,0,3],m.black);
 h.cable(root,[[150,3,z0+26],[171,21,z0+32],[184,34,z0-45],[233,26,125],[267,-30,64],[295,-30,260],[315,-41,363]],m.rubber,1.9);
 return {carriages,sync(){
  const turns=(s.offset-OFFSETS[0])/LEAD;
  shaft.rotation.x=turns*2*Math.PI;
  for(const {k,sign} of wheels)h.spin(k,turns*2*Math.PI*sign);
  for(const {carrier,sign} of carriages)carrier.position.x=sign*s.offset;
  tongue.position.y=DOCK.y+s.dock;
  h.spin(boltGuide,s.dock*Math.PI);
 }};
}
