import {THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {D,thicknessMm,sampleCenterY} from './substitution-geometry.js';

export function buildSubstitutionApparatus(stage,state) {
 const {root,box,cylinder,ring,texture,panel,materials:m}=stage,h=hardware(stage);
 const plum=stage.mat('#625971',.42,.42),red=stage.mat('#b94837',.05,.55);
 const glass=stage.mat('#ceddcc',.08,.15);glass.transparent=true;glass.opacity=.25;glass.depthWrite=false;
 const label=(s,size,p)=>h.print(root,s,size,p);
 const O=D.optics,S=D.sample,az=O.axisZ,cy=O.axisY;
 box(root,[626,296,10],[419,132,14],plum);
 // Keyed cross-slide: two parallel rods, force/speed-limited screw drive.
 for(const x of [300,600]) {
  cylinder(root,3,242,[x,117,44],m.steel,'y');
  for(const y of [-6,240]) {
   box(root,[25,18,27],[x,y,32.5],m.black);
   stage.bolt(root,[x-7,y,47],2);stage.bolt(root,[x+7,y,47],2);
  }
  for(const y of [3,227])box(root,[23,4,20],[x,y,43],plum);
  for(const y of [7,223])box(root,[23,4,18],[x,y,43],m.rubber);
 }
 cylinder(root,2.3,230,[450,114,44],m.metal,'y');
 const points=[];
 for(let i=0;i<=920;i++){const y=i/4,a=2*Math.PI*y/D.slide.leadMm;points.push(new THREE.Vector3(2.7*Math.cos(a),y,2.7*Math.sin(a)));}
 const screw=stage.mesh(root,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),1840,.45,6,false),m.steel,[450,-1,44]);
 box(root,[36,43,34],[450,252,43],plum).name='substitution-motor';
 for(const x of [425,475])box(root,[8,35,5],[x,252,22],m.black);
 h.cable(root,[[455,273,44],[513,293,28],[716,287,24],[785,222,43],[794,192,58]],m.rubber,2);

 const carriage=new THREE.Group();root.add(carriage);
 for(const x of [300,600])for(const dy of [-32,32])box(carriage,[18,18,22],[x,dy,47],m.black);
 box(carriage,[336,100,8],[450,0,60],m.metal).name='substitution-carrier';
 box(carriage,[20,22,20],[450,0,48],plum); // captive nut, intentionally surrounds screw
 for(const x of [340,560]) {
  box(carriage,[30,84,16],[x,0,72],plum);
  for(const dy of [-45,45])stage.bolt(carriage,[x,dy,65],2.7);
 }
 const slab=box(carriage,[thicknessMm(),S.widthMm,S.heightMm],[S.x,0,S.bottomZ+S.heightMm/2],glass);
 slab.name='substitution-slab';
 // Polished faces and their edges share the *same* x dimensions as flight time.
 for(const x of [S.rulerOriginX+S.faceAMm,S.rulerOriginX+S.faceBMm]) {
  for(const y of [-S.widthMm/2,S.widthMm/2])cylinder(carriage,.5,S.heightMm,[x,y,S.bottomZ+S.heightMm/2],m.metal);
  for(const z of [S.bottomZ,S.bottomZ+S.heightMm])cylinder(carriage,.5,S.widthMm,[x,0,z],m.metal,'y');
 }
 for(const [x,name] of [[325,'A'],[575,'B']]) {
  box(carriage,[20,30,4],[x,-51,64],m.metal);
  box(carriage,[1,31,.7],[x,-52,67.5],red);
  h.print(carriage,name,[14,10],[x+(name==='A'?-12:12),-45,65.3],'#962c24');
 }
 box(carriage,[306,28,2],[450,-65,65],m.white);
 const ruler=texture(2448,224,c=>{
  const w=c.canvas.width,H=c.canvas.height;c.fillStyle='#eee8d7';c.fillRect(0,0,w,H);
  c.fillStyle='#243847';c.strokeStyle='#243847';c.textAlign='center';
  for(let mm=0;mm<=300;mm++) {
   const x=(mm+3)/306*w,major=mm%25===0;
   c.lineWidth=major?3:1.4;c.beginPath();c.moveTo(x,8);c.lineTo(x,major?105:mm%5===0?76:46);c.stroke();
   if(major){c.font='51px sans-serif';c.fillText(String(mm),x,179);}
  }
 });
 panel(carriage,[306,28],[450,-65,66.2],ruler);
 for(const x of [325,575])box(carriage,[.85,13,.3],[x,-58,67],red);
 h.print(carriage,'mm',[108,8],[450,-45,65]);
 // Actual carriage cursor over a stationary transverse ruler. The command
 // encoder is separate; its setpoint never moves this cursor instantaneously.
 box(carriage,[25,1,1.5],[270,0,31],red).name='substitution-cursor';
 box(carriage,[8,10,29],[286,0,45],plum);
 box(root,[30,170,2],[256,115,26],m.white);
 const travel=texture(228,1292,c=>{
  c.fillStyle='#eee8d7';c.fillRect(0,0,228,1292);c.fillStyle='#243847';c.strokeStyle='#243847';c.textAlign='left';c.textBaseline='middle';
  for(let q=0;q<=130;q++) {
   const y=(150-q)/170*1292,major=q%10===0;
   c.lineWidth=major?2.5:1;c.beginPath();c.moveTo(218,y);c.lineTo(major?134:q%5===0?155:178,y);c.stroke();
   if(major){c.font='51px sans-serif';c.fillText(String(q),8,y);}
  }
 });
 panel(root,[30,170],[256,115,27.2],travel);
 label('y / mm',[40,9],[256,217,20]);

 // TX and RX on a fixed two-port head. No moving reflector or length control.
 box(root,[80,85,12],[153,cy,30],m.black);
 for(const [dy,name] of [[-15,'TX'],[15,'RX']]) {
  cylinder(root,5,62,[150,cy+dy,67],m.steel);
  cylinder(root,11,50,[155,cy+dy,az],m.black,'x');
  ring(root,3,11,3,[181,cy+dy,az],m.metal,'x');
  cylinder(root,2.7,1,[182.8,cy+dy,az],glass,'x');
  label(name,[23,9],[153,cy+dy,az+12]);
 }
 label('650 nm',[82,9],[153,cy-35,37]);
 box(root,[77,103,12],[673,cy,30],plum);
 for(const x of [648,700])for(const y of [cy-40,cy+40])stage.bolt(root,[x,y,37],3);
 box(root,[8,59,71],[686,cy,77],m.black);
 for(const [dy,angle] of [[-15,-Math.PI/4],[15,Math.PI/4]]) {
  const mirror=box(root,[2,42.4,35],[O.mirrorX,cy+dy,az],m.steel);mirror.rotation.z=angle;
 }
 const ray=stage.mat('#e95643');ray.emissive.set('#c62a12');ray.transparent=true;ray.opacity=.72;
 const rays=[-15,15].map(dy=>cylinder(root,.65,O.mirrorX-O.entryX,[(O.entryX+O.mirrorX)/2,cy+dy,az],ray,'x'));
 rays.push(cylinder(root,.65,O.separationMm,[O.mirrorX,cy,az],ray,'y'));
 for(const b of rays){b.castShadow=false;b.userData.ignoreRay=true;}
 return {sync(){
  const y=sampleCenterY(state.slideMm);carriage.position.y=y;
  screw.rotation.y=state.slideMm/D.slide.leadMm*2*Math.PI;
  rays.forEach(b=>b.visible=state.power);
  return {
   slide_air_stop_mm:y-32-9-9,
   slide_insert_stop_mm:221-(y+32+9),
   carriage_motor_mm:230.5-(y+50),
   slab_source_axial_mm:S.rulerOriginX+S.faceAMm-O.entryX,
   slab_roof_axial_mm:O.mirrorX-15-(S.rulerOriginX+S.faceBMm),
   carriage_bench_mm:56-19,
   slab_beam_bottom_margin_mm:O.axisZ-O.beamHalfWidthMm-S.bottomZ,
   slab_beam_top_margin_mm:S.bottomZ+S.heightMm-(O.axisZ+O.beamHalfWidthMm),
  };
 },carriage,slab};
}
