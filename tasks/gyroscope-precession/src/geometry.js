// Mechanical coordinates are millimetres, Z up. Physics uses SI internally.
const freeze = o => { if(o && typeof o==='object'){ Object.values(o).forEach(freeze); Object.freeze(o); } return o; };

export const G = freeze({
 gravity:9.80665,
 spin:{min:600,max:3600,perTurn:300,resolution:1,tau:1.6,releaseMin:900},
 lever:{min:40,max:140,perTurn:10,resolution:.1},
 timer:{resolution:.01,turns:[1,2,4]},
 tiltLimitDeg:8, smallNutationDeg:1, dampingRate:1.6,
 tolerance:{relative:.025,absolute:0.000008},
 mechanics:{
  shaftRadius:3.5, shaftHalfLength:155, shaftBore:3.8,
  rotorBore:4.0, rotorWidth:18,
  ringGap:5, ringWidth:7, ringDepth:8,
  bearingX:25, bearingWidth:6, bearingRadius:10,
  collarRadius:12, collarBore:3.7, collarWidth:16,
  railStopInner:151, stopRadius:7,
  postOffset:34, postWidth:12, postDepth:16,
  deckDrop:110, deckThickness:8,
  encoderRadius:65, encoderInner:20, encoderThickness:4,
  gateHalfGap:5, gateBackInner:77,
  tachGap:4, yawShaftRadius:10, yawBoreRadius:10.3,
  pitchStopRadius:24, pitchStopPinRadius:2,
  azimuthInner:160, azimuthOuter:177, scalePostRadius:173,
 },
 layouts:{
  bench:{
   pivot:[565,65,250], rotorRadius:64, massG:50.00, transverseCarrier:.0016,
   base:{center:[565,65,26],size:[370,370,40]},
   tach:{center:[290,-220,51],size:[240,185,90],top:97},
   timer:{center:[890,-147,56],size:[250,220,100],top:107},
   faceZ:0, bodyColor:'#214c59', rotorColor:'#b28a42',
  },
  module:{
   pivot:[660,65,300], rotorRadius:54, massG:40.00, transverseCarrier:.0013,
   base:{center:[600,0,53],size:[590,550,94]},
   tach:{center:[435,-173,53],size:[220,165,94],top:101},
   timer:{center:[755,-173,53],size:[235,165,94],top:101},
   faceZ:101, bodyColor:'#bd6339', rotorColor:'#aab8c5',
  },
 },
 bench:{size:[1060,660,26],center:[575,5,-13]},
});

export const FRONT = freeze({horizontal:14,vertical:32,zoom:1.12,target:[575,5,133]});
export const layoutFor = variant => G.layouts[variant];
export const radians = deg => deg*Math.PI/180;

// These same dimensions build the meshes and their swept/contact envelopes.
export function envelopeClearances(variant, leverMm, tiltRad) {
 const l=layoutFor(variant), m=G.mechanics;
 const a=Math.abs(Math.sin(tiltRad)), c=Math.abs(Math.cos(tiltRad));
 const outer=l.rotorRadius+m.ringGap+m.ringWidth;
 const pitchDepth=Math.max(outer*c+m.ringDepth/2*a,
  m.shaftHalfLength*a+m.shaftRadius*c,
  (leverMm+m.collarWidth/2)*a+m.collarRadius*c);
 const deckTop=l.pivot[2]-m.deckDrop+m.deckThickness/2;
 const electronicsTop=Math.max(l.tach.top,l.timer.top)+18;
 return {
  rotor_to_guard:m.ringGap,
  rotor_to_axle:m.rotorBore-m.shaftRadius,
  rotor_face_to_bearings:m.bearingX-m.bearingWidth/2-m.rotorWidth/2,
  spinning_face_to_tach:m.tachGap,
  cradle_to_yoke:l.rotorRadius+m.postOffset-m.postDepth/2-outer,
  pitching_assembly_to_deck:m.deckDrop-m.deckThickness/2-pitchDepth,
  moving_assembly_to_console:l.pivot[2]-pitchDepth-electronicsTop,
  sliding_collar_to_bearing:leverMm-m.collarWidth/2-(m.bearingX+m.bearingWidth/2),
  sliding_collar_to_end_stop:m.railStopInner-(leverMm+m.collarWidth/2),
  sliding_bore_to_axle:m.collarBore-m.shaftRadius,
  yaw_spindle_to_bearing:m.yawBoreRadius-m.yawShaftRadius,
  encoder_to_optical_fork:m.gateHalfGap-m.encoderThickness/2,
  encoder_to_fork_back:m.gateBackInner-m.encoderRadius,
  deck_to_optical_fork:132-m.deckDrop-m.deckThickness/2-13,
  pitch_journal_to_bearing:4.3-4,
  pitch_stop_tab_to_backplate:2,
  pitch_stop_pin_to_backplate:1,
  sliding_pointer_to_scale:2.5,
  control_knob_to_mount:(10-3.5)-(3.5+1.5),
  control_knob_to_neighbor:59-(21+14),
  azimuth_pointer_to_scale:8-.5-(4+1),
  azimuth_pointer_to_display:l.pivot[2]-m.deckDrop+8-.5-electronicsTop,
  pitching_assembly_to_scale:m.deckDrop-5-pitchDepth,
  moving_rail_to_scale_posts:m.scalePostRadius-3-Math.hypot(m.shaftHalfLength,m.stopRadius),
  azimuth_pointer_to_scale_posts:m.scalePostRadius-3-166,
  deck_to_console:deckTop-m.deckThickness-electronicsTop,
 };
}
