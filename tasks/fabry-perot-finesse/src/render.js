import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,layout,screenView,opticsView,controlsView} from './geometry.js';
export {screenView,opticsView,controlsView};

export function makeRenderer(canvas,state,renderSize,read){
 const stage=createStage(canvas,{renderSize}),h=hardware(stage),L=layout(state);
 const {root,materials:m,box,cylinder,ring,texture,panel}=stage;
 const isModule=state.variant==='module';
 const navy=stage.mat(isModule?'#26333b':'#25485b',.5,.32);
 const face=stage.mat(isModule?'#d7d3c5':'#e4e9e7',.1,.64);
 const amber=stage.mat('#cc8535',.55,.35),teal=stage.mat('#267b7d',.5,.34);
 const green=stage.mat('#4f9b77',.15,.42),red=stage.mat('#a84735',.2,.48);
 const displays=[],knobs={},lamps={};
 const label=(text,size,pos,color='#253d48')=>h.print(root,text,size,pos,color);
 box(root,G.table.size,G.table.center,m.bench);
 box(root,[1060,12,24],[560,309,-6],m.black);
 for(let x=65;x<1090;x+=50)for(let y=50;y<301;y+=50)
  cylinder(root,1.8,.25,[x,y,.15],m.ink);
 if(!isModule){
  box(root,[156,86,1],[158,-126,.5],face);
  label('FP / B',[140,16],[158,-99,1.1]);
  label('He-Ne 632.8 nm',[140,9],[158,-122,1.1]);
  label('ENCODER 0.5 nm',[142,7],[158,-141,1.1]);
  label('PD 1 mV | tau 4 ms',[142,7],[158,-156,1.1]);
 }else label('FP / M',[134,14],[288,59,112.3]);
 function enclosure(center,size,title){
  h.housing(root,size,center,navy,10);
  const top=center[2]+size[2]/2;
  box(root,[size[0]-7,size[1]-7,2],[center[0],center[1],top+1],face);
  label(title,[size[0]-32,8],[center[0],center[1]+size[1]/2-8,top+2.2]);
  for(const dx of [-size[0]/2+12,size[0]/2-12])for(const dy of [-size[1]/2+12,size[1]/2-12])
   stage.bolt(root,[center[0]+dx,center[1]+dy,top+2.3],2.1);
 }
 enclosure(L.console,L.consoleSize,isModule?'FP-M  /  CAVITY SCAN MODULE':'FP-B  /  DISPLACEMENT RECORDER');
 if(!isModule)enclosure(L.alignmentBox,L.alignmentSize,'ALIGNMENT / IRIS');
 else {
  box(root,[7,424,5],[220,-15,114.5],amber);
  box(root,[7,424,5],[900,-15,114.5],amber);
 }
 function display(pos,size,width,height,draw){
  box(root,[size[0]+8,size[1]+8,2],[pos[0],pos[1],pos[2]],m.black);
  const t=texture(width,height,()=>{});
  const surface=panel(root,size,[pos[0],pos[1],pos[2]+1.1],t);
  if(surface)surface.castShadow=false;
  if(t)displays.push({t,draw,last:''});
 }
 function text(c,s,x,y,size=24,color='#a4bbb9',align='left'){
  c.font=`${size}px monospace`;c.textAlign=align;c.textBaseline='middle';c.fillStyle=color;c.fillText(s,x,y);
 }
 function drawScope(c,r){
  const S=G.scope;c.fillStyle='#101f27';c.fillRect(0,0,S.width,S.height);
  c.fillStyle='#20353e';c.fillRect(0,0,S.width,55);
  text(c,'PD  '+r.liveV.toFixed(3)+' V',24,28,32,'#e0e9ca');
  text(c,'x  '+r.scanNm.toFixed(1)+' nm',337,28,32,'#e0e9ca');
  const status={empty:'NO RECORD',recording:'SWEEP >>>',ready:'HOLD',stale:'STALE'}[r.record.status];
  text(c,status,1180,28,26,r.record.status==='stale'?'#ffbb78':'#8cdbb8','right');
  text(c,'TRANSMISSION / V',S.plotX,79,22);text(c,'SHUTTER '+(r.shutterOpen?'OPEN':'CLOSED'),1180,79,22,'#ffca83','right');
  for(let v=0;v<=4;v++){
   const y=S.plotY+S.plotH*(1-v/4);c.strokeStyle='#3b5159';c.lineWidth=1;c.beginPath();c.moveTo(S.plotX,y);c.lineTo(S.plotX+S.plotW,y);c.stroke();
   text(c,String(v),S.plotX-16,y,23,'#abc1bf','right');
  }
  for(let x=0;x<=900;x+=100){
   const px=S.plotX+x;c.strokeStyle='#344b55';c.beginPath();c.moveTo(px,S.plotY);c.lineTo(px,S.plotY+S.plotH);c.stroke();
   text(c,String(x),px,S.plotY+S.plotH+24,20,'#abc1bf','center');
  }
  if(r.record.rows.length){
   c.strokeStyle=r.record.status==='stale'?'#929882':'#fed46f';c.lineWidth=2;c.beginPath();
   r.record.rows.forEach((row,i)=>{const x=S.plotX+i,y=S.plotY+row;if(i)c.lineTo(x,y);else c.moveTo(x,y);});c.stroke();
   const px=S.plotX+r.cursor.xNm;
   c.strokeStyle='#67c9ed';c.lineWidth=1.5;c.beginPath();c.moveTo(px,S.plotY);c.lineTo(px,S.plotY+S.plotH);c.stroke();
  }else text(c,r.running?'ZERO / SETTLING':'NO RECORD',S.plotX+450,S.plotY+120,28,'#728f95','center');
  text(c,'CURSOR',1011,135,24,'#67c9ed');
  text(c,r.cursor.xNm.toFixed(1),1180,181,34,'#bfe9f4','right');text(c,'nm',1180,211,23,'#bfe9f4','right');
  text(c,r.cursor.volts===null?'---':r.cursor.volts.toFixed(3),1180,259,34,'#bfe9f4','right');text(c,'V',1180,292,23,'#bfe9f4','right');
  text(c,'1 nm/sample',1180,339,18,'#9baead','right');
  text(c,'MIRROR DISPLACEMENT / nm',S.plotX+450,406,24,'#bbceca','center');
  text(c,'180 nm/s',1180,402,20,'#9baead','right');
 }
 display(L.screen,L.screenSize,G.scope.width,G.scope.height,drawScope);
 const alignPos=isModule?[289,13,114]:[389,-47,70];
 display(alignPos,isModule?[130,43]:[106,44],650,220,(c,r)=>{
  c.fillStyle='#263b39';c.fillRect(0,0,650,220);
  text(c,'X  '+r.tiltX.toFixed(1)+' urad',26,42,38,'#cce2bd');
  text(c,'Y  '+r.tiltY.toFixed(1)+' urad',26,107,38,'#cce2bd');
  text(c,'PUPIL R  '+r.pupil.toFixed(2)+' mm',26,174,34,'#cce2bd');
 });
 const knobSpecs={scan:[24,'SCAN x',G.scan.pitch+' nm / turn'],cursor:[23,'CURSOR',G.cursor.pitch+' nm / turn'],tiltX:[17,'TILT X',G.tilt.pitch+' urad / turn'],tiltY:[17,'TILT Y',G.tilt.pitch+' urad / turn'],pupil:[18,'PUPIL R',G.pupil.pitch.toFixed(2)+' mm / turn']};
 for(const [id,[radius,title,pitch]] of Object.entries(knobSpecs)){
  const p=L.controls[id];cylinder(root,radius+3,2,[p[0],p[1],p[2]-6],m.metal);
  for(let i=0;i<20;i++){
   const a=i*Math.PI/10,tick=box(root,[.65,2,.1],[p[0]+(radius+2)*Math.sin(a),p[1]+(radius+2)*Math.cos(a),p[2]-4.95],m.ink);tick.rotation.z=-a;
  }
  const k=h.dialKnob(root,p,radius);knobs[id]=k;stage.register(id,k,['turn']);
  label(title,[radius*2+29,8],[p[0],p[1]-radius-12,p[2]-6.8]);
  label(pitch,[radius*2+37,6],[p[0],p[1]-radius-23,p[2]-6.8]);
 }
 for(const [id,title,color] of [['sweep','SWEEP / STOP',green],['shutter','SHUTTER',amber],['clear','CLEAR',red]]){
  const p=L.controls[id];cylinder(root,11,4,[p[0],p[1],p[2]-4],m.metal);
  const b=cylinder(root,8.5,4,p,color);stage.register(id,b,['press']);lamps[id]=b;
  label(title,[68,7.5],[p[0],p[1]-27,p[2]-5.8]);
 }
 box(root,L.railSize,L.rail,m.black);
 box(root,[L.railSize[0]-10,7,3],[L.rail[0],L.rail[1]-35,L.rail[2]+L.railSize[2]/2+1.5],m.metal);
 box(root,[L.railSize[0]-10,7,3],[L.rail[0],L.rail[1]+35,L.rail[2]+L.railSize[2]/2+1.5],m.metal);
 // Optical train: actual mm-sized pupil, 16 mm reflecting-surface gap and annular PZT.
 const railTop=L.rail[2]+L.railSize[2]/2,oy=L.opticsY,oz=L.axisZ,fx=L.cavityX;
 if(isModule)for(const x of [L.rail[0]-220,L.rail[0]+220])
  box(root,[30,68,2],[x,oy,113],m.rubber);
 function foot(x,contactZ,width=44){
  box(root,[width,62,8],[x,oy,railTop+4],m.metal);
  for(const dy of [-24,24])stage.bolt(root,[x,oy+dy,railTop+8.5],2.4);
  const bottom=railTop+8;
  cylinder(root,7,Math.max(.2,contactZ-bottom),[x,oy,(bottom+contactZ)/2],m.steel);
 }
 const laserLength=isModule?126:160,laserEnd=L.laserX+laserLength/2;
 foot(L.laserX,oz-20,58);
 cylinder(root,20,laserLength,[L.laserX,oy,oz],isModule?navy:teal,'x');
 cylinder(root,21,7,[L.laserX-laserLength/2+5,oy,oz],m.black,'x');
 ring(root,5,21,8,[laserEnd-3,oy,oz],m.black,'x');
 cylinder(root,4.5,1,[laserEnd+1,oy,oz],red,'x');
 label('He-Ne  632.8 nm',[laserLength-18,11],[L.laserX,oy,oz+20.2],isModule?'#f4deb0':'#eff0df');
 const shutterX=laserEnd+25,irisX=(laserEnd+fx)/2;
 foot(shutterX,oz-17,22);
 ring(root,6,17,5,[shutterX,oy,oz],m.black,'x');
 box(root,[10,27,19],[shutterX,oy,oz+26],m.black);
 const blade=box(root,[1.5,13,26],[shutterX,oy,oz],m.steel);
 foot(irisX,oz-25,32);
 ring(root,21,25,7,[irisX,oy,oz],teal,'x');
 const iris=ring(root,state.pupil,21,1.2,[irisX,oy,oz],m.black,'x');
 label('IRIS',[39,8],[irisX,oy-25,railTop+8.6]);
 const baseTop=railTop+8;
 box(root,[126,84,8],[fx+24,oy,railTop+4],navy);
 for(const dx of [-30,77])for(const dy of [-33,33])stage.bolt(root,[fx+dx,oy+dy,baseTop+.5],2.4);
 const rearX=fx+G.gapMm+43;
 for(const x of [fx-3,rearX]){
  const bottom=oz-28;
  cylinder(root,7,Math.max(.2,bottom-baseTop),[x,oy,(bottom+baseTop)/2],m.steel);
 }
 ring(root,12.2,28,6,[fx-3,oy,oz],m.black,'x');
 const coating=stage.mat('#77c5cf',.72,.14);coating.transparent=true;coating.opacity=.63;coating.depthWrite=false;
 cylinder(root,12.7,2,[fx-1,oy,oz],coating,'x');
 ring(root,12.2,14.3,1,[fx+.15,oy,oz],m.metal,'x');
 // The scanning mirror and its retainer move together as one rigid body.
 const carrier=new THREE.Group();root.add(carrier);
 ring(carrier,12.2,28,6,[3,0,0],amber,'x');
 cylinder(carrier,12.7,2,[1,0,0],coating,'x');
 ring(carrier,12.2,14.3,1,[-.15,0,0],m.metal,'x');
 ring(root,12,28,8,[rearX,oy,oz],m.black,'x');
 for(const a of [0,2*Math.PI/3,4*Math.PI/3]){
  const yy=oy+21*Math.cos(a),zz=oz+21*Math.sin(a);
  // Fixed ceramic drive barrels; rigid tips translate into them, never rescale.
  cylinder(root,3.4,25,[rearX-12.5,yy,zz],face,'x');
  const tip=cylinder(carrier,2,14,[13,21*Math.cos(a),21*Math.sin(a)],m.steel,'x');
  tip.userData.driveTip=true;
  stage.bolt(root,[rearX+4.7,yy,zz],3,'x');
 }
 for(const dy of [-22,22]){
  // The guide ends attach within the annular supports, clear of the beam.
  box(root,[36,2,9],[fx+G.gapMm+24,oy+dy,oz-13],m.metal);
  box(root,[25,.8,4],[fx+G.gapMm+25,oy+dy-1.1,oz-13],m.ink);
 }
 box(root,[105,17,1],[fx+24,oy-32,baseTop+.5],face);
 label('L0 16 mm   |   632.8 nm',[100,8],[fx+24,oy-32,baseTop+1.1]);
 h.print(root,'PZT X / Y',[26,5],[rearX+4.2,oy,oz+21],'#d9e6e4','x');
 foot(L.detectorX,oz-21,52);
 box(root,[54,52,42],[L.detectorX,oy,oz],navy);
 ring(root,7.5,15,24,[L.detectorX-39,oy,oz],m.black,'x');
 cylinder(root,7.4,1,[L.detectorX-27.6,oy,oz],m.ink,'x');
 label('Si PD',[45,11],[L.detectorX,oy+5,oz+21.2],'#e0ebe2');
 label('0-4 V',[36,7],[L.detectorX,oy-12,oz+21.2],'#e0ebe2');
 const pdOut=h.terminal(root,[L.detectorX+15,oy+14,oz+21],m.black);
 const pdIn=h.terminal(root,[L.console[0]+L.consoleSize[0]/2-20,isModule?25:-55,L.top+2],m.black);
 h.cable(root,[pdOut,[L.detectorX+70,oy+5,oz+36],[pdIn[0]+8,pdIn[1]+32,pdIn[2]+18],pdIn],m.rubber,1.9);
 label('PD IN',[31,6],[pdIn[0],pdIn[1]-24,L.top+2.2]);
 if(!isModule){
  const alignOut=h.terminal(root,[442,-90,68],teal);
  box(root,[20,20,4],[rearX+10,oy+23,baseTop+2],m.metal);
  const alignIn=h.terminal(root,[rearX+10,oy+23,baseTop+4],teal);
  h.cable(root,[alignOut,[455,-25,80],[438,62,66],[fx-45,oy+58,baseTop+7],[rearX+10,oy+58,baseTop+14],alignIn],m.rubber,2.4);
 }
 label('x: 0-900 nm  |  encoder 0.5 nm  |  PD 1 mV / 4 ms',[420,10],[isModule?595:573,isModule?62:56,isModule?112.2:1]);
 const beamMat=new THREE.MeshBasicMaterial({color:'#f34c3b',transparent:true,opacity:.22,depthWrite:false});
 function beam(a,b,r=G.pupil.max){
  const o=cylinder(root,1,1,[(a+b)/2,oy,oz],beamMat,'x');o.scale.set(b-a,r,r);o.castShadow=false;o.receiveShadow=false;o.userData.ignoreRay=true;return o;
 }
 const before=beam(laserEnd+1,shutterX-.8),afterShutter=beam(shutterX+.8,irisX-.7);
 const incident=beam(irisX+.7,fx-1),cavityBeam=beam(fx,fx+G.gapMm),transmitted=beam(fx+G.gapMm+2,L.detectorX-28);
 let irisRadius=state.pupil;
 function syncOptics(r){
  carrier.position.set(fx+state.mechanics.gapMm,oy,oz);
  carrier.rotation.set(0,state.mechanics.tiltYRad,-state.mechanics.tiltXRad);
  blade.position.z=oz+(r.shutterOpen?24:0);
  for(const o of [afterShutter,incident,cavityBeam,transmitted])o.visible=r.shutterOpen;
  for(const o of [incident,cavityBeam,transmitted]){o.scale.y=r.pupil;o.scale.z=r.pupil;}
  cavityBeam.position.x=fx+state.mechanics.gapMm/2;cavityBeam.scale.x=state.mechanics.gapMm;
  if(irisRadius!==r.pupil){
   const sh=new THREE.Shape();sh.absarc(0,0,21,0,2*Math.PI,false);
   const hole=new THREE.Path();hole.absarc(0,0,r.pupil,0,2*Math.PI,true);sh.holes.push(hole);
   const g=new THREE.ExtrudeGeometry(sh,{depth:1.2,bevelEnabled:false,curveSegments:64});g.translate(0,0,-.6);g.rotateY(Math.PI/2);
   iris.geometry.dispose();iris.geometry=g;irisRadius=r.pupil;
  }
 }
 syncOptics(read());

 let maxPenetration=0;
 function sync(){
  const r=read();
  for(const [id,k] of Object.entries(knobs)){
   h.spin(k,-2*Math.PI*state.winding[id]+Math.PI/2);
   const bottom=k.position.z-3.5,collarTop=L.controls[id][2]-5;
   maxPenetration=Math.max(maxPenetration,collarTop-bottom,0);
  }
  const key=JSON.stringify(r);
  for(const d of displays)if(d.last!==key){d.draw(d.t.canvas.getContext('2d'),r);d.t.texture.needsUpdate=true;d.last=key;}
  syncOptics(r);
  const rimClearance=state.mechanics.gapMm-1.3-28*(Math.abs(Math.tan(state.mechanics.tiltXRad))+Math.abs(Math.tan(state.mechanics.tiltYRad)));
  maxPenetration=Math.max(maxPenetration,-rimClearance,0);
 }
 const baseRender=stage.render;sync();
 return {...stage,render(view){sync();baseRender(view);},audit(){return {
  max_recorded_penetration:maxPenetration,knob_clearance_mm:1.5,
  reflecting_gap_mm:state.mechanics.gapMm,scan_displacement_mm:state.scanNm*1e-6,
  iris_radius_mm:state.pupil,carrier_scale:carrier.scale.toArray(),
  actuator_tip_scales:carrier.children.filter(o=>o.userData.driveTip).map(o=>o.scale.toArray()),
  scope:'mm: real rotating knob envelopes versus collars, plus conservative mirror-retainer clearance. Bolted joints, glass retainers and sliding tip/barrel contacts are intentional; no global collision claim.'
 };}};
}
