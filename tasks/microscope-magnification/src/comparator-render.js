import {THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G} from './geometry.js';
import {encoderDisplay} from './readout.js';
import {WINDOW} from './window-optics.js';
import {makeWindowReceiver} from './window-render.js';

// Exposed sine-arm mirror comparator, downstream/separate from the microscope.
export function makeComparator(stage,state,knobFactory) {
 const {root,box,cylinder,ring,mesh,mat,texture,panel,materials:m}=stage;
 const hw=hardware(stage),metal=mat('#c4a66b',.65,.3),enamel=mat('#284f59',.45,.35);
 const pale=mat('#d6dbd3',.3,.5),silver=mat('#dce6e8',.95,.1);
 const label=(t,size,pos,color='#263a40')=>hw.print(root,t,size,pos,color,'y');
 const group=(pos)=>{const g=new THREE.Group();g.position.set(...pos);root.add(g);return g;};
 // Open-front enclosure: the datum block has a genuine unobstructed pocket.
 box(root,[255,3,80],[940,-4,127],enamel);
 box(root,[3,42,80],[814,-25,127],enamel);
 box(root,[3,42,80],[1066,-25,127],enamel);
 box(root,[255,42,3],[940,-25,88.5],enamel);
 box(root,[255,42,3],[940,-25,165.5],enamel);
 box(root,[36,25,12],[950,10,156],enamel);

 const pivot=[850,-45,98];
 cylinder(root,3.7,12,[850,-37,98],m.metal,'y');
 cylinder(root,1.5,14,[850,-41,98],m.steel,'y');
 const arm=group(pivot);arm.name='comparator-arm';
 const rod=box(arm,[G.comparatorArmMM,2,2],[G.comparatorArmMM/2,0,0],metal);
 rod.name='comparator-radius-rod';
 const mirror=box(arm,[14,14,.2],[0,-5,0],silver);mirror.name='comparator-mirror';
 cylinder(arm,1.1,12,[G.comparatorArmMM,-6,0],m.steel,'y').name='comparator-crank-pin';

 const follower=group([872,-53,0]);follower.name='comparator-follower';
 // A crank pin enters the horizontal slot from the rear: the crank does not
 // penetrate the yoke's lower bar. Roller/slot contacts are intentional.
 box(follower,[36,4,1.9],[0,0,2.05],m.metal);
 const shoe=box(follower,[36,4,1.9],[0,0,-2.05],m.metal);
 shoe.name='comparator-contact-shoe';
 for(const x of [-17.4,17.4])box(follower,[1.2,4,2.2],[x,0,0],m.metal);
 // The follower stops short of the shaft. Two pads straddle an exterior
 // nut lug; their 0.012 mm axial clearance is the actual play operator gap.
 const web=box(follower,[2,10,4],[17.8,5,0],m.metal);
 web.name='comparator-fork-web';
 for(const sign of [-1,1]) {
  const pad=box(follower,[2,5,1],[17.8,11.5,sign*(.75+G.comparatorPlayMM/2+.5)],m.metal);
  pad.name=`comparator-fork-pad-${sign}`;
 }

 const spindle=group([894,-40,127]);spindle.name='comparator-spindle';
 const core=cylinder(spindle,1.5,48,[0,0,0],m.steel);
 core.name='comparator-spindle-core';
 const helix=[],n=Math.ceil(48/G.comparatorPitchMM*8);
 for(let i=0;i<=n;i++) {
  const z=48*i/n,a=2*Math.PI*z/G.comparatorPitchMM;
  helix.push(new THREE.Vector3(1.65*Math.cos(a),1.65*Math.sin(a),z-24));
 }
 const thread=mesh(spindle,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helix),n,.10,5,false),metal);
 thread.name='comparator-spindle-thread';
 const nut=ring(root,1.78,3,5,[894,-40,126],m.metal,'z');
 nut.name='comparator-drive-nut';
 const lug=box(nut,[4,2,1.5],[-4.5,0,0],m.metal);
 lug.name='comparator-nut-lug';
 const radialRange=geometry=>{
  const p=geometry.attributes.position;let min=Infinity,max=0;
  for(let i=0;i<p.count;i++){const r=Math.hypot(p.getX(i),p.getY(i));min=Math.min(min,r);max=Math.max(max,r);}
  return {min,max};
 };
 const shaftRadius=Math.max(radialRange(core.geometry).max,radialRange(thread.geometry).max);
 const nutRadii=radialRange(nut.geometry);
 for(const z of [102,152])box(root,[10,10,5],[894,-40,z],enamel);

 // Its certified arm ordinate includes the 3 mm shoe-to-slot-axis offset.
 const datum=group([883,-31,0]);datum.name='comparator-datum-block';
 const stop=box(datum,[14,6,8],[0,0,98+G.datumHeightMM-7],metal);
 stop.name='comparator-datum-face';
 box(root,[20,28,3],[883,-29,112],enamel);
 const datumButton=cylinder(root,7,9,[883,-55,103],m.black,'y');
 cylinder(datumButton,5.5,1,[0,-5,0],metal,'y');
 stage.register('datum',datumButton,['press']);
 label('DATUM',[28,5],[883,-49,92],'#dce7df');

 const scan=knobFactory(root,'scan',[1044,-55,122],18);
 cylinder(root,5,25,[1044,-36,122],m.metal,'y');
 box(root,[25,20,22],[1044,-19,122],enamel);
 cylinder(root,2,146,[967,-19,122],m.steel,'x');
 box(root,[53,1,24],[1040,-46,152],pale);
 
 
 box(root,[76,1,28],[852,-46,152],pale);
 label('R = 30.000 mm',[69,7],[852,-47,160]);
 label(`BEAM / AXIS ${G.comparatorBeamAxisDeg.toFixed(1)} deg`,[69,6],[852,-47,151]);
 label(`RX ARM DATUM ${G.comparatorDatumDeg.toFixed(1)} deg`,[69,6],[852,-47,142]);

 // The skew beam strikes the mirror ahead of the pivot bearing. Its actual
 // reflected ray reaches the fixed receiver entrance plane, not a sphere.
 const alpha=G.comparatorBeamAxisDeg*Math.PI/180,sa=Math.sin(alpha),ca=Math.cos(alpha);
 const beamPoint=new THREE.Vector3(850,-55,98),incident=new THREE.Vector3(sa,ca,0);
 const nominal=2*G.comparatorDatumDeg*Math.PI/180;
 const receiverAxis=new THREE.Vector3(sa*Math.cos(nominal),ca,sa*Math.sin(nominal));
 const collimator=cylinder(root,3.7,18,beamPoint.clone().addScaledVector(incident,-21).toArray(),m.black,'y');
 collimator.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),incident);
 collimator.name='fiducial-collimator';
 box(root,[8,34,2],[838,-59,91],enamel);
 box(root,[4,4,2.3],[collimator.position.x,collimator.position.y,93.15],enamel);
 const aperture=cylinder(root,3,1,beamPoint.clone().addScaledVector(incident,-11.6).toArray(),silver,'y');
 aperture.quaternion.copy(collimator.quaternion);
 const rx=beamPoint.clone().addScaledVector(receiverAxis,WINDOW.detectorMM+6);
 const receiver=cylinder(root,6,12,rx.toArray(),m.black,'y');
 receiver.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),receiverAxis);
 receiver.name='fiducial-receiver';
 box(root,[4,4,15],[rx.x,rx.y,97.5],enamel); // fixed barrel saddle, below the clear beam
 const windowHead=makeWindowReceiver(stage,beamPoint,receiverAxis,incident);
 hw.cable(root,[[rx.x,rx.y+8,rx.z],[835,-10,140],[839,-6,173],[853,-12,182]],m.rubber,1.4);

 box(root,[116,1.5,30],[956,-46,138],m.black);
 const display=texture(720,180,()=>{});
 panel(root,[111,27.75],[956,-46.8,138],display,'y');
 box(root,[116,1,10],[956,-46,159],pale);
 
 box(root,[123,1,17],[955,-46,107],pale);
 label('DATUM: ARM h = 28.000 mm',[118,6],[955,-46.7,110]);
 

 function update() {
  const h=state.comparatorMM,a=Math.asin(h/G.comparatorArmMM);
  arm.rotation.y=-a;
  follower.position.z=98+h;
  nut.position.z=98+state.comparatorDriverMM;
  spindle.rotation.z=2*Math.PI*state.winding.scan;
  scan.rotation.y=2*Math.PI*state.winding.scan;
  datum.position.y=state.datumIn?-53:-31;
  datumButton.material=state.datumIn?metal:m.black;
  const outgoing=new THREE.Vector3(sa*Math.cos(2*a),ca,sa*Math.sin(2*a));
  windowHead.update(outgoing,state.power);
  if(display) {
   const c=display.canvas.getContext('2d');
   c.fillStyle='#111e20';c.fillRect(0,0,720,180);
   c.fillStyle='#e2ebc8';c.textAlign='center';c.font='86px monospace';
   c.fillText(encoderDisplay(state.encoderMM),321,99);
   c.font='33px sans-serif';c.fillText('mm',653,91);
   c.font='28px sans-serif';
   c.fillStyle=state.datumBlocked?'#f1b570':'#b6cbc1';
   c.fillText(state.datumBlocked?'BLOCK OBSTRUCTED':state.datumIn?'BLOCK IN':'BLOCK OUT',360,155);
   display.texture.needsUpdate=true;
  }
 }
 function clearance() {
  const h=state.comparatorMM,q=state.comparatorDriverMM;
  const a=Math.asin(h/G.comparatorArmMM);
  const direction=new THREE.Vector3(sa*Math.cos(2*a),ca,sa*Math.sin(2*a));
  const cosine=direction.dot(receiverAxis);
  const angle=Math.acos(Math.max(-1,Math.min(1,cosine)))+G.fiducialRadiusDeg*Math.PI/180;
  const receiverRadius=WINDOW.radiusMM+(WINDOW.detectorMM-WINDOW.entranceMM-WINDOW.thicknessMM)*Math.tan(angle)
   +Math.SQRT2*5*G.relaySigmaDeg*Math.PI/180*WINDOW.detectorMM;
  // Mesh-derived connector clearances, including the real lost-motion slot.
  follower.updateWorldMatrix(true,true);nut.updateWorldMatrix(true,true);
  const bounds=o=>new THREE.Box3().setFromObject(o);
  const f=bounds(follower),l=bounds(lug);
  const radialBox=b=>Math.hypot(Math.max(b.min.x-894,894-b.max.x,0),Math.max(b.min.y+40,-40-b.max.y,0));
  const upper=bounds(follower.getObjectByName('comparator-fork-pad-1'));
  const lower=bounds(follower.getObjectByName('comparator-fork-pad--1'));
  const c=Math.min(h-G.comparatorMinMM,G.comparatorMaxMM-h,
   G.comparatorPlayMM/2-Math.abs(h-q),state.datumIn?h-G.datumHeightMM:10,
   6-receiverRadius,windowHead.clearance(),12*Math.tan(alpha)-3.7,7*Math.tan(alpha)-1.5,
   radialBox(f)-shaftRadius,radialBox(l)-shaftRadius,
   radialBox(f)-nutRadii.max,nutRadii.min-shaftRadius,
   upper.min.z-l.max.z,l.min.z-lower.max.z);
  return Math.abs(c)<1e-9?0:c; // Floating-point roundoff, in mm.
 }
 return {update,clearance,readEncoder:()=>encoderDisplay(state.encoderMM)};
}
