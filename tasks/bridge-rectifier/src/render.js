import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,layout} from './geometry.js';
export {scopeView,circuitView,sourceView} from './geometry.js';

export function makeRenderer(canvas,state,renderSize,read) {
 const stage=createStage(canvas,{renderSize}),h=hardware(stage);
 const {root,materials:m,box,cylinder,ring,texture,panel}=stage,L=layout(state);
 const navy=stage.mat('#234a60',.35,.45),cream=stage.mat('#e6e5d9',.08,.6);
 const orange=stage.mat('#bc602e',.28,.47),graphite=stage.mat('#303f49',.35,.45);
 const red=stage.mat('#b64034',.08,.5),blue=stage.mat('#315aa8',.15,.45);
 const pcb=stage.mat('#145646',.15,.65),copper=stage.mat('#c3a166',.65,.4);
 const displays=[],knobs=[],links=[];
 const label=(text,size,pos,color='#243943')=>h.print(root,text,size,pos,color);
 box(root,G.bench.size,G.bench.center,m.bench);
 box(root,[1100,12,34],[600,329,-8],graphite);
 for(const x of [80,1120])box(root,[24,620,10],[x,10,-30],graphite);
 function chassis(spec,color,title) {
  h.housing(root,spec.size,spec.center,color,9);
  // Hardware supplies the upper 6 mm of each foot; extend to the Z=0 bench surface.
  for(const dx of [-spec.size[0]/2+12,spec.size[0]/2-12])
   for(const dy of [-spec.size[1]/2+12,spec.size[1]/2-12])
    cylinder(root,7,6,[spec.center[0]+dx,spec.center[1]+dy,spec.center[2]-spec.size[2]/2-9],m.rubber);
  box(root,[spec.size[0]-7,spec.size[1]-7,1.5],[spec.center[0],spec.center[1],spec.top+.7],cream);
  label(title,[spec.size[0]-32,10],[spec.center[0],spec.center[1]+spec.size[1]/2-13,spec.top+1.6]);
  for(let i=0;i<9;i++)box(root,[1.1,6,18],[spec.center[0]+spec.size[0]/2+.4,spec.center[1]-45+i*10,spec.top-28],m.ink);
 }
 if(state.variant==='bench') {
  chassis(L.source,navy,'ISOLATED SINE SOURCE');
  chassis(L.circuit,graphite,'BR-4  /  DISCRETE BRIDGE');
  chassis(L.scope,navy,'DIGITAL STORAGE OSCILLOSCOPE');
 } else {
  chassis(L.housing,orange,'BR-4M    •    BRIDGE RECTIFIER / FILTER MODULE');
  box(root,[3,400,1],[627,10,124.2],orange);
  label('ISOLATED SOURCE',[173,9],[316,221,124.3]);
  label('10-BIT DIGITAL OSCILLOSCOPE',[315,10],[798,217,124.3]);
  // Recessed carrying handle and impact guards distinguish the portable module.
  for(const x of [211,989])box(root,[14,423,8],[x,20,128],graphite);
  box(root,[220,18,15],[600,259,88],m.rubber);
  for(const x of [482,718])box(root,[16,40,14],[x,248,88],m.metal);
 }
 function display(pos,w,height,draw) {
  box(root,[w+9,height+9,3],[pos[0],pos[1],pos[2]+1.5],graphite);
  box(root,[w+3,height+3,1],[pos[0],pos[1],pos[2]+3.4],m.black);
  const tex=texture(1024,Math.round(1024*height/w),()=>{});
  const face=panel(root,[w,height],[pos[0],pos[1],pos[2]+4.1],tex);
  if(face)face.castShadow=false;
  if(tex)displays.push({tex,draw});
 }
 display(L.sourceScreen,state.variant==='bench'?179:184,62,(c,a)=>{
  const w=c.canvas.width,ht=c.canvas.height;
  c.fillStyle='#d0dfbd';c.fillRect(0,0,w,ht);c.fillStyle='#213a35';
  c.textAlign='left';c.textBaseline='middle';c.font=`600 ${ht*.105}px sans-serif`;
  c.fillText('SECONDARY SETPOINT  /  SINE',w*.035,ht*.11);
  c.font=`600 ${ht*.265}px monospace`;c.fillText(a.sourceRmsV.toFixed(2)+' Vrms',w*.035,ht*.37);
  c.font=`600 ${ht*.22}px monospace`;c.fillText(a.frequencyHz.toFixed(1)+' Hz',w*.035,ht*.65);
  c.font=`600 ${ht*.11}px sans-serif`;c.fillText(a.power?'OUTPUT ON  •  ISOLATED':'OUTPUT OFF  •  ISOLATED',w*.035,ht*.89);
 });
 const [sx,sy,sz]=L.sourceScreen;
 box(root,[184,30,1],[sx,sy-53,sz+.2],m.metal);
 label('U / f',[176,7],[sx,sy-46,sz+.85]);
 label(`${state.plate.voltage.toFixed(2)} Vrms   /   ${state.plate.frequency.toFixed(1)} Hz`,[170,10],[sx,sy-57,sz+.85]);

 display(L.scopeScreen,...L.scopeScreenSize,(c,a)=>{
  const w=c.canvas.width,ht=c.canvas.height;
  c.fillStyle='#071b23';c.fillRect(0,0,w,ht);c.textBaseline='middle';c.textAlign='left';
  c.font='600 27px sans-serif';c.fillStyle='#ecdb67';c.fillText('CH1  '+a.coupling,w*.025,30);
  c.fillStyle=a.clipped?'#ff8069':'#84cabb';c.font='23px monospace';
  c.fillText(a.clipped?'CLIPPED':a.acquired?'RUN':'RUN',w*.31,30);
  const x=57,y=69,gw=w-78,gh=ht-217;
  c.strokeStyle='#29434a';c.lineWidth=1;
  for(let i=0;i<=10;i++){c.beginPath();c.moveTo(x+gw*i/10,y);c.lineTo(x+gw*i/10,y+gh);c.stroke();}
  for(let i=0;i<=8;i++){c.beginPath();c.moveTo(x,y+gh*i/8);c.lineTo(x+gw,y+gh*i/8);c.stroke();}
  c.strokeStyle='#50717a';c.lineWidth=2;c.strokeRect(x,y,gw,gh);
  c.setLineDash([6,7]);c.beginPath();c.moveTo(x,y+gh/2);c.lineTo(x+gw,y+gh/2);c.stroke();c.setLineDash([]);
  c.fillStyle='#a8bec4';c.font='18px monospace';c.textAlign='right';
  for(const div of [-4,0,4])c.fillText((a.offsetV+div*a.vDiv).toFixed(1),x-9,y+gh*(.5-div/8));
  c.textAlign='left';c.fillText('V',8,y-15);
  if(a.samples.length) {
   c.save();c.beginPath();c.rect(x,y,gw,gh);c.clip();c.strokeStyle='#fff06a';c.lineWidth=2.6;c.beginPath();
   for(let i=0;i<a.samples.length;i++) {
    const px=x+gw*a.sampleTimesMs[i]/(10*a.timeMs),py=y+gh*(.5-(a.samples[i]-a.offsetV)/(8*a.vDiv));
    if(i===0)c.moveTo(px,py);else c.lineTo(px,py);
   }
   c.stroke();c.restore();
  } else {
   c.fillStyle='#93a9af';c.font='25px monospace';c.textAlign='center';c.fillText('NO ACQUISITION',x+gw/2,y+gh/2);c.textAlign='left';
  }
  c.fillStyle='#d6e6e9';c.font='25px monospace';
  c.fillText(`${a.vDiv.toFixed(2)} V/div`,w*.028,ht-119);
  c.fillText(`${a.timeMs.toFixed(1)} ms/div`,w*.37,ht-119);
  c.fillText(`POS ${a.offsetV.toFixed(2)} V`,w*.69,ht-119);
  // Raw trace and native ranges only; no automatic task answers.
  c.fillStyle='#7697a0';c.font='16px sans-serif';c.fillText('10 bit ADC   |   1 MΩ   |   AC: 5.3 Hz   |   0.01 V display',w*.028,ht-14);
 });
 function dial(id,r,title,unit) {
  const p=L.controls[id];ring(root,r+1,r+4,2,[p[0],p[1],p[2]-6],m.metal,'z');
  const ticks=texture(512,512,c=>{c.clearRect(0,0,512,512);c.strokeStyle='#263e49';
   for(let i=0;i<40;i++){const a=i*Math.PI/20;c.lineWidth=i%5===0?3:1.5;c.beginPath();c.moveTo(256+211*Math.cos(a),256+211*Math.sin(a));c.lineTo(256+(i%5===0?184:197)*Math.cos(a),256+(i%5===0?184:197)*Math.sin(a));c.stroke();}});
  const face=panel(root,[2*r+28,2*r+28],[p[0],p[1],p[2]-9.1],ticks);
  if(face){face.material.transparent=true;face.castShadow=false;face.userData.ignoreRay=true;}
  const k=h.dialKnob(root,p,r);stage.register(id,k,['turn']);knobs.push({id,k,p,r});
  label(title,[82,9],[p[0],p[1]-33,p[2]-9]);
 }
 dial('voltage',18,'AMPLITUDE','2 V / rev  •  4–14 V');
 dial('frequency',18,'FREQUENCY','10 Hz / rev  •  40–80');
 dial('volts',18,'VOLTS / DIV','4 detents / rev');
 dial('time',18,'TIME / DIV','4 detents / rev');
 dial('offset',18,'VERTICAL POS','4 V / rev  •  ±20 V');
 function button(id,color,title) {
  const p=L.controls[id];cylinder(root,12,3,[p[0],p[1],p[2]],m.metal);
  const cap=cylinder(root,9,5,[p[0],p[1],p[2]+4],color);stage.register(id,cap,['press']);
  label(title,[73,8],[p[0],p[1]-19,p[2]-2]);return cap;
 }
 button('power',red,'OUTPUT ON/OFF');button('coupling',blue,'DC / AC');button('measure',m.black,'MEASURE');
 const led=stage.mat('#293d30',.05,.35),pp=L.controls.power;
 cylinder(root,3,2,[pp[0]+19,pp[1],pp[2]],led);
 // Four discrete junctions, two load branches and six separately operated knife links.
 const [cx,cy,cz]=L.circuitCenter;
 const at=(x,y,z=0)=>[cx+x,cy+y,cz+z];
 box(root,[306,308,1.5],at(0,-29,-.75),pcb);
 for(const x of [-144,144])for(const y of [-174,115])stage.bolt(root,at(x,y,.7),2.2);
 const silk=(text,w,x,y)=>label(text,[w,7.5],at(x,y,.3),'#e9e6c8');
 silk('4 × 1N5408 / Si',86,72,118);
 
 function trace(points) {
  for(let i=1;i<points.length;i++) {
   const a=points[i-1],b=points[i],dx=b[0]-a[0],dy=b[1]-a[1];
   const strip=box(root,[Math.hypot(dx,dy),1.5,.25],at((a[0]+b[0])/2,(a[1]+b[1])/2,.18),copper);
   strip.rotation.z=Math.atan2(dy,dx);
  }
 }
 function link(id) {
  const p=L.controls[id],g=new THREE.Group();g.position.set(p[0],p[1],cz);root.add(g);
  box(g,[20,30,3],[0,0,1.6],cream);
  for(const y of [-11,11]){cylinder(g,3.3,6,[0,y,5],m.metal);stage.bolt(g,[0,y,8],1.6);}
  const blade=new THREE.Group();blade.position.set(0,-11,8);g.add(blade);
  box(blade,[5,23,1.4],[0,11.5,0],copper);
  box(blade,[13,10,5],[0,14,3.2],id==='cap'?blue:graphite);
  if(id==='cap') {
   // Normally-closed auxiliary contact meets the blade tip only at its OPEN stop.
   cylinder(g,.8,26,[8,-1.7,15],m.metal);
   box(g,[9,3,1.2],[4,-1.7,28],copper);
  }
  stage.register(id,g,['press']);
  const lamp=stage.mat('#794839',.1,.55);cylinder(g,2,1,[7,9,3.5],lamp);
  links.push({update(){blade.rotation.x=state.links[id]?0:65*Math.PI/180;lamp.color.set(state.links[id]?'#7ed58b':'#794839');},
   penetration(){blade.updateWorldMatrix(true,true);return Math.max(0,cz-new THREE.Box3().setFromObject(blade).min.z);}});
  silk(id.toUpperCase()+' LINK',58,p[0]-cx,p[1]-cy+(id==='d1'||id==='d2'?22:-23));
  return [[p[0]-cx,p[1]-cy-11],[p[0]-cx,p[1]-cy+11]];
 }
 const contacts={};for(const id of G.links)contacts[id]=link(id);
 function node(x,y,text,color) {
  const end=h.terminal(root,at(x,y,1),color);silk(text,40,x,y+16);return end;
 }
 const A=node(-132,10,'~ A',m.white),B=node(132,10,'~ B',m.white);
 const P=node(0,103,'+ OUT',red),N=node(0,-82,'− OUT',blue);
 function diode(id,x,y,angle) {
  const g=new THREE.Group();g.position.set(...at(x,y,11));g.rotation.z=angle;root.add(g);
  cylinder(g,.55,60,[0,0,0],m.steel,'x');
  cylinder(g,2.7,10,[0,0,0],m.black,'x');
  cylinder(g,2.76,1.5,[3.1,0,0],m.metal,'x'); // real cathode band faces the outgoing node
  const ends=[-30,30].map(u=>[x+u*Math.cos(angle),y+u*Math.sin(angle)]);
  for(const p of ends){cylinder(root,1,11,at(...p,5.5),m.steel);cylinder(root,2.3,.4,at(...p,.3),copper);}
  silk(id.toUpperCase()+(Math.cos(angle)<0?'  K ← A':'  A → K'),65,x,y+(y>0?16:-16));return ends;
 }
 const d1=diode('d1',-49,67,.52),d2=diode('d2',49,67,Math.PI-.52);
 const d3=diode('d3',-48,-49,Math.PI-.52),d4=diode('d4',48,-49,.52);
 trace([[-132,10],contacts.d1[0]]);trace([contacts.d1[1],d1[0]]);trace([d1[1],[0,103]]);
 trace([[132,10],contacts.d2[0]]);trace([contacts.d2[1],d2[0]]);trace([d2[1],[0,103]]);
 trace([[0,-82],d3[0]]);trace([d3[1],contacts.d3[0]]);trace([contacts.d3[1],[-132,10]]);
 trace([[0,-82],d4[0]]);trace([d4[1],contacts.d4[0]]);trace([contacts.d4[1],[132,10]]);
 // Electrolytic: positive and negative radial leads. OPEN includes a discharge contact.
 const capR=state.plate.capacitanceUF>330?9:7,capH=state.plate.capacitanceUF>330?31:24;
 const capX=-53,capY=-108;
 for(const dx of [-5,5])cylinder(root,.6,8,at(capX+dx,capY,4),m.steel);
 cylinder(root,capR,capH,at(capX,capY,8+capH/2),navy);
 cylinder(root,capR-.5,1,at(capX,capY,8+capH),m.metal);
 box(root,[capR*1.25,.3,.1],at(capX,capY,8.6+capH),m.ink);
 box(root,[.3,capR*1.25,.1],at(capX,capY,8.6+capH),m.ink);
 box(root,[3,.25,capH-3],at(capX,capY-capR,8+capH/2),cream);
 silk(`${state.plate.capacitanceUF} µF / 35 V`,93,-64,-85);
 silk('+',10,capX-13,capY-6);silk('−',10,capX+14,capY-6);
 trace([contacts.cap[0],[-85,-124],[capX-5,capY]]);
 // The pivot is C+, closed contact is +OUT, open contact leads to the safety bleed.
 cylinder(root,.45,32,at(-113,-150,5),m.steel,'x');
 box(root,[18,5,5],at(-113,-150,5),cream);
 for(const x of [-129,-97])cylinder(root,.65,5,at(x,-150,2.5),m.steel);
 cylinder(root,.65,5,at(0,-162,2.5),m.steel);
 trace([[-59,-136.7],[-85,-143],[-129,-150]]);
 trace([[-97,-150],[-96,-168],[0,-168],[0,-162]]);
 silk('220Ω BLEED',60,-114,-135);
 // Ceramic power load with axial leads and a visible rating.
 cylinder(root,.65,58,at(62,-108,8),m.steel,'x');
 box(root,[25,10,10],at(62,-108,8),cream);
 label(String(state.plate.resistanceOhm)+'Ω',[22,6],at(62,-108,13.2));
 for(const x of [33,91])cylinder(root,.8,8,at(x,-108,4),m.steel);
 silk(`RL ${state.plate.resistanceOhm} Ω / 2 W`,98,69,-85);
 trace([contacts.load[1],[33,-108]]);
 // Insulated + and − buses are raised at crossings; the PCB traces beneath cannot short.
 const bus=(points,color)=>h.cable(root,points.map(p=>at(...p)),color,1.0);
 bus([[0,103,7],[-142,96,7],[-142,-119,7],[-67,-124,7]],red);
 bus([[0,103,8],[143,96,8],[143,-159,8],[67,-146,8]],red);
 bus([[0,-82,5],[0,-162,5],[-28,-162,5],[capX+5,capY,5]],blue);
 bus([[0,-162,5],[111,-162,5],[91,-108,5]],blue);
 // External AC secondary and the high-impedance CH1 probe. All cable ends terminate on metal posts.
 function terminal(pos,color,text) {const end=h.terminal(root,pos,color);label(text,[33,7],[pos[0],pos[1]+14,pos[2]+.3]);return end;}
 const module=state.variant==='module';
 const outA=terminal(module?[239,-178,125]:[200,-62,134],red,'AC A');
 const outB=terminal(module?[278,-178,125]:[284,-62,134],blue,'AC B');
 if(module) {
  h.cable(root,[outA,[296,-189,150],[306,-24,150],A],red,1.8);
  h.cable(root,[outB,[313,-219,148],[611,-216,148],[619,-18,150],B],blue,1.8);
 } else {
  h.cable(root,[outA,[337,-78,111],[382,8,100],A],red,1.8);
  h.cable(root,[outB,[355,-119,95],[550,-232,83],[724,-163,98],B],blue,1.8);
 }
 const input=terminal(module?[908,-125,125]:[999,-94,158],m.black,'CH1 +');
 const ground=terminal(module?[865,-125,125]:[951,-94,158],blue,'GND');
 if(module) {
  h.cable(root,[input,[957,-161,150],[970,218,149],[623,217,149],[cx+24,cy+136,152],P],m.rubber,1.6);
  h.cable(root,[ground,[858,-189,146],[cx+7,cy-189,147],N],m.rubber,1.1);
 } else {
  h.cable(root,[input,[1080,-135,153],[1101,246,130],[740,242,101],[cx+24,cy+138,100],P],m.rubber,1.6);
  h.cable(root,[ground,[940,-180,107],[735,-212,92],[cx+7,cy-199,81],N],m.rubber,1.1);
 }
 if(module)label('CH1: 1 MΩ  |  DC / AC 5.3 Hz',[205,8],[798,-179,124.3]);
 else h.print(root,'CH1: 1 MΩ  |  DC / AC 5.3 Hz',[210,9],[900,-105.8,120],'#e4e4d5','y');

 let maxPenetration=0;
 function sync() {
  const a=read();
  for(const {id,k,p} of knobs) {
   const turns=id==='voltage'?(state.voltage-4)/2:id==='frequency'?(state.frequency-40)/10:id==='volts'?state.voltsPosition/4:id==='time'?state.timePosition/4:state.offset/4;
   h.spin(k,Math.PI/2-2*Math.PI*turns);
   maxPenetration=Math.max(maxPenetration,(p[2]-5)-(k.position.z-3.5),0);
  }
  for(const link of links){link.update();maxPenetration=Math.max(maxPenetration,link.penetration());}
  led.color.set(a.power?'#68b67b':'#293d30');led.emissive.set(a.power?'#164422':'#000000');
  for(const d of displays){d.draw(d.tex.canvas.getContext('2d'),a);d.tex.texture.needsUpdate=true;}
 }
 const render=stage.render;sync();
 return {...stage,render(view){sync();render(view);},audit(){return {
  max_recorded_penetration:maxPenetration,
  scope:'mm; rotating knob envelopes versus mounting rings, and actual moving blade/grip bounds versus PCB. Intentional switch contacts, fixed enclosure joints and wire-terminal contacts excluded; not a general cable-collision solver.'
 };}};
}
