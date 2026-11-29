import {THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {P} from './period-geometry.js';
import {rad} from './physics.js';
import {opticalDisplacementMM,referenceAngle} from './period-physics.js';

export function buildPeriodApparatus(stage,state){
 const {root,materials:m,box,cylinder,ring,mesh,texture,panel}=stage,h=hardware(stage);
 const brass=stage.mat('#b69b5b',.65,.35),copper=stage.mat('#b76a37',.7,.32);
 const red=stage.mat('#bb3830',.2,.5),cream=stage.mat('#efe8d5',.08,.7),navy=stage.mat('#285867',.45,.4);
 const [cx,cy,cz]=P.coilCenter,R=P.radiusM*1000,width=P.turns*P.wirePitchMM;
 cylinder(root,73,6,[cx,cy,37],m.black);cylinder(root,11,10,[cx,cy,42],brass);
 const assembly=new THREE.Group();assembly.position.set(cx,cy,cz);root.add(assembly);
 cylinder(assembly,P.cradleRadius,8,[0,0,P.cradleZ-cz],navy);
 ring(assembly,P.cradleRadius-7,P.cradleRadius,1.5,[0,0,50.5-cz],brass,'z');
 const coilFrame=new THREE.Group();assembly.add(coilFrame);coilFrame.rotation.z=-rad(state.coilSkewDeg??0);
 const coilGroups=[];
 for(const sign of [-1,1]){
  const mount=new THREE.Group();coilFrame.add(mount);coilGroups.push({mount,sign});
  const coilRing=(inner,outer,depth,pos,material)=>{
   const o=ring(mount,inner,outer,depth,pos,material,'z');o.rotation.x=Math.PI/2;return o;
  };
  box(mount,[86,width+10,17],[0,0,58-cz],navy);
  coilRing(R-4.5,R-.35,width+2,[0,0,0],m.black);
  for(const side of [-1,1])coilRing(R-5,R+3.5,2,[0,side*(width/2+2),0],brass);
  for(let j=0;j<P.turns;j++){
   const g=new THREE.TorusGeometry(R,.32,6,144);g.rotateX(Math.PI/2);
   mesh(mount,g,copper,[0,(j-(P.turns-1)/2)*P.wirePitchMM,0]);
  }
  for(const x of [-12,12])stage.bolt(mount,[x,0,67-cz],2);
  h.print(mount,'18 turns / Ø280.0 mm',[78,8],[0,-(width+10)/2-.1,58-cz],'#f1e5bf','y');
 }
 h.print(assembly,'+I ↑',[34,9],[-47,0,50.5-cz],'#f1e5bf');
 // The entire needle head and field coils share the azimuth bearing; the dipole is free.
 cylinder(assembly,9,120,[0,0,110-cz],brass);
 const glass=stage.mat('#c9e7e5',.04,.15);glass.transparent=true;glass.opacity=.16;glass.depthWrite=false;
 cylinder(assembly,14,20,[0,0,178-cz],glass).castShadow=false;
 cylinder(assembly,12.5,16,[0,0,177-cz],stage.mat('#b6a171',.15,.45));
 cylinder(assembly,2,26,[0,0,177-cz],m.steel);
 const clutch=cylinder(assembly,16,4,[0,0,168-cz],navy);
 cylinder(assembly,23,4,[0,0,-18],m.black);
 cylinder(assembly,P.bowlRadius+3,13,[0,0,-9.5],m.black);
 ring(assembly,P.bowlRadius-3,P.bowlRadius+3,5,[0,0,-3],brass,'z');
 cylinder(assembly,P.bowlRadius-3,2,[0,0,-4],cream);
 const scale=texture(1024,1024,c=>{
  c.clearRect(0,0,1024,1024);c.fillStyle='#f1ead5';c.beginPath();c.arc(512,512,506,0,2*Math.PI);c.fill();
  c.fillStyle='#294652';c.strokeStyle='#294652';c.textAlign='center';c.textBaseline='middle';
  for(let d=-180;d<180;d++){
   const a=rad(d),r=d%10===0?427:d%5===0?446:466;
   c.lineWidth=d%10===0?3:1.4;c.beginPath();c.moveTo(512+r*Math.sin(a),512-r*Math.cos(a));
   c.lineTo(512+493*Math.sin(a),512-493*Math.cos(a));c.stroke();
   if(d%30===0){c.font='bold 32px sans-serif';c.fillText(d===-180?'180':String(d),512+370*Math.sin(a),512-370*Math.cos(a));}
  }
  c.strokeStyle='#b7473d';c.lineWidth=2;c.beginPath();c.moveTo(512,162);c.lineTo(512,360);c.stroke();
  c.fillStyle='#294652';c.font='30px sans-serif';c.fillText('ZERO ↓',512,654);
 });
 const dial=panel(assembly,[2*(P.bowlRadius-3),2*(P.bowlRadius-3)],[0,0,P.scaleZ],scale);
 if(dial){dial.material.transparent=true;dial.castShadow=false;dial.userData.ignoreRay=true;}
 const needle=new THREE.Group();assembly.add(needle);
 for(const sign of [-1,1]){
  const shape=new THREE.Shape();shape.moveTo(0,sign*P.pointerLength);shape.lineTo(2.5,-sign*2);shape.lineTo(-2.5,-sign*2);shape.closePath();
  const g=new THREE.ExtrudeGeometry(shape,{depth:.8,bevelEnabled:false});g.translate(0,0,-.4);
  mesh(needle,g,sign>0?red:m.white);
 }
 box(needle,[3,14,1.4],[0,0,.8],m.steel);
 for(const x of [-1.75,1.75])box(needle,[.5,32,2],[x,0,1.5],navy);
 for(const y of [-15.75,15.75])box(needle,[3,.5,2],[0,y,1.5],navy);
 box(needle,[3,32,.35],[0,0,2.325],navy);
 cylinder(needle,3,3,[0,0,1],brass);cylinder(needle,1.4,1,[0,0,3],red);
 box(needle,[5,.4,3],[0,0,6],m.steel);
 for(const x of [-62,62])cylinder(assembly,2,202,[x,0,151-cz],m.steel);
 box(assembly,[128,4,4],[0,0,254-cz],m.steel);
 cylinder(assembly,.18,44.5,[0,0,229.75-cz],m.ink);
 h.print(assembly,'ANCHOR +3.2 deg',[73,6],[0,-7,256.1-cz],'#23434b');
 // Thin vertical nonmagnetic vane, at the same 26 mm lever used by the jet torque.
 box(needle,[.6,6,4],[0,P.jetLeverM*1000,2.5],cream);
 const tip=P.nozzleTip;
 cylinder(assembly,P.nozzleRadius,8,[tip[0]-4,tip[1],tip[2]],brass,'x');
 cylinder(assembly,P.jetRadiusM*1000,.12,tip,m.ink,'x');
 h.cable(assembly,[[tip[0]-8,26,3],[-64,26,3],[-64,26,-22],[-18,12,-43],[0,0,50-cz]],m.rubber,1.2);
 // The fixed optical fork has no counting or edge-timing electronics.
 const opticalFork=new THREE.Group();assembly.add(opticalFork);
 box(opticalFork,[5,4,10],[0,50,3],navy);
 box(opticalFork,[5,16,2],[0,44,7],navy);
 box(opticalFork,[5,16,1.4],[0,44,-2],navy);
 cylinder(opticalFork,1.8,.8,[0,P.gateY,5.6],red);
 cylinder(opticalFork,1.8,.6,[0,P.gateY,-1.3],red);
 h.cable(assembly,[[2,51,3],[5,58,-10],[12,35,-28],[0,0,48-cz]],m.rubber,1);
 const lid=ring(assembly,48,P.bowlRadius-3,P.lidThickness,[0,0,P.lidZ],glass,'z');lid.castShadow=false;
 for(const a of [45,135,225,315])stage.bolt(assembly,[P.bowlRadius*Math.sin(rad(a)),P.bowlRadius*Math.cos(rad(a)),.3],1.6);
 // Real series connection and separate feed/return through the azimuth slip contacts.
 const wires=[h.cable(coilFrame,[[0,-70,-R],[18,-45,54-cz],[18,45,54-cz],[0,70,-R]],red,1.2),
  h.cable(coilFrame,[[0,0,45-cz],[-18,-40,54-cz],[0,-70,-R]],red,1.2),
  h.cable(coilFrame,[[0,0,43-cz],[-21,40,54-cz],[0,70,-R]],m.rubber,1.2)];
 let lastSpacing=null;
 const beamMat=stage.mat('#ec3636',0,.6);beamMat.emissive.set('#951313');
 // Matched collimated optical heads feed the same analog electronics.
 // The independent reference path is offset from the suspension fiber.
 function opticalHead(axis,z){
  cylinder(assembly,2,8,[axis,-36,z],red,'y');
  ring(assembly,4.2,5,2,[axis,-8,z],navy,'y');
  cylinder(assembly,4.1,.3,[axis,-8,z],glass,'y').castShadow=false;
  const splitter=box(assembly,[4,.3,3],[axis,-10,z],glass);splitter.rotation.z=-Math.PI/4;
  box(assembly,[3,61,3],[axis+10,-10,z],navy);
  box(assembly,[.3,60,1],[axis+8.35,-10,z],m.ink);
  const spot=cylinder(assembly,.65,.35,[axis+8.1,-10,z],beamMat,'x');
  h.cable(assembly,[[axis+11.5,-40,z],[axis+16,-43,z-10],[axis+16,-32,-24],[0,0,48-cz]],m.rubber,.7);
  return spot;
 }
 const spots=[opticalHead(0,6.5),opticalHead(-25,19)],referenceMirrors=[];
 for(const [i,a] of P.referenceAnglesDeg.entries()){
  const park=P.referenceParksMM[i],active=P.referenceActiveMM,holder=new THREE.Group();assembly.add(holder);
  const body=new THREE.Group();body.rotation.z=-rad(a);holder.add(body);
  box(body,[4,.5,3],[0,0,0],m.steel);
  cylinder(holder,1.3,2,[0,0,-2.5],brass);
  const dx=active[0]-park[0],dy=active[1]-park[1],length=Math.hypot(dx,dy);
  const rail=box(assembly,[1.1,length,1],[(park[0]+active[0])/2,(park[1]+active[1])/2,16.5],navy);
  rail.rotation.z=-Math.atan2(dx,dy);
  referenceMirrors.push({holder,body,park});
 }
 for(const [j,color] of [[0,red],[1,m.rubber]]){
  const from=h.terminal(root,[657,-142-j*28,110],color),to=h.terminal(root,[578-j*25,-145,35],color);
  h.cable(root,[from,[623,-150-j*20,123],[606,-157,62],to],color,1.6);
  h.cable(root,[to,[575-j*20,-50,41],[cx,cy,45-j*2]],color,1.2);
 }
 h.cable(root,[[358,-115,37],[358,-79,37],[cx,cy,50]],m.rubber,1.5);
 h.cable(root,[[cx,cy,48],[599,210,41],[639,195,80],[650,151,111]],m.rubber,1.5);
 return ()=>{
  assembly.rotation.z=-rad(state.azimuthDeg);needle.rotation.z=-rad(state.needleAngleDeg);
  opticalFork.rotation.z=0;
  for(const {mount,sign} of coilGroups)mount.position.y=sign*state.separationMM/2;
  if(lastSpacing!==state.separationMM){
   const y=state.separationMM/2,paths=[
    [[0,-y+width/2,-R],[18,-45,54-cz],[18,45,54-cz],[0,y-width/2,-R]],
    [[0,0,45-cz],[-18,-40,54-cz],[0,-y-width/2,-R]],
    [[0,0,43-cz],[-21,40,54-cz],[0,y+width/2,-R]]];
   wires.forEach((wire,i)=>{wire.geometry.dispose();wire.geometry=new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(paths[i].map(p=>new THREE.Vector3(...p))),64,1.2,12,false);});
   lastSpacing=state.separationMM;
  }
  const a=state.opticalReference===0?state.needleAngleDeg:referenceAngle(state);
  const displacement=opticalDisplacementMM(a),selected=state.opticalReference===0?0:1;
  spots.forEach((spot,i)=>{
   spot.visible=i===selected&&displacement!==null;
   if(displacement!==null)spot.position.y=-10+displacement;
  });
  // The indexed selector retracts all inactive carriages before engaging its selected slide.
  referenceMirrors.filter((_,i)=>state.opticalReference!==i+1).forEach(({holder,park})=>holder.position.set(...park));
  if(state.opticalReference>0)referenceMirrors[state.opticalReference-1].holder.position.set(...P.referenceActiveMM);
  referenceMirrors[2].body.rotation.z=-rad(state.referenceAngleDeg);
  clutch.position.z=(state.damper?168:164)-cz;
 };
}
