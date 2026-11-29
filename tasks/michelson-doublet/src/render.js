import {createStage,THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {DOUBLET_CENTER_NM,screenImage,positionWindow,powerReading} from './physics.js';
import {makeLineSource} from '../michelson-linewidth/source.js';
export const FRONT={horizontal:22,vertical:30,zoom:1.3,target:[625,-65,95]};
export function makeMichelsonRenderer(canvas,s,renderSize){
 const stage=createStage(canvas,{renderSize}),{root,materials:m,box,cylinder,ring,bolt,knob,texture,panel,register,mesh}=stage,h=hardware(stage),controls={},objects={};
 const doublet=s.separationNm!==undefined,linewidth=s.linewidthNm!==undefined,screenResolution=doublet||linewidth?1024:600;
 function control(id,parent,pos,r=8,axis='y'){const k=knob(parent,pos,r,axis);register(id,k,['turn']);controls[id]=k;return k;}
 function boredBlock(parent,length,width,height,pos,holes,axis='x'){
  const shape=new THREE.Shape();shape.moveTo(-height/2,-width/2);shape.lineTo(height/2,-width/2);shape.lineTo(height/2,width/2);shape.lineTo(-height/2,width/2);shape.closePath();for(const [y,z,r]of holes){const hole=new THREE.Path();hole.absarc(-z,y,r,0,Math.PI*2,true);shape.holes.push(hole);}const g=new THREE.ExtrudeGeometry(shape,{depth:length,bevelEnabled:false,curveSegments:32});g.translate(0,0,-length/2);g.rotateY(Math.PI/2);if(axis==='y')g.rotateZ(Math.PI/2);return mesh(parent,g,m.black,pos);
 }
 box(root,[950,790,28],[620,-50,-30],m.bench);const casting=new THREE.MeshStandardMaterial({color:'#345963',metalness:.45,roughness:.46});
 cylinder(root,96,16,[660,20,8],casting);const cast=new THREE.CylinderGeometry(43,84,63,96);cast.rotateX(Math.PI/2);mesh(root,cast,casting,[660,20,47.5]);cylinder(root,45,10,[660,20,84],m.black);
 for(let i=0;i<3;i++){const a=i*Math.PI*2/3,x=660+82*Math.cos(a),y=20+82*Math.sin(a);cylinder(root,14,8,[x,y,-12],m.rubber);cylinder(root,5,24,[x,y,4],m.steel);const k=knob(root,[x,y,20],10,'z');for(let j=0;j<8;j++)ring(root,4.8,5.5,.7,[x,y,4+j*1.5],m.metal,'z');}
 box(root,[290,70,24],[685,0,82],casting);box(root,[70,170,20],[600,65,106],casting);box(root,[45,90,12],[600,120,122],m.black);
 for(const y of [-20,20])cylinder(root,3,112,[740,y,105],m.steel,'x');cylinder(root,2,164,[766,0,97],m.metal,'x');for(const x of [696,784]){boredBlock(root,8,74,22,[x,0,105],[[-20,0,3.1],[20,0,3.1],[0,-8,2.15]]);for(const y of [-29,29])bolt(root,[x,y,117],2.4);}
 const carriage=new THREE.Group();root.add(carriage);objects.carriage=carriage;boredBlock(carriage,60,64,22,[0,0,105],[[-20,0,3.1],[20,0,3.1],[0,-8,2.15]]);
 for(const x of [-24,24])for(const y of [-25,25])bolt(carriage,[x,y,117],2.2);box(carriage,[55,58,5],[0,0,120],m.metal);for(const sign of [-1,1]){box(carriage,[4,58,8],[sign*20.25,0,129],m.black);box(carriage,[4,58,2.5],[sign*20.25,0,123.75],m.black);}
 const fine=new THREE.Group();carriage.add(fine);objects.fine=fine;box(fine,[36,52,8],[0,0,129],m.metal);objects.flexures=[];for(const x of [-12,12])for(const y of [-20,20]){const geom=new THREE.BoxGeometry(.4,1.2,2.5),leaf=mesh(carriage,geom,m.steel,[x,y,123.75]);leaf.userData.basePositions=new Float32Array(geom.attributes.position.array);objects.flexures.push(leaf);}
 register('moving',carriage,['pick']);
 // Bridge-mounted transmission housing. The fine drum's rotation follows the
 // screw; the carriage follows its backlash-constrained mechanical displacement.
 box(root,[55,38,18],[817,0,87],casting);h.housing(root,[90,100,55],[870,0,95],casting,7);
 const fineKnob=control('drive:fine',root,[870,-61,86],17),coarseKnob=control('drive:coarse',root,[925,0,96],15,'x');cylinder(root,4,10,[870,-54,86],m.steel,'y');cylinder(root,5,12,[918,0,96],m.steel,'x');
 const drumTex=texture(1024,1024,c=>{c.clearRect(0,0,1024,1024);c.fillStyle='#d2d8d8';c.beginPath();c.arc(512,512,510,0,Math.PI*2);c.fill();c.strokeStyle='#17242c';c.fillStyle='#17242c';c.textAlign='center';c.textBaseline='middle';c.font='42px sans-serif';for(let i=0;i<100;i++){const a=-Math.PI/2-i*Math.PI/50,r=i%5===0?390:430;c.beginPath();c.moveTo(480*Math.cos(a)+512,480*Math.sin(a)+512);c.lineTo(r*Math.cos(a)+512,r*Math.sin(a)+512);c.stroke();if(i%10===0)c.fillText(i,335*Math.cos(a)+512,335*Math.sin(a)+512);}});
 const dp=panel(fineKnob,[31,31],[0,0,4.9],drumTex);if(dp){dp.material.transparent=true;dp.material.depthWrite=false;dp.castShadow=false;dp.userData.ignoreRay=true;}box(root,[.8,.8,5],[870,-67,106],m.white);
 const windowTex=texture(1024,256,()=>{}),meterTex=texture(1024,320,()=>{}),screenTex=texture(screenResolution,screenResolution,()=>{});panel(root,[75,17],[870,-51.3,115],windowTex,'y');h.print(root,'mm',[11,5],[901,-51.4,103],'#e7ebec','y');
 if(s.instrument.readout==='digital'){const b=cylinder(root,4,3,[900,-52,88],m.rubber,'y');register('drive:zero',b,['press']);}
 const railTex=texture(2048,128,c=>{c.fillStyle='#cbd4d7';c.fillRect(0,0,2048,128);c.fillStyle='#25313a';c.font='60px sans-serif';c.textAlign='center';for(let n=-10;n<=10;n++){const x=(n+10)/20*2048;c.fillRect(x,0,3,n%5===0?55:30);if(n%5===0)c.fillText(n,Math.max(45,Math.min(2003,x)),115);}});panel(root,[20,9],[740,-34.5,118.1],railTex);box(carriage,[.3,9,.3],[0,-34.5,118.4],m.ink);
 function mirror(id,parent,pos,fixed){const mount=new THREE.Group();parent.add(mount);mount.position.set(...pos);if(fixed)mount.rotation.z=Math.PI/2;objects[id]={mount};
  boredBlock(mount,6,70,70,[21,0,0],[[-24,15,2.1],[-24,-15,2.1]]);for(const z of [-15,15])cylinder(mount,2,12,[24,-24,z],m.steel,'x');box(mount,[30,46,4],[0,0,-45],m.black);cylinder(mount,5,5,[6,0,-40.5],m.steel,'z');box(mount,[21,10,3],[13.5,0,-36.5],m.metal);if(fixed)box(mount,[34,48,5],[0,0,-49.5],m.black);for(const y of [-17,17])bolt(mount,[0,y,-42.8],2.2);
  const cell=new THREE.Group();mount.add(cell);objects[id].cell=cell;ring(cell,25.1,30,8,[4.3,0,0],m.black);cylinder(cell,25,.6,[.3,0,0],m.steel,'x');ring(cell,24.7,25.7,1,[.5,0,0],m.metal);
  // Three separated kinematic seats and rear spring links leave a clear gap.
  objects[id].links=[];for(const [u,v]of [[-21,0],[12,20],[12,-20]]){const link=cylinder(mount,1.4,1,[0,0,0],m.steel),seat=mesh(cell,new THREE.SphereGeometry(1.7,20,12),m.metal,[10,u,v]);objects[id].links.push({link,seat,u,v});}
  control(id+':u',mount,[29,-24,15],7,'x');control(id+':v',mount,[29,-24,-15],7,'x');
  const shutter=new THREE.Group();mount.add(shutter);objects[id].shutter=shutter;box(shutter,[1,56,56],[-4,0,0],m.black);const tab=box(shutter,[10,10,12],[-4,-30,0],m.rubber);register(id+':shutter',shutter,['press']);
  if(fixed)register(id,mount,['pick']);return mount;
 }
 mirror('moving',fine,[0,0,180],false);mirror('fixed',root,[600,130,180],true);
 // Fixed splitter and compensator plates share the same material/thickness;
 // their balanced glass optical paths cancel in the monochromatic calculation.
 const glass=new THREE.MeshStandardMaterial({color:'#9fced9',transparent:true,opacity:.34,metalness:.1,roughness:.08,side:THREE.DoubleSide});
 for(const [x,id]of [[600,'splitter'],[650,'compensator']]){const g=new THREE.Group();root.add(g);g.position.set(x,0,180);g.rotation.z=-Math.PI/4;box(g,[2,40,40],[0,0,0],glass);for(const sign of [-1,1])box(g,[6,5,48],[0,sign*22.5,0],m.black);box(g,[6,40,5],[0,0,-22.5],m.black);cylinder(g,4,35,[0,0,-42.5],m.steel);box(g,[30,34,5],[0,0,-62.5],m.black);}
 // Finite-waist launch optics and interchangeable calibrated source heads.
 cylinder(root,16,125,[315,0,180],m.black,'x');for(let x=258;x<370;x+=8)ring(root,15.8,16.8,.8,[x,0,180],m.black);ring(root,8,16,6,[380,0,180],m.metal);cylinder(root,8,1,[383,0,180],glass,'x');
 for(const x of [270,350]){box(root,[18,38,12],[x,0,158],m.black);cylinder(root,5,160,[x,0,72],m.steel);box(root,[linewidth?34:42,48,8],[x,0,-12],m.black);for(const y of [-16,16])bolt(root,[x,y,-7],2.4);}
 const power=cylinder(root,5,4,[280,-19,180],m.rubber,'y');register('source:power',power,['press']);
 if(doublet){
  // Two replaceable cartridges feed a common coaxial launch tube.
  h.housing(root,[60,64,52],[218,0,180],m.black,5);
  for(const y of [-14,14]){
   cylinder(root,9,14,[181,y,180],m.metal,'x');
   cylinder(root,7,2,[173,y,180],m.black,'x');
   for(const x of [177,181,185])ring(root,9,10,1,[x,y,180],m.black,'x');
  }
  cylinder(root,10,10,[250,0,180],m.black,'x');
  ring(root,10,11,2,[250,0,180],m.metal,'x');
  box(root,[44,48,8],[218,0,-12],m.black);
  cylinder(root,5,152,[218,0,68],m.steel);
  box(root,[56,59,4],[218,0,146],m.metal);
  box(root,[50,1,14],[218,-33.4,180],m.white);
  
  for(const x of [195,241])bolt(root,[x,-34,180],1.35,'y');
 }
 if(linewidth)makeLineSource(stage,h,s.instrument.profile);
 // Ground-glass observation screen on a genuine two-rail translation stage.
 box(root,[115,150,12],[600,-210,62],m.black);for(const x of [555,645])for(const y of [-260,-160]){cylinder(root,9,4,[x,y,-14],m.rubber);cylinder(root,5,68,[x,y,22],m.steel);}for(const x of [572,628])cylinder(root,3,140,[x,-210,80],m.steel,'y');for(const y of [-270,-150])box(root,[90,8,14],[600,y,80],m.black);
 const screen=new THREE.Group();root.add(screen);objects.screen=screen;boredBlock(screen,12,80,14,[0,0,80],[[-28,0,3.1],[28,0,3.1]],'y');cylinder(screen,5,44,[0,0,109],m.steel);box(screen,[98,5,98],[0,0,180],m.black);box(screen,[86,5.2,86],[0,0,180],m.white);panel(screen,[82,82],[0,-2.8,180],screenTex,'y');register('screen',screen,['pick']);control('screen:position',screen,[52,0,80],7,'x');
 // A native centre reticle and small detector aperture, never a fringe counter.
 box(screen,[4,.12,.16],[0,-3,180],m.ink);box(screen,[.16,.12,4],[0,-3,180],m.ink);
 const meter=new THREE.Group();root.add(meter);meter.position.set(620,-333,25);h.housing(meter,[170,90,70],[0,0,0],m.black,5);panel(meter,[147,47],[0,-46.3,7],meterTex,'y');h.print(meter,'µW / mm²',[60,6],[0,-46.4,-25],'#d7e4e0','y');
 let cable=null,prevCable='',lastScreen='',lastRead='',raster=null,drawnRaster=null;
 function screenRaster(){
  const key=JSON.stringify([s.q,s.coarse,s.screenDistance,s.arms,s.power]);
  if(key!==lastScreen){lastScreen=key;raster=screenImage(s);}
  return raster;
 }
 function draw(){
  if(!screenTex)return;
  const image=screenRaster();
  if(image!==drawnRaster){
   drawnRaster=image;
   const {gray,count}=image,c=screenTex.canvas.getContext('2d'),img=c.createImageData(count,count);
   for(let i=0;i<gray.length;i++){
    const k=i*4;
    img.data[k]=img.data[k+1]=img.data[k+2]=gray[i];
    img.data[k+3]=255;
   }
   c.putImageData(img,0,0);
   screenTex.texture.needsUpdate=true;
  }
  const readKey=JSON.stringify([positionWindow(s),powerReading(s)]);if(readKey!==lastRead){lastRead=readKey;let c=windowTex.canvas.getContext('2d');c.fillStyle=s.instrument.readout==='digital'?'#aebea5':'#d8dfdc';c.fillRect(0,0,1024,256);c.fillStyle='#15271c';c.font='bold 126px monospace';c.textAlign='center';const value=positionWindow(s).toFixed(s.instrument.readout==='digital'?6:2);c.fillText((Number(value)>=0?'+':'')+value,512,180);windowTex.texture.needsUpdate=true;c=meterTex.canvas.getContext('2d');c.fillStyle='#b3c5ad';c.fillRect(0,0,1024,320);c.fillStyle='#163329';c.font='bold 176px monospace';c.textAlign='right';c.fillText(powerReading(s).toFixed(4),970,235);meterTex.texture.needsUpdate=true;}
 }
 function render(view){carriage.position.x=740+s.coarse;fine.position.x=s.q;for(const leaf of objects.flexures){const a=leaf.geometry.attributes.position;for(let i=0;i<a.count;i++){const z=a.getZ(i);a.setX(i,leaf.userData.basePositions[3*i]+s.q*(z+1.25)/2.5);}a.needsUpdate=true;leaf.geometry.computeVertexNormals();}for(const[id,o]of Object.entries(objects)){if(!o.cell)continue;const a=s.arms[id];o.cell.rotation.set(0,a.tiltV,-a.tiltU,'ZYX');for(const item of o.links){const start=new THREE.Vector3(10,item.u,item.v).applyEuler(o.cell.rotation),end=new THREE.Vector3(18,item.u,item.v),delta=end.clone().sub(start);item.link.position.copy(start.clone().add(end).multiplyScalar(.5));item.link.scale.z=delta.length();item.link.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),delta.normalize());}o.shutter.position.y=a.open?62:0;for(const axis of ['u','v'])h.spin(controls[id+':'+axis],-a[axis==='u'?'tiltU':'tiltV']/.001*Math.PI*2);}
  screen.position.set(600,-s.screenDistance,0);h.spin(fineKnob,-(s.coarse+s.drive)/.01*Math.PI*2);h.spin(coarseKnob,-s.coarse/.5*Math.PI*2);h.spin(controls['screen:position'],-s.screenDistance/2*Math.PI*2);
  const ck=String(s.screenDistance);if(ck!==prevCable){prevCable=ck;if(cable){root.remove(cable);cable.geometry.dispose();}cable=h.cable(root,[[640,-s.screenDistance,160],[670,-s.screenDistance-8,135],[700,-250,8],[690,-285,8],[660,-287,40]],m.rubber,1.4);}draw();stage.render(view);
 }
 return {...stage,render,screenRaster,objects};
}
