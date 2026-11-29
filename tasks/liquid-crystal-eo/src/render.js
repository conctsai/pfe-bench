import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,layoutFor,calibrationPlateFor,receiverPlateFor,couplingPlateFor} from './geometry.js';
import {logVoltage} from './physics.js';

export function makeRenderer(canvas,state,renderSize,read) {
 const stage=createStage(canvas,{renderSize});
 const {root,materials:m,box,cylinder,ring,texture,panel}=stage;
 const h=hardware(stage),L=layoutFor(state),integrated=state.variant==='module';
 const body=stage.mat(integrated?'#653b55':'#27515e',.5,.35);
 const face=stage.mat(integrated?'#e1dde3':'#e7e2d1',.15,.57);
 const brass=stage.mat('#b99350',.65,.28),red=stage.mat('#ac4b3f',.2,.42);
 const blue=stage.mat('#467a96',.3,.4),green=stage.mat('#387867',.25,.4);
 // Preserve the engraved font's aspect ratio even on long, narrow nameplates.
 const text=(s,size,p,color='#263c47',axis='z')=>{
  const width=Math.min(2048,Math.max(128,Math.round(size[0]*5)));
  const height=Math.max(16,Math.round(width*size[1]/size[0]));
  const tex=texture(width,height,c=>{
   c.clearRect(0,0,width,height);c.fillStyle=color;
   c.font=`500 ${height*.76}px sans-serif`;c.textAlign='center';c.textBaseline='middle';
   c.fillText(s,width/2,height/2,width-4);
  });
  const label=panel(root,size,p,tex,axis);
  if(label){label.material.transparent=true;label.material.depthWrite=false;
   label.castShadow=false;label.userData.ignoreRay=true;}
  return label;
 };
 const displays=[],opticUpdates=[];
 let maxPenetration=0;
 const baseMesh=box(root,G.base.size,G.base.center,m.bench);
 baseMesh.name='bench-base';
 const baseSurfaceZ=G.base.center[2]+G.base.size[2]/2;
 box(root,[1110,10,24],[600,306,-2],m.black);
 for(const x of [95,1105])box(root,[30,560,12],[x,0,-34],m.black);
 const housingStart=root.children.length;
 const housingBody=h.housing(root,L.housing.size,L.housing.center,body,9);
 housingBody.name='main-housing-body';
 const housingFeet=root.children.slice(housingStart).filter(o=>o.material===m.rubber);
 const spacer=G.fixedSupports.housingSpacer;
 const housingSpacers=housingFeet.map(foot=>{
  foot.name='main-housing-foot';
  const pad=cylinder(root,spacer.radius,spacer.height,
   [foot.position.x,foot.position.y,baseSurfaceZ+spacer.height/2],m.rubber);
  pad.name='housing-foot-spacer';return pad;
 });
 const top=L.housing.top;
 box(root,[L.housing.size[0]-6,L.housing.size[1]-6,2],
  [L.housing.center[0],L.housing.center[1],top+1],face);
 for(let i=0;i<10;i++)box(root,[1,10,2],
  [L.housing.center[0]+L.housing.size[0]/2+.15,-80+i*16,top-24],m.ink);
 text(integrated?'LC-EO / MODULE   •   TN-90 ELECTRO-OPTIC ANALYZER'
  :'LC-EO / BENCH   •   AC DRIVER & LOG PHOTOMETER',[L.housing.size[0]-40,12],
  [L.housing.center[0],-47,top+2.2]);

 const screenTex=texture(1400,610,()=>{});
 const [sx,sy,sz]=L.face.center,[sw,sh]=L.face.size;
 box(root,[sw+12,sh+12,4],[sx,sy,sz+1],m.black);
 box(root,[sw+3,sh+3,1],[sx,sy,sz+3.5],m.metal);
 const screen=panel(root,[sw,sh],[sx,sy,sz+4.1],screenTex);
 if(screen)screen.castShadow=false;
 function drawLCD(c,r) {
  const w=c.canvas.width,hh=c.canvas.height;
  c.fillStyle=r.power?'#132c32':'#26363b';c.fillRect(0,0,w,hh);
  c.strokeStyle='#416267';c.lineWidth=2;
  c.beginPath();c.moveTo(w*.035,hh*.425);c.lineTo(w*.965,hh*.425);c.stroke();
  c.fillStyle=r.power?'#b0efe0':'#8caaa8';
  c.textAlign='left';c.textBaseline='middle';
  const print=(s,x,y,size,font='monospace')=>{
   c.font=`${size*hh}px ${font}`;c.fillText(s,x*w,y*hh);
  };
  print('LC / 1 kHz DRIVE',.04,.075,.053,'sans-serif');
  c.textAlign='right';
  print((r.power?'ON':'STANDBY')+' | '+(r.shutterOpen?'LIGHT OPEN':'SHUTTER CLOSED'),.965,.075,.048,'sans-serif');
  c.textAlign='left';
  print('GENERATOR RMS',.045,.20,.048,'sans-serif');
  print('AC OPT / LOG RMS OUTPUT',.555,.20,.043,'sans-serif');
  print(r.power?r.voltageV.toFixed(3)+' V':'--.--- V',.045,.32,.114);
  print(r.power?r.outputMV.toFixed(3)+' mV':'--.--- mV',.555,.32,.102);
  // Native generator, RMS voltage and analyzer angle only.
  print('ANALYZER',.665,.49,.045,'sans-serif');
  print('A '+r.angleDeg.toFixed(1)+'°',.665,.61,.078);
  print('SET '+r.setV.toFixed(3)+' V',.665,.72,.043);
  const low=r.lowMV===null?'--.---':r.lowMV.toFixed(3);
  const high=r.highMV===null?'--.---':r.highMV.toFixed(3);

  c.fillStyle='#77a9a5';print(r.message,.045,.94,.042,'sans-serif');
 }
 if(screenTex)displays.push({tex:screenTex,draw:drawLCD,last:null});
 const dialTex=texture(600,600,c=>{
  c.clearRect(0,0,600,600);c.strokeStyle='#30434a';c.fillStyle='#30434a';
  for(let i=0;i<50;i++) {
   const a=i/50*Math.PI*2-Math.PI/2,major=i%5===0;
   c.lineWidth=major?3:1.4;
   c.beginPath();c.moveTo(300+(major?197:216)*Math.cos(a),300+(major?197:216)*Math.sin(a));
   c.lineTo(300+235*Math.cos(a),300+235*Math.sin(a));c.stroke();
   if(major) {
    c.font='28px sans-serif';c.textAlign='center';c.textBaseline='middle';
    c.fillText(String(i/5),300+264*Math.cos(a),300+264*Math.sin(a));
   }
  }
 });
 const knobs={};
 for(const id of ['drive','analyzer']) {
  const p=L.controls[id];
  const dial=panel(root,[90,90],[p[0],p[1],top+2.3],dialTex);
  if(dial){dial.material.transparent=true;dial.castShadow=false;dial.userData.ignoreRay=true;}
  ring(root,23,26,2,[p[0],p[1],top+5],m.metal,'z');
  knobs[id]=h.dialKnob(root,p,G.knobRadius);stage.register(id,knobs[id],['turn']);
  text(id==='drive'?'GENERATOR':'ANALYZER A',[108,10],[p[0],p[1]+53,top+2.4]);
  text(id==='drive'?'0.500 Vgen / rev':'15.0° / rev',[116,8],[p[0],p[1]-56,top+2.4]);
  text(id==='drive'?'0.000 ... 8.000 Vgen rms':'0.0 ... 90.0°  /  P = 0°',[120,7],[p[0],p[1]-70,top+2.4]);
 }
 const leds={};
 for(const [id,label,color] of [['power','POWER',red],['low','STORE LOW',blue],
  ['high','STORE HIGH',green],['shutter','SHUTTER',m.black]]) {
  const p=L.controls[id];
  cylinder(root,11,3,[p[0],p[1],top+4.5],m.metal);
  const cap=cylinder(root,8.5,4,[p[0],p[1],p[2]+2],color);
  stage.register(id,cap,['press']);
  text(label,[70,7],[p[0],p[1]-(integrated?16:19),top+2.3]);
  const led=stage.mat('#243c36',.05,.4);leds[id]=led;
  cylinder(root,2.6,1.6,[p[0]+16,p[1],top+3.5],led);
 }
 const plateWidth=integrated?690:930;
 box(root,integrated?[plateWidth,1.6,G.plateHeight]:[plateWidth,G.plateHeight,1.6],L.plate,m.white);
 const plateText=(s,offset,height)=>text(s,[plateWidth-30,height],integrated
  ?[L.plate[0],L.plate[1]-1,L.plate[2]+offset]
  :[L.plate[0],L.plate[1]+offset,L.plate[2]+1],'#172e36',integrated?'y':'z');
 plateText('TN 90° / MAUGUIN  |  635 nm  |  1 kHz SINE GENERATOR  |  25 °C',35,10);
 plateText('LOG TIA: DC+AC TRUE RMS, 0...200 mV, DC...1 MHz',21,9.5);
 // No direct cell-voltage port exists; this transfer family defines the driver.
 plateText('CLASS-B / H tanh(g [v - D tanh(v/D)] / H)',7,9.5);
 text('RES: 0.001 V / 0.001 mV RMS',[295,7],
  [sx,sy-72,top+2.3]);

 // Traceable DC calibration of the fixed nonlinear front end, not target data.
 const certificate=calibrationPlateFor(state),[cx,cy,cz]=certificate.center;
 const certificateMesh=box(root,certificate.size,certificate.center,m.white);
 certificateMesh.name='log-calibration-plate';
 const cert=(s,dy,height=6.3)=>text(s,[142,height],[cx,cy+dy,cz+1]);
 cert('i / u',39,7);
 [-64,-16,-4,0,4,16,64].forEach((i,index)=>
  cert(i.toFixed(1)+' µA     '+logVoltage(i).toFixed(3)+' mV',26-9*index));
 cert('25 °C  |  i input / u output',-39,6);

 // Post-analyzer window and explicitly loaded photovoltaic receiver.
 const rxPlate=receiverPlateFor(state),[rx,ry,rz]=rxPlate.center;
 const rxCertificate=box(root,rxPlate.size,rxPlate.center,m.white);
 rxCertificate.name='receiver-calibration-plate';
 const rxText=(s,dy,height=6.1)=>text(s,[230,height],[rx,ry+dy,rz+1]);
 rxText('RX / PHOTOVOLTAIC Si / 635 nm',45,7);

 rxText('t1 = 0.8500   t2 = 0.2500   ±0.0005',19);
 rxText('axis e1 = 32.00° ±0.05° from P',6);
 rxText('RL = 22.000 kohm ±0.01% | Rsh = 1.00 Gohm ±1%',-7,5.7);
 rxText('25.00 °C ±0.02 °C | n = 1 | Cj <= 200 pF',-20,5.7);

 rxText('ZERO BIAS | 0...60 µA Ip',-45,5.7);

 // Neutral installed circuit calibration. The measuring procedure is in README.
 const cp=couplingPlateFor(state),[hx,hy,hz]=cp.center;
 const couplingMesh=box(root,cp.size,cp.center,m.white);
 couplingMesh.name='optical-coupling-plate';
 // Keep the circuit markings above the housing's grazing-view silhouette.
 const hp=(s,dy,height=6)=>text(s,[192,height],[hx,hy+.9*dy+4.5,hz+1]);
 hp('OPTICAL BUFFER / AC COUPLING',45,7);

 hp('R = 1.000 Mohm  |  C = 1.000 µF',25);

 hp('R to GND | output buffer gain = 1',5);

 hp('Cx > SUM',-15);
 hp('MEAN-SQUARE POLE: 0.10000 s',-25);
 hp('Pole accuracy ±0.00002 s',-35);
 hp('25 °C',-45,5.8);

 // Fixed summing-input adapter: real AC coupling capacitor between the drive
 // tap and detector/RMS-input node. This is wiring, not a new user control.
 const adapter=G.inputAdapter,az=adapter.top;
 h.housing(root,adapter.size,adapter.center,body,5);
 box(root,[116,106,1.5],[1085,-130,az+1],face);
 text('RMS INPUT',[106,8],[1085,-81,az+2]);
 const acInput=h.terminal(root,[1052,-104,az+3],red);
 const pdInput=h.terminal(root,[1118,-104,az+3],m.black);
 const rmsOutput=h.terminal(root,[1040,-157,az+3],m.black);
 text('CELL AC',[45,6],[1052,-119,az+2]);
 text('SENSOR',[45,6],[1118,-119,az+2]);
 text('OUT',[28,6],[1040,-174,az+2]);
 text('VIRTUAL GND',[63,7],[1094,-168,az+2]);
 text('Cx accuracy ±0.1%',[68,5.5],[1094,-179,az+2]);
 text('Cx '+G.couplingCapacitancePF.toFixed(1)+' pF',[70,7],[1085,-148,az+2]);
 const ceramic=stage.mat('#b27a47',.1,.6);
 cylinder(root,6,3,[1085,-132,az+10],ceramic,'y');
 h.cable(root,[[1052,-104,az+4],[1037,-115,az+4],[1037,-135,az+4],[1082,-137,az+5],[1082,-132,az+9]],m.steel,.65);
 h.cable(root,[[1088,-132,az+9],[1088,-137,az+5],[1118,-135,az+4],[1133,-135,az+4],[1133,-115,az+4],[1118,-104,az+4]],m.steel,.65);
 h.cable(root,[[1118,-135,az+4],[1102,-154,az+4],[1064,-157,az+4],[1040,-157,az+4]],m.steel,.65);

 // Optical rail and bolted carriages. The LCD controls a geared rotary stage.
 const R=L.rail,O=L.optics,y=R.y,z=R.opticalZ;
 const railBody=box(root,[R.right-R.left,60,18],[(R.left+R.right)/2,y,R.z],m.black);
 railBody.name='optical-rail';
 const railSupports=[];
 if(!integrated) {
  const pedestal=G.fixedSupports.railPedestal;
  for(const x of [R.left+pedestal.inset,R.right-pedestal.inset]) {
   const foot=box(root,pedestal.size,[x,y,baseSurfaceZ+pedestal.size[2]/2],body);
   foot.name='rail-pedestal';railSupports.push(foot);
  }
 }
 for(const dy of [-26,26])cylinder(root,4,R.right-R.left,
  [(R.left+R.right)/2,y+dy,R.z+14],m.steel,'x');
 for(let x=R.left+10;x<R.right;x+=25) {
  box(root,[.7,6,.4],[x,y-23,R.z+9.3],m.metal);
 }
 const baseTop=R.z+27;
 function carriage(x,label,width=74) {
  const base=box(root,[width,90,12],[x,y,R.z+21],m.black);
  for(const dx of [-width/2+10,width/2-10])stage.bolt(root,[x+dx,y-28,baseTop+.7],2.4);
  const length=z-44-baseTop;
  const post=cylinder(root,7,length,[x,y,baseTop+length/2],m.steel);
  cylinder(root,12,12,[x,y,baseTop+6],m.black);
  text(label,[width-8,9],[x,y-39,baseTop+.4],'#d6e0dd');
  return {base,post};
 }
 const glass=stage.mat('#729d9b',.02,.14);
 glass.transparent=true;glass.opacity=.28;glass.depthWrite=false;
 const laser=stage.mat('#582d30',.05,.2);
 const detectorGlow=stage.mat('#183d43',.05,.22);
 carriage(O.source,'635 nm LED',90);
 cylinder(root,25,78,[O.source,y,z],body,'x');
 for(const dx of [-37,37])ring(root,19,27,5,[O.source+dx,y,z],m.black,'x');
 cylinder(root,15,2,[O.source+40,y,z],m.ink,'x');
 cylinder(root,12,1,[O.source+41.5,y,z],laser,'x');
 box(root,[46,30,20],[O.source,y,z-34],m.black);
 ring(root,13.5,19,5,[O.source+58,y,z],m.black,'x');
 const shutter=new THREE.Group();shutter.position.set(O.source+62.5,y,z);root.add(shutter);
 cylinder(shutter,13,2,[0,0,0],m.black,'x');
 box(shutter,[2,4,9],[0,0,17.5],m.black);
 box(shutter,[2,6,4],[0,0,22],m.black);
 // The blade tab slides between two rails, not through a solid guide block.
 for(const dx of [-3,3])cylinder(root,1.5,50,
  [O.source+62.5+dx,y+16.5,z+22],m.steel,'y');
 for(const dy of [-9,42])box(root,[12,3,6],[O.source+62.5,y+dy,z+22],m.black);
 box(root,[19,4,4],[O.source+49,y+17,z],m.black);

 const scaleTex=texture(768,768,c=>{
  c.clearRect(0,0,768,768);c.strokeStyle='#dad4ba';c.fillStyle='#dad4ba';
  for(let deg=0;deg<360;deg+=5) {
   const a=deg*Math.PI/180-Math.PI/2,major=deg%30===0;
   c.lineWidth=major?3:1.4;
   c.beginPath();c.moveTo(384+(major?302:313)*Math.cos(a),384+(major?302:313)*Math.sin(a));
   c.lineTo(384+329*Math.cos(a),384+329*Math.sin(a));c.stroke();
   if(deg%90===0) {
    c.font='29px sans-serif';c.textAlign='center';c.textBaseline='middle';
    c.fillText(String(deg),384+357*Math.cos(a),384+357*Math.sin(a));
   }
  }
 });
 function polarizer(x,label,adjustable) {
  carriage(x,label,92);
  const rotor=new THREE.Group();rotor.position.set(x,y,z);root.add(rotor);
  ring(root,44.8,53,16,[x,y,z],m.black,'x');
  ring(rotor,G.ringInner,G.ringOuter,G.ringDepth,[0,0,0],adjustable?brass:m.metal,'x');
  cylinder(rotor,G.opticRadius,1.5,[0,0,0],glass,'x');
  for(const sign of [-1,1])box(rotor,[1,2.5,7],[7,0,sign*39],adjustable?red:m.ink);
  const scale=panel(root,[112,112],[x+8.2,y,z],scaleTex,'x');
  if(scale){scale.material.transparent=true;scale.castShadow=false;scale.userData.ignoreRay=true;}
  if(adjustable) {
   box(root,[46,32,28],[x,y-35,baseTop+25],body);
   cylinder(root,9,12,[x,y-52,baseTop+25],m.metal,'y');
  }
  return rotor;
 }
 polarizer(O.polarizer,'P / FIXED 0°',false);
 const analyzer=polarizer(O.analyzer,'A / ROTATOR',true);
 const windowX=(O.analyzer+O.detector)/2;
 const rxSupport=carriage(windowX,'RX',40);
 rxSupport.base.name='receiver-carriage';rxSupport.post.name='receiver-post';
 const windowMount=ring(root,32.8,44,8,[windowX,y,z],body,'x');
 windowMount.name='receiver-window-mount';
 const windowGlass=cylinder(root,33,1.5,[windowX,y,z],glass,'x');
 windowGlass.name='receiver-window-glass';
 const rxAxis=new THREE.Group();rxAxis.position.set(windowX,y,z);root.add(rxAxis);
 rxAxis.rotation.x=-G.receiver.axisDeg*Math.PI/180;
 for(const sign of [-1,1])box(rxAxis,[1,2,7],[4.8,0,sign*38],brass);
 carriage(O.cell,'TN 90° / 12 µm',104);
 for(const sign of [-1,1]) {
  box(root,[16,94,8],[O.cell,y,z+sign*43],m.black);
  box(root,[16,8,78],[O.cell,y+sign*43,z],m.black);
  // Two 1 mm glass substrates separated by a real 12 micrometre LC layer.
  box(root,[1,70,70],[O.cell+sign*.506,y,z],glass);
  box(root,[.15,4,60],[O.cell+sign*1.02,y+sign*32,z],brass);
 }
 box(root,[.012,68,68],[O.cell,y,z],glass);
 for(const dy of [-38,38])for(const dz of [-38,38])stage.bolt(root,[O.cell+8.6,y+dy,z+dz],2.8,'x');
 for(const [sign,color] of [[-1,m.rubber],[1,red]]) {
  const port=[O.cell+sign*12,integrated?-12:-66,top+3];
  const end=h.terminal(root,port,color);
  h.cable(root,[end,[port[0],port[1]+20,top+24],
   [O.cell+sign*12,y-60,z-50],[O.cell+sign*1.02,y+sign*32,z-26]],color,1.15);
 }
 const pdSupport=carriage(O.detector,'Si PHOTODIODE',94);
 pdSupport.base.name='photovoltaic-carriage';pdSupport.post.name='photovoltaic-post';
 const pdBody=cylinder(root,28,60,[O.detector,y,z],m.black,'x');
 pdBody.name='photovoltaic-detector-body';
 ring(root,11,29,5,[O.detector-31,y,z],m.metal,'x');
 cylinder(root,10,1,[O.detector-33,y,z],detectorGlow,'x');
 // Flat load/buffer housing rests on the post and meets the detector barrel.
 const pvHousing=box(root,[48,34,16],[O.detector,y,z-36],body);
 pvHousing.name='photovoltaic-load-buffer';
 text('PV / RL / BUF / RC',[80,7],[O.detector,y-28,baseTop+1],'#e6d8b7');
 if(integrated) {
  // Integrated cartridge: tall side guards, rear light baffle and carrying handles.
  for(const x of [250,950]) {
   box(root,[8,174,156],[x,117,184],body);
   for(const yy of [51,183])cylinder(root,5,20,[x,yy,268],m.metal);
   cylinder(root,5,132,[x,117,278],m.steel,'y');
  }
  box(root,[700,6,90],[600,204,153],body);
  box(root,[690,2,78],[600,204,237],glass);
  h.cable(root,[[O.detector+31,y,z],[930,18,180],[987,-14,148],pdInput],m.rubber,2.4);
  h.cable(root,[rmsOutput,[1020,-191,130],[984,-202,top+15]],m.rubber,2.4);
  h.terminal(root,[984,-202,top+3],m.black);
 } else {
  h.cable(root,[[O.detector+31,y,z],[1038,100,120],[1130,-12,100],pdInput],m.rubber,2.6);
  h.cable(root,[rmsOutput,[976,-190,90],[898,-104,82],[851,-85,66]],m.rubber,2.6);
  box(root,[7,18,18],[851,-85,66],m.black);
 }
 // Keep the existing CELL pickup lead off the bench calibration surfaces.
 // The bench route is above the rear deck and then outside the housing edge.
 const pickupLead=h.cable(root,integrated
  ?[[O.cell+12,-12,top+15],[700,12,top+44],[980,70,142],[1030,35,112],acInput]
  :[[O.cell+12,-66,top+15],[620,-57,top+16],[800,-57,top+16],
    [876,-68,116],[940,-89,102],[1015,-104,86],acInput],red,1.15);
 pickupLead.name='cell-pickup-lead';
 // Faint scattering cue only; quantitative irradiance is read on the photometer.
 const beams=[];
 for(const [left,right,output] of [[O.source+63,O.polarizer-9,'input'],
  [O.polarizer+9,O.cell-9,'input'],[O.cell+9,O.analyzer-9,'input'],
  [O.analyzer+9,windowX-5,'window'],[windowX+5,O.detector-34,'detector']]) {
  const beamMaterial=stage.mat('#e74238',0,1);
  beamMaterial.transparent=true;beamMaterial.opacity=.16;beamMaterial.depthWrite=false;
  beamMaterial.emissive.set('#b9241b');
  const beam=cylinder(root,1.25,right-left,[(left+right)/2,y,z],beamMaterial,'x');
  beam.name='optical-beam-'+output;
  beam.castShadow=false;beam.userData.ignoreRay=true;beams.push({beam,output});
 }
 opticUpdates.push(r=>{
  analyzer.rotation.x=-r.angleDeg*Math.PI/180;
  shutter.position.y=y+(r.shutterOpen?33:0);
  laser.color.set(r.power?'#f16249':'#582d30');laser.emissive.set(r.power?'#bd2915':'#000000');
  for(const b of beams) {
   b.beam.visible=r.power&&r.shutterOpen;
   b.beam.material.opacity=b.output==='detector'?.008+.472*state.opticalFraction
    :b.output==='window'?.008+.152*state.windowFraction:.16;
  }
  // Only optical illumination colours the entrance; AC input pickup emits no light.
  detectorGlow.emissive.setRGB(r.power&&r.shutterOpen?state.opticalFraction*.15:0,0,0);
  // Symmetric rotor envelope; blade-to-ring, tab-to-guide and end-stop clearances.
  maxPenetration=Math.max(maxPenetration,G.ringOuter-44.8,G.ringDepth/2-8,
   60.5-(62.5-1),1-(3-1.5),y-shutter.position.y,shutter.position.y-y-33,0);
 });

 function sync() {
  const r=read();
  h.spin(knobs.drive,Math.PI/2-2*Math.PI*state.winding.drive);
  h.spin(knobs.analyzer,Math.PI/2-2*Math.PI*state.winding.analyzer);
  for(const [id,on] of Object.entries({power:r.power,shutter:r.power&&r.shutterOpen,
   low:r.lowMV!==null,high:r.highMV!==null})) {
   leds[id].color.set(on?'#6ccca5':'#243c36');leds[id].emissive.set(on?'#1d5b40':'#000000');
  }
  const key=JSON.stringify(r);
  for(const d of displays)if(d.last!==key) {
   d.draw(d.tex.canvas.getContext('2d'),r);d.tex.texture.needsUpdate=true;d.last=key;
  }
  opticUpdates.forEach(f=>f(r));
  for(const id of ['drive','analyzer']) {
   const bottom=knobs[id].position.z-3.5;
   maxPenetration=Math.max(maxPenetration,top+6-bottom,0);
  }
 }
 function supportContacts() {
  root.updateMatrixWorld(true);
  const bounds=o=>new THREE.Box3().setFromObject(o);
  const gap=(upper,lower)=>Number((bounds(upper).min.z-bounds(lower).max.z).toFixed(6));
  return {
   housingToFeet:housingFeet.map(foot=>gap(housingBody,foot)),
   feetToSpacers:housingFeet.map((foot,i)=>gap(foot,housingSpacers[i])),
   spacersToBase:housingSpacers.map(pad=>gap(pad,baseMesh)),
   railToPedestals:railSupports.map(foot=>gap(railBody,foot)),
   pedestalsToBase:railSupports.map(foot=>gap(foot,baseMesh)),
   receiverPostToCarriage:[gap(rxSupport.post,rxSupport.base)],
   receiverMountToPost:[gap(windowMount,rxSupport.post)],
   photovoltaicPostToCarriage:[gap(pdSupport.post,pdSupport.base)],
   photovoltaicBufferToPost:[gap(pvHousing,pdSupport.post)],
   photovoltaicBarrelToBuffer:[gap(pdBody,pvHousing)]
  };
 }
 const baseRender=stage.render;
 sync();
 return {...stage,render(view){sync();baseRender(view);},audit(){
  const contacts=supportContacts(),gaps=Object.values(contacts).flat();
  return {
   max_recorded_penetration:Math.max(maxPenetration,...gaps.map(gap=>-gap)),
   control_limits:{voltageV:[0,8],analyzerDeg:[0,90]},
   clearances_mm:{knobs:Math.min(...Object.values(knobs).map(k=>k.position.z-3.5-top-6)),
    analyzerRadial:44.8-G.ringOuter,shutterGuide:3-1.5-1,
    inputAdapterHousing:adapter.center[0]-adapter.size[0]/2-L.housing.center[0]-L.housing.size[0]/2},
   inputAdapterSupportGap_mm:adapter.center[2]-adapter.size[2]/2-6,
   support_contacts_mm:contacts,
   max_support_gap_mm:Math.max(0,...gaps.map(Math.abs)),
   scope:'mm; moving knob/rotor/shutter envelopes, input adapter, actual mesh-bound main-case/foot/spacer/base, bench rail/pedestal/base and RX mount/post/carriage contacts. Other fixed fastened joints, rail seats, bearings, glass sandwiches and electrical contacts excluded.'
  };
 }};
}
