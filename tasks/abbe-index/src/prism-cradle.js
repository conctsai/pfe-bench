import {THREE} from '../shared/stage.js';
import {G} from './geometry.js';

// Arcuate goniometer with a virtual X pivot through the sealed interface.
// All optical-head parts retain their old local coordinates in `moving`.
export function makePrismCradle(stage,deck,H,{navy,brass}) {
 const {box,cylinder,mesh,materials:m}=stage;
 const interfaceZ=26.4, pivotZ=interfaceZ+G.cradleLiftMm;
 const pivot=new THREE.Group();pivot.name='prism-roll-pivot';pivot.position.set(-5,108,pivotZ);deck.add(pivot);
 const moving=new THREE.Group();moving.position.set(5,-108,-interfaceZ);pivot.add(moving);
 const bed=box(deck,[178,54,5],[-32,108,4.5],navy);bed.name='goniometer-bed';
 // Raised moving platform carries both the lamp and sealed prism block.
 const platform=box(moving,[152,54,3],[-32,108,.5],m.black);platform.name='goniometer-platform';
 function arc(parent,x,z,inner,outer,halfAngle,material) {
  const shape=new THREE.Shape(),A=halfAngle*Math.PI/180;
  for(let i=0;i<=40;i++) {
   const a=-A+2*A*i/40,y=outer*Math.sin(a),h=-outer*Math.cos(a);
   if(i===0)shape.moveTo(y,h);else shape.lineTo(y,h);
  }
  for(let i=40;i>=0;i--) {
   const a=-A+2*A*i/40;shape.lineTo(inner*Math.sin(a),-inner*Math.cos(a));
  }
  shape.closePath();
  const geometry=new THREE.ExtrudeGeometry(shape,{depth:4,bevelEnabled:false,curveSegments:1});
  const transform=new THREE.Matrix4().set(0,0,1,0, 1,0,0,0, 0,1,0,0, 0,0,0,1);
  geometry.applyMatrix4(transform);geometry.translate(x-2,108,z);
  return mesh(parent,geometry,material);
 }
 // Shoes are OUTSIDE the platform in X, so tilted platform corners cannot
 // cut through the fixed tracks. Runner/post radial envelope stays <34 mm.
 const stopPhi=(25+12)*Math.PI/180+Math.atan(.5/32);
 for(const x of [-114,50]) {
  box(deck,[8,12,2],[x,108,7.5],navy);
  for(const sign of [-1,1]) {
   const a=sign*stopPhi;
   const tab=box(deck,[4,1,4],[x,108+34*Math.sin(a),pivotZ-34*Math.cos(a)],m.steel);
   tab.rotation.x=a;tab.name=`roll-stop-${x}-${sign}`;
  }
  const shoe=arc(deck,x,pivotZ,34,37,40,navy);shoe.name=`shoe-${x}`;
  const runner=arc(moving,x,interfaceZ,30,33.8,12,brass);runner.name=`runner-${x}`;
  const post=cylinder(moving,2,6.4,[x,108,-4.2],m.steel);post.name=`cradle-post-${x}`;
  box(moving,[10,8,2],[x===-114?-110:47,108,0],brass);
 }
 // The fixed cable never tilts below the deck. Only this short slack loop
 // follows the moving lamp connector; the source/cell themselves stay sealed.
 // Route the supply lead along the bare left rim, outside the pupil plate.
 // The bulkhead terminal is on the housing, not on top of a specification.
 H.cable(deck,[[-128,115,18],[-187,100,10],[-204,65,9],
  [-204,-63,9],[-204,-120,9]],m.rubber,2);
 cylinder(deck,3,8,[-204,-120,5],m.rubber);
 function leadGeometry(roll) {
  const g=roll*Math.PI/180;
  const start=new THREE.Vector3(-93,108+4.4*Math.sin(g),pivotZ-4.4*Math.cos(g));
  const curve=new THREE.CatmullRomCurve3([start,new THREE.Vector3(-107,121,44),
   new THREE.Vector3(-119,120,32),new THREE.Vector3(-128,115,18)]);
  return new THREE.TubeGeometry(curve,40,2,10,false);
 }
 const flex=mesh(deck,leadGeometry(0),m.rubber);flex.name='flexible-lamp-lead';
 let lastRoll=NaN,penetration=0;
 function update(state) {
  pivot.rotation.x=state.rollDeg*Math.PI/180;
  if(state.rollDeg!==lastRoll) {
   flex.geometry.dispose();flex.geometry=leadGeometry(state.rollDeg);lastRoll=state.rollDeg;
  }
 }
 function audit() {
  const g=pivot.rotation.x;
  // Exact lower-corner sweep of the 152 x 54 x 3 mm moving platform.
  const lowest=pivot.position.z-27.4*Math.cos(g)-27*Math.abs(Math.sin(g));
  const radialEnvelope=Math.hypot(33.8,2);
  // Inner shoe boundary is polygonal: use its chord inradius, not 34 mm.
  const shoeInradius=34*Math.cos(Math.PI/180);
  const endAngle=12*Math.PI/180;
  const plus=stopPhi-(g+endAngle),minus=stopPhi+(g-endAngle);
  const stopGap=d=>32*Math.sin(d)-.5*Math.cos(d);
  penetration=Math.max(penetration,7-lowest,radialEnvelope-shoeInradius,
   -stopGap(plus)-1e-9,-stopGap(minus)-1e-9,0);
  return penetration;
 }
 return {moving,update,audit};
}
