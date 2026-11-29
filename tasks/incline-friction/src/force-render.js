import {THREE} from '../shared/stage.js';
import {H,railPoint,scopeTop} from './traction-geometry.js';
import {tractionScene} from './traction-scene.js';
import {drawScope,drawDrive} from './traction-display.js';

export function makeForceRenderer(canvas,state,renderSize,read) {
 const {stage,h,m,colors,block,screen,button,syncCommon}=tractionScene(canvas,state,renderSize,read);
 const {root,box,cylinder,mesh}=stage,{teal,cream,red,blue}=colors;
 screen([402,185],[557,-204,scopeTop+2.2],(c,r)=>drawScope(c,r,state));
 // Parallel screw-driven crosshead. The probe and damped link act along the
 // very same horizontal line used in the force balance (30 mm above the track).
 for(const y of [125,163])cylinder(root,4,844,[736,y,399],m.steel,'x');
 for(const x of [315,1157]) {
  box(root,[24,71,16],[x,144,399],teal);
  box(root,[20,30,111],[x,168,337.5],teal);
 }
 box(root,[150,40,12],[1090,168,282],teal); // bolted cantilever under the overhanging right guide leg
 cylinder(root,5,844,[736,145,398],m.metal,'x');
 box(root,[60,62,54],[1189,145,399],blue);
 h.print(root,'VELOCITY DRIVE',[146,12],[1090,147,435]);
 const cart=new THREE.Group();root.add(cart);
 box(cart,[64,58,20],[26,144,409],teal);
 box(cart,[47,114,10],[26,91,411],m.metal);
 box(cart,[17,15,28],[39,45,390],m.metal);
 cylinder(cart,9,52,[26,45,370],blue,'x');
 h.print(cart,'0–10 N',[49,8],[26,34,373],'#e5eadc','y');
 box(cart,[6,6,26],[5,126,396],m.metal);
 box(cart,[12,16,2],[0,113,382],m.metal);
 for(const y of [106,120])box(cart,[12,4,3],[0,y,385],m.rubber);
 const coil=new THREE.Group();root.add(coil);
 const pts=[];for(let i=0;i<=200;i++){const t=i/200,a=2*Math.PI*10*t;pts.push(new THREE.Vector3(84*t,4*Math.cos(a),4*Math.sin(a)));}
 const spring=mesh(coil,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),200,.65,8,false),m.steel);
 const dashpot=cylinder(coil,3.4,25,[13,12,0],m.black,'x');
 const rod=cylinder(coil,1.6,1,[40,12,0],m.steel,'x');
 cylinder(coil,1.8,15,[0,6,0],m.metal,'y');
 const endbar=cylinder(coil,1.8,15,[84,6,0],m.metal,'y');
 const latch=cylinder(block,5,5,[H.nose+2,0,H.pullHeight+5],red);stage.register('hook',latch,['press']);
 h.print(root,'K 80.0 N/m   c 12.0 N s/m',[205,10],[745,167,269]);
 // Controller: one real jog wheel and one speed potentiometer, not a force/answer knob.
 h.housing(root,[178,245,64],[1005,-225,320],blue,7);
 box(root,[170,237,2],[1005,-225,353],cream);
 box(root,[148,67,2],[1005,-153,355],m.black);
 screen([142,61],[1005,-153,356.2],drawDrive,900);
 const jog=h.dialKnob(root,[959,-244,361],19);stage.register('carriage',jog,['turn']);
 const speed=h.dialKnob(root,[1047,-244,361],19);stage.register('speed',speed,['turn']);
 h.print(root,'JOG q',[68,11],[959,-210,355]);
 h.print(root,'20 mm/rev',[77,8],[959,-277,355]);
 h.print(root,'SPEED',[72,11],[1047,-210,355]);
 h.print(root,'10 mm/s/rev',[81,8],[1047,-277,355]);
 button('motor','RUN / STOP',1005,-320,358);
 h.cable(root,[[1070,-100,320],[1100,-80,282],[1190,100,282],[1188,126,380]],m.rubber,2);
 let maxPenetration=0;
 const render=stage.render;
 function sync() {
  cart.position.x=H.trackX+state.qMm;
  const length=state.coupled?state.qMm-state.sMm-H.nose:H.force.restMm;
  // The opened coupling swings into its side clip, clear of the original flag.
  coil.position.set(H.trackX+state.qMm-length,H.trackY+(state.coupled?0:68),H.trackZ+H.pullHeight+(state.coupled?0:18));
  spring.scale.x=length/84;endbar.position.x=length;
  rod.position.x=(25+length)/2;rod.scale.x=Math.max(1,length-25);
  dashpot.visible=state.coupled;rod.visible=state.coupled;endbar.visible=state.coupled;
  latch.material=state.coupled?red:m.metal;
  h.spin(jog,-2*Math.PI*(state.qMm-H.force.qMin)/H.force.jogPitch);
  h.spin(speed,-2*Math.PI*state.speedMmS/H.force.speedPitch);
  syncCommon();
  maxPenetration=Math.max(maxPenetration,state.maxPenetration,H.min-state.sMm,state.sMm-H.max,
   H.force.qMin-state.qMm,state.qMm-H.force.qMax,state.coupled?H.force.minLengthMm-length:0,
   state.coupled?length-H.force.maxLengthMm:0,0);
 }
 sync();
 return {...stage,render(view){sync();render(view);},audit(){return {
  max_recorded_penetration:maxPenetration,angle_deg:state.angleDeg,
  block_end_clearance_mm:Math.min(state.sMm-H.min,H.max-state.sMm),
  tow_line_height_mm:H.pullHeight,tow_vertical_force_N:0,
  carriage_end_clearance_mm:Math.min(state.qMm-H.force.qMin,H.force.qMax-state.qMm),
  link_length_mm:state.qMm-state.sMm-H.nose,
  scope:'mm; original finite track buffers, locked tangent jack, crosshead and finite link travel. Fasteners, bearings, probe sockets and supported shoe are intentional contacts.'
 };}};
}
