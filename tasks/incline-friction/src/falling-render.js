import {THREE} from '../shared/stage.js';
import {H,scopeTop,pulleyCenter,hangerHookZ,cordPath,cordLength} from './traction-geometry.js';
import {tractionScene} from './traction-scene.js';
import {drawScope} from './traction-display.js';

export function makeFallingRenderer(canvas,state,renderSize,read) {
 const {stage,h,m,colors,screen,syncCommon}=tractionScene(canvas,state,renderSize,read);
 const {root,box,cylinder,mesh}=stage,{teal,cream,red,blue}=colors,f=H.falling,C=pulleyCenter();
 const brass=stage.mat('#b68c2c',.48,.42),cordMat=stage.mat('#a26d14',.05,.78);
 screen([402,185],[557,-204,scopeTop+2.2],(c,r)=>drawScope(c,r,state));
 // Outboard axle: the actual horizontal string is tangent to a finite 25 mm rim.
 box(root,[192,24,20],[1076,120,311],teal);
 box(root,[34,24,27],[990,120,293.5],teal);
 box(root,[24,26,48],[1140,100,331],blue);
 cylinder(root,5,80,[1140,77,345],m.steel,'y');
 const wheel=new THREE.Group();wheel.position.set(...C);root.add(wheel);
 cylinder(wheel,25,8,[0,0,0],m.metal,'y');
 for(const y of [-4.7,4.7])cylinder(wheel,27,.9,[0,y,0],blue,'y');
 for(let i=0;i<32;i++) {
  const g=new THREE.RingGeometry(17.5,23,6,1,i*Math.PI/16,Math.PI/16);g.rotateX(Math.PI/2);
  mesh(wheel,g,i%2?m.ink:cream,[0,-5.3,0]);
 }
 cylinder(wheel,5,13,[0,0,0],brass,'y');
 box(wheel,[18,1,2],[9,-6,0],red);
 for(const y of [33,57])box(root,[10,8,8],[C[0]-21,y,C[2]],m.black);
 box(root,[7,38,12],[C[0]-31,45,C[2]],blue);
 h.cable(root,[[1109,57,345],[1091,108,318],[1086,-79,279],[1084,-151,316]],m.rubber,1.4);
 // Light-cord tray catches the excess only AFTER the hanger touches the floor.
 box(root,[120,100,2],[1050,45,366],m.metal);
 for(const y of [-6,96])box(root,[120,2,6],[1050,y,369],teal);
 box(root,[18,20,97],[1020,90,316.5],teal);
 h.print(root,'SLACK CORD TRAY',[117,8],[1050,74,367.3]);
 const rope=mesh(root,new THREE.BufferGeometry(),cordMat);
 const hanger=new THREE.Group();root.add(hanger);
 const eye=stage.ring(hanger,2.6,4.1,2,[0,0,-1],m.steel,'z');eye.rotation.x=Math.PI/2;
 cylinder(hanger,1.2,48,[0,0,-28],m.steel);
 cylinder(hanger,28,1,[0,0,-59.5],m.metal);
 stage.ring(hanger,26,28,4,[0,0,-57],m.metal,'z');
 for(let i=0;i<3;i++) {
  const a=i*2*Math.PI/3;
  const arm=box(hanger,[27,2,2],[13.5*Math.cos(a),13.5*Math.sin(a),-53],m.steel);arm.rotation.z=a;
 }
 const plates=[];
 for(let i=0;i<19;i++)plates.push(stage.ring(hanger,2,22.5,1.6,[0,0,-58.2+1.6*i],brass,'z'));
 const trim=stage.ring(hanger,2,22.5,1,[0,0,-58],m.steel,'z');
 h.print(hanger,'20 g TARE',[50,7],[0,-29,-55],'#edf0dc','y');
 // A catch pad is an actual weight contact, separate from the slider end stop.
 box(root,[104,105,12],[1165,45,-249],teal);
 box(root,[86,87,3],[1165,45,-241.5],m.rubber);
 for(const x of [1130,1200])for(const y of [15,75])cylinder(root,4,7,[x,y,-258.5],m.metal);
 h.print(root,'HANGER FLOOR',[126,13],[1170,-21,-246],'#e8e6d4','y');
 // Drop ruler measures the same hanger coordinate used for string length.
 box(root,[38,5,527],[1220,78,30],cream);
 box(root,[54,38,10],[1220,83,-257],teal);box(root,[15,18,22],[1220,83,-241],m.metal);
 const ruler=stage.texture(152,2108,c=>{
  c.fillStyle='#eee8d1';c.fillRect(0,0,152,2108);c.strokeStyle=c.fillStyle='#213e48';
  for(let mm=0;mm<=500;mm+=5){const y=26+mm*4;c.lineWidth=mm%50===0?3:1.5;c.beginPath();c.moveTo(0,y);c.lineTo(mm%50===0?60:35,y);c.stroke();
   if(mm%50===0){c.font='33px sans-serif';c.fillText(String(mm),65,y+10);}}
 });
 stage.panel(root,[38,527],[1220,75.3,30],ruler,'y');
 h.print(root,'↓ d / mm',[72,11],[1220,75,306],'#233f4a','y');
 box(hanger,[29,2,2],[38,28.5,-35],red);
 // The drop-scale zero is aligned with the moving pointer at x=48 mm.
 // Its top tick: z = hook(48)-35 = 287 mm. One physical millimetre per mark.
 const massBox=[1005,-219,327];h.housing(root,[200,280,64],massBox,blue,8);
 box(root,[192,272,2],[1005,-219,360],cream);
 box(root,[181,69,2],[1005,-124,362],m.black);
 screen([175,63],[1005,-124,363.2],(c,r)=>{
  const W=c.canvas.width,T=c.canvas.height;c.fillStyle='#dce9da';c.fillRect(0,0,W,T);c.fillStyle='#163b35';
  c.font=`${T*.23}px monospace`;c.fillText(`M ${r.massG.toFixed(1)} g`,W*.03,T*.27);
  c.font=`600 ${T*.30}px monospace`;c.fillText(`m ${r.hangerMassG.toFixed(1)} g`,W*.03,T*.64);
  c.font=`${T*.15}px monospace`;c.fillText(r.held?'SETUP CLAMP':'RELEASED',W*.03,T*.91);
 },1000);
 const massKnob=h.dialKnob(root,[1005,-209,369],23);stage.register('mass',massKnob,['turn']);
 h.print(root,'MASS  /  1 g DETENT',[171,10],[1005,-248,361.3]);
 h.print(root,'10 g/rev · HOLD BLOCK',[177,8],[1005,-262,361.3]);
 box(root,[180,76,1],[1005,-313,361.5],cream);
 const lines=['R = 25.00 ±0.02 mm','I = (1.250 ±0.010) ×10⁻⁵ kg m²',
  'τb = (0.040 ±0.010) mN m','2048 count/rev · cord <0.2 g','g = 9.80665 m/s²'];
 lines.forEach((text,i)=>h.print(root,text,[174,i===1?7.6:8.5],[1005,-285-i*13.5,362.2]));
 // Visible weight magazine, same individual 20 g discs as those on the hanger.
 for(const x of [923,977,1031]){
  cylinder(root,1.5,42,[x,151,292],m.steel);
  for(let i=0;i<12;i++)stage.ring(root,2,22.5,1.6,[x,151,272+i*1.6],brass,'z');
 }
 h.print(root,'20 g PLATES + 1 g TRIMS',[250,10],[977,187,269]);
 let maxPenetration=0,actualCordLength=0;const render=stage.render;
 function sync() {
  wheel.rotation.y=state.pulleyRad;
  hanger.position.set(C[0]+f.radiusMm,H.trackY,hangerHookZ(state.hangerMm));
  const added=state.hangerMassG-20,whole=Math.floor(added/20),remainder=added-whole*20;
  for(let i=0;i<plates.length;i++)plates[i].visible=i<whole;
  trim.visible=remainder>0;trim.scale.z=remainder*.08;trim.position.z=-59+whole*1.6+remainder*.04;
  h.spin(massKnob,-2*Math.PI*(state.hangerMassG-20)/f.massPitchG);
  const points=cordPath(state),path=new THREE.CurvePath();
  for(let i=1;i<points.length;i++)path.add(new THREE.LineCurve3(new THREE.Vector3(...points[i-1]),new THREE.Vector3(...points[i])));
  rope.geometry.dispose();rope.geometry=new THREE.TubeGeometry(path,300,.7,7,false);
  actualCordLength=cordLength(points);
  syncCommon();
  const bottom=hangerHookZ(state.hangerMm)-f.hangerHeightMm;
  maxPenetration=Math.max(maxPenetration,state.maxPenetration,H.min-state.sMm,state.sMm-H.max,f.floorZ-bottom,0);
 }
 sync();
 return {...stage,render(view){sync();render(view);},audit(){return {
  max_recorded_penetration:maxPenetration,angle_deg:state.angleDeg,
  block_end_clearance_mm:Math.min(state.sMm-H.min,H.max-state.sMm),
  hanger_floor_clearance_mm:hangerHookZ(state.hangerMm)-f.hangerHeightMm-f.floorZ,
  cord_slack_mm:Math.max(0,state.sMm-state.hangerMm),rendered_cord_length_mm:actualCordLength,
  pulley_tangent_height_mm:H.pullHeight,pulley_inertia_kg_m2:f.inertiaKgM2,
  max_taut_tension_ratio:state.maxTractionRatio,groove_traction_ratio_bound:Math.exp(f.grooveFriction*f.wrapRad),
  scope:'mm; original track buffers, locked jack, supported cord tray, rim tangency and finite hanger catch pad. Fasteners, shaft bearings, shoe support and weight stack are intentional contacts.'
 };}};
}
