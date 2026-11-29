import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,layout} from './geometry.js';
import {drawLegacyPlate} from './apparatus-markings.js';
import {CUFF} from './cuffed-beam.js';
import {addThicknessMicrometer} from './thickness-micrometer.js';

const close=(target,zoom,vertical=72,horizontal=0)=>({target:[...target],zoom,vertical,horizontal});
export const sourceView=s=>{
 const p=layout(s).frequencyFace,compact=s.variant==='module';
 return close([p[0],compact?-77:-24,p[2]+3],compact?2.7:2.25,78);
};
export const receiverView=s=>{
 const L=layout(s);
 return close([L.amplitudeFace[0],(L.amplitudeFace[1]+L.traceFace[1])/2-7,L.amplitudeFace[2]+3],s.variant==='bench'?3.2:3.5,78);
};
export const dimensionView=s=>{
 const p=layout(s).dimensionFace;
 return close([p[0]+8,p[1]-28,p[2]+3],s.variant==='bench'?2.8:3.7,77);
};
export const specimenView=s=>{
 const p=layout(s).beamStart;
 return close([p[0]+150,p[1],p[2]],2.6,37,12);
};
export const constantsView=()=>close([647,269,3],3.1,80);
// Public fixed metrology pose: only the already measured L/b locate the head.
// Neither the h opening nor any moving object transform enters this camera path.
export const thicknessMicrometerView=(s,dimensions)=>{
 const [x,y,z]=layout(s).beamStart;
 return close([x+.63*dimensions.lengthMM,y-dimensions.widthMM/2-20,z+40],25,0,0);
};
export const cuffView=(s,side='left')=>{
 const p=layout(s).beamStart;
 return close([p[0]+s[side+'MM'],p[1]-8,p[2]+12],5.8,36,14);
};

