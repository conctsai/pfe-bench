import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,mechanicalAudit} from './scanning-geometry.js';
import {decodeX,decodeY} from './scanning-physics.js';
export {FRONT,fieldView,driveView,scopeView,conditionsView,opticalView} from './scanning-geometry.js';
const signed=(x,n)=>(x<0?'−':'+')+Math.abs(x).toFixed(n);

export function makeScanningRenderer(canvas,s,renderSize=[2560,1440],read){
 const stage=createStage(canvas,{renderSize}),h=hardware(stage);
 const {root,materials:m,box,cylinder,ring,panel,texture}=stage;
 const navy=stage.mat('#284b60',.4,.45),cream=stage.mat('#e9e3cf',.05,.75);
 const copper=stage.mat('#9e613c',.7,.3),green=stage.mat('#25544b',.3,.4);
 const glass=stage.mat('#8eaeb4',.45,.15);glass.transparent=true;glass.opacity=.40;
 const glow=stage.mat('#80ff87',0,.2);glow.emissive=new THREE.Color('#32d352');
 const beamMat=new THREE.MeshBasicMaterial({color:'#48d97b',transparent:true,opacity:0,depthWrite:false});
 const exitBeamMat=beamMat.clone();
 const knobs={},buttons={},displays=[];
 const label=(text,size,pos,color='#263b46')=>h.print(root,text,size,pos,color);
 box(root,G.bench.size,G.bench.center,m.bench);
 box(root,[1120,14,30],[555,333,-6],m.black);
 function enclosure(x,y,w,d,top,title){
  h.housing(root,[w,d,top-6],[x,y,(top+6)/2],navy,8);
  box(root,[w-6,d-6,1.2],[x,y,top+.6],cream);
  label(title,[w-25,10],[x,y+d/2-8,top+1.3]);
 }
 enclosure(160,-94,274,266,90,'MAGNET SUPPLY  /  HALL');
 enclosure(470,-85,282,280,90,'PIEZO RAMP GENERATOR  ·  0–100 V');
 enclosure(875,-43,442,348,106,'XY STORAGE OSCILLOSCOPE  /  PMT');
 function display(center,size,width,draw){
  box(root,[size[0]+7,size[1]+7,4],[center[0],center[1],center[2]-2.2],m.black);
  const tex=texture(width,Math.round(width*size[1]/size[0]),()=>{});
  if(tex){const p=panel(root,size,center,tex);p.castShadow=false;displays.push({tex,draw});}
 }
 function lcd(c){const {width:w,height:hh}=c.canvas;c.fillStyle='#c9dfc0';c.fillRect(0,0,w,hh);c.fillStyle='#203b32';c.textAlign='left';c.textBaseline='middle';return {w,hh};}
 display(G.panels.field,[238,90],1200,(c,r)=>{
  const {w,hh}=lcd(c);c.font=`600 ${hh*.115}px sans-serif`;
  c.fillText('HALL VOLTAGE  /  mV',w*.04,hh*.12);
  c.font=`600 ${hh*.27}px monospace`;c.fillText(signed(r.hallMv,3),w*.05,hh*.38);
  c.font=`${hh*.19}px monospace`;c.fillText('I  '+signed(r.currentA,3)+' A',w*.05,hh*.65);
  c.font=`${hh*.091}px sans-serif`;c.fillText((s.magnet?'COIL ON':'COIL OFF')+'   '+(s.reverse?'REVERSE':'FORWARD')+'   native 0.001 mV',w*.04,hh*.90);
 });
 display(G.panels.drive,[248,82],1200,(c,r)=>{
  const {w,hh}=lcd(c);c.font=`600 ${hh*.105}px sans-serif`;
  c.fillText('CAPACITIVE DISPLACEMENT  /  nm',w*.035,hh*.12);
  c.font=`600 ${hh*.255}px monospace`;c.fillText(r.displacementNm.toFixed(1),w*.04,hh*.36);
  c.font=`${hh*.13}px monospace`;c.fillText('HV '+r.driveV.toFixed(2)+' V   '+(s.run?'SCANNING':'STOPPED'),w*.04,hh*.60);
  c.font=`${hh*.10}px monospace`;c.fillText('BIAS '+s.bias.toFixed(1)+'  SPAN '+s.span.toFixed(1)+' V  T '+s.period.toFixed(2)+' s',w*.035,hh*.78);
  c.fillText('POL '+s.analyzer.toFixed(1)+' deg',w*.035,hh*.93);
 });
 display(G.panels.scope,[404,218],1800,(c,r)=>drawScope(c,r,s));

 for(const [id,g] of Object.entries(G.controls)){
  if(g.type==='press'){
   cylinder(root,10,1.2,[g.point[0],g.point[1],92],m.metal);
   const b=cylinder(root,8,4,g.point,id==='run'?green:m.black);
   stage.register(id,b,['press']);buttons[id]=b;
   label(g.label,[56,7.5],[g.point[0],g.point[1]+17,91.4]);
  }else{
   const radius=id==='current'?19:id.startsWith('cursor')?20:16;
   const knob=h.dialKnob(root,g.point,radius);knobs[id]=knob;
   stage.register(id,knob,['turn']);
   label(g.label,[id.startsWith('cursor')?108:79,8],[g.point[0],g.point[1]-30,g.point[2]-4.6]);
  }
 }
 label('0–2 A',[60,7],[235,-209,91.4]);

 // Fixed optical rail: no focal-plane screen, ocular, travelling microscope or ring readout.
 box(root,[670,68,16],[363,175,22],navy);
 for(const x of [62,663])for(const y of [150,200])cylinder(root,6,14,[x,y,7],m.rubber);
 box(root,[100,120,15],[130,203,50.5],m.black);
 box(root,[100,120,15],[130,203,173.5],m.black);
 box(root,[95,24,108],[130,251,112],m.black);
 for(const z of [78,146]){
  cylinder(root,22,40,[130,175,z],m.metal);
  ring(root,22.3,32,23,[130,175,z],copper,'z');
  for(let j=-9;j<=9;j+=3)ring(root,31.8,32.4,.7,[130,175,z+j],m.black,'z');
 }
 const bulb=cylinder(root,5,10,G.sourcePoint,glow,'y');
 cylinder(root,2,20,[130,160,112],m.metal,'y');
 box(root,[18,16,77],[130,144,68.5],navy);
 label('Hg 546.075 nm  ·  B along Z',[170,10],[145,115,33]);
 // Hall bar is in the same uniform gap, with a two-mm lamp-envelope clearance.
 box(root,[3,4,.5],G.hallPoint,green);
 cylinder(root,.7,46,[130,209,112],m.metal,'y');
 box(root,[10,8,83],[130,234,70.5],m.black);
 h.cable(root,[[130,232,112],[158,239,64],[220,251,20],[275,110,15],[275,32,22]],m.rubber,1.1);
 h.cable(root,[[106,240,78],[67,260,24],[26,101,17],[46,30,23]],copper,1.6);
 function stand(x){box(root,[44,54,9],[x,175,34.5],navy);cylinder(root,5,51,[x,175,64.5],m.metal);}
 stand(248);ring(root,13,23,18,[248,175,112],m.black,'x');
 cylinder(root,12,2,[248,175,112],glass,'x');
 label('COLLIMATOR',[90,9],[248,124,33]);
 stand(335);
 const analyzer=new THREE.Group();analyzer.position.set(335,175,112);root.add(analyzer);
 ring(analyzer,16,22,6,[0,0,0],m.black,'x');
 cylinder(analyzer,15.8,.6,[0,0,0],glass,'x');
 for(const dz of [-19,19])box(analyzer,[.5,2,5],[3.2,0,dz],m.white);
 label('POLARIZER  ·  E axis',[132,9],[335,107,33]);
 // The facing coated surfaces are at x=455 and x=465+stroke, exactly as in optical phase.
 box(root,[98,64,10],[477,175,35],navy);
 cylinder(root,5,50,[454,175,65],m.metal);
 ring(root,18.4,23,4,[454,175,112],m.black,'x');
 const fixedMirror=cylinder(root,18,2,[454,175,112],glass,'x');
 const moving=new THREE.Group();root.add(moving);
 ring(moving,18.4,23,4,[466,175,112],m.metal,'x');
 const movingMirror=cylinder(moving,18,2,[466,175,112],glass,'x');
 for(const y of [151,199]){
  box(root,[52,2,24],[491,y,94],m.steel);
  box(moving,[3,4,29],[467,y,103],m.metal);
 }
 box(root,[12,60,60],[516,175,70],navy);
 cylinder(root,5,35,[490,199,112],cream,'x');
 cylinder(moving,2,14,[476,199,112],m.metal,'x');
 // Two 2 x 2 mm capacitive electrodes. The facing gap is 10 um minus the actual travel.
 box(moving,[3,8,2],[467,203,106],m.metal);
 box(moving,[3,2,2],[468.4,207,106],m.metal);
 const movingElectrode=box(moving,[.1,2,2],[469.95,207,106],copper);
 const fixedElectrode=box(root,[.1,2,2],[470.06,207,106],copper);
 box(root,[45.8,6,2],[493.01,207,106],cream);
 label('FP  d0 = 10.000 mm',[148,9],[478,120,33]);
 label('PZT + capacitive feedback',[161,8],[486,99,33]);
 h.cable(root,[[509,202,112],[551,215,73],[570,149,19],[570,55,20]],m.rubber,1.4);
 stand(625);cylinder(root,22,82,[627,175,112],m.black,'x');
 ring(root,7,19,5,[583,175,112],m.metal,'x');
 cylinder(root,7,1,[585,175,112],glass,'x');
 label('PHOTOMULTIPLIER',[132,9],[626,123,33]);
 h.cable(root,[[670,175,112],[697,175,81],[692,128,35],[704,129,83]],m.rubber,1.6);
 const beams=[];
 for(const [a,b] of [[136,238],[258,331],[339,453],[455,465],[467,581]]){
  const ray=cylinder(root,.65,b-a,[(a+b)/2,175,112],a>=467?exitBeamMat:beamMat,'x');ray.castShadow=false;ray.userData.ignoreRay=true;beams.push(ray);
 }
 // A fixed nameplate exposes calibration data, never the specimen interaction parameter.
 const cal=read().calibration;
 box(root,[612,82,2],[G.panels.conditions[0],G.panels.conditions[1],1],cream);
 const tag=texture(2448,328,c=>{
  c.fillStyle='#e9e3cf';c.fillRect(0,0,2448,328);c.fillStyle='#233b45';c.textAlign='left';
  c.font='bold 48px sans-serif';c.fillText('Hg',38,59);
  c.font='40px monospace';
  for(const [i,line] of [
   '546.075 nm in air | enriched I=0 | ideal LS: 3S1 -> 3P2',
   'g_u=2, g_l=3/2 | transverse beam: +X | magnetic axis: Z',
   'd0=10.000 mm | n_air=1.000277',
   'Hall S='+cal.hallSensitivity.toFixed(5)+' mV/T | probe normal: +Z | resolution: 0.001 mV',
  ].entries())c.fillText(line,38,117+i*58);
 });
 panel(root,[612,82],G.panels.conditions,tag);
 // The calibration plaque is behind the detector, outside the tall magnet's sightline.

 function update(){
  const r=read();
  for(const [id,k] of Object.entries(knobs))h.spin(k,-2*Math.PI*s.winding[id]);
  for(const [id,b] of Object.entries(buttons))b.position.z=G.controls[id].point[2]-((id==='clear'?s.t<s.clearPressedUntil:s[id])?.8:0);
  analyzer.rotation.x=-s.analyzer*Math.PI/180;
  moving.position.x=s.displacementNm*1e-6;
  bulb.material.emissiveIntensity=.05+1.5*s.brightness;
  beamMat.opacity=.6*s.brightness;
  exitBeamMat.opacity=.85*Math.pow(Math.max(0,s.transmittedPowerW/G.photonPowerW),1/2.2);
  for(const ray of beams)ray.visible=s.brightness>.005;
  for(const {tex,draw} of displays){draw(tex.canvas.getContext('2d'),r);tex.texture.needsUpdate=true;}
 }
 return {...stage,render(view){update();stage.render(view);},audit:()=>mechanicalAudit(s),
  opticalGeometry:()=>({fixedCoatingX:new THREE.Box3().setFromObject(fixedMirror).max.x,
   movingCoatingX:new THREE.Box3().setFromObject(movingMirror).min.x,
   sensorClearanceMm:new THREE.Box3().setFromObject(fixedElectrode).min.x-new THREE.Box3().setFromObject(movingElectrode).max.x,
   lamp:bulb.getWorldPosition(new THREE.Vector3()).toArray(),hall:G.hallPoint.slice(),beamAxis:[1,0,0],fieldAxis:[0,0,1]}),
  readDisplay:read};
}

