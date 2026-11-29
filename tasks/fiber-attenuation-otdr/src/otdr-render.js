import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {O,OTDR_LAYOUT as L} from './otdr-geometry.js';
import {SCREEN,drawOtdrScreen} from './otdr-screen.js';
import {M} from './otdr-metrology.js';
import {MANDREL_LEAD_RADIUS_MM,mandrelLeadPoints,mandrelLeadClearance} from './otdr-mechanics.js';

export function makeOtdrRenderer(canvas,state,renderSize,read) {
 const stage=createStage(canvas,{renderSize});
 const {root,materials:m,box,cylinder,texture,panel}=stage,h=hardware(stage);
 const blue=stage.mat('#285968',.35,.44),cream=stage.mat('#e3e4d7',.08,.65);
 const fiber=stage.mat('#e6a82b',.05,.58),gold=stage.mat('#ae8e53',.65,.3);
 const orange=stage.mat('#b96736',.15,.5),led=stage.mat('#3a4c41');
 const label=(s,size,pos,color='#243d43')=>h.print(root,s,size,pos,color);
 box(root,O.benchSize,O.benchCenter,m.bench);
 box(root,[1080,12,24],[600,284,-5],m.black);
 h.housing(root,L.housing.size,L.housing.center,blue,9);
 box(root,[544,408,2],[420,7,131],cream);
 label('OPTICAL TIME DOMAIN REFLECTOMETER',[488,11],[420,201,132.2]);
 for(let j=0;j<8;j++)box(root,[1,13,2],[696,-65+j*20,101],m.ink);
 const [sx,sy,sz]=L.screen,[sw,sh]=L.screenSize;
 box(root,[sw+9,sh+9,4],[sx,sy,sz-2.5],m.black);
 const tex=texture(SCREEN.width,SCREEN.height,()=>{});
 const face=panel(root,L.screenSize,L.screen,tex);if(face)face.castShadow=false;
 const knobs={};
 for(const id of ['pulse','cursorA','cursorB']) {
  const p=L.controls[id],r=id==='pulse'?17:20;
  cylinder(root,r+3,1.3,[p[0],p[1],p[2]-5.8],m.metal);
  knobs[id]=h.dialKnob(root,p,r);stage.register(id,knobs[id],['turn']);
  label(id==='pulse'?'PULSE':id==='cursorA'?'CURSOR A':'CURSOR B',[88,9],[p[0],p[1]-29,133]);
  label(id==='pulse'?'100 ns / rev':'0.50 km / rev',[90,7],[p[0],p[1]-43,133]);
 }
 for(const [id,title] of [['power','POWER'],['run',state.metrology?'TRIGGER':'RUN / HOLD']]) {
  const p=L.controls[id],g=new THREE.Group();g.position.set(...p);root.add(g);
  cylinder(g,12,2,[0,0,-4],m.metal);cylinder(g,9,5,[0,0,0],id==='power'?orange:blue);
  stage.register(id,g,['press']);label(title,[68,8],[p[0],p[1]-27,133]);
 }
 cylinder(root,3,1.5,[286,-125,135],led);
 if(!state.metrology)label('RAW RETURN : 10 log POWER  /  TWO-WAY LOSS',[440,8],[420,-187,133]);
 const extraKnobs={};
 if(state.metrology){
  for(const [id,p,title]of [['input',[615,-176,140],'INPUT'],['reference',[268,-178,140],'I / I0'],['temperature',[793,-57,72],'TEMP'],['radius',[930,-68,32],'RADIUS']]){
   const onFace=id==='input'||id==='reference';
   if(!onFace)h.housing(root,[64,76,26],[p[0],p[1]-4,p[2]-17],blue,4);
   cylinder(root,17,1,[p[0],p[1],p[2]-6],m.metal);
   extraKnobs[id]=h.dialKnob(root,p,14);stage.register(id,extraKnobs[id],['turn']);
   label(title,[61,6],[p[0],p[1]-(onFace?20:24),onFace?133:p[2]-3.8]);
   if(!onFace)label(id==='temperature'?'5 C / rev':'5 mm / rev',[61,5],[p[0],p[1]-33,p[2]-3.8]);
  }
  h.housing(root,[126,142,38],[768,104,24],blue,5);
  box(root,[118,134,1],[768,104,43.5],cream);
  label('I0 1.000 mA',[106,9],[768,162,44.2]);
  for(const [y,us]of [[130,10],[74,40]]){
   cylinder(root,13,6,[746,y,47],m.metal);
   cylinder(root,8,8,[746,y,53],gold);
   box(root,[44,17,9],[790,y,49],m.black);
   label(us.toFixed(3)+' us',[102,8],[768,y-19,44.2]);
  }
  const refPort=h.terminal(root,[708,102,44.5],blue);
  h.cable(root,[refPort,[701,103,73],[699,49,97],[698,16,117]],m.black,1.4);
 }

 // One socket, one launch lead, one specimen. There is no receiver at the far end.
 const port=new THREE.Group();port.position.set(...L.controls.connect);root.add(port);
 cylinder(port,10,4,[0,0,-3],m.metal);cylinder(port,6,2,[0,0,0],m.ink);
 stage.register('connect',port,['press']);
 label('FIBER LINK',[71,8],[651,-157,133]);
 const plug=new THREE.Group();root.add(plug);
 cylinder(plug,5.3,8,[0,0,0],gold);cylinder(plug,7.6,10,[0,0,7],blue);
 for(let i=0;i<4;i++)cylinder(plug,7.8,.6,[0,0,4+i*2],m.metal);
 cylinder(plug,3.4,12,[0,0,18],fiber);stage.register('connect',plug,['press']);
 for(const dx of [-9.5,9.5])box(root,[3,9,33],[L.parked[0]+dx,L.parked[1],149],m.black);
 box(root,[22,8,3],[L.parked[0],L.parked[1],152.5],m.black);
 const [lx,ly,lz]=L.launch;
 h.housing(root,[192,98,54],L.launch,blue,7);
 box(root,[184,90,1.2],[lx,ly,lz+27.6],cream);
 label('LEAD',[152,9],[lx,ly+24,64.3]);
 label(`${O.launchKm.toFixed(3)} km`,[127,16],[lx,ly+1,64.3]);
 label('850 nm',[102,8],[lx,ly-24,64.3]);
 const leadIn=h.terminal(root,[752,-145,64.4],blue);
 const leadOut=h.terminal(root,[922,-145,64.4],blue);
 const jumpers=[L.parked,L.seated].map(p=>h.cable(root,
  [[p[0],p[1],p[2]+24],[p[0]+18,p[1]-16,p[2]+32],
   [722,-183,124],[746,-166,96],leadIn],fiber,2));
 if(!state.profile)h.cable(root,[leadOut,[965,-116,99],[1001,-65,95],[978,-20,75]],fiber,1.8);

 // Wound surface represents the full pack, not a visually shortened fiber.
 const [cx,cy]=L.spool;
 cylinder(root,37,11,[cx,cy,5.5],m.black);
 cylinder(root,113,4,[cx,cy,13],m.black);
 const mandrel=new THREE.Group();mandrel.position.set(cx,cy,0);root.add(mandrel);
 let mandrelRadius=null;
 if(!state.metrology){
  cylinder(root,106,64,[cx,cy,47],orange);
  for(let j=0;j<15;j++)stage.ring(root,105.8,106.5,.6,[cx,cy,17+j*4],gold,'z');
  for(let r=42;r<105;r+=3)stage.ring(root,r,r+.8,.7,[cx,cy,79.4],fiber,'z');
  cylinder(root,38,76,[cx,cy,49],m.metal);
 }else{
  for(const dx of [-88,88])box(root,[10,116,69],[cx+dx,cy,49],m.metal);
  box(root,[155,5,5],[cx,cy-49,26],m.metal);
  for(let mm=18;mm<=48;mm+=2){
   box(root,[.5,mm%10===0?8:4,.4],[cx-75+(mm-18)*4,cy-49,29],m.ink);
   if(mm%10===0)label(String(mm),[14,6],[cx-75+(mm-18)*4,cy-61,29]);
  }
  label('R / mm',[41,7],[cx+77,cy-61,29]);
 }
 stage.ring(root,105,114,3,[cx,cy,83],m.black,'z');
 for(const angle of [0,2*Math.PI/3,4*Math.PI/3]) {
  const spoke=box(root,[70,7,3],[cx+75*Math.cos(angle),cy+75*Math.sin(angle),83],m.metal);
  spoke.rotation.z=angle;
 }
 if(!state.metrology){cylinder(root,34,2,[cx,cy,88],cream);label('DUT',[45,18],[cx,cy,89.2]);}
 label(state.metrology?'DUT':state.profile?'LP01 TEST FIBER':'TEST FIBER',[194,10],[cx,211,1]);
 // Cleaved far end is parked in an insulating support; it is not a second port.
 if(!state.profile)h.cable(root,[[1048,42,75],[1080,20,65],[1084,-43,42],[1066,-66,27]],fiber,1.8);
 box(root,[28,34,19],[1066,-71,9.5],m.black);
 cylinder(root,5,17,[1066,-71,25],gold,'y');
 cylinder(root,1.2,1,[1066,-80,25],m.white,'y');
 label('OPEN END',[96,9],[1066,-106,1]);

 let endLights=[];
 if(state.profile){
  // Fixed reciprocal fiber selector: one lead, two specimen ends, and a single
  // open termination. Cables remain real geometry; the internal optical path swaps.
  h.housing(root,[128,86,50],[1040,-150,32],blue,6);
  box(root,[120,78,1],[1040,-150,57.6],cream);
  label('END SELECT',[98,8],[1040,-176,58.3]);
  const selector=h.dialKnob(root,[1040,-149,64],12);stage.register('end',selector,['press']);
  const ports={in:h.terminal(root,[978,-149,58],blue),one:h.terminal(root,[1016,-106,58],blue),two:h.terminal(root,[1064,-106,58],blue),open:h.terminal(root,[1102,-149,58],blue)};
  h.cable(root,[leadOut,[944,-165,75],ports.in],fiber,1.8);
  h.cable(root,[ports.one,[1005,-73,92],[978,-20,75]],fiber,1.8);
  h.cable(root,[ports.two,[1104,-43,93],[1080,20,95],[1048,42,75]],fiber,1.8);
  h.cable(root,[ports.open,[1120,-108,45],[1083,-68,38],[1066,-66,27]],fiber,1.8);
  for(const [id,x]of [['END 1',1009],['END 2',1071]]){
   label(id,[48,6],[x,-129,58.3]);const mat=stage.mat('#334b40');cylinder(root,2.5,1,[x,-141,58.3],mat);endLights.push(mat);
  }
  selector.userData.routeIndicator=true;
 }
 let last=null,minKnobClearance=Infinity,minLeadClearance=Infinity,maxPenetration=0;
 const baseRender=stage.render;
 function render(view) {
  const d=read();
  if(state.metrology){
   d.waveformMv=read.waveform();
   h.spin(extraKnobs.input,Math.PI/2-state.input*Math.PI/3);
   h.spin(extraKnobs.reference,Math.PI/2-2*Math.PI*state.referenceDb/10);
   h.spin(extraKnobs.temperature,Math.PI/2-2*Math.PI*state.temperatureSetC/5);
   h.spin(extraKnobs.radius,Math.PI/2-2*Math.PI*state.radiusSetMm/5);
   if(d.radiusMm!==mandrelRadius){
    while(mandrel.children.length){const child=mandrel.children[0];mandrel.remove(child);child.traverse(o=>o.geometry?.dispose());}
    const r=d.radiusMm;
    cylinder(mandrel,r-.8,47,[0,0,43.5],m.metal);
    for(let j=0;j<10;j++)stage.ring(mandrel,r,r+.8,.8,[0,0,23+j*4.4],fiber,'z');
    stage.ring(mandrel,r+1.8,r+4,2,[0,0,69],orange,'z');
    for(const points of mandrelLeadPoints(r)){
     const lead=h.cable(mandrel,points,fiber,MANDREL_LEAD_RADIUS_MM);
     const clearance=mandrelLeadClearance(lead.geometry,r);
     minLeadClearance=Math.min(minLeadClearance,clearance);
     maxPenetration=Math.max(maxPenetration,-clearance);
    }
    box(mandrel,[7,10,7],[-75+(r-18)*4,-49,33],orange);
    mandrelRadius=r;
   }
  }
  h.spin(knobs.pulse,Math.PI/2-2*Math.PI*d.pulseNs/O.pulsePitchNs);
  h.spin(knobs.cursorA,Math.PI/2-2*Math.PI*d.cursorA.distanceKm/O.cursorPitchKm);
  h.spin(knobs.cursorB,Math.PI/2-2*Math.PI*d.cursorB.distanceKm/O.cursorPitchKm);
  plug.position.set(...(d.connected?L.seated:L.parked));
  jumpers[0].visible=!d.connected;jumpers[1].visible=d.connected;
  endLights.forEach((mat,i)=>mat.color.set(i===Number(state.reverse)?'#82d9a0':'#334b40'));
  led.color.set(d.power&&d.running?'#84ce68':'#3a4c41');
  led.emissive.set(d.power&&d.running?'#245f18':'#000000');
  const key=JSON.stringify(d);
  if(tex&&key!==last){drawOtdrScreen(tex.canvas.getContext('2d'),d);tex.texture.needsUpdate=true;last=key;}
  baseRender(view);
  for(const [id,k] of Object.entries(knobs)) {
   const clearance=new THREE.Box3().setFromObject(k).min.z-(L.controls[id][2]-5.8+.65);
   minKnobClearance=Math.min(minKnobClearance,clearance);maxPenetration=Math.max(maxPenetration,-clearance,0);
  }
  for(const k of Object.values(extraKnobs)) {
   const clearance=new THREE.Box3().setFromObject(k).min.z-(k.position.z-5.5);
   minKnobClearance=Math.min(minKnobClearance,clearance);maxPenetration=Math.max(maxPenetration,-clearance,0);
  }
 }
 return {...stage,render,audit(){return {
  units:state.metrology?'mm; round-trip time us; nominal distance km; receiver V; temperature C':'mm; round-trip time s; distance km; raw return dB (10 log power)',variant:state.variant,
  max_recorded_penetration:maxPenetration,min_knob_clearance_mm:minKnobClearance,
  cursor_travel_valid:[state.cursorAkm,state.cursorBkm].every(x=>x>=0&&x<=O.rangeKm),
  pulse_travel_valid:state.pulseNs>=O.pulseMinNs&&state.pulseNs<=O.pulseMaxNs,
  mandrel_clearance_mm:state.metrology?88-5-(read().radiusMm+4):null,
  winding_core_clearance_mm:state.metrology?.8:null,
  winding_spoke_clearance_mm:state.metrology?81.5-70:null,
  min_mandrel_lead_clearance_mm:state.metrology?minLeadClearance:null,
  scope:'Knob envelopes and washers; constrained plug detents; mandrel pack and lead radius envelopes against core, rim, frame and spokes. Lead-to-winding junctions and intentional mating contacts excluded.'
 };}};
}
