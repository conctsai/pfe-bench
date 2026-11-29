import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {S,direction,stopPositions,mechanicalAudit} from './light-scattering-geometry.js';

export function makeScatteringRenderer(canvas,state,renderSize,read) {
 const stage=createStage(canvas,{renderSize}),h=hardware(stage);
 const {root,box,cylinder,ring,texture,panel,materials:m}=stage;
 const blue=stage.mat('#254559',.45,.38),cream=stage.mat('#e4e7df',.08,.62);
 const red=stage.mat('#a73731',.32,.38),gold=stage.mat('#bc9b50',.68,.3);
 const glass=stage.mat('#b4dfe1',.08,.2);glass.transparent=true;glass.opacity=.22;glass.depthWrite=false;
 const water=stage.mat('#b5dbe2',0,.18);water.transparent=true;water.opacity=.16;water.depthWrite=false;
 const beamMat=new THREE.MeshBasicMaterial({color:'#ff5147',transparent:true,opacity:.6,depthWrite:false});
 const lamp=stage.mat('#3e4540',.1,.4),recLamp=stage.mat('#49352d',.1,.4);
 const print=(s,size,pos,color='#263f49',parent=root)=>h.print(parent,s,size,pos,color);
 box(root,S.bench.size,S.bench.center,m.bench);
 h.housing(root,[552,546,14],[291,50,13],blue,9);
 box(root,[547,541,2],[291,50,21],m.black);
 // Tapped breadboard holes, not enlarged particles in the optical specimen.
 for(let x=39;x<558;x+=25)for(let y=-197;y<316;y+=25)cylinder(root,1.3,.3,[x,y,22.2],m.ink);
 const [sx,sy,z]=S.sample;
 function guideArc(inner,outer,height,z,material){
  const a=-20*Math.PI/180,b=-140*Math.PI/180,shape=new THREE.Shape();
  shape.absarc(0,0,outer,a,b,true);shape.lineTo(inner*Math.cos(b),inner*Math.sin(b));
  shape.absarc(0,0,inner,b,a,false);shape.closePath();
  const g=new THREE.ExtrudeGeometry(shape,{depth:height,bevelEnabled:false,curveSegments:96});
  g.translate(0,0,-height/2);stage.mesh(root,g,material,[sx,sy,z]);
 }
 guideArc(184,214,5,24.7,m.metal);
 guideArc(189,209,1,27.4,m.black);
 const scale=texture(1024,1024,c=>{
  c.clearRect(0,0,1024,1024);c.strokeStyle='#d7e1dc';c.fillStyle='#e0e8e3';
  for(let deg=20;deg<=140;deg+=1){
   const a=deg*Math.PI/180,major=deg%10===0,rr=deg%5===0?218:222;
   c.lineWidth=major?2.5:1;c.beginPath();
   c.moveTo(512+rr/245*512*Math.cos(a),512+rr/245*512*Math.sin(a));
   c.lineTo(512+229/245*512*Math.cos(a),512+229/245*512*Math.sin(a));c.stroke();
   if(major){c.font='22px monospace';c.textAlign='center';c.textBaseline='middle';c.fillText(String(deg),512+239/245*512*Math.cos(a),512+239/245*512*Math.sin(a));}
  }
 });
 const scalePanel=panel(root,[490,490],[sx,sy,28],scale);
 if(scalePanel){scalePanel.material.transparent=true;scalePanel.material.depthWrite=false;scalePanel.castShadow=false;scalePanel.userData.ignoreRay=true;}
 // Tangential end-stop contact exactly matches the rectangular carriage travel.
 for(const p of stopPositions()){
  cylinder(root,S.stopRadius,16,[sx+p[0],sy+p[1],31],gold);
  stage.bolt(root,[sx+p[0],sy+p[1],39.5],2.5);
 }
 cylinder(root,42,10,[sx,sy,27.3],m.black);
 ring(root,26,39,9,[sx,sy,36.8],m.metal,'z');
 cylinder(root,39,12,[sx,sy,48],blue);
 cylinder(root,23,40,[sx,sy,74],m.black);
 cylinder(root,29,3,[sx,sy,95.5],m.metal);
 ring(root,27,28,50,[sx,sy,122],glass,'z');
 cylinder(root,26.7,46,[sx,sy,121],water);
 ring(root,5,6,42,[sx,sy,121],glass,'z');
 cylinder(root,4.9,39,[sx,sy,119.5],water);
 cylinder(root,7.8,6,[sx,sy,145],m.black);
 ring(root,26,30,3,[sx,sy,147],m.metal,'z');
 print('SEALED VIAL',[71,8],[sx,sy+49,23]);
 // Incident wave vector is +X; cylindrical index-matching bath avoids a
 // plane-window angle conversion. The collection lens remains on the same ray.
 for(const x of [80,180]){
  box(root,[35,47,8],[x,sy,27],m.metal);
  cylinder(root,7,70,[x,sy,66],m.metal);
 }
 cylinder(root,23,164,[132,sy,z],blue,'x');
 ring(root,9,24,5,[216,sy,z],m.black,'x');
 cylinder(root,8.5,1,[219,sy,z],glass,'x');
 print('He–Ne   632.8 nm',[143,11],[132,sy,150],'#e1e7dd');
 const shutterPivot=new THREE.Group();shutterPivot.position.set(242,sy-17,z);root.add(shutterPivot);
 cylinder(root,4,96,[242,sy-17,74],m.metal);
 box(shutterPivot,[3,34,32],[0,17,0],m.black);
 print('SHUTTER',[68,7],[243,sy-43,23],'#d9e3de');
 box(root,[38,61,87],[551,sy,71.5],m.black);
 cylinder(root,17,18,[536,sy,z],m.black,'x');
 cylinder(root,12,1,[526.5,sy,z],m.ink,'x');
 print('BEAM DUMP',[66,8],[547,sy-48,23],'#d9e3de');
 const incoming=cylinder(root,.65,307,[373.5,sy,z],beamMat,'x');incoming.castShadow=false;
 const arm=new THREE.Group();arm.position.set(sx,sy,0);root.add(arm);
 box(arm,[14,16,8],[44,0,37],blue);
 box(arm,[164,16,8],[130,0,37],blue);
 box(arm,[30,20,8],[198,0,31.9],m.black);
 box(arm,[11,1.4,.6],[225,0,29.5],red);
 cylinder(arm,8,65,[193,0,73.5],m.metal);
 h.housing(arm,[72,48,40],[193,0,z],blue,4);
 cylinder(arm,15,20,[147,0,z],m.black,'x');
 ring(arm,10,15.5,3,[137,0,z],gold,'x');
 cylinder(arm,9.8,.7,[135.7,0,z],glass,'x');
 // Analyzer behind the collection lens selects a single polarization.
 ring(arm,11,16,4,[159,0,z],m.black,'x');
 print('16-MODE APD',[66,9],[193,0,z+21.5],'#e0e9df',arm);
 const collected=cylinder(arm,.35,107,[82,0,z],beamMat,'x');collected.castShadow=false;
 const connection=h.cable(root,[[500,-90,126],[543,-115,63],[586,-83,37],[608,-70,81]],m.rubber,2.5);
 let cableAngle=null;
 const plaque=texture(1200,160,c=>{
  c.fillStyle='#dfe6dc';c.fillRect(0,0,1200,160);c.fillStyle='#213e49';
  c.font='bold 37px sans-serif';c.fillText('DLS–16  /  ANGLE-RESOLVED LIGHT SCATTERING',24,49);
  c.font='29px monospace';c.fillText('λ₀ 632.8 nm    n 1.3330    T 298.15 K    HOMODYNE',24,96);
  c.font='26px sans-serif';c.fillText('Dilute monodisperse suspension  •  16 independent spatial modes  •  no local oscillator',24,140);
 });
 panel(root,[490,65.33],[291,245,23.2],plaque);
 print('MOTOR GONIOMETER   30° — 130°     •     APERTURE 10 µs',[464,12],[292,-198,23.2],'#e1e8df');

 h.housing(root,S.console.size,S.console.center,blue,11);
 const top=S.console.top;
 box(root,[504,462,2],[863,0,top+1],cream);
 print('DLS–16   /   DIGITAL INTENSITY CORRELATOR',[454,10],[863,215,top+2.3]);
 const knobs={};
 const labels={angle:['ANGLE θ','10 deg/rev'],period:['Δt SAMPLE','0.05 ms/rev'],
  cursorA:['CURSOR A','8 bins/rev'],cursorB:['CURSOR B','8 bins/rev'],review:['TRACE PAGE','2048 pts/rev']};
 for(const [id,[name,pitch]] of Object.entries(labels)){
  const p=S.controls[id];ring(root,16,19,3,[p[0],p[1],top+3.5],m.metal,'z');
  knobs[id]=h.dialKnob(root,p,16);stage.register(id,knobs[id],['turn']);
  print(name,[92,8],[p[0],p[1]+31,top+2.4]);
  print(pitch,[93,7],[p[0],p[1]-33,top+2.4]);
 }
 for(const [id,name,color] of [['power','POWER',m.black],['shutter','SHUTTER',blue],['record','REC / HOLD',red],['clear','CLEAR',m.black]]){
  const p=S.controls[id];cylinder(root,11,2,[p[0],p[1],top+3],m.metal);
  cylinder(root,3,4,[p[0],p[1],top+5],m.black);
  const cap=cylinder(root,8.5,5,p,color);stage.register(id,cap,['press']);
  print(name,[99,8],[p[0],p[1]-18,top+2.3]);
 }
 cylinder(root,3,1,[705,-199,top+3],lamp);cylinder(root,3,1,[945,-199,top+3],recLamp);
 const {size:[w,ht],center:p}=S.screen;
 box(root,[w+10,ht+10,5],[p[0],p[1],p[2]-3.2],m.black);
 box(root,[w+3,ht+3,.8],[p[0],p[1],p[2]-.8],m.metal);
 const lcd=texture(1600,1000,()=>{}),screen=panel(root,[w,ht],p,lcd);
 if(screen)screen.castShadow=false;
 let last='',maxPenetration=0;
 function sync(){
  arm.rotation.z=-state.angleDeg*Math.PI/180;
  shutterPivot.rotation.z=state.shutter?Math.PI/2:0;
  incoming.visible=state.power;incoming.scale.x=state.shutter?1:22/307;
  incoming.position.x=state.shutter?373.5:231;
  collected.visible=state.power&&state.shutter;
  for(const [id,k] of Object.entries(knobs))h.spin(k,-2*Math.PI*state.winding[id]+Math.PI/2);
  lamp.color.set(state.power?'#79d6b1':'#3e4540');recLamp.color.set(state.recording?'#fa8058':'#49352d');
  if(cableAngle!==state.angleDeg){
   const d=direction(state.angleDeg),start=[sx+230*d[0],sy+230*d[1],z];
   const points=[start,[start[0]+32,start[1]-24,74],[579,-86,34],[598,-72,53],[608,-70,81]];
   connection.geometry.dispose();connection.geometry=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p))),64,2.5,10,false);
   cableAngle=state.angleDeg;
  }
  const r=read(),key=JSON.stringify(r);
  if(lcd&&key!==last){drawScatteringScreen(lcd.canvas.getContext('2d'),r);lcd.texture.needsUpdate=true;last=key;}
  maxPenetration=Math.max(maxPenetration,mechanicalAudit(state.angleDeg).penetration,
   ...Object.values(knobs).map(k=>Math.max(0,top+5-(k.position.z-3.5))));
 }
 const baseRender=stage.render;sync();
 return {...stage,render(view){sync();baseRender(view);},audit(){
  const a=mechanicalAudit(state.angleDeg);
  return {max_recorded_penetration:maxPenetration,detector_angle_deg:state.angleDeg,
   carriage_stop_clearance_mm:a.stopClearanceMm,console_clearance_mm:a.consoleClearanceMm,
   lens_cell_clearance_mm:a.lensCellClearanceMm,
   scope:'mm: rotating carriage vs cylindrical hard stops and detector swept housing vs console; lens vs cell; encoder mounting clearance. Intentional joints: pivot, guide, posts, housing, optical windows and cable connectors.'};
 }};
}