export function drawScope(c,r,s){
 const w=c.canvas.width,h=c.canvas.height,L=100,R=w-55,T=128,B=h-245;
 c.fillStyle='#091a23';c.fillRect(0,0,w,h);c.textBaseline='middle';c.textAlign='left';
 c.fillStyle='#def1f0';c.font='bold 34px sans-serif';c.fillText('XY  ·  X: cavity displacement / nm     Y: PMT / V',36,38);
 c.font='26px monospace';c.fillStyle='#a9c8cc';
 c.fillText((s.run?'RUN  ':'STOP ')+'  '+(r.frame?'MEM '+r.frame:'NO COMPLETE SWEEP')+'  t='+s.t.toFixed(2)+' s   PMT='+r.detectorV.toFixed(3)+' V',36,85);
 const X=x=>L+x/G.travelNm*(R-L),Y=y=>B-y/G.adcVolts*(B-T);
 c.lineWidth=1.5;c.strokeStyle='#244450';c.font='25px monospace';
 for(let v=0;v<=G.adcVolts;v++){
  c.beginPath();c.moveTo(L,Y(v));c.lineTo(R,Y(v));c.stroke();c.fillStyle='#91b4bb';c.textAlign='right';c.fillText(String(v),L-18,Y(v));
 }
 for(let x=0;x<=G.travelNm;x+=100){
  c.beginPath();c.moveTo(X(x),T);c.lineTo(X(x),B);c.stroke();c.textAlign='center';c.fillStyle='#91b4bb';c.fillText(String(x),X(x),B+28);
 }
 function curve(points,color,width){
  if(!points.length)return;c.strokeStyle=color;c.lineWidth=width;c.beginPath();
  points.forEach(([a,b],i)=>{const x=X(decodeX(a)),y=Y(decodeY(b));if(i)c.lineTo(x,y);else c.moveTo(x,y);});c.stroke();
 }
 curve(r.trace,'#ffde7d',2.8);
 if(s.run)curve(r.live,r.frame?'#467b70':'#ffde7d',r.frame?1.5:2.8);
 for(const [name,x,col] of [['A',r.cursorA,'#59dbea'],['B',r.cursorB,'#f7a5e2']]){
  c.strokeStyle=col;c.lineWidth=1.8;c.beginPath();c.moveTo(X(x),T);c.lineTo(X(x),B);c.stroke();
  c.fillStyle=col;c.textAlign='center';c.font='bold 29px sans-serif';c.fillText(name,X(x),T-20);
 }
 if(s.run){c.fillStyle='#d1ffad';c.beginPath();c.arc(X(r.displacementNm),Y(r.detectorV),5,0,2*Math.PI);c.fill();}
 c.textAlign='left';c.fillStyle='#dbf0ed';c.font='35px monospace';
 c.fillText('A '+r.cursorA.toFixed(1)+' nm     B '+r.cursorB.toFixed(1)+' nm',48,B+93);
 c.font='25px monospace';c.fillStyle='#adc7ce';
 const md=r.metadata;
 c.fillText(md?'MEM: '+md.start.time.toFixed(2)+'–'+md.end.time.toFixed(2)+' s | Hall '+signed(md.end.hallMv,3)+' mV | pol '+md.end.analyzerDeg.toFixed(1)+' deg':'NO STORED SWEEP',48,B+185);
}
