import {THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {WELL} from './thermowell.js';
import {STEM} from './metrology.js';
import {WELL_BODY as B,closedWellProfile} from './well-geometry.js';

export function addThermowell(stage,state) {
 const {root,materials:m,mesh,box,cylinder,register}=stage,h=hardware(stage);
 const copper=stage.mat('#aa693e',.65,.3),pt=stage.mat('#c2c9c6',.7,.25);
 const glass=new THREE.MeshPhysicalMaterial({color:0xbfdde0,transparent:true,opacity:.23,
  roughness:.15,depthWrite:false,side:THREE.DoubleSide});
 // A continuous blind-ended body, not an open single-surface cylinder.
 // The complete circular floor is below the copper seat and closes the bore.
 const skin=new THREE.LatheGeometry(closedWellProfile().map(p=>new THREE.Vector2(...p)),64);
 skin.rotateX(Math.PI/2);
 const sheath=mesh(root,skin,glass,[B.x,B.y,0]);sheath.name='well-closed-sheath';
 // Standard look-focus can reach visible objects through transparent walls.
 // This does not change the body, thermal boundary, collisions or any control.
 sheath.userData.ignoreRay=true;
 const cup=box(root,[B.seatWidth,B.seatDepth,B.seatZ-B.floorZ],
  [B.x,B.y,(B.seatZ+B.floorZ)/2],copper);cup.name='well-copper-seat';
 const ntc=mesh(root,new THREE.SphereGeometry(1.1,24,16),m.black,[328.8,40,STEM.tipZMM]);
 ntc.name='well-fixed-ntc';
 for(const [x,y] of [[328.4,39.5],[329,40.6]]) {
  cylinder(root,STEM.diameterM*500,STEM.headZMM-STEM.tipZMM,
   [x,y,(STEM.headZMM+STEM.tipZMM)/2],copper);
 }
 // External identification tab bonded to the sheath, not through its wall.
 box(root,[16,1.2,7],[318,37,124],m.cream??pt);
 box(root,[.96,.8,.8],[326.48,37,124],copper);
 h.print(root,'NTC',[14,5],[318,36.3,124],'#17242a','y');

 const insert=new THREE.Group();root.add(insert);insert.name='well-moving-insert';
 const tip=mesh(insert,new THREE.SphereGeometry(B.tipR,32,24),pt,[B.insertX,B.insertY,B.tipR]);
 tip.name='well-moving-tip';
 const shaft=cylinder(insert,B.shaftR,WELL.insertLengthMM,
  [B.insertX,B.insertY,WELL.insertLengthMM/2+2*B.tipR],pt);
 shaft.name='well-moving-shaft';
 cylinder(insert,2,4,[B.insertX,B.insertY,WELL.insertLengthMM+3.6],m.black);
 const wheel=new THREE.Group();wheel.position.set(B.insertX,B.insertY,325);root.add(wheel);
 const profile=[new THREE.Vector2(1,-1),new THREE.Vector2(8,-1),new THREE.Vector2(8,1),
  new THREE.Vector2(1,1),new THREE.Vector2(1,-1)];
 const ring=new THREE.LatheGeometry(profile,40);ring.rotateX(Math.PI/2);
 mesh(wheel,ring,m.metal).name='well-guide-wheel';
 box(wheel,[12,3,2],[11.7,0,0],m.black);register('depth',wheel,['turn']);
 h.print(root,'d',[7,5],[B.insertX,27,319.4]);
 let cable=null,lastDepth=null,maxPenetration=0;
 return {
  update() {
   const bottom=WELL.headZMM-state.ptDepthMM;
   insert.position.z=bottom;wheel.rotation.z=-state.winding.depth*2*Math.PI;
   if(lastDepth!==state.ptDepthMM) {
    if(cable){root.remove(cable);cable.geometry.dispose();}
    cable=h.cable(root,[[B.insertX,B.insertY,bottom+WELL.insertLengthMM+5.6],
     [350,52,bottom+WELL.insertLengthMM+17],[358,71,346],[330,78,330]],m.steel,1.4);
    lastDepth=state.ptDepthMM;
   }
   insert.updateWorldMatrix(true,true);
   const b=new THREE.Box3().setFromObject(tip),rod=new THREE.Box3().setFromObject(shaft);
   maxPenetration=Math.max(maxPenetration,WELL.seatZMM-b.min.z,
    state.ptDepthMM-WELL.maxDepthMM,WELL.minDepthMM-state.ptDepthMM,0);
   // Actual mesh bounds, not the old nominal clamp-only audit. The arm/head are
   // axis-aligned boxes; a nonempty overlap is conservatively an obstruction.
   root.traverse(o=>{
    if(!o.userData.wellBoxObstacle)return;
    const obstacle=new THREE.Box3().setFromObject(o);
    for(const moving of [rod,b])if(moving.intersectsBox(obstacle)) {
     const overlap=moving.clone().intersect(obstacle).getSize(new THREE.Vector3());
     maxPenetration=Math.max(maxPenetration,Math.min(overlap.x,overlap.y,overlap.z));
    }
   });
   return maxPenetration;
  }
 };
}