export function makeRenderer(canvas,state,renderSize,readDisplay) {
 const stage=createStage(canvas,{renderSize});
 const {root,materials:m,box,cylinder,mesh,texture,panel}=stage;
 const h=hardware(stage),L=layout(state),compact=state.variant==='module';
 const mechanicalH=state.thicknessReadout==='micrometer';let hMicrometer=null;
 const navy=stage.mat('#204657',.45,.35),cream=stage.mat('#ebe5d1',.04,.65);
 const teal=stage.mat('#286f70',.4,.34),orange=stage.mat('#cc7528',.38,.38);
 const red=stage.mat('#b44336',.2,.44),cord=stage.mat('#e7d8aa',.08,.9);
 const displays=[],knobs=[],updates=[];
 const label=(text,size,pos,color='#243a45')=>h.print(root,text,size,pos,color);
 box(root,G.bench.size,G.bench.center,m.bench);
 box(root,[1140,16,32],[600,320,-8],m.black);
 function enclosure(spec,title,color=navy) {
  h.housing(root,spec.size,spec.center,color,8);
  box(root,[spec.size[0]-6,spec.size[1]-6,2],[spec.center[0],spec.center[1],spec.top+1],cream);
  const margin=spec===L.metrology?7:spec===L.receiver?9:17;
  label(title,[spec.size[0]-28,9],[spec.center[0],spec.center[1]+spec.size[1]/2-margin,spec.top+2.2]);
 }
 if(compact) {
  h.housing(root,L.housing.size,L.housing.center,teal,12);
  box(root,[742,442,2],[610,-24,90],cream);
  label('FB-08M  •  RESONANT ELASTICITY MODULE',[375,13],[602,179,91.2]);
  for(const x of [258,962]) h.cable(root,[[x,-145,98],[x,-133,120],[x,-38,120],[x,-26,98]],m.black,4);
  for(const x of [439,758]) box(root,[1,233,.4],[x,-101,91.3],m.metal);
 } else {
  enclosure(L.source,'DDS  •  SWEPT SINE');
  enclosure(L.receiver,'CAPACITIVE PICKUP');
  enclosure(L.metrology,'CONTACT ENCODERS + SUSPENSION BALANCE',teal);
 }
 // Rubber sole pads close the mounting gap beneath the standard housing feet.
 for(const spec of compact?[L.housing]:[L.source,L.receiver,L.metrology]) {
  const height=spec.center[2]-spec.size[2]/2-6;
  for(const dx of [-spec.size[0]/2+12,spec.size[0]/2-12])
   for(const dy of [-spec.size[1]/2+12,spec.size[1]/2-12])
    cylinder(root,7,height,[spec.center[0]+dx,spec.center[1]+dy,height/2],m.rubber);
 }
 function display(pos,w,height,draw) {
  box(root,[w+7,height+7,3],[pos[0],pos[1],pos[2]+1.5],m.black);
  const tex=texture(1024,Math.round(1024*height/w),()=>{});
  const face=panel(root,[w,height],[pos[0],pos[1],pos[2]+3.1],tex);
  if(face) {face.castShadow=false;displays.push({tex,draw});}
 }
 function lcd(c) {
  const w=c.canvas.width,hg=c.canvas.height;
  c.fillStyle='#d1e1c6';c.fillRect(0,0,w,hg);
  c.fillStyle='#15392c';c.textAlign='left';c.textBaseline='middle';
  return [w,hg];
 }
 function text(c,t,x,y,size,align='left') {
  c.font=`600 ${size}px monospace`;c.textAlign=align;c.fillText(t,x,y);
 }
 display(L.frequencyFace,compact?148:187,54,(c,r)=>{
  const [w,hg]=lcd(c);
  text(c,'DDS / SINE',w*.04,hg*.15,hg*.14);
  text(c,r.power?r.frequencyHz.toFixed(1)+' Hz':'OFF',w*.96,hg*.51,hg*.40,'right');
  text(c,'70–900 Hz    RES 0.1 Hz',w*.04,hg*.88,hg*.11);
 });
 display(L.amplitudeFace,compact?158:192,67,(c,r)=>{
  const [w,hg]=lcd(c);
  text(c,r.power?'f = '+r.frequencyHz.toFixed(1)+' Hz':'PICKUP / OFF',w*.04,hg*.16,hg*.15);
  const a=!r.power?'OFF':r.measuring?'HOLD':r.overload?'OL':r.amplitudeUM.toFixed(3);
  text(c,a,w*.94,hg*.50,hg*.37,'right');
  text(c,'X pk / µm    RES 0.001',w*.04,hg*.85,hg*.115);
 });
 display(L.dimensionFace,compact?260:354,compact?87:62,(c,r)=>{
  const [w,hg]=lcd(c);
  text(c,r.measuring?'CONTACT GAUGES / mm':'GAUGES RELEASED / mm',w*.025,hg*.105,hg*.12);
  ['length','width','thickness'].forEach((id,i)=>{
   const x=w*(.03+i*.328);
   text(c,['L','b','h'][i],x,hg*.32,hg*.17);
   c.fillStyle=r.contact[id]?'#137b4a':'#ac6736';c.fillRect(x+w*.075,hg*.255,w*.025,hg*.10);c.fillStyle='#15392c';
   if(mechanicalH&&id==='thickness') text(c,'MICROMETER',x,hg*.53,hg*.115);
   else text(c,r[id+'MM'].toFixed(id==='length'?1:2),x,hg*.53,hg*.21);
  });
  text(c,r.massG===null?'MASS / HOLD':`m = ${r.massG.toFixed(2)} g ${r.massStable?'':'~'}`,w*.03,hg*.83,hg*.17);
 });
 const drivePos=[L.controls.drive[0],L.controls.drive[1]+39,L.source.top+3];
 display(drivePos,compact?96:106,25,(c,r)=>{
  const [w,hg]=lcd(c);
  text(c,(r.excitation==='centre'?'CENTRE':'END')+' / '+r.drive.toFixed(2),w*.05,hg*.36,hg*.32);
  text(c,r.sweeping?'SWEEP 8 Hz/s':'FORCE / mN @ 1 mm',w*.05,hg*.78,hg*.21);
 });
 function rotary(id,pos,r,title,pitch,get) {
  cylinder(root,r+3,2,[pos[0],pos[1],pos[2]-6],m.metal);
  cylinder(root,3.5,4,[pos[0],pos[1],pos[2]-5.5],m.steel);
  const k=h.dialKnob(root,pos,r);stage.register(id,k,['turn']);knobs.push({k,get,pitch});
  label(title,[r*3.15,9],[pos[0],pos[1]+r+11,pos[2]-6.8]);
  return k;
 }
 rotary('coarse',L.controls.coarse,21,'20 Hz / rev',20,()=>state.frequencyHz);
 rotary('fine',L.controls.fine,19,'1 Hz / rev',1,()=>state.frequencyHz);
 rotary('drive',L.controls.drive,16,'',.2,()=>state.drive);
 label('DRIVE  0.2–2 mN',[100,8],[L.controls.drive[0],L.controls.drive[1]-26,L.source.top+2.2]);
 for(const id of ['length','width','thickness']) if(id!=='thickness'||!mechanicalH) rotary(id,L.controls[id],compact?15:18,
  {length:'L / 10 mm',width:'b / 2 mm',thickness:'h / 0.5 mm'}[id],G.jaws[id].pitch,()=>state.jaws[id]);
 if(mechanicalH) label('h / MICROMETER',[78,8],[L.controls.thickness[0],L.controls.thickness[1]+4,L.controls.thickness[2]-6.8]);
 function push(id,pos,title,color=m.black) {
  cylinder(root,10,2,[pos[0],pos[1],pos[2]-3],m.metal);
  const cap=cylinder(root,8,5,pos,color);stage.register(id,cap,['press']);
  label(title,[59,8],[pos[0],pos[1]-18,pos[2]-6]);
 }
 push('power',L.controls.power,'POWER',red);
 push('excitation',L.controls.excitation,'END / CENTRE');
 push('sweep',L.controls.sweep,'SWEEP');
 push('measure',L.controls.measure,'MEAS / RUN',orange);
 const [sx,sy,sz]=L.beamStart,{lengthMM:len,widthMM:b,thicknessMM:t}=state.beam;
 const railTop=L.rail.center[2]+L.rail.size[2]/2;
 if(compact) {
  // The integrated rail is bolted to the deck, not stood on through-deck feet.
  box(root,L.rail.size,L.rail.center,m.black);
  box(root,[L.rail.size[0],L.rail.size[1],1],[L.rail.center[0],L.rail.center[1],91.5],m.rubber);
  for(const dx of [-L.rail.size[0]/2+12,L.rail.size[0]/2-12])
   for(const dy of [-L.rail.size[1]/2+12,L.rail.size[1]/2-12])
    stage.bolt(root,[L.rail.center[0]+dx,L.rail.center[1]+dy,railTop+.7],2.4);
 } else {
  h.housing(root,L.rail.size,L.rail.center,m.black,6);
  for(const dx of [-238,238]) for(const dy of [-78,78])
   cylinder(root,7,1,[L.rail.center[0]+dx,L.rail.center[1]+dy,.5],m.rubber);
 }
 for(const dy of [-47,47]) cylinder(root,3,420,[sx+175,sy+dy,railTop+5],m.steel,'x');
 const beamGeo=new THREE.BoxGeometry(len,b,t,64,1,1);
 const beamMesh=mesh(root,beamGeo,compact?m.metal:orange,[sx+len/2,sy,sz]);
 const beamBase=Float32Array.from(beamGeo.attributes.position.array);
 for(const id of ['left','right']) {
  const group=new THREE.Group();root.add(group);group.position.set(sx+state[id+'MM'],sy,0);
  // Same carriage envelope, with a real pocket for the vertically floating
  // yoke/followers, especially in the lower-clearance integrated rail.
  const floor=box(group,[17,121,3],[0,0,railTop+7],teal);floor.name=id+'CuffCarriageFloor';
  const pocket=b/2+27,endDepth=60.5-pocket;
  for(const side of [-1,1]) {
   const wall=box(group,[1.5,121,10],[side*7.75,0,railTop+13.5],teal);wall.name=id+'CuffCarriageWall'+side;
   const end=box(group,[14,endDepth,10],[0,side*(pocket+endDepth/2),railTop+13.5],teal);end.name=id+'CuffCarriageEnd'+side;
  }
  for(const y of [-53,53]) cylinder(group,2.7,L.suspensionTop-railTop-23,[0,y,(L.suspensionTop+railTop+23)/2],m.steel);
  cylinder(group,3,118,[0,0,L.suspensionTop],m.steel,'y');
  box(group,[18,26,12],[0,0,L.suspensionTop-6],m.black);
  h.cable(group,[[0,-2,L.suspensionTop-13],[0,-b/2-1,sz+2],
   [0,-b/2-1,sz-t/2-.5],[0,b/2+1,sz-t/2-.5],
   [0,b/2+1,sz+2],[0,2,L.suspensionTop-13]],cord,.35);
  const k=h.dialKnob(group,[0,-59,railTop+23],10);stage.register(id,k,['turn']);
  // Roller cuff on a vertically floating yoke. Two torsion necks oppose angle,
  // not translation; the original flexible thread remains the vertical spring.
  const cuff=new THREE.Group();group.add(cuff);cuff.name=id+'CuffYoke';
  for(const side of [-1,1]) {
   const face=side<0?'Front':'Back';
   const seat=box(cuff,[12,3,t+20],[0,side*(b/2+6),0],m.metal);seat.name=id+'CuffSeat'+face;
   for(const x of [-5,5]) box(cuff,[2,b+15,2],[x,0,side*(t/2+9)],m.metal);
   // The active 12 mm neck runs face-to-face from the yoke to a rigid end boss.
   // Its native diameter sets the cartridge stiffness, not any specimen value.
   const neck=cylinder(cuff,CUFF.neckDiameterMM[id]/2,CUFF.neckLengthMM,[0,side*(b/2+13.5),0],m.steel,'y');
   neck.name=id+'CuffNeck'+face;
   const boss=cylinder(cuff,4,1,[0,side*(b/2+20),0],m.metal,'y');boss.name=id+'CuffBoss'+face;
   const guide=cylinder(group,1.7,sz+22-railTop-8,[0,side*(b/2+23),(sz+22+railTop+8)/2],m.steel);
   guide.name=id+'CuffGuide'+face;
  }
  const followers=[-1,1].map(side=>{
   const o=box(group,[12,6,18],[0,side*(b/2+23),sz],teal);o.name=id+'CuffFollower'+(side<0?'Front':'Back');return o;
  });
  const rollers=[];
  for(const x of [-3,3]) for(const sign of [-1,1]) {
   const wheel=cylinder(group,1.2,b+3,[x,0,sz],m.steel,'y');rollers.push({x,sign,wheel});
  }
  // The fixed control shelf is above the entire floating yoke's +/-2 mm travel;
  // neither it nor its mount may shunt either torsion neck or the vertical slide.
  const controlPlate=box(group,[54,30,2],[15,-b/2-19,sz+17],teal);controlPlate.name=id+'CuffControlPlate';
  stage.ring(group,1.7,3.6,2,[0,-b/2-23,sz+19],m.metal,'z');
  const by=-b/2-13,detents={locked:-.22,open:.95},gate={y:-3.5,z:1.5};
  const hinge=new THREE.Group();group.add(hinge);hinge.position.set(15,by,sz+26);
  // Profiles are drawn in the Y/Z plane and extruded along the real hinge axis X.
  const hole=(shape,y,z,r)=>{const p=new THREE.Path();p.absarc(y,z,r,0,2*Math.PI,true);shape.holes.push(p);};
  const profile=(parent,shape,depth,pos,material,name)=>{
   const g=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments:48});
   g.translate(0,0,-depth/2);g.rotateX(Math.PI/2);g.rotateZ(Math.PI/2);
   const o=mesh(parent,g,material,pos);o.name=id+name;return o;
  };
  for(const side of [-1,1]) {
   const s=new THREE.Shape();s.moveTo(-5,-8);s.lineTo(5,-8);s.lineTo(5,4);s.lineTo(-5,4);s.closePath();
   hole(s,0,0,2);if(side>0) hole(s,gate.y,gate.z,.8);
   profile(hinge,s,2.5,[side*6.25,0,0],m.metal,'CuffHinge'+(side<0?'Left':'Right'));
  }
  cylinder(hinge,2,15,[0,0,0],m.steel,'x');
  cylinder(hinge,2.8,1,[-8,0,0],m.steel,'x');
  const lever=new THREE.Group();hinge.add(lever);lever.name=id+'CuffHandle';
  const rotor=new THREE.Shape();rotor.absarc(0,0,6,0,2*Math.PI,false);hole(rotor,0,0,2.05);
  for(const angle of Object.values(detents))
   hole(rotor,gate.y*Math.cos(angle)+gate.z*Math.sin(angle),-gate.y*Math.sin(angle)+gate.z*Math.cos(angle),.8);
  profile(lever,rotor,9,[0,0,0],navy,'CuffDetent');
  cylinder(lever,2.3,15,[0,0,12.5],m.steel);
  cylinder(lever,5,10,[0,0,21],m.black);
  cylinder(lever,4.3,1,[0,0,26.5],m.metal);
  stage.register(id+'Lock',lever,['press']); // Only the visible cam/shaft/grip, no proxy hit box.
  const bearing=stage.ring(hinge,.8,2.5,6,[10.5,gate.y,gate.z],m.metal,'x');bearing.name=id+'CuffPinBearing';
  const servicePin=new THREE.Group();hinge.add(servicePin);servicePin.name=id+'CuffServicePin';
  servicePin.position.set(9,gate.y,gate.z);
  const pinRod=cylinder(servicePin,.75,12,[0,0,0],m.steel,'x');pinRod.name=id+'CuffPinRod';
  cylinder(servicePin,2,2,[7,0,0],m.black,'x');
  // A steel pin enters one of two actual cam bores. The h-contact clutch pulls
  // it clear of the cam, while it remains guided through the fixed bearing.
  h.print(group,(id==='left'?'C1':'C2')+' UNRATED',[23,4],[0,by-17,sz+18.1],'#e7eadc');
  h.print(group,'h / CLUTCH',[18,3.5],[31,by-9,sz+18.1],'#e7eadc');
  for(const [word,angle] of [['LOCKED',detents.locked],['OPEN',detents.open]]) {
   const y=by-21*Math.sin(angle),x=word==='OPEN'?29:0;
   h.print(group,word,[word==='OPEN'?14:21,4],[x,y,sz+18.1],'#e7eadc');
   box(group,[3,.3,.1],[15,y,sz+18.1],m.metal);
  }
  const bend=mm=>{const f=Math.max(0,Math.min(64,mm/len*64)),i=Math.floor(f),j=Math.min(64,i+1);
   return state.beamDeflectionMM[i]+(state.beamDeflectionMM[j]-state.beamDeflectionMM[i])*(f-i);};
  updates.push(()=>{
   const locked=state.supportLocks[id],at=state[id+'MM'],z=locked?bend(at):0;
   const angle=locked?(bend(at+1)-bend(at-1))/2:0;
   group.position.x=sx+at;h.spin(k,-2*Math.PI*at/G.support.pitch);
   cuff.position.z=sz+z;cuff.rotation.y=-Math.atan(angle);followers.forEach(v=>v.position.z=sz+z);
   rollers.forEach(({x,sign,wheel})=>{
    wheel.position.z=sz+(locked?bend(at+x):0)+sign*(t/2+1.2+(locked?0:CUFF.releaseMM));
   });
   lever.rotation.x=locked?detents.locked:detents.open;
   servicePin.position.x=state.measuring&&Math.abs(state.jaws.thickness-t)<1e-6?12.5:9;
  });
 }
 // Captive encoders have real opposed contact faces; RUN releases all faces.
 const rearY=sy+b/2+29;
 box(root,[406,7,8],[sx+190,rearY,sz-15],m.steel);
 const endFixed=box(root,[3,b+6,t+8],[sx-1.5,sy,sz],m.metal);
 const endMoving=new THREE.Group();root.add(endMoving);
 box(endMoving,[3,b+6,t+8],[1.5,sy,sz],m.metal);
 box(endMoving,[9,b/2+31,7],[0,sy+(b/2+29)/2,sz-12],teal);
 box(endMoving,[14,16,13],[0,rearY,sz-15],m.black);
 box(root,[9,b/2+31,7],[sx-3,sy+(b/2+29)/2,sz-12],teal);
 const wx=sx+len*.39,tx=sx+len*.63;
 box(root,[13,68,6],[wx,sy+10,sz-17],m.black);
 const widthFixed=box(root,[9,3,t+4],[wx,sy-b/2-1.5,sz],m.metal);
 const widthMoving=box(root,[9,3,t+4],[wx,sy+30,sz],m.metal);
 const widthStem=box(root,[9,5,15],[wx,sy+30,sz-8],teal);
 if(!mechanicalH) box(root,[12,6,44],[tx,sy-b/2-14,sz+2],m.black);
 const thicknessBottom=box(root,[10,b/2+19,3],[tx,sy-b/4-7,sz-t/2-1.5],m.metal);
 const thicknessTop=box(root,[10,b/2+19,3],[tx,sy-b/4-7,sz+12],m.metal);
 updates.push(()=>{
  endFixed.position.x=sx-1.5-(state.measuring?0:9);
  endMoving.position.x=sx+state.jaws.length;
  widthFixed.position.y=sy-b/2-1.5-(state.measuring?0:8);
  widthMoving.position.y=sy-b/2+state.jaws.width+1.5;
  widthStem.position.y=widthMoving.position.y;
  thicknessBottom.position.z=sz-t/2-1.5-(state.measuring?0:9);
  thicknessTop.position.z=sz-t/2+state.jaws.thickness+1.5;
 });
 if(mechanicalH) {
  thicknessTop.name='hMicrometerUpperContact';thicknessBottom.name='hMicrometerLowerContact';
  hMicrometer=addThicknessMicrometer(stage,{datum:[tx,sy-b/2-14,sz-t/2],deckZ:railTop,
   upperPad:thicknessTop,lowerPad:thicknessBottom,frameMaterial:teal});
  updates.push(()=>hMicrometer.update(state.jaws.thickness,state.measuring));
 }
 label('L  •  CONTACT',[73,8],[sx+len+36,rearY+14,sz-10]);
 label('b',[12,9],[wx,sy-38,sz-12]);
 label('h',[12,9],[tx,sy-b/2-14,sz+25]);
 // Calibrated support encoders and the common acoustic-head lift.
 box(root,[438,34,9],[sx+205,sy-77,railTop+5],teal);
 for(const [id,x] of [['left',sx+85],['right',sx+250]])
  display([x,sy-81,railTop+10],72,17,(c,r)=>{
   const [w,hg]=lcd(c);text(c,`${id==='left'?'S1':'S2'} ${r[id+'MM'].toFixed(1)} mm`,w*.04,hg*.5,hg*.51);
  });
 rotary('gap',[sx+365,sy-46,railTop+23],11,'GAP / .25 mm',.25,()=>state.gapMM);
 display([sx+365,sy-81,railTop+10],67,17,(c,r)=>{
  const [w,hg]=lcd(c);text(c,'GAP '+r.gapMM.toFixed(2),w*.04,hg*.5,hg*.52);
 });
 // Actual suspension travel stops. The separate intervals cannot overlap.
 for(const id of ['left','right']) for(const fraction of G.support[id]) {
  box(root,[4,22,16],[sx+len*fraction+(fraction===G.support[id][0]?-10.5:10.5),sy-47,railTop+11],m.metal);
 }
 // The force is air-coupled, so no magnet or driver mass is glued to the beam.
 for(const [name,u] of [['end',.08],['centre',.5]]) {
  const x=sx+u*len,head=new THREE.Group();root.add(head);head.position.set(x,sy,0);
  cylinder(head,11,12,[0,0,0],navy);
  stage.ring(head,8,11.5,1,[0,0,5.5],m.metal,'z');
  cylinder(head,7.8,.4,[0,0,5.4],m.rubber);
  const ledMat=stage.mat('#28332c');cylinder(head,2,1,[0,-11,0],ledMat,'y');
  box(root,[27,29,6],[x,sy,railTop+4],m.black);
  const stem=cylinder(root,4,1,[x,sy,railTop+11],m.steel);
  updates.push(()=>{
   head.position.z=sz-t/2-state.gapMM-6;
   const lo=railTop+7,hi=head.position.z-6;
   stem.position.z=(lo+hi)/2;stem.scale.z=hi-lo;
   ledMat.color.set(state.power&&!state.measuring&&state.excitation===name?'#71bf6c':'#28332c');
  });
  label(name==='end'?'END':'CENTRE',[48,7],[x,sy-24,railTop+2.2]);
  h.cable(root,[[x,sy,railTop+12],[x-12,sy+25,railTop+8],
   [sx-25,sy+38,railTop+8]],m.rubber,1.2);
 }
 // A capacitive head above the far end senses displacement without added mass.
 const px=sx+.92*len,top=sz+t/2;
 cylinder(root,3,top+27-railTop,[px,sy+57,(top+27+railTop)/2],m.steel);
 box(root,[9,62,7],[px,sy+28,top+27],teal);
 cylinder(root,2,12,[px,sy,top+21],m.steel);
 cylinder(root,8,16,[px,sy,top+9.5],m.black);
 cylinder(root,6,.4,[px,sy,top+1.7],m.metal);
 label('CAP / X',[48,7],[px,sy+41,top+31]);
 const sourcePort=compact?h.terminal(root,[407,85,91],teal)
  :[L.source.center[0]+L.source.size[0]/2,89,L.source.top-27];
 if(!compact) cylinder(root,5,8,sourcePort,m.metal,'x');
 else label('DRIVE',[42,7],[407,105,91.2]);
 h.cable(root,[sourcePort,[sourcePort[0]+18,sourcePort[1],sourcePort[2]],
  [sx-32,sy+38,railTop+8],[sx-25,sy+38,railTop+8]],m.rubber,2);
 const rp=compact?h.terminal(root,[944,72,91],m.black)
  :[L.receiver.center[0]+L.receiver.size[0]/2,-32,L.receiver.top-27];
 if(!compact) cylinder(root,5,8,rp,m.metal,'x');
 else label('PICKUP',[52,7],[944,93,91.2]);
 h.cable(root,[[px,sy+57,top+29],[px+20,sy+81,top+18],
  [sx+405,sy+92,railTop+16],[rp[0]+14,rp[1],rp[2]],rp],m.rubber,1.8);
 // The plot contains only acquired, quantized samples, never an analytic peak.
 display(L.traceFace,compact?158:192,94,(c,r)=>{
  const w=c.canvas.width,hg=c.canvas.height;
  c.fillStyle='#102c37';c.fillRect(0,0,w,hg);
  c.fillStyle='#b8e5d9';text(c,'RECORDED X pk / µm',w*.05,hg*.08,hg*.09);
  if(!r.power) {text(c,'PICKUP OFF',w*.13,hg*.5,hg*.16);return;}
  const lo=r.frequencyHz-15,hi=r.frequencyHz+15;
  const points=state.trace.filter(p=>p.frequencyHz>=lo && p.frequencyHz<=hi);
  const ymax=Math.max(.01,...points.map(p=>p.amplitudeUM*1.15));
  const x=f=>w*.10+(f-lo)/(hi-lo)*w*.86;
  const y=a=>hg*.75-a/ymax*hg*.48;
  c.strokeStyle='#38606b';c.lineWidth=2;
  for(let i=0;i<=4;i++) {
   c.beginPath();c.moveTo(w*.1,hg*(.27+.12*i));c.lineTo(w*.96,hg*(.27+.12*i));c.stroke();
   c.beginPath();c.moveTo(w*(.1+.215*i),hg*.27);c.lineTo(w*(.1+.215*i),hg*.75);c.stroke();
  }
  text(c,'0–'+ymax.toFixed(3)+' µm',w*.06,hg*.19,hg*.08);
  c.strokeStyle='#7af0ca';c.fillStyle='#7af0ca';c.lineWidth=2.5;
  const ordered=[...points].sort((a,b)=>a.frequencyHz-b.frequencyHz);
  c.beginPath();ordered.forEach((p,i)=>i?c.lineTo(x(p.frequencyHz),y(p.amplitudeUM)):c.moveTo(x(p.frequencyHz),y(p.amplitudeUM)));c.stroke();
  for(const p of points) {c.beginPath();c.arc(x(p.frequencyHz),y(p.amplitudeUM),3.4,0,2*Math.PI);c.fill();}
  c.fillStyle='#b8e5d9';
  text(c,lo.toFixed(1),w*.035,hg*.83,hg*.08,'left');
  text(c,r.frequencyHz.toFixed(1),w*.53,hg*.83,hg*.08,'center');
  text(c,hi.toFixed(1),w*.975,hg*.83,hg*.08,'right');
  text(c,'Hz / TRACK WINDOW ±15',w*.07,hg*.94,hg*.08);
 });
 label('CAP / X pk  •  0–50 µm',[compact?160:197,9],
  [L.receiver.center[0],L.traceFace[1]-65,L.receiver.top+2.2]);
 if(compact) label('NJU  /  FB-08M  •  FREE-FREE RESONANCE',[422,11],[605,-227,91.2]);
 // Millimetre ruler, with physical tick spacing tied to beam coordinates.
 const ruler=texture(1560,80,c=>{
  c.fillStyle='#d2d6cf';c.fillRect(0,0,1560,80);
  c.strokeStyle='#1e333b';c.fillStyle='#1e333b';c.lineWidth=1.6;
  for(let mm=0;mm<=380;mm++) {
   const x=(mm+5)*4;c.beginPath();c.moveTo(x,0);c.lineTo(x,mm%10===0?29:15);c.stroke();
   if(mm%20===0) {c.font='26px monospace';c.textAlign='center';c.fillText(String(mm),x,59);}
  }
 });
 panel(root,[390,20],[sx+190,sy-29,railTop+.9],ruler);
 box(root,[457,78,2],[647,268,1],m.metal);
 const plaque=texture(1600,266,c=>drawLegacyPlate(c,compact));
 panel(root,[445,74],[647,268,2.1],plaque);
 for(const x of [426,868]) for(const y of [236,300]) stage.bolt(root,[x,y,2.8],2);
 let maxPenetration=0;
 function sync() {
  const r=readDisplay();
  knobs.forEach(({k,get,pitch})=>h.spin(k,-2*Math.PI*get()/pitch));
  updates.forEach(f=>f());
  const p=beamGeo.attributes.position;
  for(let i=0;i<p.count;i++) {
   const u=Math.round((beamBase[i*3]+len/2)/len*64);
   p.setZ(i,beamBase[i*3+2]+state.beamDeflectionMM[Math.max(0,Math.min(64,u))]);
  }
  p.needsUpdate=true;beamGeo.computeVertexNormals();
  for(const d of displays) {d.draw(d.tex.canvas.getContext('2d'),r);d.tex.texture.needsUpdate=true;}
  const clearances=boundaryClearances();
  maxPenetration=Math.max(maxPenetration,...Object.values(clearances).map(v=>-v),0);
 }
 function boundaryClearances() {
  const minBend=Math.min(...state.beamDeflectionMM),maxBend=Math.max(...state.beamDeflectionMM);
  return {
   lengthJaw:state.jaws.length-len,widthJaw:state.jaws.width-b,thicknessJaw:state.jaws.thickness-t,
   leftLow:state.leftMM-.16*len,leftHigh:.30*len-state.leftMM,
   rightLow:state.rightMM-.70*len,rightHigh:.84*len-state.rightMM,
   carriageSeparation:state.rightMM-state.leftMM-17,
   leftCuffRelease:state.supportLocks.left?0:CUFF.releaseMM-Math.max(Math.abs(minBend),Math.abs(maxBend)),
   rightCuffRelease:state.supportLocks.right?0:CUFF.releaseMM-Math.max(Math.abs(minBend),Math.abs(maxBend)),
   cuffYokeTravel:2-Math.max(Math.abs(minBend),Math.abs(maxBend)),
   cuffToWidthGauge:.39*len-state.leftMM-10.5,
   cuffToPickup:.92*len-state.rightMM-14,
   cuffToEndDriver:state.leftMM-.08*len-17,
   acousticGap:state.gapMM+minBend,pickupGap:1.5-maxBend,
   actuatorLiftStroke:sz-t/2-state.gapMM-12-(railTop+7),
   knobMount:Math.min(...knobs.map(({k})=>(k.position.z-3.5)-(k.position.z-5))),
   ...(hMicrometer?hMicrometer.clearances():{})
  };
 }
 function captureNativePixels() {
  if(!canvas||canvas.dataset?.ulabBuildOnly==='1'||!canvas.width||!canvas.height)
   throw Error('Micrometer reference requires the actual rendered native RGBA frame; no numerical fallback');
  const copy=document.createElement('canvas');copy.width=canvas.width;copy.height=canvas.height;
  const c=copy.getContext('2d',{willReadFrequently:true});c.drawImage(canvas,0,0);
  return c.getImageData(0,0,copy.width,copy.height);
 }
 const render=stage.render;sync();
 return {...stage,captureNativePixels,render(view){sync();render(view);},audit(){return {
  max_recorded_penetration:maxPenetration,clearances_mm:boundaryClearances(),
  scope:'mm; jaw faces, support carriage hard stops/separation, open cuff gaps and floating yoke travel, cuff/gauge/driver/pickup envelopes, acoustic nozzle/beam, '+
   'pickup/beam, telescopic actuator lift and rotating knob/mount envelopes. '+
   'Fixed construction joints, bearings, cable plugs and intentional zero-clearance gauge contacts are excluded.'
 };}};
}
