import {THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {EC_METROLOGY as EM,hIndication} from './elastic-metrology.js';

// Engraved cylindrical surfaces; axial UV is world z, not a numerical overlay.
function tube(z0,z1,r0,r1) {
 const p=[],uv=[],idx=[],n=256;
 for(let i=0;i<=n;i++) {
  const phi=-Math.PI+2*Math.PI*i/n;
  for(let j=0;j<2;j++) {const r=j?r1:r0;p.push(-r*Math.sin(phi),-r*Math.cos(phi),j?z1:z0);uv.push(j,i/n);}
 }
 for(let i=0;i<n;i++) {const a=2*i;idx.push(a,a+1,a+2,a+2,a+1,a+3);}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
 g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;
}
function knifeGeometry(length,upper) {
 // Line anvils at x=0 avoid broad horizontal pads cutting a gravity-sagged strip.
 const shape=new THREE.Shape();shape.moveTo(0,0);shape.lineTo(4.5,upper?2:-2);
 shape.lineTo(-4.5,upper?2:-2);shape.closePath();
 const g=new THREE.ExtrudeGeometry(shape,{depth:length,bevelEnabled:false,curveSegments:1});
 g.rotateX(Math.PI/2);g.translate(0,length/2,0);return g;
}
export function addElasticMicrometer(stage,{tx,sy,datumZ,b,frameMaterial}) {
 const {root:scene,box,cylinder,ring,mesh,texture,materials:m}=stage,h=hardware(stage);
 const axisY=sy-b/2-15,root=new THREE.Group();scene.add(root);root.name='ecMicrometer';
 root.position.set(tx,axisY,datumZ);
 const name=(o,s)=>{o.name='ecH'+s;return o;};
 const fixed=(s,size,pos,mat=frameMaterial)=>name(box(root,size,pos,mat),s);
 // A short cantilever way clears the analyser case below it; its rear post is
 // on the original specimen deck, outside the strip. No support through a case.
 const way=name(box(scene,[12,58,6],[tx,axisY-21,101],m.steel),'TraverseWay');
 const pillar=name(box(scene,[12,10,86],[tx,axisY+4,55],frameMaterial),'TraversePillar');
 const screw=name(cylinder(scene,1.8,59,[tx,axisY-22,109],m.steel,'y'),'TraverseScrew');
 for(const y of [axisY-51,axisY+7]) box(scene,[9,3,11],[tx,y,106.5],frameMaterial);
 const wheel=stage.knob(scene,[tx,axisY-57,109],6,'y');wheel.name='ecHTraverseWheel';
 stage.register('hTraverse',wheel,['turn']);
 // Engraving on a plate seated on the analyser's rear cover, not floating text.
 box(scene,[72,18,1],[tx+46,axisY-43,98.5],m.metal);
 h.print(scene,'h CROSS FEED',[66,6],[tx+46,axisY-39.5,99.06]);
 h.print(scene,'5 mm/rev  |  40 mm',[66,5],[tx+46,axisY-47,99.06]);
 // Captured sliding shoe and hollow guide for the spring-return lower anvil.
 const base=104-datumZ;
 for(const x of [-5,5]) fixed('Foot'+x,[4,14,3],[x,-4,base+1.5]);
 fixed('FootBack',[6,4,3],[0,-9,base+1.5]);
 for(const x of [-4.5,4.5]) fixed('Guide'+x,[3,8,20-base-3],[x,-10,(20+base+3)/2]);
 fixed('GuideBack',[6,2,20-base-3],[0,-13,(20+base+3)/2]);
 fixed('HeadArm',[12,10,6],[0,-9,23]);
 const nut=name(ring(root,2.4,6,6,[0,0,23],frameMaterial,'z'),'Nut');
 const anvil=new THREE.Group();root.add(anvil);anvil.name='ecHAnvilSlide';
 const plunger=name(box(anvil,[6,4,12],[0,-10,-8],m.steel),'AnvilPlunger');
 const arm=name(box(anvil,[4,12,3],[0,-6,-3.5],m.metal),'AnvilArm');
 const padLength=b/2+21,padY=b/4+7;
 const bottom=name(mesh(anvil,knifeGeometry(padLength,false),m.metal,[0,padY,0]),'LowerKnife');
 const top=name(mesh(root,knifeGeometry(padLength,true),m.metal,[0,padY,6]),'UpperKnife');
 fixed('Nameplate',[14,.8,13],[0,-14.4,10],m.metal);
 for(const [s,z] of [['h / 0-6 mm',14.5],['0.5 mm/rev',11.3],['0.01 mm/div',8.1],['KNIFE ANVILS',4.9]])
  h.print(root,s,[13,2.8],[0,-14.81,z],'#172b33','y');
 const ink='#14242b';
 const sleeveTex=texture(2048,2048,c=>{
  c.fillStyle='#e1e5df';c.fillRect(0,0,2048,2048);c.fillStyle=c.strokeStyle=ink;
  const x=mm=>(40+mm-EM.hIndexMM-26)/26*2048,y=phi=>1024-phi/(2*Math.PI)*2048;
  c.lineWidth=4;c.beginPath();c.moveTo(x(-1.2),1024);c.lineTo(x(6.5),1024);c.stroke();
  for(let i=0;i<=13;i++) {
   c.beginPath();c.moveTo(x(i/2),1024);c.lineTo(x(i/2),y(i%2?-.33:.36));c.stroke();
   if(i>=0&&i%2===0) {
    c.save();c.translate(x(i===0?-.35:i/2),y(.64));c.rotate(Math.PI/2);c.scale(1,1.6);
    c.font='bold 48px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(String(i/2),0,0);c.restore();
   }
  }
 });
 const marked=t=>t?new THREE.MeshStandardMaterial({map:t.texture,metalness:.08,roughness:.8}):m.steel;
 const inner=m.steel.clone();inner.side=THREE.BackSide;
 const sleeve=name(mesh(root,tube(26,52,6,6),marked(sleeveTex)),'Sleeve');
 mesh(root,tube(26,52,2.4,2.4),inner);ring(root,2.4,6,.2,[0,0,25.9],m.metal,'z');
 const thimble=new THREE.Group();root.add(thimble);thimble.name='ecHThimble';
 const drumTex=texture(1024,2048,c=>{
  c.fillStyle='#e1e5df';c.fillRect(0,0,1024,2048);c.fillStyle=c.strokeStyle=ink;c.lineWidth=3;
  for(let n=0;n<50;n++) {
   const yy=((.5+n/50)%1)*2048;
   c.beginPath();c.moveTo(0,yy);c.lineTo((n%5?3:4.8)/8*1024,yy);c.stroke();
   if(n%5===0) {
    c.save();c.translate(6.3/8*1024,yy);c.rotate(Math.PI/2);c.scale(1,3.2);
    c.font='bold 42px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(String(n),0,0);c.restore();
   }
  }
 });
 const bevel=name(mesh(thimble,tube(0,8,6.6,8.5),marked(drumTex)),'Bevel');
 const shell=name(mesh(thimble,tube(8,26,8.5,8.5),m.metal),'Shell');
 mesh(thimble,tube(0,26,6.4,6.4),inner);mesh(thimble,tube(0,.05,6.6,6.611875),m.black);
 ring(thimble,6.4,6.6,.1,[0,0,-.05],m.metal,'z');cylinder(thimble,8.5,2,[0,0,27],m.metal);
 cylinder(thimble,2.8,3,[0,0,29.5],m.steel);cylinder(thimble,5.5,8,[0,0,35],m.black);
 for(let i=0;i<32;i++) {const a=i*2*Math.PI/32;
  const rib=box(thimble,[.3,.3,7],[5.5*Math.cos(a),5.5*Math.sin(a),35],m.metal);rib.rotation.z=a;}
 const spindle=name(cylinder(root,2.4,64,[0,0,34],m.steel),'Spindle');
 stage.register('thickness',thimble,['turn']);
 function update(opening,measuring,traverse) {
  root.position.y=axisY-traverse;
  thimble.position.z=40+opening;thimble.rotation.z=-2*Math.PI*hIndication(opening)/EM.hPitchMM;
  spindle.position.z=34+opening;spindle.rotation.z=thimble.rotation.z;
  top.position.z=opening;anvil.position.z=measuring?0:-7;
  h.spin(wheel,-2*Math.PI*traverse/EM.traversePitchMM);
 }
 const bounds=o=>new THREE.Box3().setFromObject(o);
 function clearances() {
  scene.updateWorldMatrix(true,true);
  const lo=bounds(bottom),up=bounds(top),sp=bounds(spindle),pl=bounds(plunger),a=bounds(arm),sl=bounds(sleeve),sh=bounds(shell);
  return {ecHSpindleSeatGap:Math.abs(sp.min.z-up.max.z),ecHAnvilSeatGap:Math.abs(a.max.z-lo.min.z),
   ecHPlungerDeckGap:pl.min.z-104,ecHUpperArmGap:datumZ+20-up.max.z,
   ecHSleeveEngagement:Math.min(sl.max.z,sh.max.z)-(datumZ+thimble.position.z),
   ecHThreadEngagement:Math.min(sl.max.z,sp.max.z)-Math.max(sl.min.z,sp.min.z),
   ecHWayCaseGap:98-96,ecHFrameSideGap:(sy-b/2)-(root.position.y+6),
   ecHEmptyTravel:root.position.y-(axisY-EM.traverseMaxMM)};
 }
 return {root,bottom,top,update,clearances,axisY,datumZ,way,pillar,screw,nut,bevel};
}

export function addLengthVernier(stage,{sx,sy,b,end,getOpening,frameMaterial}) {
 const {root,box,panel,texture,materials:m}=stage,h=hardware(stage),y=sy+b/2+79;
 // Main rule and moving vernier share a measuring plane; 10 divisions span 9 mm.
 box(root,[504,12,2],[sx+248,y,43],m.metal);
 for(const x of [sx-3,sx+495]) box(root,[8,8,42],[x,y,21],frameMaterial);
 const tex=texture(8064,240,c=>{
  c.fillStyle='#e2e5df';c.fillRect(0,0,8064,240);c.fillStyle=c.strokeStyle='#1b3037';c.lineWidth=1.8;
  for(let mm=0;mm<=500;mm++) {
   const x=(mm+4)*16;c.beginPath();c.moveTo(x,240);c.lineTo(x,mm%10===0?120:mm%5===0?160:192);c.stroke();
   if(mm%10===0) {c.font='30px sans-serif';c.textAlign='center';c.fillText(String(mm),x,78);}
  }
 });
 panel(root,[504,12],[sx+248,y,44.03],tex);
 const slide=new THREE.Group();root.add(slide);slide.name='ecLengthVernier';
 box(slide,[14,9,1],[4.5,y-10.5,44],m.metal);
 // Native bracket to the existing root-referenced end-stop carriage.
 box(slide,[10,44,3],[0,y-34,41.5],frameMaterial);
 const vernier=texture(1400,900,c=>{
  c.fillStyle='#e2e5df';c.fillRect(0,0,1400,900);c.fillStyle=c.strokeStyle='#1b3037';c.lineWidth=8;
  for(let i=0;i<=10;i++) {
   const x=(2.5+i*.9)*100;c.beginPath();c.moveTo(x,0);c.lineTo(x,i%5?230:350);c.stroke();
   if(i%5===0) {c.font='135px sans-serif';c.textAlign='center';c.fillText(String(i),x,580);}
  }
 });
 panel(slide,[14,9],[4.5,y-10.5,44.53],vernier);
 box(root,[120,20,2],[sx+85,y+13,43],m.metal);
 h.print(root,'L / mm   10 DIV = 9 mm',[112,7],[sx+85,y+14,44.06]);
 box(root,[74,10,1],[sx+29,sy-47,12.5],m.metal);
 h.print(root,'ROOT FACE / 0',[68,7],[sx+29,sy-47,13.06]);
 return {slide,update(){slide.position.x=sx+getOpening();},y};
}
