import {THREE} from '../shared/stage.js';
import {G,gaugeSeat,form} from './geometry.js';
import {forkSolids,forkGuideVertices,drawOpticalField} from './metrology.js';

export function makeFork(stage,parent,p,top,metal) {
 const group=new THREE.Group();parent.add(group);
 for(const b of forkSolids(p,top))stage.box(group,b.size,b.pos,metal);
 // A slotted, chamfered kinematic insert. The front opening is a real gap.
 for(const sign of [-1,1]) {
  const guide=new THREE.Shape();forkGuideVertices.forEach(([x,y],i)=>i?guide.lineTo(sign*x,y):guide.moveTo(sign*x,y));guide.closePath();
  const geo=new THREE.ExtrudeGeometry(guide,{depth:.35,bevelEnabled:false});
  geo.translate(p[0],p[1],top-.35);stage.mesh(group,geo,metal);
 }
 return group;
}

export function makeGauge(stage,h,state,read) {
 const g=G.gauge,p=gaugeSeat(state),f=form(state),[gx,gy,gz]=p;
 const {root,box,cylinder,texture,panel,materials:m}=stage;
 const body=stage.mat('#465e61',.4,.34),cream=stage.mat('#eee8d7',.08,.65),blue=stage.mat('#356f89',.4,.3);
 const print=(text,size,pos,color='#283f47')=>h.print(root,text,size,pos,color);
 h.housing(root,g.body,[gx,g.bodyY,g.bodyZ],body,5);
 box(root,[160,138,1],[gx,g.bodyY,68.5],cream);
 print('TRAVELLING OPTICAL GAUGE',[153,7],[gx,-58,69.1]);
 box(root,[162,116,12],[gx,gy+5,8],body);
 for(const dx of [-65,65])for(const dy of [-40,50])cylinder(root,5,2,[gx+dx,gy+dy,1],m.rubber);
 box(root,[16,22,gz+53],[gx,gy+68,(gz+53)/2+14],body);
 box(root,[18,53,8],[gx,gy+41,gz+58],body);
 box(root,[18,8,8],[gx,gy+13,gz+53.5],m.steel);
 makeFork(stage,root,p,gz+g.seatHeight,m.steel);
 print('DRY SEAT',[17,4],[gx,gy+44,gz+62.1],'#e9eee5');
 for(const dx of [-49,49])cylinder(root,4,gz-47,[gx+dx,gy+10,(gz-47)/2+14],m.steel);
 box(root,[112,32,12],[gx,gy,gz-33],body);
 box(root,[92,9,.4],[gx,gy-11,gz-26.8],cream);
 for(let x=0;x<=80;x++) {
  box(root,[.08,x%10===0?4:2,.08],[gx-40+x,gy-10,gz-26.5],m.ink);
  if(x%10===0)print(String(x),[5,2.4],[gx-40+x,gy-14,gz-26.5]);
 }
 const objective=new THREE.Group();objective.name='gauge-objective';root.add(objective);
 box(objective,[18,20,6],[0,0,gz-24],m.metal);
 cylinder(objective,7.5,16,[0,0,gz-15],m.black);
 const frontLens=cylinder(objective,6.5,.25,[0,0,gz-6.9],blue);frontLens.name='gauge-front-lens';
 box(objective,[.2,5,.2],[0,-10,gz-26.3],m.ink);
 // A visible cable and the fixed-focus inverted objective, clear of the delicate wire.
 h.cable(root,[[gx-54,gy+11,gz-33],[gx-65,gy-25,80],[gx-45,-51,55]],m.rubber,1);
 const certificate=texture(1500,220,c=>{
  c.fillStyle='#d2d9ce';c.fillRect(0,0,1500,220);c.fillStyle='#263c42';c.textAlign='center';c.textBaseline='middle';
  c.font='37px sans-serif';c.fillText('X: 0–80 mm   •   RES 0.001 mm   •   CAL ±0.003 mm',750,38);
  c.fillText('TELECENTRIC FIELDS: 8.000 / 1.200 mm',750,92);
  c.font='33px sans-serif';c.fillText(`CARRIER SEAT SPACING: ${(f.ring[0]-gx).toFixed(0)} mm`,750,145);
 });
 panel(root,[145,23],[gx,gy-38,14.1],certificate);
 const field=texture(g.pixels,g.pixels,()=>{});
 box(root,[78,78,2],[gx+g.scopeX,g.scopeY,69.3],m.black);
 const fp=panel(root,[74,74],[gx+g.scopeX,g.scopeY,g.screenZ],field);if(fp)fp.castShadow=false;
 const encoder=texture(700,480,()=>{});
 box(root,[68,50,2],[gx+g.encoderX,g.encoderY,69.3],m.black);
 const ep=panel(root,[64,46],[gx+g.encoderX,g.encoderY,g.screenZ],encoder);if(ep)ep.castShadow=false;
 print('SPLIT RETICLE',[72,4.5],[gx+g.scopeX,-145,69.1]);
 const knobs={},mounts={};
 for(const [id,offset,pitch] of [['gaugeCoarse',g.coarse,g.coarsePitch],['gaugeFine',g.fine,g.finePitch]]) {
  const q=[gx+offset[0],offset[1],offset[2]];
  mounts[id]=cylinder(root,15,1,[q[0],q[1],70.8],m.metal);
  const knob=h.dialKnob(root,q,12);stage.register(id,knob,['turn']);knobs[id]=knob;
  print(id==='gaugeCoarse'?'COARSE  +X':'FINE  +X',[67,5],[q[0],-155,69.1]);
  print(`${pitch.toFixed(id==='gaugeCoarse'?0:2)} mm / rev`,[66,5],[q[0],-191,69.1]);
 }
 const b=g.objective;
 cylinder(root,10,1,[gx+b[0],b[1],70.5],m.metal);
 const button=cylinder(root,8,3,[gx+b[0],b[1],b[2]],blue);stage.register('objective',button,['press']);
 print('I / II',[11,4],[gx+b[0],b[1],b[2]+1.6],'#f6f8ed');
 print('OBJECTIVE',[66,4.5],[gx+b[0],-146,69.1]);
 let key='';
 function sync() {
  objective.position.set(gx-40+state.gauge.travelMm,gy,0);
  for(const id of Object.keys(knobs))h.spin(knobs[id],-2*Math.PI*state.winding[id]);
  const r=read(),newKey=JSON.stringify([state.gauge,state.carrier]);
  if(!field||!encoder)return;
  if(newKey!==key) {
   key=newKey;const c=field.canvas.getContext('2d');drawOpticalField(c,state);
   const N=g.pixels,mid=N/2,fieldMm=state.gauge.high?g.highField:g.lowField;
   c.strokeStyle='#a65838';c.lineWidth=1.2;c.beginPath();
   // Split crosshair leaves an unobscured central measurement band.
   c.moveTo(mid,0);c.lineTo(mid,mid-42);c.moveTo(mid,mid+42);c.lineTo(mid,N);
   c.moveTo(0,mid);c.lineTo(mid-42,mid);c.moveTo(mid+42,mid);c.lineTo(N,mid);c.stroke();
   const tick=state.gauge.high?.1:1;
   for(let d=-fieldMm/2;d<=fieldMm/2+.0001;d+=tick) {
    const x=mid+d*N/fieldMm;c.beginPath();c.moveTo(x,3);c.lineTo(x,18);c.moveTo(x,N-18);c.lineTo(x,N-3);c.stroke();
   }
   field.texture.needsUpdate=true;
  }
  const c=encoder.canvas.getContext('2d');c.fillStyle='#153540';c.fillRect(0,0,700,480);
  c.fillStyle='#c1ddd9';c.textAlign='left';c.textBaseline='middle';c.font='40px sans-serif';c.fillText('X   /   mm',27,42);
  c.fillStyle='#f3f3df';c.font='bold 100px monospace';c.fillText(r.gaugeMm.toFixed(3),23,149);
  c.fillStyle='#d2cf90';c.font='37px sans-serif';c.fillText(`FIELD  ${r.gaugeHigh?'1.200':'8.000'} mm`,27,259);
  c.font='31px sans-serif';c.fillText(r.gaugeHigh?'II   •   0.10 mm / div':'I   •   1.00 mm / div',27,318);
  c.fillStyle='#a8d4c3';c.font='30px sans-serif';c.fillText(r.carrierState,27,394);
  c.fillStyle='#adc2bf';c.font='25px sans-serif';c.fillText(state.carrier.seat==='gauge'?'OPTICAL PATH OPEN':'SHUTTER CLOSED',27,447);
  encoder.texture.needsUpdate=true;
 }
 // Reference-only access to the SAME rendered native optical pixels, including the reticle.
 // It exposes no edge coordinates, inferred dimensions, target, or continuous encoder value.
 function nativePixels() {
  if(!field)throw Error('Optical field is unavailable');
  return {width:g.pixels,height:g.pixels,data:field.canvas.getContext('2d').getImageData(0,0,g.pixels,g.pixels).data};
 }
 function wheelClearance() {
  return Math.min(...Object.keys(knobs).map(id=>new THREE.Box3().setFromObject(knobs[id]).min.z-new THREE.Box3().setFromObject(mounts[id]).max.z));
 }
 return {sync,nativePixels,objective,wheelClearance};
}
