import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {SOURCE,METER,RING,KNOBS,BUTTONS,SCREENS,OPTICAL,AIR,clearanceAudit} from './ballistic-geometry.js';
import {opticalSpot} from './ballistic-physics.js';

const signed=(x,n)=>`${x<0&&Math.abs(x)>=.5*10**(-n)?'−':'+'}${Math.abs(x).toFixed(n)}`;
export function makeDCRenderer(canvas,s,renderSize,read){
 const st=createStage(canvas,{renderSize}),{root,box,cylinder,texture,panel,materials:m}=st,h=hardware(st);
 st.scene.children.find(o=>o.isDirectionalLight)?.target.position.set(0,0,60);
 const navy=st.mat('#28485e',.25,.48),cream=st.mat('#eee8d9',.05,.68),red=st.mat('#af4835',.2,.45),gold=st.mat('#b79543',.6,.4);
 const displays=[],knobs={},buttons={};
 box(root,[970,710,24],[0,-5,-12],m.bench);
 box(root,[950,14,25],[0,343,-3],m.black);
 function label(text,size,pos,color='#253a46'){return h.print(root,text,size,pos,color);}
 function enclosure(body,title,sub){
  const [x,y]=body.center,z=body.top;
  h.housing(root,[body.width,body.depth,z-body.bottom],[x,y,(z+body.bottom)/2],navy,8);
  box(root,[body.width-8,body.depth-8,2],[x,y,z+1],cream);
  label(title,[body.width-30,8],[x,y+148,z+2.3]);
  label(sub,[body.width-32,5.1],[x,y+136,z+2.4]);
  for(let i=0;i<9;i++)box(root,[1,12,2],[x+body.width/2+.1,y-58+i*15,z-22],m.ink);
  for(const dx of [-body.width/2+13,body.width/2-13])for(const dy of [-body.depth/2+13,body.depth/2-13])st.bolt(root,[x+dx,y+dy,z+2.4],2);
 }
 enclosure(SOURCE,'DC SOURCE','±1.000 A   /   ±12 V');
 enclosure(METER,'FLUXMETER','');
 function display(pos,w,ht,draw){
  box(root,[w+8,ht+8,3],[pos[0],pos[1],pos[2]-2],m.black);
  const tex=texture(Math.round(w*4),Math.round(ht*4),()=>{});
  const face=panel(root,[w,ht],pos,tex);if(face)face.castShadow=false;
  if(tex)displays.push({tex,draw});return tex;
 }
 function text(c,t,x,y,px,color='#d8f1dd',align='left'){
  c.fillStyle=color;c.textAlign=align;c.textBaseline='middle';c.font=`${px}px monospace`;c.fillText(t,x,y);
 }
 function base(c,color='#102a30'){c.fillStyle=color;c.fillRect(0,0,c.canvas.width,c.canvas.height);}
 const positions=Object.fromEntries(SCREENS.map(v=>[v.id,v]));
 function screen(id,draw){const v=positions[id];display(v.p,v.w,v.h,draw);}
 screen('ammeter',c=>{
  const r=read(),w=c.canvas.width,ht=c.canvas.height;base(c);
  text(c,`mV  [${r.reference}]`,30,29,29);
  text(c,signed(r.shuntV*1000,2),w-35,107,92,'#bff5db','right');
  text(c,`SET NOM ${signed(r.setCurrentA,5)} A`,30,181,29);
  text(c,!r.output?'OFF':r.hold?'HOLD':'DC',w-30,181,27,'#f6d580','right');
  // A live zero-centred current bar, not a phase animation.
  c.strokeStyle='#719894';c.lineWidth=3;c.beginPath();c.moveTo(40,217);c.lineTo(w-40,217);c.stroke();
  for(let j=0;j<=10;j++){const x=40+(w-80)*j/10;c.beginPath();c.moveTo(x,210);c.lineTo(x,225);c.stroke();}
  const x=40+(w-80)*(1+r.shuntV/1.5)/2;c.fillStyle='#f6d580';c.fillRect(x-4,205,8,23);
 });
 screen('sourceInfo',c=>{
  const r=read(),w=c.canvas.width;base(c);
  text(c,`SLEW ${r.slewAps.toFixed(3)} A/s`,24,29,32);
  text(c,`${signed(r.sourceV,3)} V  Ts ${r.temperatureC.toFixed(1)} °C`,w-24,75,27,'#a6d9ef','right');
 });
 screen('fluxmeter',c=>{
  const r=read(),w=c.canvas.width;base(c,'#142932');
  text(c,'X / mm',30,30,31,'#acd3ec');
  text(c,r.overload?'OVERLOAD':r.offScale?'OFF SCALE':signed(r.spotMM,2),w-28,116,99,r.overload?'#ffbf80':'#f5dda0','right');
  text(c,`INPUT ${signed(r.inputV*1e6,1)} µV   t ${r.at.toFixed(2)} s`,30,201,31);
  text(c,r.input,w-28,239,25,'#a6d9ef','right');
  text(c,`N2 ${r.polarity>0?'+':'−'}`,30,240,24,'#9eb7c3');
 });
 // Markings belong to wired physical standards, not an information panel.
 for(const [x,y,w,lines]of [[167,67,108,['±200.00 mV']],
  [304,67,108,['±100.00 mV','100.0 ms']],[235,111,78,['0.1000 Ω']]]){
  box(root,[w,27,10],[x,y,119],m.steel);
  box(root,[w-8,21,1],[x,y,124.5],m.white);
  lines.forEach((t,j)=>label(t,[w-15,5],[x,y+(j-(lines.length-1)/2)*8,125.2]));
  for(const dx of [-w/2+5,w/2-5]){
   const p=h.terminal(root,[x+dx,y-19,116],dx<0?m.black:gold);
   h.cable(root,[p,[x+dx,y-14,127],[x+dx,y-9,127]],m.rubber,.5);
  }
 }
 for(const id of ['outside','inside','height'])screen(id,c=>{
  const r=read();base(c);const value=r[`${id}MM`];
  text(c,`${value.toFixed(2)} mm`,c.canvas.width/2,c.canvas.height/2,33,'#e3eccd','center');
 });
 for(const [id,k]of Object.entries(KNOBS)){
  const [x,y,z]=k.p;cylinder(root,3,7,[x,y,z-4],m.metal);
  const knob=st.knob(root,k.p,k.r,'z');knobs[id]=knob;st.register(id,knob,['turn']);
  const pointer=knob.children.at(-1);pointer.position.x=k.r*.55;pointer.scale.x=.42;
  label(k.label,[k.gauge?50:id==='trim'?66:75,k.gauge?5:7],[x,y+k.r+13,k.gauge?8.5:114.4]);
  if(['current','fine','slew'].includes(id))label(`${k.rate.toFixed(id==='fine'?3:2)} ${k.unit}`,[91,5.5],[x,y+k.r+5.6,114.5]);
 }
 for(const [id,b]of Object.entries(BUTTONS)){
  box(root,[b.w+4,b.h+4,2],[b.p[0],b.p[1],114.9],m.metal);
  const g=new THREE.Group();g.position.set(...b.p);root.add(g);box(g,[b.w,b.h,6],[0,0,0],m.black);st.register(id,g,['press']);
  const tex=texture(Math.round(b.w*6),Math.round(b.h*6),()=>{});const face=panel(g,[b.w-3,b.h-3],[0,0,3.1],tex);if(face)face.castShadow=false;buttons[id]=tex;
  label(b.label,[b.w+10,5.6],[b.p[0],b.p[1]+b.h/2+6.2,114.4]);
 }
 for(const [id,x,w]of [['trim',47,59],['distance',135,64],['yaw',235,70]])display([x,-85,116.5],w,8,c=>{
  const r=read();base(c);const txt=id==='trim'?`${signed(r.trimUV,2)} µV`:id==='distance'?`${r.distanceMM.toFixed(1)} mm`:`${signed(r.yawDeg,1)} °`;
  text(c,txt,c.canvas.width/2,c.canvas.height/2,25,'#e3eccd','center');
 });
 // FIXTURES_AND_OPTICS
 // Rigid sample tray, with saddle contacts in the two unwound angular gaps.
 box(root,[382,240,8],[-215,-256,4],navy);
 st.ring(root,RING.inner,RING.outer,s.coil.height*1000,RING.center,m.metal,'z');
 for(const sign of [-1,1]){
  box(root,[7,1.5,14],[-230+sign*RING.radius,-211,15],m.black);
  st.bolt(root,[-230+sign*(RING.radius+10),-215,9],2);
 }
 const outerJaws=[],innerJaws=[],heightJaws=[];
 box(root,[130,1.8,4],[-230,-207,77],m.steel);
 box(root,[98,1.8,2],[-230,-207,16],m.steel);
 box(root,[4,1.8,63],[-168,-203.5,43],m.steel);
 for(const sign of [-1,1]){
  const outer=new THREE.Group();root.add(outer);outerJaws.push([sign,outer]);
  box(outer,[3,1.8,27],[sign*1.5,0,13.5],m.steel);
  const inner=new THREE.Group();root.add(inner);innerJaws.push([sign,inner]);
  box(inner,[1.2,1.8,19],[-sign*.6,0,-9.5],m.steel);
  const axial=new THREE.Group();root.add(axial);heightJaws.push([sign,axial]);
  box(axial,[14.8,1.8,1.2],[7.1,0,sign*.6],m.steel);
 }
 for(const [x,y]of [[-290,-246],[-175,-246]]){
  cylinder(root,2.5,70,[x,y,43],m.steel);
  box(root,[8,8,4],[x,y,10],m.black);
 }
 h.cable(root,[[-290,-246,78],[-290,-207,78]],m.steel,1.3);
 h.cable(root,[[-175,-246,78],[-175,-207,78]],m.steel,1.3);
 function winding(turns,start,end,material){
  const points=[];
  for(let j=0;j<=turns*20;j++){
   const f=j/(turns*20),a=start+(end-start)*f,p=2*Math.PI*turns*f;
   const rr=RING.radius+1.85*Math.sign(Math.cos(p))*Math.abs(Math.cos(p))**.28;
   const z=42+20.85*Math.sign(Math.sin(p))*Math.abs(Math.sin(p))**.28;
   points.push(new THREE.Vector3(-230+rr*Math.cos(a),-207+rr*Math.sin(a),z));
  }
  st.mesh(root,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),turns*20,.16,6,false),material);
  return [points[0].toArray(),points.at(-1).toArray()];
 }
 const primary=winding(s.coil.N1,.12,Math.PI-.12,red),secondary=winding(s.coil.N2,Math.PI+.12,2*Math.PI-.12,gold);
 let sourceLead=primary[0],auxiliary;
 if(s.instrument.hardening){
  const [cx,cy,cz]=AIR.center;
  cylinder(root,15.5,58,AIR.center,m.black,'x');
  st.ring(root,20.7,21.2,52,AIR.center,cream,'x');
  for(const sign of [-1,1]){
   box(root,[3,9,14.5],[cx+sign*28,cy,15.25],m.black);
   st.bolt(root,[cx+sign*28,cy+9,9],1.8);
  }
  function airWinding(primarySide,material){
   const layers=primarySide?AIR.primaryLayers:AIR.secondaryLayers;
   const turns=primarySide?AIR.primaryTurns:AIR.secondaryTurns,n=turns/layers;
   const radius=primarySide?AIR.primaryRadius:AIR.secondaryRadius;
   const pitch=primarySide?AIR.primaryLayerPitch:AIR.secondaryLayerPitch;
   const wire=1000*(primarySide?AIR.primaryWireRadius:AIR.secondaryWireRadius);
   const ends=[];
   for(let layer=0;layer<layers;layer++){
    const rr=1000*(radius+(layer-(layers-1)/2)*pitch),points=[];
    for(let j=0;j<=n*16;j++){
     const f=j/(n*16),a=2*Math.PI*n*f,x=cx+(layer%2?1:-1)*(f-.5)*AIR.length*1000;
     points.push(new THREE.Vector3(x,cy+rr*Math.cos(a),cz+rr*Math.sin(a)));
    }
    st.mesh(root,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),n*16,wire,6,false),material);
    if(layer>0)h.cable(root,[ends.at(-1),points[0].toArray()],material,wire);
    ends.push(points[0].toArray(),points.at(-1).toArray());
   }
   return [ends[0],ends.at(-1)];
  }
  const ap=airWinding(true,red);auxiliary=airWinding(false,gold);
  const tails=ap.map(p=>[cx+34,p[1],p[2]]);
  for(let j=0;j<2;j++)h.cable(root,[ap[j],tails[j]],red,AIR.primaryWireRadius*1000);
  sourceLead=tails[0];
  h.cable(root,[primary[0],[-153,-238,71],[-145,-257,72],[-68,-257,72],
   [-64,-214,58],tails[1]],red,1.1);
 }
 const p1=h.terminal(root,[-130,-64,115],red),p2=h.terminal(root,[-85,-64,115],m.black);
 label('I +',[20,4],[-130,-85,114.4]);label('I −',[20,4],[-85,-85,114.4]);
 h.cable(root,[sourceLead,...(auxiliary?[[-61,-196,60],[-64,-159,76]]:[[-150,-178,74]]),
  [-151,-135,78],[-144,-113,134],[-131,-93,137],p1],red,1.1);
 h.cable(root,[primary[1],[-298,-195,35],[-305,-127,32],[-305,-113,136],[-202,-108,143],[-85,-104,139],p2],m.rubber,1.1);
 const sec=h.terminal(root,[360,-67,115],gold);label('N2 IN',[35,4],[360,-85,114.4]);
 h.cable(root,[secondary[0],[-295,-195,32],[-277,-145,25],[-20,-126,20],[418,-131,20],[424,-110,134],[365,-100,136],sec],m.rubber,.95);
 h.cable(root,[secondary[1],[-152,-213,35],[-120,-146,26],[-20,-130,21],[421,-135,23],[427,-112,136],[369,-98,139],[sec[0]+2,sec[1],sec[2]]],gold,.7);
 if(auxiliary){
  for(let j=0;j<2;j++)h.cable(root,[auxiliary[j],[-55+j*3,-224,70],[-30+j*3,-144,66],
   [414+j*3,-140,60],[429+j*3,-110,144],[372+j*3,-98,145],[sec[0]+4+j*2,sec[1],sec[2]]],j?m.rubber:gold,.65);
 }
 label('N1 300   /   N2 150',[216,5],[-280,-265,8.3],'#f0ead4');
 if(s.instrument.hardening){
  label('Np 600 / Ns 2400',[117,5],[-104,-265,8.3],'#f0ead4');
 }
 box(root,[390,158,8],[185,-226,4],navy);
 for(const x of [26,344]){
  box(root,[4,134,5],[x,-221,11],m.steel);
  for(const y of [-282,-152])box(root,[12,5,9],[x,y,14],m.black);
 }
 const screenMount=new THREE.Group();root.add(screenMount);
 box(screenMount,[348,4,30],[0,2.1,0],m.black);
 const scaleTex=texture(2048,180,c=>{
  c.fillStyle='#f0f2e9';c.fillRect(0,0,2048,180);c.strokeStyle='#30484a';c.fillStyle='#30484a';
  for(let x=-170;x<=170;x++){
   const px=(x+170)/340*2048;c.beginPath();c.moveTo(px,30);c.lineTo(px,x%10===0?112:75);c.stroke();
   if(x%20===0)text(c,String(x),px,144,29,'#30484a','center');
  }
 });
 panel(screenMount,[340,27],[0,0,0],scaleTex,'y');
 const spotMat=st.mat('#ed4434',0,.4);spotMat.emissive=new THREE.Color('#ee2518');
 const spot=st.mesh(screenMount,new THREE.SphereGeometry(.65,16,8),spotMat,[0,-.7,0]);
 const mirrorMount=new THREE.Group();mirrorMount.position.set(...OPTICAL.mirror);root.add(mirrorMount);
 cylinder(root,8,13,[185,-267,22.5],m.black);
 cylinder(root,1.5,24,[185,-267,35],m.steel);
 box(mirrorMount,[20,1,14],[0,0,0],m.steel);
 cylinder(root,5,22,[143,-267,43],red,'x');cylinder(root,2,1,[154.5,-267,43],m.black,'x');
 const beamMaterial=st.mat('#ed4839',0,.5);
 function beam(){
  const g=new THREE.CylinderGeometry(.23,.23,1,10);g.rotateX(Math.PI/2);
  return st.mesh(root,g,beamMaterial);
 }
 const incoming=beam(),outgoing=beam();
 function aim(mesh,a,b){
  const p=new THREE.Vector3(...a),q=new THREE.Vector3(...b),d=q.clone().sub(p);
  mesh.position.copy(p.add(q).multiplyScalar(.5));mesh.scale.z=d.length();
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),d.normalize());
 }
 label('X / mm',[334,6],[185,-298,8.3],'#e8eef0');
 function drawButton(tex,str,on=false){if(!tex)return;const c=tex.canvas.getContext('2d');base(c,on?'#275c4b':'#24333e');text(c,str,c.canvas.width/2,c.canvas.height/2,Math.min(47,c.canvas.height*.56),on?'#d7ffd9':'#edf2e7','center');tex.texture.needsUpdate=true;}
 function update(){
  for(const [id,k]of Object.entries(KNOBS))h.spin(knobs[id],-2*Math.PI*s.knobs[k.link??id]/k.rate);
  for(const [sign,g]of outerJaws)g.position.set(-230+sign*s.knobs.outside/2,-207,48);
  for(const [sign,g]of innerJaws)g.position.set(-230+sign*s.knobs.inside/2,-207,36);
  for(const [sign,g]of heightJaws)g.position.set(-230+RING.radius,-203.5,42+sign*s.knobs.height/2);
  const b={output:s.output?'ON':'OFF',hold:s.hold?'HOLD':'TRACK',reference:s.reference,input:s.input,zero:'ZERO Q',plus:'+ REF',minus:'− REF',polarity:s.polarity>0?'+':'−'};
  for(const [id,tex]of Object.entries(buttons))drawButton(tex,b[id],id==='output'?s.output:id==='input'&&s.input==='COIL');
  const psi=s.knobs.yaw*Math.PI/180,L=s.knobs.distance;
  screenMount.position.set(185,-267+L,43);screenMount.rotation.z=psi;
  mirrorMount.rotation.z=Math.PI/4-s.optics.theta;
  const x=opticalSpot(s.optics.theta,L,s.knobs.yaw);
  spot.visible=Math.abs(x)<=OPTICAL.halfWidth;spot.position.x=x;
  const hit=[185+x*Math.cos(psi),-267+L+x*Math.sin(psi),43];
  aim(incoming,[155,-267,43],OPTICAL.mirror);
  outgoing.visible=spot.visible;if(spot.visible)aim(outgoing,OPTICAL.mirror,hit);
  for(const d of displays){d.draw(d.tex.canvas.getContext('2d'));d.tex.texture.needsUpdate=true;}
 }
 return {...st,render(view){update();st.render(view);},audit(){return {...s.physicsData,...clearanceAudit(s.physicsData.max_recorded_penetration)};}};
}