export function drawScatteringScreen(c,r){
 c.fillStyle=r.power?'#071c28':'#1b2b32';c.fillRect(0,0,1600,1000);
 const text=(s,x,y,size=29,color='#d7ece5',align='left',bold=false)=>{
  c.fillStyle=color;c.font=`${bold?'bold ':''}${size}px ${bold?'sans-serif':'monospace'}`;
  c.textAlign=align;c.textBaseline='alphabetic';c.fillText(s,x,y);
 };
 if(!r.power){
  text('DLS–16  /  HOMODYNE CORRELATOR',800,416,53,'#91a6a8','center',true);
  text('POWER OFF',800,516,40,'#7d969a','center');
  text('16 spatial channels  •  angle-resolved collection',800,581,30,'#7d969a','center');return;
 }
 const cyan='#69e0d2',orange='#ffca78',muted='#8bb0b3';
 c.fillStyle='#214955';c.fillRect(0,0,1600,78);
 text('HOMODYNE  /  INTENSITY CORRELATOR',28,53,36,'#e9f5e9','left',true);
 text(`${r.recording?'REC':r.sampleCount?'HOLD':'READY'}  ${r.sampleCount}/${r.capacity}`,1570,52,32,r.recording?orange:cyan,'right');
 text(`θ ${r.angleDeg.toFixed(1)}°`,38,137,43,cyan);
 text(`λ₀ ${r.wavelengthNm.toFixed(1)} nm   n ${r.mediumIndex.toFixed(4)}`,367,134,35);
 text(`ACQ ${r.acquisitionS.toFixed(4)} s`,1560,134,34,orange,'right');
 text(`Δt ${r.periodMs.toFixed(3)} ms   APERTURE ${r.apertureUs.toFixed(0)} µs   ${r.channels} SPECKLES`,38,189,29,muted);
 text(r.shutter?'SHUTTER OPEN':'SHUTTER CLOSED',1560,189,28,r.shutter?cyan:orange,'right');
 text('g₂ − 1   /   measured pairs',90,242,29,cyan);
 text('log y',969,242,23,muted,'right');
 const x0=92,y0=266,w=870,ht=335,maxMs=128*r.periodMs;
 const X=ms=>x0+w*ms/maxMs, Y=v=>y0+ht*(Math.log(1.2)-Math.log(v))/Math.log(1.2/.003);
 c.strokeStyle='#34505c';c.lineWidth=1;
 for(const v of [1,.3,.1,.03,.01,.003]){
  const y=Y(v);c.beginPath();c.moveTo(x0,y);c.lineTo(x0+w,y);c.stroke();text(String(v),78,y+7,23,muted,'right');
 }
 for(let i=0;i<=4;i++){
  const x=x0+w*i/4;c.beginPath();c.moveTo(x,y0);c.lineTo(x,y0+ht);c.stroke();
  text((maxMs*i/4).toFixed(1),x,y0+ht+29,23,muted,'center');
 }
 text('delay / ms',x0+w,y0+ht+61,23,muted,'right');
 c.save();c.beginPath();c.rect(x0,y0,w,ht);c.clip();
 c.strokeStyle=cyan;c.lineWidth=2;c.beginPath();let connected=false;
 for(const p of r.curve){
  if(p.excess===null || p.excess<=0){connected=false;continue;}
  const x=X(p.tauMs),y=Y(p.excess);if(connected)c.lineTo(x,y);else c.moveTo(x,y);connected=true;
 }c.stroke();
 for(const p of r.curve)if(p.excess>0){c.fillStyle=cyan;c.fillRect(X(p.tauMs)-1.7,Y(p.excess)-1.7,3.4,3.4);}
 for(const [p,col] of [[r.a,cyan],[r.b,orange]]){
  c.strokeStyle=col;c.lineWidth=1.6;c.setLineDash([8,6]);c.beginPath();c.moveTo(X(p.tauMs),y0);c.lineTo(X(p.tauMs),y0+ht);c.stroke();c.setLineDash([]);
  if(p.excess>0){c.fillStyle=col;c.beginPath();c.arc(X(p.tauMs),Y(p.excess),5,0,2*Math.PI);c.fill();}
 }c.restore();
 if(!r.sampleCount)text('NO RECORDED INTENSITIES',525,427,31,muted,'center');
 for(const [p,name,col,yy] of [[r.a,'A',cyan,274],[r.b,'B',orange,460]]){
  text(`CURSOR ${name}   bin ${p.lag}`,1030,yy,30,col,'left',true);
  text('τ',1030,yy+49,29,muted);text(p.tauMs.toFixed(3)+' ms',1560,yy+49,38,col,'right');
  text('g₂−1',1030,yy+96,29,muted);text(p.excess===null?'—':p.excess.toFixed(5),1560,yy+96,40,col,'right');
  text('PAIRS',1030,yy+139,25,muted);text(String(p.pairs),1560,yy+139,28,col,'right');
 }
 text('CH 01  /  RELATIVE INTENSITY',91,713,28,cyan);
 const tx=92,ty=736,tw=950,th=164,peak=r.trace.reduce((m,p)=>Math.max(m,p.voltage),0),vmax=Math.max(1,Math.ceil(peak));
 c.strokeStyle='#34505c';c.strokeRect(tx,ty,tw,th);text(vmax+' V',78,ty+12,23,muted,'right');text('0',78,ty+th,23,muted,'right');
 c.strokeStyle='#cfdeec';c.lineWidth=2;c.beginPath();
 r.trace.forEach((p,i)=>{const x=tx+tw*i/Math.max(1,r.trace.length-1),y=ty+th*(1-p.voltage/vmax);if(i)c.lineTo(x,y);else c.moveTo(x,y);});c.stroke();
 if(r.trace.length){text(r.trace[0].timeMs.toFixed(2),tx,931,23,muted);text(r.trace.at(-1).timeMs.toFixed(2)+' ms',tx+tw,931,23,muted,'right');}
 text(`MEAN ${r.meanV===null?'—':r.meanV.toFixed(4)} V`,1084,669,27,muted);
 text('SPATIAL MODES',1202,713,26,muted);
 for(let j=0;j<16;j++){
  const v=r.speckles?.[j],b=v===undefined||v===null?0:1-Math.exp(-v/.55);
  c.fillStyle=`rgb(${Math.round(18+180*b)},${Math.round(47+198*b)},${Math.round(60+178*b)})`;
  c.fillRect(1210+(j%4)*49,738+Math.floor(j/4)*45,43,39);
 }
 text(`ADC CLIPS ${r.clipped}`,1094,933,23,r.clipped?orange:muted);
 c.fillStyle='#183641';c.fillRect(0,960,1600,40);
 text(r.status,28,988,24,cyan);text(`CLOCK ${r.clockS.toFixed(4)} s`,1570,988,24,muted,'right');
}
