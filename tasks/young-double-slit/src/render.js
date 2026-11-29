import {THREE, createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G, M, layout, screenY, slitView, screenView, fringeView, sourceView, consoleView} from './geometry.js';
import {rad} from './physics.js';
export {slitView, screenView, fringeView, sourceView, consoleView};

export function makeRenderer(canvas,state,renderSize,read) {
 const stage=createStage(canvas,{renderSize});
 const {root,box,cylinder,ring,bolt,knob,texture,panel,mat,materials:m}=stage;
 const h=hardware(stage),l=layout(state),module=state.variant==='module';
 const accent=mat(l.accent,.55,.34), pale=mat('#cbd3d4',.6,.43), gold=mat('#d8ac53',.65,.3);
 const group=(parent,pos=[0,0,0])=>{const g=new THREE.Group();g.position.set(...pos);parent.add(g);return g;};
 const face=(parent,pos)=>{const g=group(parent,pos);g.rotation.x=Math.PI/2;return g;};
 const label=(parent,text,size,pos,color='#e7edf0')=>h.print(parent,text,size,pos,color);
 function plate(parent,size,pos,draw,w=900,hh=400) {
  const t=texture(w,hh,draw);panel(parent,size,pos,t);return t;
 }
 function text(c,str,x,y,size=32,color='#dbe9ed',align='left') {
  c.fillStyle=color;c.font=`${size}px sans-serif`;c.textAlign=align;c.textBaseline='middle';c.fillText(str,x,y);
 }
 const bottom=l.baseCenter[2]-l.baseSize[2]/2;
 box(root,[l.baseSize[0]+90,l.baseSize[1]+90,22],[600,l.baseCenter[1],bottom-24],m.bench);
 h.housing(root,l.baseSize,l.baseCenter,module?accent:pale,12);
 if(!module)for(let x=350;x<=850;x+=50)for(let y=-630;y<500;y+=50)
  cylinder(root,2.2,.6,[x,y,.25],m.ink);
 if(module) {
  for(const x of [411,789])box(root,[16,792,45],[x,-95,76],accent);
  for(const x of [399,801]) {
   h.cable(root,[[x,-30,63],[x+(x<600?-18:18),-30,80],[x+(x<600?-18:18),75,80],[x,75,63]],m.black,5);
  }
 }
 // Twin rails and a physically calibrated longitudinal scale.
 for(const x of [-38,38]) {
  box(root,[M.rail.width,l.railLength,M.rail.height],[l.axisX+x,l.railCenterY,l.railZ],m.black);
  box(root,[M.rail.steelWidth,l.railLength,M.rail.steelHeight],[l.axisX+x,l.railCenterY,l.railZ+M.rail.steelZ],m.steel);
 }
 const baseTop=l.baseCenter[2]+l.baseSize[2]/2,railBottom=l.railZ-M.rail.height/2;
 // Visible rail pedestals, rather than unsupported floating rails.
 for(const y of [l.railCenterY-l.railLength/2+30,l.railCenterY,l.railCenterY+l.railLength/2-30])
  box(root,[92,18,railBottom-baseTop],[l.axisX,y,(railBottom+baseTop)/2],accent);
 // End stops sit outside the usable rail, not across the permitted travel.
 for(const y of [l.railCenterY-l.railLength/2-M.rail.endOffset,l.railCenterY+l.railLength/2+M.rail.endOffset]) {
  const underside=l.railZ+3-M.rail.stopSize[2]/2;
  box(root,M.rail.stopSize,[l.axisX,y,l.railZ+3],accent);
  for(const x of [-38,38])cylinder(root,8,underside-baseTop,
   [l.axisX+x,y,(underside+baseTop)/2],m.black);
 }
 // Contact pads bridge exactly from the rail top to each fixed carriage.
 for(const [ys,top] of [
  [[l.laserY-l.laserLength*.30,l.laserY+l.laserLength*.30],l.railZ+19],
  [[l.slitY-20,l.slitY+20],l.railZ+17],
 ])for(const x of [-38,38])for(const y of ys)
  box(root,[20,20,top-(l.railZ+13)],[l.axisX+x,y,(top+l.railZ+13)/2],m.black);
 const scaleTex=texture(160,2048,c=>{
  c.fillStyle='#e4e6db';c.fillRect(0,0,160,2048);
  for(let mm=0;mm<=l.railLength;mm+=5) {
   const y=2048*mm/l.railLength;
   c.fillStyle='#233642';c.fillRect(0,y,mm%50===0?80:35,2);
   if(mm%100===0)text(c,String(mm),105,y,22,'#233642','center');
  }
 });
 panel(root,[20,l.railLength],[l.axisX+66,l.railCenterY,l.railZ+2],scaleTex);
 const name=module?'YOUNG / M · GREEN OPTICS MODULE':'YOUNG / B · OPEN OPTICAL BENCH';
 const badge=face(root,[module?720:770,module?-480:-620,module?83:31]);
 label(badge,name,[module?140:206,12],[0,0,0],module?'#eaf8ee':'#234457');

 // Stabilized He-Ne head versus a compact finned DPSS source.
 const source=group(root,[l.axisX,l.laserY,l.beamZ]);
 const baseZ=l.railZ+25-l.beamZ;
 box(source,[112,l.laserLength+8,12],[0,0,baseZ],accent);
 for(const y of [-l.laserLength*.30,l.laserLength*.30]) {
  const low=baseZ+6,high=-l.laserRadius-4;
  cylinder(source,9,high-low,[0,y,(high+low)/2],m.steel);
  box(source,[75,22,10],[0,y,high],m.black);
 }
 if(module) {
  box(source,[94,116,58],[0,0,-5],accent);
  for(let x=-46;x<=46;x+=9)box(source,[3.5,118,9],[x,0,29],m.black);
 } else {
  cylinder(source,l.laserRadius,l.laserLength,[0,0,0],m.white,'y');
  for(const y of [-l.laserLength/2+7,l.laserLength/2-7])cylinder(source,l.laserRadius+1,10,[0,y,0],m.black,'y');
 }
 const laserFace=face(source,[0,-l.laserLength/2-2,0]);
 ring(laserFace,5,module?19:23,6,[0,0,0],m.black,'z');
 cylinder(laserFace,5,2,[0,0,1],m.ink);
 const glowMaterial=mat(module?'#4bff78':'#ff4529',.1,.25);
 glowMaterial.emissive.set(module?'#17d846':'#ff1d05');
 const aperture=cylinder(laserFace,1.4,1,[0,0,2.5],glowMaterial);
 box(source,[module?74:46,98,1],[0,3,module?35:l.laserRadius+1],m.white);
 plate(source,[module?72:44,94],[0,3,module?35.6:l.laserRadius+1.6],c=>{
  c.fillStyle='#edeedf';c.fillRect(0,0,900,400);
  text(c,module?'DPSS · CW':'He–Ne · CW',450,68,61,'#19313e','center');
  text(c,l.wavelengthNm.toFixed(1)+' nm',450,174,73,'#173b4e','center');
  text(c,'CLASS 2 /  < 1 mW',450,270,43,'#8c3829','center');
  text(c,'DO NOT VIEW BEAM',450,343,36,'#8c3829','center');
 });
 h.cable(root,[[l.axisX+12,l.laserY+l.laserLength/2,l.beamZ-8],
  [l.axisX+118,l.laserY+70,l.railZ+15],[l.axisX+130,l.laserY-50,l.railZ-5],
  [l.console[0],l.console[1]+20,l.console[2]]],m.rubber,2.4);

 // Kinematic double-slit carriage. The foil plane is exactly Y = slitY.
 const slitBase=group(root,[l.axisX,l.slitY,l.railZ+23]);
 box(slitBase,[126,68,12],[0,0,0],accent);
 const slitPostHeight=l.beamZ-58-(l.railZ+29);
 for(const x of [-31,31])cylinder(slitBase,7,slitPostHeight,[x,0,6+slitPostHeight/2],m.steel);
 const slitFace=face(root,[l.axisX,l.slitY,l.beamZ]);
 for(const p of M.slitFrame)box(slitFace,p.size,p.at,p.size[0]===12?m.black:accent);
 for(const y of M.slitGuides.v)cylinder(slitFace,M.slitGuides.radius,M.slitGuides.length,[0,y,0],m.steel,'x');
 const slitSlide=group(slitFace),holder=group(slitSlide);
 // Face-local Y is world vertical. Rotate only the keyed holder, never the
 // translating bearing: both material slit centres undergo this same motion.
 holder.rotation.y=-rad(G.slit.mountYawDeg);
 for(const p of M.slitPieces)box(p.oblique?holder:slitSlide,p.size,p.at,m[p.material??'black']);
 const sr=M.slitRing;
 ring(holder,sr.inner,sr.size[0]/2,sr.size[2],sr.at,m.black,'z');
 for(const x of [-23,23])bolt(holder,[x,0,.1],2.3);
 // The opaque backer covers the holder bore. Its 1.6 mm wide clearance
 // window cannot clip either tilted slit; the thin optical mask is on its
 // front surface. Native slit dimensions are in that mask plane, not X.
 for(const x of [-6.9,6.9])box(holder,[12.2,26,.1],[x,0,-.05],m.ink);
 for(const y of [-6.53,6.53])box(holder,[1.6,12.94,.1],[0,y,-.05],m.ink);
 const foilTexture=texture(400,30,c=>{c.fillStyle='#151e25';c.fillRect(0,0,400,30);});
 const foil=panel(holder,[1.6,.12],[0,0,0],foilTexture);
 if(foil){foil.material.transparent=true;foil.material.alphaTest=.5;}
 label(slitFace,'DOUBLE SLIT / FIXED HOLDER',[114,8],[0,40,0]);
 const slitKnob=knob(slitFace,[66,-23,7],13,'z');stage.register('slit',slitKnob,['turn']);
 box(slitFace,[48,12,2],[67,-44,6],m.black);
 label(slitFace,'0.25 mm/rev',[43,6],[67,-44,7.1]);
 box(slitFace,M.slitLCD.size,M.slitLCD.at,m.black);
 const slitLCD=plate(slitFace,[102,19],M.slitLCD.display,()=>{},900,160);
 // Keep the reference mark between, not behind, the two support posts.
 label(slitFace,'0 = AXIS',[42,6],M.slitLCD.zero,'#bcd2d5');
 plate(slitFace,[102,10],M.slitLCD.angle,c=>{
  c.fillStyle='#10272d';c.fillRect(0,0,900,100);
  text(c,'MASK AZIMUTH  +'+G.slit.mountYawDeg.toFixed(1)+'°',450,29,34,'#d2efed','center');
  text(c,'FIXED / 0° = NORMAL TO BEAM',450,77,23,'#b4cbd2','center');
 },900,100);
 // Translating screen carriage; the glass centre, not the casing, defines L.
 const carriage=group(root,[l.axisX,screenY(state),l.railZ+M.carriage.z]);
 box(carriage,M.carriage.size,[0,0,0],accent);
 // Rail top is Z=railZ+13; carriage underside is Z=railZ+16.
 for(const x of [-M.carriage.shoeXY[0],M.carriage.shoeXY[0]])
  for(const y of [-M.carriage.shoeXY[1],M.carriage.shoeXY[1]])
   cylinder(carriage,M.carriage.shoeRadius,M.carriage.shoeLength,[x,y,M.carriage.shoeZ],m.black);
 const neckHeight=l.beamZ-92-(l.railZ+32);
 cylinder(carriage,12,neckHeight,[0,15,8+neckHeight/2],m.steel);
 const distanceFace=face(carriage,[0,-44,12]);
 const distanceKnob=knob(distanceFace,[0,0,0],15,'z');stage.register('distance',distanceKnob,['turn']);
 label(distanceFace,'L / 10 mm/rev',[92,8],[0,-23,0],'#163344');
 const head=group(root,[l.axisX,screenY(state),l.beamZ]);
 const screenFace=face(head,[0,0,0]);
 const shell=module?accent:m.black;
 // The collision geometry shares these individual walls, retaining the hole.
 for(const p of M.headPanels)box(screenFace,p.size,p.at,p.material==='rubber'?m.rubber:shell);
 h.housing(screenFace,M.headCase.size,M.headCase.at,shell,5);
 for(const x of [-77,77])for(const y of [-25,39])bolt(screenFace,[x,y,1],2.5);
 label(screenFace,'TRANSMISSION SCREEN · 1:1',[145,9],[0,39,.2]);
 label(screenFace,'ND FROST / '+l.wavelengthNm.toFixed(1)+' nm',[122,6],[0,28,.2],'#b8d2db');
 const screenTexture=texture(G.screen.pixels,G.screen.rows,c=>{c.fillStyle='#0c1319';c.fillRect(0,0,G.screen.pixels,G.screen.rows);});
 const glass=panel(screenFace,[G.screen.width,G.screen.height],[0,0,0],screenTexture);
 if(glass)glass.receiveShadow=false;
 const ruler=texture(1600,180,c=>{
  c.fillStyle='#e2e4da';c.fillRect(0,0,1600,180);
  for(let mm=-24;mm<=24;mm+=.5) {
   const x=(mm+24)/48*1600;c.fillStyle='#1f303b';
   c.fillRect(x,0,mm%5===0?3:2,mm%1===0?65:32);
   if(mm%5===0)text(c,String(mm),x,119,46,'#1f303b','center');
  }
 });
 panel(screenFace,[48,5.4],[0,-19.5,.15],ruler);
 label(screenFace,'mm',[8,3.8],[33,-20,.2]);
 for(const y of [18,22])cylinder(screenFace,.65,40,[0,y,1.7],m.steel,'x');
 const probeSlide=group(screenFace,[state.probeMM,0,0]);
 for(const p of M.probePieces)box(probeSlide,p.size,p.at,p.material?m[p.material]:gold);
 const yawKnob=knob(screenFace,[-58,-9,7],13,'z');stage.register('yaw',yawKnob,['turn']);
 const probeKnob=knob(screenFace,[58,-9,7],13,'z');stage.register('probe',probeKnob,['turn']);
 label(screenFace,'YAW',[42,8],[-58,13,.2]);
 label(screenFace,'2 deg/rev',[48,6],[-58,-30,.2],'#d0dfde');
 label(screenFace,'X SCAN',[48,8],[58,13,.2]);
 label(screenFace,'0.50 mm/rev',[52,6],[58,-30,.2],'#d0dfde');
 box(screenFace,[150,60,2],[0,-68,.7],m.rubber);
 const detectorLCD=plate(screenFace,[146,56],[0,-68,1.8],()=>{},1000,390);
 label(screenFace,'X: SCREEN TANGENT / 0 = CENTRE',[144,5],[0,-101.5,.2],'#c2d8df');
 label(screenFace,'0.01 mm / APERTURE: 0.04 x 0.20 mm',[144,5],[0,-108,.2],'#c2d8df');

 function paint(t,draw) {if(!t)return;const c=t.canvas.getContext('2d');draw(c);t.texture.needsUpdate=true;}

 // Separate bench readout, or a compact control pod bolted into the module.
 // The module pod fits between the yawing screen head (x <= 672 mm)
 // and the side guard (inner x = 781 mm), throughout the L travel.
 const consoleFace=face(root,l.console),[cw,ch,depth]=M.console[state.variant];
 h.housing(consoleFace,[cw,ch,depth],[0,0,-depth/2],module?accent:m.white,7);
 const supportBottom=module?56:0, supportTop=l.console[2]-ch/2;
 for(const x of [-cw/2+16,cw/2-16])for(const y of [12,depth-12])
  cylinder(root,7,supportTop-supportBottom,[l.console[0]+x,l.console[1]+y,(supportTop+supportBottom)/2],m.rubber);
 label(consoleFace,module?'YOUNG / M':'YOUNG / B',[cw-20,9],[0,ch/2-9,.2],module?'#d2ebdf':'#20465a');
 box(consoleFace,[cw-16,62,2],[0,7,.2],m.black);
 const railLCD=plate(consoleFace,[cw-20,58],[0,7,1.3],()=>{},1000,380);
 const powerGroup=group(consoleFace,[-cw*.33,-ch*.29,0]);
 cylinder(powerGroup,11,3,[0,0,2],m.metal);
 const powerMaterial=mat('#52595b',.25,.4);
 cylinder(powerGroup,8.5,5,[0,0,5],powerMaterial);
 stage.register('power',powerGroup,['press']);
 label(consoleFace,'LASER ENABLE',[cw-55,8],[18,-ch*.29,.2],module?'#e0eee9':'#223e4b');
 label(consoleFace,'L: AXIAL / YAW 0: NORMAL',[cw-13,6.5],[0,-ch/2+6,.2],module?'#d4e3df':'#23485b');
 let dataCable=null,lastCableY=null;
 function consoleSync(r) {
  powerMaterial.color.set(r.power?'#dc754b':'#52595b');
  powerMaterial.emissive.set(r.power?'#7d2910':'#000000');
  paint(railLCD,c=>{
   c.fillStyle='#102730';c.fillRect(0,0,1000,380);
   text(c,'CALIBRATED OPTICAL DATUMS',30,30,29,'#9dc3cb');
   text(c,'λ  '+r.wavelengthNm.toFixed(1)+' nm',38,111,74,'#d9eee5');
   text(c,'L  '+r.distanceMM.toFixed(1)+' mm',38,220,86,'#c8f8e2');
   text(c,r.power?'LASER ON':'STANDBY',30,327,33,r.power?'#ffb079':'#9aacb4');
   text(c,l.distanceMin+' – '+l.distanceMax+' mm',965,327,30,'#9dc3cb','right');
  });
  if(lastCableY!==screenY(state)) {
   lastCableY=screenY(state);
   if(dataCable){root.remove(dataCable);dataCable.geometry.dispose();}
   dataCable=h.cable(root,[[l.console[0]-cw/2,l.console[1]+depth-12,l.console[2]-20],
    [l.axisX+109,l.console[1]+depth+38,l.railZ+8],
    [l.axisX+111,lastCableY+90,l.railZ+8],[l.axisX+72,lastCableY+28,l.railZ+28]],m.rubber,1.7);
  }
 }
 let lastPattern='';
 function sync() {
  const r=read();aperture.visible=state.power;consoleSync(r);
  carriage.position.y=screenY(state);head.position.y=screenY(state);
  head.rotation.z=-rad(state.screenYawDeg);
  probeSlide.position.x=state.probeMM;
  h.spin(distanceKnob,-state.winding.distance*Math.PI*2);
  h.spin(yawKnob,-state.winding.yaw*Math.PI*2);
  h.spin(probeKnob,-state.winding.probe*Math.PI*2);
  paint(detectorLCD,c=>{
   c.fillStyle='#081e27';c.fillRect(0,0,1000,390);
   text(c,'CONTACT PICKUP / RELATIVE I / L² COMP',30,35,26,'#8badb9');
   text(c,'X',30,119,57,'#a5c9d5');
   text(c,(r.probeMM>=0?'+':'')+r.probeMM.toFixed(2),655,116,99,'#d7faff','right');
   text(c,'mm',932,125,42,'#a5c9d5','right');
   text(c,'I',30,228,57,'#a5c9d5');
   text(c,String(r.counts).padStart(4,'0'),655,222,91,module?'#a2ffc7':'#ffd5b6','right');
   text(c,'/ 1000',934,231,33,'#a5c9d5','right');
   c.strokeStyle='#446775';c.beginPath();c.moveTo(28,294);c.lineTo(970,294);c.stroke();
   text(c,'L '+r.distanceMM.toFixed(1)+' mm',30,344,41,'#d4e5dd');
   text(c,'YAW '+(r.screenYawDeg>=0?'+':'')+r.screenYawDeg.toFixed(1)+'°',968,344,38,'#d4e5dd','right');
  });
  const patternKey=[state.power,state.distanceMM,state.slitOffsetMM,state.screenYawDeg].join('/');
  if(patternKey!==lastPattern) {
   lastPattern=patternKey;
   paint(screenTexture,c=>{
    const w=G.screen.pixels,hh=G.screen.rows,image=c.createImageData(w,hh);
    for(let y=0;y<hh;y++) {
     for(let x=0;x<w;x++) {
      // Camera response only, applied to the same 2D optical irradiance
      // integrated by the contact pickup. No image-derived measurement.
      const bright=Math.pow(r.screenImage[y*w+x]/255,.48);
      const i=4*(y*w+x);
      image.data[i]=12+bright*(module?48:243);
      image.data[i+1]=19+bright*(module?230:39);
      image.data[i+2]=22+bright*(module?91:17);
      image.data[i+3]=255;
     }
    }
    c.putImageData(image,0,0);
   });
  }
  slitSlide.position.x=state.slitOffsetMM;
  h.spin(slitKnob,-state.winding.slit*Math.PI*2);
  paint(slitLCD,c=>{
   c.fillStyle='#10272d';c.fillRect(0,0,900,160);
   text(c,'SLIT X',30,43,31);text(c,'mm',844,108,34,'#b9dbd7','right');
   text(c,(r.slitOffsetMM>=0?'+':'')+r.slitOffsetMM.toFixed(2),460,94,85,'#b6ffe0','center');
  });
  paint(foilTexture,c=>{
   c.clearRect(0,0,400,30);c.fillStyle='#151e25';
   for(let i=0;i<400;i++)if(!r.slitProfile[i])c.fillRect(i,0,1,30);
  });
 }
 function render(view) {sync();stage.render(view);}
 return {...stage,render,audit:()=>({units:'mm',variant:state.variant,
  wavelengthNm:l.wavelengthNm,slitPlaneY:l.slitY,screenPlaneY:screenY(state),
  distanceMM:state.distanceMM,raycast:'visible physical surfaces only',
  ...structuredClone(state.mechanics),
  mechanical_method:'continuous swept SAT; native boxes and circumscribed rigid-hardware envelopes',
  checked_through_action:state.action_index})};
}
