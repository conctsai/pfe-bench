import {THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,slotBalance} from './geometry.js';
import {V,cameraPosition} from './video-geometry.js';

export function buildVideoApparatus(stage,state){
 const {root,box,cylinder,panel,texture,materials:m}=stage,h=hardware(stage);
 const navy=stage.mat('#264d60',.35,.4),cream=stage.mat('#ede7d3',.02,.72);
 const aluminum=stage.mat('#d7dfe1',.42,.4),ceramic=stage.mat('#f2e5bf',.02,.7);
 const copper=stage.mat('#ad5e36',.65,.4),amber=stage.mat('#c9974d',.25,.4),red=stage.mat('#b1352f',.2,.5);
 const obstacles=[];
 const fixed=(o,kind)=>{o.userData.clearanceObstacle=kind;obstacles.push({mesh:o,kind});return o;};
 const named=(o,n)=>{o.name=n;return o;};
 fixed(box(root,[1290,1360,28],[585,-240,-20],m.bench),'table');
 fixed(h.housing(root,V.baseSize,V.baseCenter,navy,10),'base');
 const [px,py,pz]=V.pivot;
 fixed(box(root,[28,34,pz-24],[px,py+62,(pz+24)/2],m.metal),'frame');
 fixed(box(root,[152,70,12],[px,py+55,30],m.black),'frame');
 for(const dx of [-61,61]) stage.bolt(root,[px+dx,py+55,37],4);
 fixed(box(root,[142,28,20],[px-1,py+54,pz],navy),'frame');
 cylinder(root,8,72,[px,py+32,pz],m.steel,'y');
 cylinder(root,20,26,[px,py+53,pz],m.black,'y');
 cylinder(root,11,.7,[px,py-4.15,pz],cream,'y');
 const moving=named(new THREE.Group(),'video-rotor');root.add(moving);moving.position.set(px,py,pz);
 named(box(moving,[9,5,280],[0,0,-142],aluminum),'pendulum-rod');
 function cassette(parent,center,name){
  const g=named(new THREE.Group(),name);parent.add(g);g.position.set(...center);
  const p=G.plate,trim=slotBalance();
  const solid=named(box(g,[p.width,p.thickness,p.height],[0,0,0],aluminum),'solid-sheet');
  const slotted=named(new THREE.Group(),'slotted-sheet');g.add(slotted);
  const web=p.height-p.slotDepth,tooth=(p.width-p.slotCount*p.slotWidth)/(p.slotCount+1);
  named(box(slotted,[p.width,p.thickness,web],[0,0,p.height/2-web/2],aluminum),'slot-web');
  for(let i=0;i<=p.slotCount;i++) named(box(slotted,[tooth,p.thickness,p.slotDepth],
   [-p.width/2+tooth/2+i*(tooth+p.slotWidth),0,-p.height/2+p.slotDepth/2],aluminum),'finger-'+i);
  trim.centers.forEach((v,i)=>named(cylinder(slotted,G.ballast.radiusMm,trim.thicknessMm,v,ceramic,'y'),'trim-'+i));
  for(const x of [-35,35]){
   named(cylinder(g,5,3,[x,-2.5,32],cream,'y'),'clamp-washer');
   named(cylinder(g,3,2,[x,-5,32],m.steel,'y'),'clamp-screw');
  }
  named(cylinder(g,7,8,[0,-4,38],m.steel,'y'),'cassette-hub');
  return {g,solid,slotted};
 }
 const activePlate=cassette(moving,[0,0,-320],'moving-cassette');
 const spare=cassette(root,V.spare,'parked-cassette');
 spare.g.traverse(o=>{if(o.isMesh) fixed(o,'parked_cassette');});
 const [spx,spy,spz]=V.spare;
 fixed(box(root,[12,14,456],[spx,spy+18,252],navy),'rack');
 fixed(box(root,[120,14,9],[spx,spy+6,spz+44],m.black),'rack');
 // The adhesive optical dot is on the rod, outside the opaque pole shoes.
 const dot=named(cylinder(moving,6.5,.3,[0,-4.35,-250],cream,'y'),'tracking-dot');
 const tag=texture(256,256,c=>{
  c.fillStyle='#fff7dd';c.fillRect(0,0,256,256);c.strokeStyle='#1b1b1b';c.lineWidth=14;
  c.beginPath();c.arc(128,128,101,0,Math.PI*2);c.stroke();
  c.fillStyle='#b52429';c.beginPath();c.arc(128,128,54,0,Math.PI*2);c.fill();
  c.fillStyle='#fff7dd';c.fillRect(123,80,10,96);c.fillRect(80,123,96,10);
 });
 const tagFace=panel(moving,[11,11],[0,-4.501,-250],tag,'y');if(tagFace){tagFace.castShadow=false;tagFace.userData.ignoreRay=true;}

 const poleZ=V.plateCenter[2]-14,M=V.magnet,offset=M.coilOffsetMm;
 const shoeY=G.gapMm/2+G.poleDepthMm/2,barY=G.gapMm/2+G.poleDepthMm+M.returnDepthMm/2;
 for(const side of [-1,1]){
  fixed(named(box(root,[G.poleWidthMm,G.poleDepthMm,G.poleHeightMm],
   [px,py+side*shoeY,poleZ],m.metal),side<0?'pole-N':'pole-S'),'pole_faces');
  fixed(named(box(root,[M.returnWidthMm,M.returnDepthMm,M.returnHeightMm],
   [px,py+side*barY,poleZ],m.black),side<0?'yoke-front':'yoke-rear'),'yoke');
  fixed(box(root,[28,30,poleZ-24],[px+side*offset,py+barY,(poleZ+24)/2],m.black),'yoke');
  fixed(named(cylinder(root,M.coreRadiusMm,2*barY,[px+side*offset,py,poleZ],m.black,'y'),'core-'+side),'coils');
  fixed(named(cylinder(root,M.coilRadiusMm,56,[px+side*offset,py,poleZ],copper,'y'),'field-coil-'+side),'coils');
  for(let i=0;i<28;i++) fixed(cylinder(root,M.coilRadiusMm+.4,.7,[px+side*offset,py-27+i*2,poleZ],amber,'y'),'coils');
  for(const s of [-1,1]) fixed(cylinder(root,M.flangeRadiusMm,4,[px+side*offset,py+s*30,poleZ],m.black,'y'),'coils');
  box(root,[28,15,.35],[px-60,py+side*shoeY,poleZ+11.2],side<0?red:navy);
  h.print(root,side<0?'N':'S',[20,12],[px-60,py+side*shoeY,poleZ+11.4],'#fff6df');
 }
 for(const side of [-1,1]){
  fixed(cylinder(root,2,7,[px+side*(offset+33),py,poleZ+4],amber,'x'),'terminals');
  fixed(cylinder(root,2,6,[px+side*offset,py+28,poleZ+34],amber),'terminals');
  fixed(h.cable(root,[[px+side*(offset+34),py,poleZ+4],[px+side*(offset+67),py+160,87],
   [760+4*side,210,45],[808+4*side,14,76]],side<0?m.rubber:red,1.6),'cables');
 }
 fixed(h.cable(root,[[px-offset,py+28,poleZ+36],[px-offset,py+120,poleZ+45],
  [px+offset,py+120,poleZ+45],[px+offset,py+28,poleZ+36]],m.rubber,1.6),'cables');
 // Water-cooled winding packs; supply/return hoses go to the rear manifold.
 const blue=stage.mat('#347f96',.1,.6);
 fixed(box(root,[120,26,30],[118,185,43],navy),'cooling');
 for(const side of [-1,1]) for(const d of [-3,3]){
  fixed(h.cable(root,[[px+side*offset+d,py-10,poleZ+33],[px+side*offset+d,py+110,195+d],
   [105+8*side+d,185,62]],blue,1.4),'cooling');
 }

 // Coplanar 100 mm ruler: it calibrates the same pinhole projection as the dot.
 const rx=px-144,ry=py+V.camera.markerY;
 fixed(box(root,[15,3,116],[rx,ry+1.5,350],cream),'image_ruler');
 const ruler=texture(192,1480,c=>{
  c.fillStyle='#efe8d2';c.fillRect(0,0,192,1480);c.strokeStyle='#172d39';c.fillStyle='#172d39';
  const at=z=>(408-z)/116*1480;
  for(let mm=0;mm<=100;mm++){
   const y=at(300+mm),major=mm%10===0;c.lineWidth=major?3:1;c.beginPath();
   c.moveTo(192,y);c.lineTo(major?94:145,y);c.stroke();
   if(major){c.font='45px monospace';c.textAlign='right';c.fillText(String(mm),87,y+15);}
  }
 });
 panel(root,[15,116],[rx,ry-.01,350],ruler,'y');
 fixed(box(root,[18,68,7],[rx,py+34,413],navy),'image_ruler');
 h.print(root,'mm',[14,9],[rx,ry-.05,401],'#243b46','y');

 // A motorized micrometer moves a real Hall blade into/out of the swing envelope.
 const hx=px+V.hall.xOffsetMm;
 fixed(box(root,[22,17,190],[hx,py+32,387],navy),'probe_guide');
 fixed(box(root,[104,20,10],[px-60,py+45,479],navy),'probe_guide');
 cylinder(root,3,184,[hx,py+21,387],m.steel);
 const probe=named(new THREE.Group(),'hall-slide');root.add(probe);probe.position.set(hx,py,V.hall.parkZ);
 named(box(probe,[3,1,148],[0,0,78],cream),'hall-blade');
 named(box(probe,[3.5,1.2,7],[0,0,0],m.black),'hall-active-area');
 named(box(probe,[22,31,9],[0,15.5,156],amber),'hall-carriage');
 // Leads are fixed above the blade's full travel; slide/carriage/guide contact is intentional.
 fixed(h.cable(root,[[hx,py+33,484],[hx-38,py+90,451],[hx-32,py+116,55],
  [1052,130,48],[1052,14,80]],m.rubber,1.4),'cables');

 const [plx,ply,plz]=V.plaque;
 fixed(box(root,[174,4,130],[plx,ply,plz],m.black),'nameplate');
 const plaque=texture(1280,956,c=>{
  c.fillStyle='#e4ddc6';c.fillRect(0,0,1280,956);c.fillStyle='#243944';c.textAlign='center';c.textBaseline='middle';
  const rows=['CAMERA / HALL',`B* = ${state.prescribedFieldMT.toFixed(1)} mT`,
   '1280 x 960 / 120.000 frame/s','SHUTTER 0.25 ms / DOT r 250.00 mm',
   'AXIS (640.0, 30.0) px / 2.500 px/mm','HALL ZERO 2.5000 V / 5.000 mV/mT',
   'Al + TRIM 43.20 g / I 0.01280 kg m²',''];
  rows.forEach((s,i)=>{c.font=(i===1?'bold 81':'52')+'px sans-serif';c.fillText(s,640,60+i*116,1230);});
 });
 panel(root,[170,126],[plx,ply-2.2,plz],plaque,'y');

 // Locked optical bench camera. The rendered lens and the image camera share an axis.
 const cp=cameraPosition(),camera=named(new THREE.Group(),'frame-camera');root.add(camera);
 fixed(box(camera,[80,94,57],[cp[0],cp[1]-70,cp[2]],navy),'camera');
 fixed(cylinder(camera,23,42,[cp[0],cp[1]-11,cp[2]],m.black,'y'),'camera');
 fixed(cylinder(camera,19,1,[cp[0],cp[1]+10.6,cp[2]],stage.mat('#426e81',.65,.16),'y'),'camera');
 fixed(box(camera,[20,28,260],[cp[0],cp[1]-70,142],m.metal),'camera_support');
 fixed(box(camera,[142,170,14],[cp[0],cp[1]-70,5],m.black),'camera_support');
 for(const x of [-54,54]) for(const y of [-69,69]) stage.bolt(camera,[cp[0]+x,cp[1]-70+y,13],4);
 h.print(camera,'GLOBAL SHUTTER / 120 fps',[73,34],[cp[0],cp[1]-70,cp[2]+28.6],'#f1efdc');
 fixed(h.cable(root,[[cp[0]+40,cp[1]-80,cp[2]],[cp[0]+86,cp[1]-42,70],
  [600,-530,15],[868,-244,35],[868,14,87]],m.rubber,2),'cables');
 return {moving,activePlate,spare,probe,dot,obstacles,fixed,h,navy,cream};
}
