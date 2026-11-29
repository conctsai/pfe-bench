import {THREE} from '../shared/stage.js';
import {G} from './geometry.js';
import {DRIVE_INPUT_MIN,driveTwistRad,outputToDriveTurns} from './drive.js';

// Visible compliant section of the remote angular drive. The calibrated
// effective spring stiffness includes end effects; both end phases are real.
export function makeElasticDrive(stage,deck,H,{navy,brass,enamel}) {
 const {box,cylinder,mesh,materials:m}=stage;
 const centre=[126,-82,18],L=G.driveCoilLengthMm,baseSpan=2*Math.PI*G.driveCoilTurns;
 const ends=[centre[0]-L/2,centre[0]+L/2];
 const input=cylinder(deck,4,4,[ends[0]-2,centre[1],centre[2]],navy,'x');
 const output=cylinder(deck,4,4,[ends[1]+2,centre[1],centre[2]],navy,'x');
 input.name='drive-input-collar';output.name='drive-load-collar';
 box(input,[.3,3,.7],[2.1,2,0],brass);
 box(output,[.3,3,.7],[-2.1,2,0],brass);
 for(const x of [ends[0]-2,ends[1]+2])box(deck,[6,6,12],[x,centre[1],8],navy);
 class CoilCurve extends THREE.Curve {
  constructor(start,span,radius){super();this.start=start;this.span=span;this.radius=radius;}
  getPoint(t,target=new THREE.Vector3()) {
   const a=this.start+this.span*t;
   return target.set(ends[0]+L*t,centre[1]+this.radius*Math.cos(a),centre[2]+this.radius*Math.sin(a));
  }
 }
 const coil=mesh(deck,new THREE.TubeGeometry(new CoilCurve(0,baseSpan,G.driveCoilRadiusMm),
  192,G.driveWireRadiusMm,8,false),m.steel);coil.name='elastic-drive-coil';
 const links=ends.map(()=>cylinder(deck,G.driveWireRadiusMm,1,[0,0,0],m.steel));
 function link(object,a,b) {
  const v=new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
  object.position.set(...a.map((x,i)=>(x+b[i])/2));
  object.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),v.clone().normalize());
  object.scale.z=v.length();
 }
 let lastInput=NaN,lastOutput=NaN,radius=G.driveCoilRadiusMm,penetration=0;
 function update(state) {
  const inputTurns=state.driveInputTurns-DRIVE_INPUT_MIN;
  const loadTurns=outputToDriveTurns(state.thetaDeg)-DRIVE_INPUT_MIN;
  const start=-2*Math.PI*(inputTurns%1),span=baseSpan+driveTwistRad(state.driveInputTurns,state.thetaDeg);
  input.rotation.x=start;output.rotation.x=-2*Math.PI*(loadTurns%1);
  // Keep the active wire arclength constant as the spring winds/unwinds.
  radius=G.driveCoilRadiusMm*baseSpan/span;
  if(state.driveInputTurns!==lastInput||state.thetaDeg!==lastOutput) {
   coil.geometry.dispose();coil.geometry=new THREE.TubeGeometry(new CoilCurve(start,span,radius),
    192,G.driveWireRadiusMm,8,false);
   lastInput=state.driveInputTurns;lastOutput=state.thetaDeg;
  }
  for(let i=0;i<2;i++) {
   const a=start+(i?span:0);
   link(links[i],[ends[i],centre[1]+3.5*Math.cos(a),centre[2]+3.5*Math.sin(a)],
    [ends[i],centre[1]+radius*Math.cos(a),centre[2]+radius*Math.sin(a)]);
  }
 }
 function audit() {
  const extent=radius+G.driveWireRadiusMm;
  penetration=Math.max(penetration,2-(centre[2]-extent),
   -95.5-(centre[1]-extent),(centre[1]+extent)-(-70),0);
  return penetration;
 }
 return {update,audit};
}
