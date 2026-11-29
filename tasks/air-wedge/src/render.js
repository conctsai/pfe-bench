import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,layout} from './geometry.js';
import {gapUm} from './physics.js';

export function makeRenderer(canvas,state,renderSize,read) {
 const stage=createStage(canvas,{renderSize});
 const {root,box,cylinder,ring,panel,texture,materials:m}=stage;
 const h=hardware(stage),L=layout(state),integrated=state.variant==='module';
 const teal=stage.mat('#255a61',.45,.35),cream=stage.mat('#e8e1c9',.1,.62);
 const maroon=stage.mat('#633b40',.48,.36),gold=stage.mat('#c5a463',.75,.28);
 const cyan=stage.mat('#66c8df',.1,.2),amber=stage.mat('#c98c26',.3,.4);
 const glass=stage.mat('#a3d0cb',.12,.12);
 glass.transparent=true;glass.opacity=.32;glass.depthWrite=false;
 const label=(text,size,pos,color='#233a42')=>h.print(root,text,size,pos,color);
 box(root,G.bench.size,G.bench.center,m.bench);
 box(root,[980,12,35],[570,299,-12],m.black);
 function enclosure(spec,color) {
  h.housing(root,spec.size,spec.center,color,7);
  const top=spec.center[2]+spec.size[2]/2;
  box(root,[spec.size[0]-6,spec.size[1]-6,1],[spec.center[0],spec.center[1],top+.5],cream);
  return top;
 }
 const baseTop=enclosure(L.base,integrated?teal:maroon);
 if(L.monitor)enclosure(L.monitor,teal);
 const [px,py,pz]=L.specimen;
 // Native 100 mm travel. Stop faces clear the 20 mm moving bearing blocks.
 for(const yy of [py-38,py+38]) {
  for(const xx of [px-18,px+118])box(root,[10,14,pz-8-baseTop],[xx,yy,(baseTop+pz-8)/2],m.black);
  cylinder(root,3.5,140,[px+50,yy,pz-12],m.steel,'x');
 }
 cylinder(root,2.4,140,[px+50,py-31,pz-13],gold,'x');
 for(let i=0;i<70;i++)ring(root,2.4,2.9,.6,[px-18+i*2,py-31,pz-13],m.metal,'x');
 // The carriage passes BELOW this fixed glass bed, not through it.
 for(const xx of [px-16,px+120])box(root,[9,42,pz-11-baseTop],[xx,py,(baseTop+pz-11)/2],m.black);
 box(root,[146,46,3],[px+52,py,pz-9.5],m.black);
 box(root,[114,42,5],[px+52,py,pz-5.5],m.black);
 box(root,[104,34,3],[px+52,py,pz-1.5],glass);
 const ruler=texture(1400,160,c=>{
  c.fillStyle='#d7ddd8';c.fillRect(0,0,1400,160);
  c.fillStyle='#203239';c.strokeStyle='#203239';c.textAlign='center';c.font='46px sans-serif';
  for(let i=0;i<=100;i++) {
   const x=50+13*i;c.lineWidth=i%10===0?3:1.5;
   c.beginPath();c.moveTo(x,10);c.lineTo(x,i%10===0?75:i%5===0?54:35);c.stroke();
   if(i%10===0)c.fillText(String(i),x,132);
  }
 });
 box(root,[108,13,2],[px+50,py-54,pz-13],m.metal);
 panel(root,[1400/13,160/13],[px+50,py-54,pz-11.9],ruler);
 label('X / mm',[31,6],[px+121,py-54,baseTop+1.2]);
 const contact=state.assembly.contactMm,upperLength=102-contact;
 const upper=new THREE.Mesh(new THREE.BufferGeometry(),glass);root.add(upper);
 let upperShapeKey='';
 const upperGap=x=>state.seated?gapUm(x,contact,state.assembly.supportMm,state.assembly.shimMeshHeight*1000,state.assembly.curvatureUmPerMm2)/1000:0;
 function shapeUpper(){
  const a=state.assembly,key=[state.seated,a.supportMm,a.curvatureUmPerMm2].join(':');
  if(key===upperShapeKey)return;upperShapeKey=key;
  // Include both true support coordinates as vertices; native micrometre gaps.
  const xs=[contact,...Array.from({length:95},(_,i)=>contact+upperLength*(i+1)/96),a.supportMm,102].sort((x,y)=>x-y);
  const vertices=[],indices=[];
  for(const x of xs){const gap=upperGap(x);for(const [y,z] of [[-17,0],[17,0],[-17,3],[17,3]])vertices.push(px+x,py+y,pz+gap+z);}
  const quad=(a,b,c,d)=>indices.push(a,b,c,a,c,d);
  for(let i=0;i<xs.length-1;i++){const k=i*4,n=k+4;quad(k,n,n+1,k+1);quad(k+2,k+3,n+3,n+2);quad(k,k+2,n+2,n);quad(k+1,n+1,n+3,k+3);}
  quad(0,1,3,2);const last=(xs.length-1)*4;quad(last,last+2,last+3,last+1);
  upper.geometry.dispose();upper.geometry=new THREE.BufferGeometry();upper.geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));upper.geometry.setIndex(indices);upper.geometry.computeVertexNormals();
 }
 // Contact edge and foil remain at their native, unexaggerated dimensions.
 box(root,[.3,34,.06],[px+contact,py,pz+.02],m.ink);
 for(const yy of [-21,21]) {
  box(root,[7,8,7],[px+contact-4,py+yy,pz-1],gold);
  stage.bolt(root,[px+contact-4,py+yy,pz+3],2);
 }
 const shim=new THREE.Group();root.add(shim);
 const foil=box(shim,[1.5,38,state.assembly.shimMeshHeight],[.75,-2,state.assembly.shimMeshHeight/2],m.steel);
 box(shim,[11,12,5],[.75,-27,-1],amber);
 const head=new THREE.Group();root.add(head);
 box(head,[20,104,5],[0,py,pz-22],m.black);
 for(const yy of [py-38,py+38])ring(head,3.6,7.5,20,[0,yy,pz-12],m.metal,'x');
 box(head,[18,12,169],[0,py+53,pz+65],teal);
 box(head,[20,72,13],[0,py+24,pz+145],teal);
 const optics=new THREE.Group();head.add(optics);
 cylinder(optics,15,30,[0,py,pz+147],m.black);
 cylinder(optics,11,46,[0,py,pz+111],m.metal);
 ring(optics,7,12,8,[0,py,pz+85],m.black,'z');
 cylinder(optics,6.5,.5,[0,py,pz+81],cyan);
 cylinder(optics,9,20,[0,py+20,pz+118],m.black,'y');
 // 81 mm working distance; internally switched survey / 1x objectives.
 const [lx,ly,lz]=L.lamp;
 cylinder(root,20,45,[lx,ly,lz],gold,'x');
 cylinder(root,16,5,[lx+(integrated?-25:25),ly,lz],m.black,'x');
 box(root,[24,30,10],[lx,ly,lz-26],m.black);
 label('589.3 nm',[50,7],[lx,ly,lz+20.5]);
 const fibrePath=()=>[[lx,ly,lz+18],[lx,ly+38,pz+165],
  [px+state.scanMm,py+78,pz+180],[px+state.scanMm,py+30,pz+118+state.focusMm]];
 const fibre=h.cable(root,fibrePath(),m.rubber,1.8);
 let fibreKey='';
 function routeFibre() {
  const key=state.scanMm+':'+state.focusMm;
  if(key===fibreKey)return;
  fibre.geometry.dispose();
  fibre.geometry=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(fibrePath().map(p=>new THREE.Vector3(...p))),64,1.8,12,false);
  fibreKey=key;
 }

 const faceHeight=id=>!integrated&&['cursorA','cursorB','mode','power'].includes(id)?85.2:baseTop+1.2;
 const knobs={};
 for(const [id,title,pitch] of [['scan','X TRAVEL','2 mm/rev'],['focus','FOCUS','0.25 mm/rev'],
  ['spacer','SHIM X','2 mm/rev'],['cursorA','CURSOR A','0.5 div/rev'],['cursorB','CURSOR B','0.5 div/rev']]) {
  const pos=L.controls[id],r=id.startsWith('cursor')?14:15;
  ring(root,r+1,r+3,2,[pos[0],pos[1],pos[2]-5.5],m.metal,'z');
  const knob=h.dialKnob(root,pos,r);knobs[id]=knob;stage.register(id,knob,['turn']);
 }
 const caps={};
 for(const [id,title,color] of [['power','POWER',teal],['mode','SURVEY / Na',m.black],['seat','INSERT / OUT',amber]]) {
  const p=L.controls[id];
  cylinder(root,10.5,3,[p[0],p[1],p[2]-3.5],m.metal);
  const cap=cylinder(root,8.5,5,p,color);caps[id]=cap;stage.register(id,cap,['press']);
 }
 const [sx,sy,sz]=L.screen,[sw,sh]=L.screenSize;
 box(root,[sw+9,sh+9,3],[sx,sy,sz],m.black);
 box(root,[sw+2,sh+2,.7],[sx,sy,sz+1.6],m.metal);
 const screen=texture(1280,720,()=>{});
 panel(root,[sw,sh],[sx,sy,sz+2.05],screen);
 const lamp=stage.mat('#284634',.1,.4);
 cylinder(root,2.8,1,[L.controls.power[0]+15,L.controls.power[1],L.controls.power[2]-2],lamp);
 if(!integrated) {
  h.cable(root,[[px+60,py+44,pz+48],[630,174,35],[780,166,45],[833,164,55]],m.rubber,2.7);
 }

 function drawScreen(r) {
  if(!screen)return;
  const c=screen.canvas.getContext('2d'),w=1280,wide=r.mode==='survey';
  c.fillStyle=r.power?'#14262b':'#0c181b';c.fillRect(0,0,w,720);
  if(!r.power){screen.texture.needsUpdate=true;return;}
  const text=(s,x,y,size=28,color='#d3e4df',font='sans-serif')=>{
   c.fillStyle=color;c.font=`${size}px ${font}`;c.textAlign='left';c.textBaseline='middle';c.fillText(s,x,y);
  };
  const x0=64,y0=157,iw=1152,ih=248;
  for(let i=0;i<r.image.width;i++) {
   const v=r.image.columns[i];
   c.fillStyle=wide?`rgb(${Math.round(v*.84)},${Math.round(v*.96)},${v})`:
    `rgb(${v},${Math.round(v*.84)},${Math.round(v*.22)})`;
   c.fillRect(x0+i*iw/r.image.width,y0,iw/r.image.width+1,ih);
  }
  c.strokeStyle='#8caba9';c.lineWidth=2;c.strokeRect(x0,y0,iw,ih);
  const origin=r.image.centerMm-r.image.fieldMm/2;
  const xp=x=>x0+(x-origin)/r.image.fieldMm*iw;
  // Calibrated object-space ruler, never a count-to-thickness readout.
  const minor=wide?1:.1,major=wide?10:1;
  c.strokeStyle='#b3cbc5';c.lineWidth=1.6;
  for(let j=Math.ceil(origin/minor);j*minor<=origin+r.image.fieldMm+1e-6;j++) {
   const value=j*minor,x=xp(value),isMajor=Math.abs(value/major-Math.round(value/major))<1e-5;
   c.beginPath();c.moveTo(x,416);c.lineTo(x,isMajor?438:426);c.stroke();
   if(isMajor) {c.fillStyle='#d3e4df';c.font='24px monospace';c.textAlign='center';c.fillText(value.toFixed(0),x,460);}
  }
  text('mm',1227,455,24);
  for(const [id,value,color] of [['A',r.cursorA,'#62e4f4'],['B',r.cursorB,'#ff9bc8']]) {
   const x=x0+(value/12+.5)*iw;
   c.strokeStyle=color;c.lineWidth=3;c.beginPath();c.moveTo(x,y0-10);c.lineTo(x,y0+ih+12);c.stroke();
   c.fillStyle=color;c.beginPath();c.moveTo(x,y0-5);c.lineTo(x-9,y0-20);c.lineTo(x+9,y0-20);c.fill();
   text(id,Math.max(x0,Math.min(x0+iw-24,x-10)),127,30,color);
  }
  c.fillStyle='#213c42';c.fillRect(25,500,1230,80);
  const digits=wide?1:2;
  text(`A ${r.aMm.toFixed(digits)} mm`,42,541,42,'#62e4f4','monospace');
  text(`B ${r.bMm.toFixed(digits)} mm`,442,541,42,'#ff9bc8','monospace');
  screen.texture.needsUpdate=true;
 }
 let last='',maxPenetration=0;
 function sync() {
  for(const [id,knob] of Object.entries(knobs)) {
   h.spin(knob,-2*Math.PI*state.winding[id]+Math.PI/2);
   const rotatingBottom=knob.position.z-3.5,stationaryTop=L.controls[id][2]-4.5;
   maxPenetration=Math.max(maxPenetration,stationaryTop-rotatingBottom);
  }
  const a=state.assembly.upperAngle;
  shapeUpper();
  shim.position.set(px+state.spacerMm,py+(state.seated?0:-44),pz);
  head.position.x=px+state.scanMm;
  optics.position.z=state.focusMm;
  routeFibre();
  // Signed clearances from the constructed stop faces and objective window.
  const leftGap=(head.position.x-10)-(px-13);
  const rightGap=(px+113)-(head.position.x+10);
  const glassAtHead=pz+3+upperGap(state.scanMm);
  const opticalGap=pz+80.75+state.focusMm-glassAtHead;
  maxPenetration=Math.max(maxPenetration,-leftGap,-rightGap,-opticalGap);
  lamp.color.set(state.power?'#60c682':'#284634');
  lamp.emissive.set(state.power?'#175830':'#000000');
  caps.seat.position.z=L.controls.seat[2]-(state.seated?1:0);
  const key=JSON.stringify([state.power,state.lampLevel,state.mode,state.scanMm,state.focusMm,
   state.spacerMm,state.seated,state.cursorA,state.cursorB]);
  if(last!==key){drawScreen(read());last=key;}
 }
 const baseRender=stage.render;
 sync();
 return {...stage,render(view){sync();baseRender(view);},audit(){
  const gapError=Math.abs(upperGap(state.spacerMm)
   -(state.seated?foil.geometry.parameters.depth:0));
  return {
   max_recorded_penetration:Math.max(0,maxPenetration),
   scope:'mm; rotating knobs versus mounting rings, X bearing envelopes versus stop faces, and objective window versus upper glass. Fixed joints, thread/bearing interfaces and intentional optical/foil contacts excluded.',
   rail_position_mm:state.scanMm,rail_limits_mm:[0,100],
   native_gap:gapError<1e-8,native_gap_error_mm:gapError
  };
 }};
}
