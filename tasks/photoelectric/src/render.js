import {createStage,THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {LINES,RANGES,currentReading,voltageReading} from './physics.js';
export const FRONT={horizontal:24,vertical:26,zoom:1.3,target:[470,-50,110]};
export function makePhotoelectricRenderer(canvas,s,renderSize){
 const stage=createStage(canvas,{renderSize}),{root,materials:m,box,cylinder,ring,bolt,knob,texture,panel,mesh,register}=stage,h=hardware(stage),controls={},objects={};
 function control(id,parent,pos,r=8,axis='y'){const k=knob(parent,pos,r,axis);if(axis==='y')cylinder(parent,2,9,[pos[0],pos[1]+5,pos[2]],m.steel,'y');register(id,k,['turn']);controls[id]=k;return k;}
 box(root,[1000,640,24],[470,-40,-28],m.bench);box(root,[600,80,18],[460,0,5],m.blue);for(const x of [190,730])for(const y of [-25,25])cylinder(root,8,12,[x,y,-10],m.rubber);
 for(const [x,width]of [[280,130],[410,48],[465,48],[577,110]]){box(root,[width,x===280?90:72,14],[x,0,21],m.black);for(const dx of [-width/2+8,width/2-8])for(const y of [-26,26])bolt(root,[x+dx,y,28.6],2.2);}
 for(const y of [-28,28])box(root,[600,6,3],[460,y,15.5],m.steel);
 for(const y of [-39,39])box(root,[90,12,6],[280,y,31],m.black);const source=new THREE.Group(),sourceHead=new THREE.Group();root.add(source);source.add(sourceHead);objects.source=source;objects.sourceHead=sourceHead;source.position.x=280;
 box(source,[90,50,6],[0,0,31],m.metal);const sourcePost=cylinder(source,6,1,[0,0,0],m.steel),lowerRing=ring(source,6.1,10,8,[0,0,38],m.metal,'z');objects.sourcePost=sourcePost;
 const base=box(source,[110,64,6],[0,0,0],m.black);objects.sourceBase=base;
 const fork=[];for(const y of [-29,29])fork.push(box(source,[8,6,30],[0,y,0],m.black));objects.fork=fork;
 box(sourceHead,[100,46,46],[0,0,0],m.black);for(let x=-42;x<=36;x+=6)box(sourceHead,[1,46.5,30],[x,0,0],m.metal);
 ring(sourceHead,13,23,7,[50,0,0],m.black);cylinder(sourceHead,13,.5,[51,0,0],m.white,'x');void 0;
 const power=cylinder(sourceHead,4,3,[-32,-25,-9],m.rubber,'y');register('source:power',power,['press']);
 const shutter=new THREE.Group();sourceHead.add(shutter);objects.shutter=shutter;cylinder(shutter,20,1,[55,0,0],m.black,'x');box(shutter,[3,10,8],[55,-22,0],m.rubber);box(shutter,[7,8,1],[55,0,-21.3],m.metal);box(shutter,[1,4,1],[55,0,-20.3],m.metal);for(const x of [51.8,58.2])box(shutter,[1,8,7],[x,0,-24],m.metal);box(shutter,[7,8,1],[55,0,-27],m.metal);register('source:shutter',shutter,['press']);box(sourceHead,[3,77,4],[55,26,-24],m.black);
 register('source',source,['pick']);control('source:lateral',root,[280,-53,22],7);control('source:height',root,[255,-53,30],7);control('source:yaw',source,[-30,-38,0],7);control('source:pitch',source,[30,-38,0],7);
 function wheel(id,x,cy,R,orbit,radii,labels,glass){
  const g=new THREE.Group();root.add(g);g.position.set(x,cy,180);objects[id]=g;
  const sh=new THREE.Shape();sh.absarc(0,0,R,0,Math.PI*2,false);const centre=new THREE.Path();centre.absarc(0,0,3.1,0,Math.PI*2,true);sh.holes.push(centre);
  for(let j=0;j<radii.length;j++){const a=j*2*Math.PI/radii.length,y=-orbit*Math.cos(a),z=-orbit*Math.sin(a),hole=new THREE.Path();hole.absarc(-z,y,radii[j],0,Math.PI*2,true);sh.holes.push(hole);}
  const geom=new THREE.ExtrudeGeometry(sh,{depth:6,bevelEnabled:false,curveSegments:64});geom.translate(0,0,-3);geom.rotateY(Math.PI/2);mesh(g,geom,m.black);ring(g,3.1,9,10,[0,0,0],m.metal);
  for(let j=0;j<radii.length;j++){const a=j*2*Math.PI/radii.length,sector=new THREE.Group();g.add(sector);sector.rotation.x=a;const y=-orbit;
   ring(sector,radii[j],radii[j]+1,.5,[-3.25,y,0],m.metal);if(glass){const material=new THREE.MeshStandardMaterial({color:['#9d8dbb','#869ec1','#83a9b8','#91af87','#b8ad81'][j],transparent:true,opacity:.52,roughness:.15,metalness:.05});cylinder(sector,radii[j],.4,[0,y,0],material,'x');}
   const p=h.print(sector,labels[j],[id==='filter'?20:13,id==='filter'?4:3.5],[-3.4,id==='filter'?-28:-18,id==='filter'?-12.5:-7.5],'#e2e7e7','x');if(p)p.scale.x=-1;
  }
  register(id,g,['turn','pick']);cylinder(root,3,29,[x+2,cy,180],m.steel,'x');cylinder(root,8,8,[x+13,cy,180],m.black,'x');cylinder(root,5,144,[x+13,cy,100],m.steel);box(root,[24,24,6],[x+13,cy,31],m.metal);
 }
 wheel('aperture',410,18,27,18,[1,2,4],['2 mm','4 mm','8 mm'],false);wheel('filter',465,32,44,32,[7.5,7.5,7.5,7.5,7.5],LINES.map(x=>x+' nm'),true);
 // Evacuated cell with a guarded transparent collector at x=560 and the
 // cathode emitting face at x=562. The 2 mm inter-electrode gap is geometric.
 const glass=new THREE.MeshStandardMaterial({color:'#c0d9dd',transparent:true,opacity:.17,roughness:.12,metalness:0,depthWrite:false});cylinder(root,27,94,[577,0,180],glass,'x');ring(root,21,28,7,[532,0,180],m.black);ring(root,21,28,8,[622,0,180],m.black);cylinder(root,21,.6,[532,0,180],glass,'x');cylinder(root,24,5,[625,0,180],m.black,'x');
 ring(root,16,24,.7,[559.65,0,180],m.metal);const film=new THREE.MeshStandardMaterial({color:'#82abb4',transparent:true,opacity:.38,metalness:.25,roughness:.2,depthWrite:false});cylinder(root,16,.02,[559.99,0,180],film,'x');cylinder(root,18,2,[563,0,180],m.black,'x');ring(root,18.1,21,2,[564,0,180],m.metal);
 for(const [x,y]of [[559.65,-22],[564,20]]){cylinder(root,1.6,70,[x+35,y,180],m.steel,'x');cylinder(root,3,7,[630,y,180],m.rubber,'x');}
 for(const x of [538,612]){ring(root,27.1,32,9,[x,0,180],m.black);cylinder(root,6,116,[x,0,90],m.steel);box(root,[34,42,5],[x,0,30.5],m.black);}
 const meter=new THREE.Group();root.add(meter);meter.position.set(525,-225,65);h.housing(meter,[330,150,150],[0,0,0],m.black,7);
 const voltageTex=texture(1024,270,()=>{}),currentTex=texture(1100,650,()=>{});panel(meter,[135,34],[-82,-76.3,43],voltageTex,'y');panel(meter,[150,87],[78,-76.3,20],currentTex,'y');h.print(meter,'V  A − K',[75,7],[-82,-76.4,15],'#dfe5e8','y');
 control('supply:coarse',meter,[-115,-84,-27],15);control('supply:fine',meter,[-55,-84,-27],9);control('meter:range',meter,[57,-84,-48],9);control('meter:zero',meter,[117,-84,-48],7);
 h.print(meter,'V',[12,6],[-115,-76.4,-53],'#e2e9e9','y');void 0;void 0;void 0;
 const cal=cylinder(meter,6,3,[-5,-79,-47],m.rubber,'y');register('meter:cal',cal,['press']);void 0;
 h.cable(root,[[633,-22,180],[675,-35,140],[680,-80,-6],[647,-143,5],[640,-150,60]],m.rubber,1.7);h.cable(root,[[633,20,180],[687,18,130],[705,-95,-6],[661,-145,3],[660,-150,53]],m.rubber,1.7);
 let lastRead='';
 function draw(){if(!voltageTex)return;const r=currentReading(s),key=JSON.stringify([voltageReading(s),s.instrument.meter==='analog'?s.meter.toPrecision(7):r.value,r.range,r.overload,s.calibration]);if(key===lastRead)return;lastRead=key;let c=voltageTex.canvas.getContext('2d');c.fillStyle='#aabfa9';c.fillRect(0,0,1024,270);c.fillStyle='#132f24';c.font='bold 160px monospace';c.textAlign='right';c.fillText((voltageReading(s)>=0?'+':'')+voltageReading(s).toFixed(4),980,200);voltageTex.texture.needsUpdate=true;
  c=currentTex.canvas.getContext('2d');c.fillStyle=s.instrument.meter==='analog'?'#ebe5d4':'#afc1ab';c.fillRect(0,0,1100,650);c.fillStyle='#173028';c.textAlign='center';
  if(s.instrument.meter==='digital'){c.font='bold 160px monospace';c.fillText(r.overload?'OL':(r.value>=0?'+':'')+r.value.toFixed(5),550,315);c.font='52px sans-serif';c.fillText('nA',550,435);}else{c.strokeStyle='#28302d';c.font='32px sans-serif';for(let i=0;i<=200;i++){const a=(-150+i*.6)*Math.PI/180,major=i%20===0,rr=major?370:i%5===0?393:409;c.lineWidth=major?2:1;c.beginPath();c.moveTo(550+440*Math.cos(a),575+440*Math.sin(a));c.lineTo(550+rr*Math.cos(a),575+rr*Math.sin(a));c.stroke();if(major)c.fillText(((i-100)/100).toFixed(1),550+328*Math.cos(a),575+328*Math.sin(a));}const a=(-90+Math.max(-1,Math.min(1,s.meter/r.range))*60)*Math.PI/180;c.strokeStyle='#af3429';c.lineWidth=4;c.beginPath();c.moveTo(550,575);c.lineTo(550+432*Math.cos(a),575+432*Math.sin(a));c.stroke();c.font='35px sans-serif';c.fillText('× '+r.range+' nA',550,620);}
  c.font='34px sans-serif';c.fillText('± '+r.range+' nA',550,70);currentTex.texture.needsUpdate=true;
 }
 function render(view){source.position.y=s.source.y;sourceHead.position.z=s.source.z;sourceHead.rotation.set(0,s.source.pitch*Math.PI/180,s.source.yaw*Math.PI/180,'ZYX');const len=s.source.z-69;sourcePost.scale.z=len;sourcePost.position.z=34+len/2;base.position.z=s.source.z-32;for(const f of fork)f.position.z=s.source.z-14;for(const id of ['yaw','pitch'])controls['source:'+id].position.z=s.source.z-31;
  shutter.position.y=s.shutter?0:52;objects.aperture.rotation.x=s.apertureAngle*Math.PI/180;objects.filter.rotation.x=s.filterAngle*Math.PI/180;h.spin(controls['supply:coarse'],-s.voltage*Math.PI*2);h.spin(controls['supply:fine'],-s.voltage/.02*Math.PI*2);h.spin(controls['meter:range'],-s.range*Math.PI/4);h.spin(controls['meter:zero'],-s.trim/.002*Math.PI*2);h.spin(controls['source:lateral'],-s.source.y*Math.PI*2);h.spin(controls['source:height'],-(s.source.z-180)*Math.PI*2);h.spin(controls['source:yaw'],-s.source.yaw/.2*Math.PI*2);h.spin(controls['source:pitch'],-s.source.pitch/.2*Math.PI*2);draw();stage.render(view);
 }
 return {...stage,render,objects};
}
