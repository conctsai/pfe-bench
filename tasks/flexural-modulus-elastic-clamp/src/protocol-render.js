import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {P} from './protocol-geometry.js';
import {drawProtocolPlate} from './apparatus-markings.js';
import {addElasticMicrometer,addLengthVernier} from './elastic-gauges.js';
import {hStation} from './elastic-metrology.js';

export function makeElasticRenderer(canvas,state,renderSize,readDisplay) {
 return makeProtocolRenderer(canvas,state,renderSize,readDisplay,true);
}
export function makeTipRenderer(canvas,state,renderSize,readDisplay) {
 return makeProtocolRenderer(canvas,state,renderSize,readDisplay,false);
}
function makeProtocolRenderer(canvas,state,renderSize,readDisplay,elastic) {
 const stage=createStage(canvas,{renderSize});
 const {root,box,cylinder,mesh,panel,texture,materials:m}=stage,h=hardware(stage);
 const teal=stage.mat('#276769',.4,.4),cream=stage.mat('#e9e5d6'),navy=stage.mat('#244456',.4),
  orange=stage.mat('#c88836',.5,.4),red=stage.mat('#ba4539'),green=stage.mat('#54b392',.2);
 const displays=[],updates=[],knobs=[],service={},native=elastic&&state.cartridge;
 const label=(s,size,pos,color='#243b43')=>h.print(root,s,size,pos,color);
 box(root,P.bench.size,P.bench.center,m.bench);
 box(root,[1158,14,24],[600,319,-6],m.black);
 function housing(spec,title,color) {
  h.housing(root,spec.size,spec.center,color,8);
  box(root,[spec.size[0]-5,spec.size[1]-5,2],[spec.center[0],spec.center[1],spec.top+1],cream);
  label(title,[spec.size[0]-28,12],[spec.center[0],spec.center[1]+spec.size[1]/2-13,spec.top+2.2]);
 }
 housing(P.metrology,elastic?'EC-1  /  CONTACT GAUGES + TARED BALANCE':'TM-1  /  ROUND ROD + SPLIT COLLAR',teal);
 housing(P.analyser,elastic?'FORCE TRANSIENT  /  1024 S/s  /  4 s':'PHOTOGATE OSCILLOSCOPE  /  2048 S/s',navy);
 function display(pos,w,hh,draw) {
  box(root,[w+6,hh+6,3],[pos[0],pos[1],pos[2]+1.5],m.black);
  const tex=texture(1400,Math.round(1400*hh/w),()=>{});
  // One-mm glass standoff also avoids coplanar depth fighting in the full bench view.
  const face=panel(root,[w,hh],[pos[0],pos[1],pos[2]+4],tex);
  if(face) {face.castShadow=false;displays.push({tex,draw});}
 }
 function text(c,t,x,y,sz,align='left') {
  c.font=`500 ${sz}px monospace`;c.textAlign=align;c.textBaseline='middle';c.fillText(t,x,y);
 }
 function lcd(c,dark=false) {
  const w=c.canvas.width,hh=c.canvas.height;
  c.fillStyle=dark?'#102e39':'#d2e2c9';c.fillRect(0,0,w,hh);
  c.fillStyle=dark?'#bbede1':'#183b31';return [w,hh];
 }
 function rotary(id,title,pitch,get,r=18,pos=P.controls[id]) {
  cylinder(root,r+3,2,[pos[0],pos[1],pos[2]-6],m.metal);
  cylinder(root,3,4,[pos[0],pos[1],pos[2]-5],m.steel);
  const k=h.dialKnob(root,pos,r);stage.register(id,k,['turn']);knobs.push({k,get,pitch});
  label(title,[r*4.1,9],[pos[0],pos[1]+r+12,pos[2]-6.7]);
 }
 function push(id,title,color=m.black,r=9,pos=P.controls[id]) {
  cylinder(root,r+2,2,[pos[0],pos[1],pos[2]-3],m.metal);
  const cap=cylinder(root,r,5,pos,color);stage.register(id,cap,['press']);
  label(title,[74,9],[pos[0],pos[1]-20,pos[2]-5.7]);
 }
 display(P.dimensionFace,424,94,(c,r)=>{
  const [w,hh]=lcd(c);
  text(c,r.measuring?'CONTACT DATUMS / mm':'GAUGES OPEN / mm',w*.025,hh*.11,hh*.115);
  const ids=elastic?['length','width','thickness']:['length','diameter'];
  ids.forEach((id,i)=>{
   const x=w*(.04+i*.30);
   text(c,{length:'L',width:'b',thickness:'h',diameter:'d'}[id],x,hh*.32,hh*.19);
   c.fillStyle=(r.contact[id]||(native&&id==='thickness'&&r.hAnvilContact))?'#147c4d':'#ad7047';c.fillRect(x+w*.058,hh*.264,w*.02,hh*.08);c.fillStyle='#183b31';
   if(native&&id!=='width') {
    text(c,id==='length'?'VERNIER':'SCREW',x,hh*.53,hh*.14);
    if(id==='thickness') text(c,r.hStation,x,hh*.68,hh*.085);
   } else text(c,r[id+'MM'].toFixed(id==='length'?1:2),x,hh*.55,hh*.23);
  });
  if(!elastic) {text(c,'a / mm',w*.66,hh*.30,hh*.16);text(c,r.positionMM.toFixed(1),w*.66,hh*.55,hh*.23);}
  text(c,r.massG===null?'BALANCE / HOLD':`m(total) = ${r.massG.toFixed(2)} g${r.massStable?'':'  ~'}`,
   w*.025,hh*.84,hh*.17);
 });
 rotary('length','L / 10 mm',10,()=>state.jaws.length);
 if(elastic) {
  rotary('width','b / 2 mm',2,()=>state.jaws.width);
  if(!native) rotary('thickness','h / 0.5 mm',.5,()=>state.jaws.thickness);
  else label('h / LOCAL SCREW',[101,9],[355,-149,78.3]);
  rotary('draw','DRAW / .1 mm',.1,()=>state.drawMM);
  push('latch','RELEASE / RESET',orange);
  display(P.settingsFace,190,28,(c,r)=>{const [w,hh]=lcd(c);
   text(c,`DRAW ${r.drawMM.toFixed(3)} mm`,w*.04,hh*.31,hh*.37);
   text(c,r.latched?'HOOK ENGAGED':'HOOK CLEAR',w*.04,hh*.77,hh*.29);
  });
  push('arm','ARM',red);push('fft','FFT');push('band','80 / 6 Hz');push('time','0.5 / 4 s',m.black,6);
  push('bridge','',teal,6);label('DC / REC',[62,8],[791,-28,98.2]);
  rotary('cursorCoarse','CUR / 5 Hz',5,()=>state.cursorHz,17);
  rotary('cursorFine','CUR / .1 Hz',.1,()=>state.cursorHz,17);
 } else {
  rotary('diameter','d / 0.5 mm',.5,()=>state.jaws.diameter);
  rotary('position','a / 2 mm',2,()=>state.positionMM);
  rotary('drive','FORCE / .02 mN',.02,()=>state.drive);
  push('load','LOAD / PARK',orange);push('excite','SINE ON / OFF',teal);
  display(P.settingsFace,190,28,(c,r)=>{const [w,hh]=lcd(c);
   text(c,`DRIVE ${r.drive.toFixed(3)} mN`,w*.04,hh*.31,hh*.35);
   text(c,r.transferring?'COLLAR IN TRANSIT':r.mounted?'COLLAR ATTACHED':'COLLAR PARKED',w*.04,hh*.77,hh*.28);
  });
  rotary('coarse','DDS / 5 Hz',5,()=>state.frequencyHz,17);
  rotary('fine','DDS / .1 Hz',.1,()=>state.frequencyHz,17);
  rotary('cursorA','A / 10 ms',.01,()=>state.cursorAS,17);
  rotary('cursorB','B / 10 ms',.01,()=>state.cursorBS,17);
  push('capture','CAPTURE',red);push('time','TIMEBASE',m.black,6);
  rotary('gate','',.1,()=>state.gateMM,14);
  label('GATE / .1 mm',[89,9],[1023,212,86.2]);
 }
 push('power','POWER',red);push('measure','HOLD / RUN',orange);
 label(native?'L VERNIER  |  b ENCODER  |  h MICROMETER':'CONTACT ENCODERS / mm  |  TARED BALANCE / 0.01 g',[418,9],[322,-180,78.2]);
 label(elastic?'TARED FIXTURE  /  vertical vibration':'TARED CLAMP  /  m(total) includes attached collar',
  [423,9],[322,-284,78.2]);
 const [sx,sy,sz]=P.beamStart,len=state.beam.lengthMM;
 const b=elastic?state.beam.widthMM:state.beam.diameterMM;
 const thickness=elastic?state.beam.thicknessMM:state.beam.diameterMM;
 const rail=box(root,[520,135,12],[sx+215,sy+4,6],m.black);
 for(const x of [sx-33,sx+456]) for(const y of [sy-52,sy+58]) stage.bolt(root,[x,y,13],2.5);
 const beamGeo=elastic?new THREE.BoxGeometry(len,b,thickness,96,1,1):
  new THREE.CylinderGeometry(b/2,b/2,len,32,96).rotateZ(-Math.PI/2);
 mesh(root,beamGeo,elastic?orange:m.steel,[sx+len/2,sy,sz]);
 const beamBase=Float32Array.from(beamGeo.attributes.position.array);
 const at=(arr,u)=>{const q=Math.max(0,Math.min(96,u*96)),i=Math.floor(q),j=Math.min(96,i+1);return arr[i]+(arr[j]-arr[i])*(q-i);};
 const beamZ=u=>sz+at(state.sagMM,u)+at(state.beamDeflectionMM,u);
 if(elastic) {
  // A two-leaf parallelogram guides the root without allowing root rotation.
  box(root,[54,25,146],[sx-22,sy+62,85],teal);
  const clampGroup=new THREE.Group();root.add(clampGroup);
  // Hollow aluminium shoe; calibrated effective moving mass includes fasteners
  // and the live ends of the leaves, M0 = 24.00 g (not specimen mass).
  for(const dy of [-16.5,16.5]) box(clampGroup,[28,3,17],[-14,dy,0],m.metal);
  box(clampGroup,[2,30,17],[-1,0,0],m.metal);
  box(clampGroup,[26,30,2],[-15,0,-7.5],m.metal);
  box(clampGroup,[18,44,3],[-16,0,10],teal);
  for(const dy of [-17,17]) stage.bolt(clampGroup,[-16,dy,12.5],2);
  updates.push(()=>clampGroup.position.set(sx,sy,beamZ(0)));
  // Replaceable packs keep the same calibrated moving mass by matched ballast.
  // Thin external guide leaves accompany the sealed spring pack; their stiffness
  // is included in its total, which is NOT exposed to this renderer.
  const leafThickness=state.cartridge ? .09 :Math.cbrt(P.springNM*.035**3/(2*200e9*.010))*1000;
  for(const z of [sz-11,sz+12]) {
   const g=new THREE.BoxGeometry(10,35,leafThickness,1,24,1);
   mesh(root,g,green,[sx-17,sy+31.5,z]);
   const base=Float32Array.from(g.attributes.position.array);
   updates.push(()=>{
    const p=g.attributes.position,shift=beamZ(0)-sz;
    for(let i=0;i<p.count;i++) {const u=(17.5-base[3*i+1])/35;
     p.setZ(i,base[3*i+2]+shift*u*u*(3-2*u));}
    p.needsUpdate=true;g.computeVertexNormals();
   });
  }
  // Mechanical overload stops: 2 mm each way about the unladen guide datum.
  box(root,[9,44,sz+7],[sx-43,sy,(sz+33)/2],teal);
  for(const sign of [-1,1]) box(root,[13,44,3],[sx-32,sy,sz+sign*12],m.black);
  box(root,[63,29,15],[sx-24,sy+51,45],navy);
  label(state.cartridge?'FORCE BRIDGE':'Kz = 1200 N/m',[60,8],[sx-24,sy+51,53]);
  if(state.cartridge) {
   box(root,[24,58,3],[sx-15,sy+25,64],navy);
   cylinder(root,3,10,[sx-15,sy+51,58.5],m.steel);
   cylinder(root,9,35,[sx-15,sy,82.5],teal);
   cylinder(root,9.6,3,[sx-15,sy,100.5],m.metal);
   const rod=cylinder(root,2,1,[sx-15,sy,113],m.steel);
   updates.push(()=>{const top=beamZ(0)-8.5;rod.position.z=(99+top)/2;rod.scale.z=top-99;});
   box(root,[28,1,18],[sx-15,sy-9.4,82.5],m.metal);
   h.print(root,'CARTRIDGE',[26,6],[sx-15,sy-10,86.5],'#233b43','y');
   h.print(root,'UNRATED',[24,6],[sx-15,sy-10,78.5],'#233b43','y');
  }
  label('FORCE CELL',[76,10],[sx-26,sy-42,14]);
  const port=h.terminal(root,[sx-39,sy+47,55],m.black);
  h.cable(root,[port,[sx-66,sy+59,64],[671,111,15],[711,111,68],[727,109,99]],m.rubber,2);
  label('F / ADC',[55,9],[749,105,99]);
  h.terminal(root,[727,109,99],m.black);
  const hook=new THREE.Group();root.add(hook);
  // Retracts downwards faster than the freely accelerating beam; no scraping tip.
  box(hook,[2,b+4,2],[1,0,-1],m.metal);
  box(hook,[8,8,30],[4,b/2+8,-14],teal);
  const hx=sx+len;
  cylinder(root,4,91,[hx,sy+b/2+8,58],m.steel);
  box(root,[26,34,12],[hx,sy+b/2+8,19],teal);
  updates.push(()=>hook.position.set(hx,sy,sz+at(state.sagMM,1)+state.drawMM-state.hookRetractionMM-thickness/2));
  label('DRAW / RELEASE',[89,8],[hx,sy+51,14]);
  h.cable(root,[[hx,sy+b/2+8,20],[hx+30,sy+52,19],[624,112,15],[577,44,24],[534,-212,78]],m.rubber,1.4);
 } else {
  // Tared moment-compensated balance. The flexure cartridge fixes translation
  // at the root datum but allows the shoe to rotate; no vertical hidden gain.
  box(root,[72,95,12],[sx-18,sy,19],teal);
  if(state.rootFixture==='flexure') {
   const shoe=new THREE.Group();root.add(shoe);shoe.position.set(sx,sy,sz);
   box(shoe,[29,40,26],[-14.5,0,0],m.metal);
   box(shoe,[27,43,5],[-15,0,15.5],teal);
   for(const dy of [-16,16]) stage.bolt(shoe,[-15,dy,19],2.5);
   for(const side of [-1,1]) {
    box(root,[27,8,89],[sx-14,sy+side*29,69.5],m.black);
    box(root,[29,8,32],[sx-7,sy+side*29,sz],teal);
    cylinder(root,5,10,[sx,sy+side*22,sz],m.steel,'y');
    // Visible crossed bias flexures, with the interchangeable torsion pack in
    // the bearing housing. All fitted packs share this outer envelope.
    for(const sign of [-1,1]) {
     const geo=new THREE.BoxGeometry(20,.4,.25,16,1,1);
     mesh(root,geo,green,[sx-12,sy+side*33.2,sz]);
     const base=Float32Array.from(geo.attributes.position.array);
     updates.push(()=>{
      const angle=-shoe.rotation.y,p=geo.attributes.position;
      for(let j=0;j<p.count;j++) {
       const u=(base[3*j]+10)/20,x=-22+20*u,z=sign*11*(1-2*u),blend=u*u*(3-2*u);
       // Fixed outer end, moving inner attachment; native sub-mm blade thickness.
       p.setX(j,base[3*j]+(x*Math.cos(angle)-z*Math.sin(angle)-x)*blend);
       p.setZ(j,base[3*j+2]+z+(x*Math.sin(angle)+z*Math.cos(angle)-z)*blend);
      }
      p.needsUpdate=true;geo.computeVertexNormals();
     });
    }
   }
   updates.unshift(()=>{
    const slope=(-25*beamZ(0)+48*beamZ(1/96)-36*beamZ(2/96)+16*beamZ(3/96)-3*beamZ(4/96))/(12*len/96);
    shoe.rotation.y=-Math.atan(slope);
   });
  } else {
   box(root,[41,51,89],[sx-21,sy,69.5],m.black);
   box(root,[29,40,26],[sx-14.5,sy,sz],m.metal);
   box(root,[27,49,5],[sx-15,sy,sz+15.5],teal);
   for(const dy of [-17,17]) stage.bolt(root,[sx-15,sy+dy,sz+19],3);
  }
  label(state.rootFixture==='flexure'?'ROTATION FLEXURE':'RIGID ROOT',[state.rootFixture==='flexure'?68:76,9],[sx-18,sy-43,26]);
  label('TARED BALANCE',[91,8],[sx-19,sy+39,26]);
  // A native 8 mm-wide split sleeve, transported only while the service fork holds it.
  const collar=new THREE.Group();root.add(collar);
  const halves=[];
  for(const sign of [1,-1]) {
   const sh=new THREE.Shape(),R=state.collarRadiusMM,r=b/2;
   const start=sign===1?0:Math.PI,end=sign===1?Math.PI:2*Math.PI;
   sh.moveTo(R*Math.cos(start),R*Math.sin(start));sh.absarc(0,0,R,start,end,false);
   sh.lineTo(r*Math.cos(end),r*Math.sin(end));sh.absarc(0,0,r,end,start,true);sh.closePath();
   const geo=new THREE.ExtrudeGeometry(sh,{depth:state.collarWidthMM,bevelEnabled:false,curveSegments:40});
   geo.translate(0,0,-state.collarWidthMM/2);geo.rotateY(Math.PI/2);geo.rotateX(Math.PI/2);
   halves.push({sign,object:mesh(collar,geo,orange)});
  }
  const carrier=new THREE.Group();root.add(carrier);
  box(carrier,[25,25,4],[0,0,-2],teal);
  // Retaining jaws support BOTH split halves while parked or in service.
  // They retract axially before an attached sleeve is released into RUN.
  const retainers=[];
  for(const side of [-1,1]) for(const y of [-6,6]) {
   const post=cylinder(carrier,.8,1,[0,y,0],m.steel),fingers=[];
   for(const sign of [-1,1]) fingers.push({sign,
    arm:box(carrier,[3,1.6,1.6],[0,y,0],m.metal),
    pad:box(carrier,[1,2.8,3],[0,y,0],m.rubber)});
   retainers.push({side,y,post,fingers});
  }
  Object.assign(service,{collar,carrier,retainers});
  const carrierStem=cylinder(root,3,1,[0,0,0],m.steel);
  cylinder(root,3,170,[sx+len*.79,sy+66,39],m.steel,'x');
  const trolley=box(root,[21,30,13],[0,sy+66,29],teal);
  for(const x of [sx+P.massTravel.min-13,sx+P.massTravel.max+13]) box(root,[5,34,22],[x,sy+66,26],m.metal);
  updates.push(()=>{
   const p=state.loadProgress,closed=Math.max(0,Math.min(1,(p-.8)/.2));
   const yoff=60*(1-Math.max(0,Math.min(1,p/.8))),open=4*(1-closed),u=state.positionMM/len;
   const staticZ=sz+at(state.sagMM,u),R=state.collarRadiusMM,W=state.collarWidthMM;
   const staticSlope=(at(state.sagMM,Math.min(1,u+.001))-at(state.sagMM,Math.max(0,u-.001)))/(.002*len);
   const released=state.mounted&&!state.measuring,drop=released?8:0,retract=released?3:0;
   const z=state.mounted?beamZ(u):staticZ;collar.position.set(sx+state.positionMM,sy+yoff,z);
   const slope=state.mounted?(beamZ(Math.min(1,u+.001))-beamZ(Math.max(0,u-.001)))/(.002*len):staticSlope;
   collar.rotation.y=-Math.atan(slope);
   halves.forEach(v=>v.object.position.z=v.sign*open);
   const top=staticZ-R-open-Math.abs(staticSlope)*W/2-drop;
   carrier.position.set(sx+state.positionMM,sy+yoff,top);
   retainers.forEach(({side,y,post,fingers})=>{
    const base=R+open+Math.abs(staticSlope)*W/2,angle=-Math.atan(staticSlope),cs=Math.cos(angle),sn=Math.sin(angle);
    const px=side*(W/2+3+retract);let height=0;
    fingers.forEach(({sign,arm,pad})=>{
     const localX=side*(W/2+.5+retract),localZ=sign*(.4*R+open);
     const xx=localX*cs+localZ*sn,zz=base-localX*sn+localZ*cs;
     // Pads mate with the TRUE tilted annular end faces, not global x=+/-W/2.
     pad.position.set(xx,y,zz);pad.rotation.y=angle;
     const backX=xx+side*.5*cs,backZ=zz-side*.5*sn;
     arm.position.set((px+backX)/2,y,backZ);arm.scale.x=Math.abs(px-backX)/3;
     height=Math.max(height,zz+2);
    });
    post.position.set(px,y,height/2);post.scale.z=height;
   });
   carrierStem.position.set(sx+state.positionMM,sy+yoff,(13+top-4)/2);carrierStem.scale.z=top-17;
   trolley.position.x=sx+state.positionMM;
  });
  label('SLIDING SPLIT MASS / a FROM ROOT',[227,9],[sx+len*.79,sy+94,14]);
  // Air jet applies calibrated transverse force at x/L=.50, far from the collar.
  const dx=sx+.5*len;
  cylinder(root,8,12,[dx,sy,sz-11],navy);cylinder(root,6,.4,[dx,sy,sz-4.9],m.metal);
  cylinder(root,3,sz-30,[dx,sy,(13+sz-17)/2],m.steel);
  box(root,[30,33,8],[dx,sy,17],teal);
  label('AIR FORCE',[72,8],[dx,sy-51,14]);
  h.cable(root,[[dx,sy,23],[dx-24,sy+34,19],[608,131,19],[574,22,20],[548,-245,65]],m.rubber,1.7);
  // A vertically traversing fork projects a 0.5 mm-high sheet along y at .96L.
  const px=sx+.96*len,optics=new THREE.Group();root.add(optics);
  for(const side of [-1,1]) {
   box(optics,[15,14,16],[0,side*31,0],side===-1?navy:teal);
   cylinder(optics,3,1,[0,side*23.5,0],m.black,'y');
  }
  box(optics,[8,68,6],[25,0,13],m.metal);
  box(optics,[32,8,6],[12,31,13],m.metal);
  box(optics,[32,8,6],[12,-31,13],m.metal);
  box(optics,[8,23,6],[25,42,13],m.metal);
  const opticalStem=cylinder(root,4,1,[px+25,sy+48,77],m.steel);
  box(root,[36,28,12],[px+25,sy+48,19],teal);
  box(root,[44,48,70],[1023,243,51],teal);
  box(root,[100,34,76],[1023,286,51],teal);
  display([1023,286,90],93,25,(c,r)=>{const [w,hh]=lcd(c);
   text(c,`z ${r.gateMM.toFixed(3)} mm`,w*.05,hh*.30,hh*.32);
   text(c,`LIGHT ${r.power?r.voltageV.toFixed(3):'OFF'} V`,w*.05,hh*.76,hh*.30);
  });
  const rayMat=stage.mat('#86dc9f');rayMat.transparent=true;rayMat.opacity=.6;
  const rays=Array.from({length:7},()=>cylinder(root,.055,1,[0,0,0],rayMat,'y'));
  updates.push(()=>{
   optics.position.set(px,sy,sz+state.gateMM);
   const stemTop=sz+state.gateMM+10;
   opticalStem.position.z=(25+stemTop)/2;opticalStem.scale.z=stemTop-25;
   const centre=beamZ(.96),radius=b/2;
   rays.forEach((line,i)=>{
    const z=sz+state.gateMM+(i/6-.5)*P.gateSheetMM,dz=z-centre;
    const blocked=Math.abs(dz)<radius;
    const endY=blocked?sy-Math.sqrt(radius*radius-dz*dz):sy+23;
    const startY=sy-23;
    line.position.set(px,(startY+endY)/2,z);line.scale.y=endY-startY;line.visible=state.power;
   });
  });
  label('LIGHT EDGE / .96L',[139,9],[px+5,sy+104,14]);
  const port=h.terminal(root,[1130,91,99],teal);
  h.cable(root,[[px+25,sy+33,132],[px+55,sy+70,90],[1080,157,35],[1157,128,53],port],m.rubber,1.5);
 }
 // Span datum is the root shoe's face; free length excludes the tared shoe.
 const end=new THREE.Group();root.add(end);
 box(end,[3,b+8,thickness+6],[1.5,0,0],m.metal);
 box(end,[12,11,93],[0,b/2+31,-46],teal);
 box(root,[P.jaws.length.max+30,6,7],[sx+P.jaws.length.max/2,sy+b/2+33,39],m.steel);
 updates.push(()=>end.position.set(sx+state.jaws.length,sy,beamZ(1)));
 const lengthVernier=native?addLengthVernier(stage,{sx,sy,b,end,getOpening:()=>state.jaws.length,frameMaterial:teal}):null;
 if(lengthVernier) updates.push(lengthVernier.update);
 const wx=sx+len*.33,tx=sx+len*.57;
 let widthGaugeClearances=()=>({});
 if(elastic) {
  const crossbar=box(root,[12,68,7],[wx,sy+9,94],m.black);
  const post=cylinder(root,3,83,[wx,sy+35,53],m.steel);
  crossbar.name='widthAssemblyCrossbar';post.name='widthAssemblyPost';
  const fixed=box(root,[8,3,thickness+4],[wx,sy-b/2-1.5,sz],m.metal);
  const moving=box(root,[8,3,thickness+4],[wx,sy+25,sz],m.metal);
  updates.push(()=>{
   fixed.position.set(wx,sy-b/2-1.5-(state.measuring?0:7),sz+at(state.sagMM,.33));
   moving.position.set(wx,sy-b/2+state.jaws.width+1.5,sz+at(state.sagMM,.33));
  });
  // Closed rectangular saddles slide on the existing crossbar. Each carries a
  // hollow square bearing and a fixed-length plunger, not an extending strut.
  // The vertical slide accommodates the original static-sag datum; in RUN it
  // remains at that datum and does not follow vibration or support the beam.
  const supports=[fixed,moving].map((pad,i)=>{
   const name='widthAssembly'+(i?'Moving':'Fixed');pad.name=name+'Pad';
   const carriage=new THREE.Group();root.add(carriage);carriage.name=name+'Carriage';
   const part=(suffix,size,pos,material)=>{
    const o=box(carriage,size,pos,material);o.name=name+suffix;return o;
   };
   const saddle={
    left:part('SaddleLeft',[3,6,7],[-7.5,0,0],teal),
    right:part('SaddleRight',[3,6,7],[7.5,0,0],teal),
    bottom:part('SaddleBottom',[18,6,3],[0,0,-5],teal),
    top:part('SaddleTop',[18,6,3],[0,0,5],teal)
   };
   const sleeve={
    left:part('SleeveLeft',[2,6,15],[-3,0,14],m.metal),
    right:part('SleeveRight',[2,6,15],[3,0,14],m.metal),
    front:part('SleeveFront',[4,2,15],[0,-2,14],m.metal),
    back:part('SleeveBack',[4,2,15],[0,2,14],m.metal)
   };
   const stem=part('Stem',[4,2,25],[0,0,0],m.steel);
   updates.push(()=>{
    carriage.position.set(wx,pad.position.y,94);
    stem.position.z=pad.position.z-94-(thickness+4)/2-25/2;
   });
   return {pad,carriage,saddle,sleeve,stem};
  });
  const beamMesh=root.children.find(o=>o.geometry===beamGeo);
  // The next original root mesh is the thickness-gauge column, followed by its
  // two pads (bottom/top). Keep that separate gauge entirely unchanged.
  const thicknessColumnIndex=root.children.length;
  widthGaugeClearances=()=>{
   root.updateWorldMatrix(true,true);
   // Use the boxes' native construction dimensions, transformed into world mm.
   // This retains exact mating planes rather than Float32 GPU rounding at a fit.
   const bounds=o=>{
    if(o.geometry?.type!=='BoxGeometry') return new THREE.Box3().setFromObject(o);
    const {width:x,height:y,depth:z}=o.geometry.parameters;
    return new THREE.Box3(new THREE.Vector3(-x/2,-y/2,-z/2),
     new THREE.Vector3(x/2,y/2,z/2)).applyMatrix4(o.matrixWorld);
   };
   const overlap=(a,b,axis)=>Math.min(a.max[axis],b.max[axis])-Math.max(a.min[axis],b.min[axis]);
   const separation=(a,b)=>{
    const d=['x','y','z'].map(k=>Math.max(a.min[k]-b.max[k],b.min[k]-a.max[k]));
    return d.some(v=>v>0)?Math.hypot(...d.map(v=>Math.max(0,v))):Math.max(...d);
   };
   const union=parts=>parts.reduce((a,b)=>a.union(b),new THREE.Box3());
   const bar=bounds(crossbar),foot=bounds(rail),p=bounds(post),beamSides=bounds(beamMesh);
   beamGeo.computeBoundingBox();
   const beamEnvelope=new THREE.Box3().setFromObject(beamMesh);
   // Exact circular-post/box separation (not the post's enclosing square).
   const centre=post.getWorldPosition(new THREE.Vector3()),radius=(p.max.x-p.min.x)/2;
   const postGap=a=>{
    const dx=Math.max(a.min.x-centre.x,centre.x-a.max.x,0);
    const dy=Math.max(a.min.y-centre.y,centre.y-a.max.y,0);
    const radial=Math.hypot(dx,dy)-radius,axial=Math.max(a.min.z-p.max.z,p.min.z-a.max.z);
    return radial>0||axial>0?Math.hypot(Math.max(0,radial),Math.max(0,axial)):Math.max(radial,axial);
   };
   const jaws=supports.map(s=>({pad:bounds(s.pad),stem:bounds(s.stem),
    saddle:Object.fromEntries(Object.entries(s.saddle).map(([k,o])=>[k,bounds(o)])),
    sleeve:Object.fromEntries(Object.entries(s.sleeve).map(([k,o])=>[k,bounds(o)]))}));
   const hFit=[],vFit=[],engagement=[],endMargins=[],lower=[],upper=[],padJoints=[],padSeats=[],mounts=[],mountSeats=[];
   const bodies=[],stems=[],carriages=[];
   for(const {pad,stem,saddle:a,sleeve:v} of jaws) {
    const c=union(Object.values(a)),s=union(Object.values(v));carriages.push(c);stems.push(stem);
    bodies.push(...Object.values(a),...Object.values(v));
    hFit.push(bar.min.x-a.left.max.x,a.right.min.x-bar.max.x,bar.min.z-a.bottom.max.z,a.top.min.z-bar.max.z);
    vFit.push(stem.min.x-v.left.max.x,v.right.min.x-stem.max.x,stem.min.y-v.front.max.y,v.back.min.y-stem.max.y);
    engagement.push(overlap(stem,s,'z'));endMargins.push(c.min.y-bar.min.y,bar.max.y-c.max.y);
    lower.push(stem.min.z-a.top.max.z);upper.push(pad.min.z-s.max.z);
    padJoints.push(Math.abs(stem.max.z-pad.min.z),Math.max(0,separation(stem,pad)));
    padSeats.push(Math.max(0,Math.min(overlap(stem,pad,'x'),overlap(stem,pad,'y'))));
    for(const wall of Object.values(v)) {
     mounts.push(Math.abs(wall.min.z-a.top.max.z),Math.max(0,separation(wall,a.top)));
     mountSeats.push(Math.max(0,Math.min(overlap(wall,a.top,'x'),overlap(wall,a.top,'y'))));
    }
   }
   const gauge=[root.children[thicknessColumnIndex],bottom,top].map(bounds),parts=[...bodies,...stems];
   return {
    widthAssemblyFixedPadGap:beamSides.min.y-jaws[0].pad.max.y,
    widthAssemblyMovingPadGap:jaws[1].pad.min.y-beamSides.max.y,
    widthAssemblyStemSidePlaneGap:Math.min(beamSides.min.y-stems[0].max.y,stems[1].min.y-beamSides.max.y),
    widthAssemblyUnderBeamPlaneGap:beamEnvelope.min.z-Math.max(bar.max.z,p.max.z,...bodies.map(a=>a.max.z)),
    widthAssemblyHorizontalBearingGap:Math.min(...hFit),widthAssemblyHorizontalBearingSlack:Math.max(...hFit),
    widthAssemblyVerticalBearingGap:Math.min(...vFit),widthAssemblyVerticalBearingSlack:Math.max(...vFit),
    widthAssemblyHorizontalEngagement:Math.min(...carriages.map(a=>overlap(a,bar,'y'))),
    widthAssemblyVerticalEngagement:Math.min(...engagement),widthAssemblyRailEndMargin:Math.min(...endMargins),
    widthAssemblyPlungerBottomGap:Math.min(...lower),widthAssemblyPadSleeveGap:Math.min(...upper),
    widthAssemblyPadJointGap:Math.max(...padJoints),widthAssemblyPadJointSeatOverlap:Math.min(...padSeats),
    widthAssemblySleeveJointGap:Math.max(...mounts),widthAssemblySleeveJointSeatOverlap:Math.min(...mountSeats),
    widthAssemblyPostBarJointGap:Math.max(0,postGap(bar)),widthAssemblyPostFootJointGap:Math.max(0,postGap(foot)),
    widthAssemblyPostBarInsertion:overlap(p,bar,'z'),widthAssemblyPostFootInsertion:overlap(p,foot,'z'),
    widthAssemblyPostGap:Math.min(...parts.map(postGap)),
    widthAssemblyBetweenCarriagesGap:separation(carriages[0],carriages[1]),
    widthAssemblyThicknessGap:Math.min(...parts.flatMap(a=>gauge.map(g=>separation(a,g))))
   };
  };
 }
 let bottom,top,nativeH=null;
 if(native) {
  nativeH=addElasticMicrometer(stage,{tx,sy,b,datumZ:sz+at(state.sagMM,.57)-thickness/2,frameMaterial:teal});
  ({bottom,top}=nativeH);
  updates.push(()=>nativeH.update(state.jaws.thickness,state.measuring,state.hTraverseMM));
 } else {
  box(root,[10,8,133],[tx,sy-b/2-17,78.5],m.black);
  bottom=box(root,[9,b/2+21,2],[tx,sy-b/4-8,sz-thickness/2-1],m.metal);
  top=box(root,[9,b/2+21,2],[tx,sy-b/4-8,sz+7],m.metal);
  updates.push(()=>{
   const jaw=elastic?state.jaws.thickness:state.jaws.diameter;
   const z=sz+at(state.sagMM,.57)-thickness/2;
   bottom.position.z=z-1-(state.measuring?0:7);
   top.position.z=z+jaw+1;
  });
 }
 label(elastic?'FLOATING b / h DATUMS':'DIAMETER CONTACTS',[151,9],[sx+len*.42,sy-52,14]);
 const ruler=texture(1940,110,c=>{
  c.fillStyle='#d4d9d5';c.fillRect(0,0,1940,110);c.strokeStyle='#213940';c.fillStyle='#213940';
  for(let mm=0;mm<=480;mm++) {const x=(mm+2.5)*4;c.beginPath();c.moveTo(x,0);c.lineTo(x,mm%10?24:45);c.stroke();
   if(mm%20===0) {c.font='31px monospace';c.textAlign='center';c.fillText(String(mm),x,86);}}
 });
 panel(root,[485,27.5],[sx+240,sy-28,13],ruler);
 function grid(c,w,hh,lo,hi,ylo,yhi,xunit,yunit) {
  const left=w*.11,right=w*.96,top=hh*.25,bottom=hh*.80;
  c.strokeStyle='#42606c';c.lineWidth=1.5;
  for(let i=0;i<=4;i++) {
   c.beginPath();c.moveTo(left,top+(bottom-top)*i/4);c.lineTo(right,top+(bottom-top)*i/4);c.stroke();
   c.beginPath();c.moveTo(left+(right-left)*i/4,top);c.lineTo(left+(right-left)*i/4,bottom);c.stroke();
  }
  c.fillStyle='#bbede1';text(c,`${ylo.toFixed(2)} .. ${yhi.toFixed(2)} ${yunit}`,left,hh*.18,hh*.095);
  text(c,lo.toFixed(2),left,hh*.91,hh*.095);
  text(c,((lo+hi)/2).toFixed(2)+' '+xunit,(left+right)/2,hh*.91,hh*.095,'center');
  text(c,hi.toFixed(2),right,hh*.91,hh*.095,'right');
  return {x:t=>left+(t-lo)/(hi-lo)*(right-left),y:v=>bottom-(v-ylo)/(yhi-ylo)*(bottom-top),top,bottom};
 }
 if(elastic) {
  display(P.timeFace,398,116,(c,r)=>{
   const [w,hh]=lcd(c,true);
   if(r.forceCoupling==='DC') {
    text(c,'DC BRIDGE / EMPTY FIXTURE TARE',w*.035,hh*.10,hh*.11);
    text(c,r.power?`${r.dcForceMN.toFixed(2)} mN`:'OFF',w*.94,hh*.40,hh*.30,'right');
    text(c,`DRAW ${r.drawMM.toFixed(3)} mm`,w*.035,hh*.70,hh*.17);
    text(c,'RANGE +/-2000 mN    RES 0.01 mN',w*.035,hh*.91,hh*.10);
    return;
   }
   text(c,!r.power?'FORCE ADC / OFF':`${r.recordStatus.toUpperCase()}  ${r.recordCount}/4096  F=${r.liveForceMN.toFixed(2)} mN`,w*.035,hh*.065,hh*.105);
   const a=Math.max(1,...state.forceTrace.map(p=>Math.abs(p.value)))*1.1;
   const g=grid(c,w,hh,0,r.timeSpanS,-a,a,'s','mN');
   c.strokeStyle='#84edc6';c.lineWidth=2.5;c.beginPath();
   let first=true;for(const p of state.forceTrace) if(p.t<=r.timeSpanS) {first?c.moveTo(g.x(p.t),g.y(p.value)):c.lineTo(g.x(p.t),g.y(p.value));first=false;}c.stroke();
  });
  display(P.spectrumFace,398,118,(c,r)=>{
   const [w,hh]=lcd(c,true);
   text(c,r.cursorMagnitudeMN===null?(!r.power?'FFT / OFF':`FFT / ${r.recordStatus.toUpperCase()}`):
    `CUR ${r.cursorHz.toFixed(2)} Hz  |  ${r.cursorMagnitudeMN.toFixed(3)} mN`,w*.035,hh*.065,hh*.102);
   const lo=r.fftSpanHz===80?Math.max(0,r.cursorHz-70):Math.max(0,r.cursorHz-3),hi=lo+r.fftSpanHz;
   const points=state.spectrum.map((v,i)=>({f:i*state.fftBinHz,a:v*1000})).filter(p=>p.f>=lo&&p.f<=hi);
   const ymax=Math.max(.01,...points.map(p=>p.a))*1.13,g=grid(c,w,hh,lo,hi,0,ymax,'Hz','mN');
   c.strokeStyle='#78d5f0';c.lineWidth=2.5;c.beginPath();
   points.forEach((p,i)=>i?c.lineTo(g.x(p.f),g.y(p.a)):c.moveTo(g.x(p.f),g.y(p.a)));c.stroke();
   c.strokeStyle='#f5ce72';c.beginPath();c.moveTo(g.x(r.cursorHz),g.top);c.lineTo(g.x(r.cursorHz),g.bottom);c.stroke();
  });
  label('TARED FORCE | HANN | 4.000 s | CURSOR 0.05 Hz',[395,9],[925,-176,98.2]);
 } else {
  display(P.timeFace,398,116,(c,r)=>{
   const [w,hh]=lcd(c,true);
   text(c,!r.power?'PHOTODIODE / OFF':`${r.captureStatus.toUpperCase()}  ${r.captureCount}/2048  ${r.clipped?'CLIPPED':'CH1 / VOLTS'}`,w*.035,hh*.065,hh*.105);
   const points=state.captureStatus==='live'?state.liveTrace:state.scopeTrace;
   const mean=r.meanVoltageV??2.5,span=Math.max(1,(r.peakToPeakV??0)*1.4);
   const low=Math.max(0,Math.min(5-span,Math.floor((mean-span/2)*10)/10)),high=Math.min(5,low+span);
   const g=grid(c,w,hh,0,r.timeSpanS,low,high,'s','V');
   c.strokeStyle='#80ecc7';c.lineWidth=2.5;c.beginPath();let first=true;
   for(const p of points) if(p.t<=r.timeSpanS) {const yy=Math.max(g.top,Math.min(g.bottom,g.y(p.value)));
    first?c.moveTo(g.x(p.t),yy):c.lineTo(g.x(p.t),yy);first=false;}c.stroke();
   for(const [t,name,col] of [[r.cursorAS,'A','#f4cf79'],[r.cursorBS,'B','#96ceff']]) if(t<=r.timeSpanS) {
    c.strokeStyle=col;c.fillStyle=col;c.beginPath();c.moveTo(g.x(t),g.top);c.lineTo(g.x(t),g.bottom);c.stroke();
    text(c,name,g.x(t)+9,g.top+hh*.09,hh*.105);
   }
  });
  display(P.spectrumFace,398,118,(c,r)=>{
   const [w,hh]=lcd(c);
   text(c,r.power?`DDS ${r.frequencyHz.toFixed(2)} Hz   ${r.excite?'SINE ON':'SINE OFF'}`:'DDS / OFF',w*.035,hh*.13,hh*.165);
   text(c,r.power?`LIVE DC ${r.meanVoltageV.toFixed(3)} V   Vpp ${r.peakToPeakV.toFixed(3)} V`:'CH1 / OFF    RANGE 0-5 V',w*.035,hh*.34,hh*.135);
   text(c,`A ${(r.cursorAS*1000).toFixed(1)} ms   ${r.voltageA===null?'--':r.voltageA.toFixed(3)} V`,w*.035,hh*.54,hh*.125);
   text(c,`B ${(r.cursorBS*1000).toFixed(1)} ms   ${r.voltageB===null?'--':r.voltageB.toFixed(3)} V`,w*.035,hh*.72,hh*.125);
   text(c,`B - A = ${r.deltaMS.toFixed(1)} ms`,w*.035,hh*.91,hh*.15);
  });
  label('CH1 / 0-5 V | MEMORY 1.000 s | CURSORS 0.1 ms',[397,9],[925,-176,98.2]);
 }
 // Physical plate, not an answer display. These constants specify the boundary model.
 box(root,[440,189,2],[295,194,1],m.metal);
 const plate=texture(1800,790,c=>drawProtocolPlate(c,elastic,{cartridge:state.cartridge,rootFixture:state.rootFixture}));
 panel(root,[432,181],[295,194,2.8],plate);
 for(const x of [83,507]) for(const y of [108,280]) stage.bolt(root,[x,y,3],2.3);
 function serviceClearances() {
  if(elastic) return {};
  root.updateWorldMatrix(true,true);
  const collarBox=new THREE.Box3().setFromObject(service.collar),inverse=service.collar.matrixWorld.clone().invert();
  let axial=Infinity,postGap=Infinity;
  for(const {side,post,fingers} of service.retainers) {
   const bounds=new THREE.Box3().setFromObject(post);
   postGap=Math.min(postGap,side>0?bounds.min.x-collarBox.max.x:collarBox.min.x-bounds.max.x);
   for(const {pad} of fingers) for(const x of [-.5,.5]) for(const y of [-1.4,1.4]) for(const z of [-1.5,1.5]) {
    const point=new THREE.Vector3(x,y,z).applyMatrix4(pad.matrixWorld).applyMatrix4(inverse);
    axial=Math.min(axial,side*point.x-state.collarWidthMM/2);
   }
  }
  return {forkGap:collarBox.min.z-service.carrier.position.z,retainerAxialGap:axial,
   retainerPostClearance:postGap,retainerBeamGap:4.6-b/2,
   retainerOpticalPlane:.96*len-state.positionMM-state.collarWidthMM/2-6.8};
 }
 function clearances() {
  const low=state.sagMM[0]+state.beamDeflectionMM[0];
  const atH=at(state.beamDeflectionMM,.57),tip=at(state.beamDeflectionMM,1);
  const hSide=native?state.hTraverseMM-b/2-2.5:-Infinity;
  const v={lengthJaw:state.jaws.length-len,
   thicknessJaw:Math.max(hSide,(elastic?state.jaws.thickness:state.jaws.diameter)-thickness-atH),
   lowerGauge:Math.max(hSide,state.measuring?atH:7+atH),
   beamAboveDeck:Math.min(...state.sagMM.map((v,i)=>sz+v+state.beamDeflectionMM[i]-thickness/2-13)),
   knobMount:1.5};
  if(elastic) Object.assign(v,{widthJaw:state.jaws.width-b,guideLower:2+low,guideUpper:2-low,
   hookGap:tip-state.drawMM+state.hookRetractionMM,...widthGaugeClearances(),...(nativeH?nativeH.clearances():{})});
  else Object.assign(v,{positionLow:state.positionMM-P.massTravel.min,positionHigh:P.massTravel.max-state.positionMM,
   collarToGauge:state.positionMM-.57*len-state.collarWidthMM/2-4.5,
   collarToOptics:.96*len-state.positionMM-state.collarWidthMM/2-7.5,
   airGap:beamZ(.5)-thickness/2-(sz-4.7),
   opticalSideGap:23.5-b/2,gateLow:state.gateMM+3,gateHigh:6-state.gateMM,
   ...serviceClearances(),lengthSlideToOptics:48-4-(b/2+31+5.5)});
  return v;
 }
 let maxPenetration=0;
 function sync() {
  const r=readDisplay();knobs.forEach(({k,get,pitch})=>h.spin(k,-2*Math.PI*get()/pitch));updates.forEach(f=>f());
  const p=beamGeo.attributes.position;
  for(let i=0;i<p.count;i++) {const u=(beamBase[3*i]+len/2)/len;
   p.setZ(i,beamBase[3*i+2]+at(state.sagMM,u)+at(state.beamDeflectionMM,u));}
  p.needsUpdate=true;beamGeo.computeVertexNormals();
  for(const d of displays) {d.draw(d.tex.canvas.getContext('2d'),r);d.tex.texture.needsUpdate=true;}
  maxPenetration=Math.max(maxPenetration,0,...Object.values(clearances()).map(v=>-v));
 }
 const render=stage.render;sync();
 return {...stage,render(view){sync();render(view);},audit:()=>({max_recorded_penetration:maxPenetration,
  clearances_mm:clearances(),service:elastic?null:{collarZMM:service.collar.position.z,cradleZMM:service.carrier.position.z,
   retaining:!state.mounted||state.measuring},scope:'mm: real gauge openings, specimen/deck; '+
   (elastic?'elastic guide stops and drop-away release hook. ':'collar carriage stops, cradle seat, true transformed axial retaining-pad planes, posts, optical head/rod, air nozzle and optical lift travel. ')
   +'Fixed joints, bearing fits, spring anchors and intentional gauge/retaining contacts are excluded; axial pad separation is still checked.'})};
}
