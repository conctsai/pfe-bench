import {THREE} from '../shared/stage.js';
import {G} from './geometry.js';
import {screwPositionMm,outputToDriveTurns,SCREW_MIN_MM,SCREW_MAX_MM} from './drive.js';

// A rear-mounted lead screw drives a pin in a slotted output lever. It does
// not overlap the native scale. The fixed guide offset is the marked L_perp.
export function makeTangentDrive(stage,deck,arm,{navy,brass}) {
 const {box,cylinder,ring,mesh,materials:m}=stage;
 const Y=111+G.tangentOffsetMm;
 for(const x of [115,162])box(deck,[6,8,40],[x,135,22],navy);
 box(deck,[58,36,6],[139,153,40],navy);
 for(const x of [118.5,159]) {
  box(deck,[6,8,3],[x,Y,43.5],navy);
  ring(deck,1.8,4,6,[x,Y,48],navy,'x');
 }
 const slot=new THREE.Group();slot.name='tangent-slot';arm.add(slot);
 slot.rotation.z=(G.tangentDatumDeg-58.5)*Math.PI/180;
 const slotLength=G.tangentSlotLengthMm;
 for(const x of [-2.5,2.5])box(slot,[1,slotLength,3],[x,slotLength/2,0],brass);
 for(const y of [2,slotLength-1])box(slot,[6,2,3],[0,y,0],brass);
 const screw=new THREE.Group();screw.position.set(115,Y,48);deck.add(screw);
 screw.name='tangent-lead-screw';
 cylinder(screw,1.5,50,[25,0,0],m.steel,'x');
 class Thread extends THREE.Curve {
  getPoint(t,out=new THREE.Vector3()) {
   const a=2*Math.PI*50*t/G.tangentPitchMm;
   return out.set(50*t,1.6*Math.cos(a),1.6*Math.sin(a));
  }
 }
 mesh(screw,new THREE.TubeGeometry(new Thread(),400,.15,6,false),m.steel);
 const carriage=new THREE.Group();carriage.name='tangent-carriage';deck.add(carriage);
 ring(carriage,1.8,4,6,[0,0,0],brass,'x');
 const pin=cylinder(carriage,2,6,[0,0,6],m.steel);pin.name='tangent-pin';
 // Preloaded 4 mm pin/slot bearing; guide sleeves prevent nut rotation.
 box(carriage,[6,13,1],[0,0,-3.1],brass);
 for(const dy of [-6.5,6.5]) {
  cylinder(deck,.6,54,[139.5,Y+dy,46],m.steel,'x');
  for(const x of [115,164])box(deck,[3,3,3],[x,Y+dy,44.5],navy);
  ring(carriage,.65,1.2,6,[0,dy,-2],brass,'x');
 }
 const stops=[
  ring(deck,1.8,4,.5,[110+SCREW_MIN_MM-3.25,Y,48],m.steel,'x'),
  ring(deck,1.8,4,.5,[110+SCREW_MAX_MM+3.25,Y,48],m.steel,'x')
 ];
 stops[0].name='tangent-low-stop';stops[1].name='tangent-high-stop';
 let penetration=0;
 function update(state) {
  carriage.position.set(110+screwPositionMm(state.thetaDeg),Y,48);
  screw.rotation.x=-2*Math.PI*outputToDriveTurns(state.thetaDeg);
 }
 function audit() {
  const x=carriage.position.x-110;
  // Real nut faces against the fixed stop-ring faces; pin in the real slot.
  // Same 1e-9 mm numerical contact resolution as the mirror/roll stops.
  penetration=Math.max(penetration,SCREW_MIN_MM-x-1e-9,x-SCREW_MAX_MM-1e-9,0);
  const a=-(arm.rotation.z+slot.rotation.z);
  const across=x*Math.cos(a)-G.tangentOffsetMm*Math.sin(a);
  const along=x*Math.sin(a)+G.tangentOffsetMm*Math.cos(a);
  penetration=Math.max(penetration,Math.abs(across)-1e-9,4-(along-2),
   along+2-(slotLength-2),0);
  return penetration;
 }
 return {update,audit};
}
