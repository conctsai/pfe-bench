import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,layout,controlClearance} from './geometry.js';
const TAU=2*Math.PI;
const close=(target,zoom,vertical=78,horizontal=0)=>({target:[...target],zoom,vertical,horizontal});
export const meterView=s=>{const L=layout(s);return close([L.detector[0],L.detector[1],L.detector[2]+5],s.variant==='bench'?4.9:4.2);};
export const armsView=s=>{const L=layout(s);return close([(L.r3[0]+L.c4[0])/2,s.variant==='bench'?2:40,L.r3[2]+5],s.variant==='bench'?2.7:2.55);};
export const specimenView=s=>{const f=layout(s).fixture;return close([f.center[0],f.center[1]-15,f.faceZ+17],2.4,64,12);};
export const calibrationView=s=>{const p=layout(s).legend;return close([p[0],p[1],p[2]+.2],s.variant==='bench'?2.7:3.6,82);};
export const schematicView=s=>close(s.variant==='bench'?[450,12,layout(s).housing.faceZ+.15]:[789,-159,layout(s).housing.faceZ+.15],s.variant==='bench'?6.2:5.7,82);
export const transferView=s=>{const p=layout(s).transfer;return close([p[0],p[1],p[2]+5],s.variant==='bench'?3.1:3,80);};
export const guardView=s=>{const p=layout(s).guard;return close([p[0],p[1],p[2]+5],3,80);};
export const inputView=s=>{const L=layout(s);return s.variant==='bench'?
 close([L.detector[0],(L.inputPath[1]+L.detector[1])/2,L.housing.faceZ+5],2.6,82):
 close([L.input[0],L.input[1],L.input[2]+5],3.1,82);};

export function makeRenderer(canvas,state,renderSize,read=()=>state.display) {
 const stage=createStage(canvas,{renderSize});
 const {root,materials:m,box,cylinder,ring,texture,panel}=stage;
 const h=hardware(stage),L=layout(state),mod=state.variant==='module';
 const ivory=stage.mat(mod?'#ccd9d9':'#e7dcc0',.18,.57);
 const shell=stage.mat(mod?'#175c67':'#59352b',.3,.55);
 const green=stage.mat('#27654d',.1,.65),red=stage.mat('#a73828',.1,.55);
 const gold=stage.mat('#ba914b',.7,.3);
 const displays=[],knobs={},mounts={};
 box(root,G.table.size,G.table.center,m.bench);
 box(root,[1070,12,25],[580,339,-6],m.black);
 function label(text,size,pos,color='#263e42'){return h.print(root,text,size,pos,color);}
 function enclosure(desc,faceMaterial=ivory) {
  h.housing(root,desc.size,desc.center,shell,8);
  box(root,[desc.size[0]-6,desc.size[1]-6,2],
   [desc.center[0],desc.center[1],desc.faceZ-1],faceMaterial);
  for(const dx of [-desc.size[0]/2+13,desc.size[0]/2-13])
   for(const dy of [-desc.size[1]/2+13,desc.size[1]/2-13])
    stage.bolt(root,[desc.center[0]+dx,desc.center[1]+dy,desc.faceZ+.6],2.3);
 }
 enclosure(L.housing);
 const Z=L.housing.faceZ;
 label(mod?'SB–1000M  /  LOSS BRIDGE MODULE':'SB–1000  /  SCHERING LOSS BRIDGE',
  [mod?400:480,14],[mod?447:450,mod?202:199,Z+.15]);
 if(mod) {
  box(root,[3,360,4],[L.divider,25,Z+2],m.metal);
  for(const x of [241,919]) {
   box(root,[12,90,10],[x,-80,Z+5],m.black);
   h.cable(root,[[x,-116,Z+7],[x,-106,Z+31],[x,-56,Z+31],[x,-44,Z+7]],m.steel,4);
  }
 } else {
  for(const x of [139,761])box(root,[12,352,120],[x,30,60],shell);
  for(let i=0;i<10;i++)box(root,[1,12,3],[756,80+i*10,84],m.ink);
 }
 function screen(pos,size,draw) {
  box(root,[size[0]+7,size[1]+7,4],[pos[0],pos[1],pos[2]+2],m.black);
  box(root,[size[0]+2,size[1]+2,1],[pos[0],pos[1],pos[2]+4.5],m.metal);
  const tex=texture(1200,Math.round(1200*size[1]/size[0]),()=>{});
  const p=panel(root,size,[pos[0],pos[1],pos[2]+5.1],tex);
  if(p)p.castShadow=false;
  if(tex)displays.push({tex,draw,last:null});
 }
 screen(L.detector,L.detectorSize,(c,r)=>{
  const w=c.canvas.width,hg=c.canvas.height;
  c.fillStyle=r.power?'#d0e4c4':'#8c9b91';c.fillRect(0,0,w,hg);
  c.fillStyle=r.power?'#173d32':'#43594d';c.strokeStyle=c.fillStyle;c.textBaseline='middle';c.textAlign='left';
  c.font=`600 ${hg*.095}px sans-serif`;
  c.fillText(`AC LEVEL • ${r.inputMode.toUpperCase()} • ${r.specimenMode.toUpperCase()} • G:${r.guardMode==='return'?'0':'S'}`,w*.04,hg*.115,w*.92);
  c.fillRect(w*.035,hg*.20,w*.93,2);c.font=`600 ${hg*.27}px monospace`;
  const value=!r.power?'— — —':r.overload?'OVER':r.underRange?'<'+r.lowLimitDB.toFixed(1):r.levelDB.toFixed(1);
  c.fillText(value,w*.055,hg*.405,w*.62);c.font=`600 ${hg*.145}px sans-serif`;c.fillText('dBµV',w*.72,hg*.43,w*.24);
  // Logarithmic level bar from the same native level, NOT a linear RMS channel.
  const fraction=!r.power||r.underRange?0:r.overload?1:Math.max(0,Math.min(1,(r.levelDB-r.lowLimitDB)/(r.fullScaleDB-r.lowLimitDB)));
  c.lineWidth=2;c.strokeRect(w*.055,hg*.62,w*.89,hg*.055);if(r.power)c.fillRect(w*.055,hg*.62,w*.89*fraction,hg*.055);
  c.font=`${hg*.075}px sans-serif`;
  for(let i=0;i<=10;i++){const x=w*(.055+.89*i/10);c.fillRect(x,hg*.675,1.5,hg*(i%5===0?.035:.018));}
  c.fillText(r.lowLimitDB.toFixed(1),w*.05,hg*.775);c.textAlign='center';c.fillText(((r.lowLimitDB+r.fullScaleDB)/2).toFixed(1),w*.5,hg*.775);
  c.textAlign='right';c.fillText(r.fullScaleDB.toFixed(1)+' dBµV',w*.945,hg*.775);c.textAlign='left';
  c.font=`${hg*.079}px sans-serif`;
  c.fillText(r.power?`${r.range.toUpperCase()} • INPUT ${r.fullScaleMV} mV • ADC ${r.quantumMV*1000} µV • 0.1 dB`:'EXCITATION OFF',w*.04,hg*.925,w*.92);
 });
 const dial=texture(768,768,c=>{
  c.clearRect(0,0,768,768);c.strokeStyle='#34494b';c.fillStyle='#263d40';
  for(let i=0;i<100;i++) {
   const a=i/100*TAU-Math.PI/2,major=i%10===0;
   c.lineWidth=major?4:2;c.beginPath();
   c.moveTo(384+(major?270:288)*Math.cos(a),384+(major?270:288)*Math.sin(a));
   c.lineTo(384+311*Math.cos(a),384+311*Math.sin(a));c.stroke();
   if(major){c.font='34px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(String(i/10),384+348*Math.cos(a),384+348*Math.sin(a));}
  }
 });
 for(const id of ['r3','c4']) {
  const p=L[id],counter=L[id+'Display'],isR=id==='r3';
  label(isR?'R3 DIAL  /  Ω':'C4  /  nF',[124,10],[counter[0],counter[1]+24,Z+.2]);
  screen(counter,[124,27],(c,r)=>{
   const w=c.canvas.width,hg=c.canvas.height;c.fillStyle='#242e30';c.fillRect(0,0,w,hg);
   c.fillStyle='#f1e9cf';c.font=`600 ${hg*.75}px monospace`;c.textAlign='center';c.textBaseline='middle';
   c.fillText(isR?r.r3Ohm.toFixed(1):r.c4NF.toFixed(3),w/2,hg*.53,w*.92);
  });
  const plate=panel(root,[94,94],[p[0],p[1],Z+.15],dial);
  if(plate){plate.material.transparent=true;plate.castShadow=false;}
  mounts[id]=ring(root,29,31,2,[p[0],p[1],Z+4],m.metal,'z');
  knobs[id]=h.dialKnob(root,[p[0],p[1],Z+G.knob.centerAboveFace],G.knob.radius);
  stage.register(id,knobs[id],['turn']);
  label(isR?'100 Ω / rev  ↻':'1 nF / rev  ↻',[134,9],[p[0],p[1]-56,Z+.2]);
  label(isR?'250–1600 Ω  /  0.1 Ω':'0–12 nF  /  0.001 nF',[146,8],[p[0],p[1]-70,Z+.2]);
 }
 function button(id,text) {
  const p=L[id];cylinder(root,11,3,[p[0],p[1],Z+2],m.metal);
  const cap=cylinder(root,8.5,5,[p[0],p[1],Z+6],id==='power'?red:m.black);
  stage.register(id,cap,['press']);
  label(text,[82,8],[p[0],p[1]-20,Z+.2]);
 }
 button('power','POWER');button('range','COARSE / FINE');button('input','SIGNAL / GND');button('transfer','DUT / CHECK');button('guard','0 / S');
 label('GUARD G',[82,8],[L.guard[0],L.guard[1]+20,Z+.2]);
 if(!mod) {
  label('LEVEL INPUT',[108,8],[L.input[0],L.input[1]+20,Z+.2]);
  label('BRIDGE INPUT',[120,8],[L.transfer[0],L.transfer[1]+20,Z+.2]);
 }
 // The selector is after the isolating buffer, not a short across A and B.
 const inputPath=texture(2000,160,c=>{
  c.fillStyle=mod?'#e1e5db':'#e7dcc0';c.fillRect(0,0,2000,160);
  c.strokeStyle='#314647';c.fillStyle='#203a3d';c.lineWidth=4;
  c.textAlign='center';c.textBaseline='middle';c.font='42px sans-serif';
  const line=pts=>{c.beginPath();pts.forEach((p,i)=>i?c.lineTo(...p):c.moveTo(...p));c.stroke();};
  c.fillText('A − B',80,80);line([[153,80],[205,80]]);
  c.strokeRect(205,38,250,84);c.fillText('AC BUFFER',330,80,234);
  line([[455,80],[560,80],[560,51],[705,51]]);
  c.font='31px sans-serif';c.fillText('SIGNAL',672,22);c.fillText('GND',615,111);
  line([[705,127],[535,127],[535,140]]);
  line([[512,140],[558,140]]);line([[519,148],[551,148]]);line([[527,156],[543,156]]);
  for(const p of [[705,51],[705,127],[835,89]]){c.beginPath();c.arc(...p,5,0,TAU);c.fill();}
  line([[711,54],[835,89],[925,89]]);
  c.font='42px sans-serif';c.strokeRect(925,38,345,102);c.fillText('RMS LEVEL',1097,89);
 });
 const ip=panel(root,L.inputPathSize,[L.inputPath[0],L.inputPath[1],Z+.2],inputPath);
 if(ip)ip.castShadow=false;
 const lamp=stage.mat('#253c33',0,.4);
 cylinder(root,3,2,[L.power[0]+18,L.power[1],Z+2],lamp);
 // Permanent calibration plate: the calculation uses only these constants.
 const [lx,ly,lz]=L.legend;
 box(root,[mod?348:520,47,.5],[lx,ly,lz+.26],ivory);
 label('f = 1000 Hz   •   5.000 V rms   •   Rout = 50 Ω',[mod?320:468,8],[lx,ly+15,lz+.6]);
 label('Cs = 10.000 nF   •   R4 = 1000.0 Ω',[mod?302:438,8],[lx,ly+5,lz+.6]);
 label('RMS LEVEL   •   0 dBµV = 1 µV   •   1 MΩ || 60 pF',[mod?330:466,8],[lx,ly-5,lz+.6]);
 label('CHECK: Ck = 8.000 nF   •   tan δk = 0.00600   /   1000 Hz',[mod?330:466,8],[lx,ly-15,lz+.6]);
 enclosure(L.fixture,mod?green:ivory);
 label(mod?'GUARDED CARTRIDGES':'GUARDED SPECIMEN DECK',[L.fixture.size[0]-25,10],
  [L.fixture.center[0],L.fixture.center[1]+L.fixture.size[1]/2-17,L.fixture.faceZ+.2],mod?'#deeadb':'#263e42');
 const ceramic=stage.mat('#e8dfc4',.04,.7),amber=stage.mat('#b9843a',.3,.4);
 const epoxy=stage.mat('#264b87',.15,.5),blue=stage.mat('#245b86',.1,.6);
 const ports={};
 function terminal(p,color,text,labelOffset=-19) {
  const end=h.terminal(root,p,color);
  label(text,[25,7],[p[0],p[1]+labelOffset,p[2]+.2],mod?'#ecedcc':'#263e42');return end;
 }
 for(const kind of ['unknown','standard','check']) {
  const [x,y,z]=L[kind],span=mod?76:83;
  const left=terminal([x-span,y,z],red,kind==='unknown'?'P':'S'),right=terminal([x+span,y,z],m.black,kind==='unknown'?'X':kind==='standard'?'B':'K');
  ports[kind]={left,right};
  if(kind==='unknown') {
   label('Cx + Rx  /  SEALED UNKNOWN',[mod?154:183,9],[x,y+(mod?52:42),z+.2],mod?'#ecedcc':'#263e42');
   if(mod) {
    box(root,[72,44,4],[x,y,z+2],m.black);
    box(root,[59,35,33],[x,y,z+20.5],epoxy);
    for(const dx of [-34,34])stage.bolt(root,[x+dx,y,z+4.5],2.4);
    label('Cx / Rx',[43,9],[x,y,z+37.1],'#f2edd7');
   } else {
    for(const dx of [-23,23])box(root,[13,36,14],[x+dx,y,z+7],ceramic);
    cylinder(root,14,64,[x,y,z+28],amber,'x');
    for(const dx of [-24,24])ring(root,14.1,15.4,3,[x+dx,y,z+28],gold,'x');
    box(root,[35,12,1],[x,y,z+42.7],amber);
    label('Cx / Rx',[33,10],[x,y,z+43.3],'#272421');
   }
   for(const [sign,end] of [[-1,left],[1,right]])h.cable(root,
    [[x+sign*(mod?29.5:32),y,z+(mod?22:28)],[x+sign*52,y,z+27],end],m.steel,1.2);
  } else if(kind==='check') {
   cylinder(root,16,3,[x,y,z+1.5],ceramic);
   cylinder(root,13,23,[x,y,z+14.5],m.metal);
   cylinder(root,13.6,2,[x,y,z+27],gold);
   label('Ck',[21,9],[x,y,z+28.1]);
   for(const [sign,end] of [[-1,left],[1,right]])h.cable(root,
    [[x+sign*12,y,z+22],[x+sign*37,y,z+25],[x+sign*55,y,z+21],end],m.steel,1.1);
  } else {
   cylinder(root,26,5,[x,y,z+2.5],ceramic);
   cylinder(root,22,32,[x,y,z+21],m.metal);
   cylinder(root,22.8,3,[x,y,z+38.5],m.steel);
   label('10.000 nF',[39,8],[x,y-8,z+40.1]);
   label('Cs  /  LOW-LOSS STANDARD',[mod?169:193,8],[x,y-42,z+.2],mod?'#ecedcc':'#263e42');
   for(const [sign,end] of [[-1,left],[1,right]]) {
    cylinder(root,4,6,[x+sign*13,y+5,z+43],ceramic);
    cylinder(root,1.5,3,[x+sign*13,y+5,z+47.5],gold);
    h.cable(root,[[x+sign*13,y+5,z+49],[x+sign*36,y+7,z+52],[x+sign*52,y,z+29],end],m.steel,1.1);
   }
  }
 }
 const U=ports.unknown,S=ports.standard,K=ports.check,fx=L.fixture.center[0],fz=L.fixture.faceZ;
 // P and X are BOTH opened by CHECK transfer; Cs and Ck retain the S bus.
 h.cable(root,[S.left,[fx-(mod?89:101),L.standard[1]-16,fz+18],
  [fx-(mod?89:101),L.check[1]+16,fz+18],K.left],red,1.5);
 const up=L.unknown,gp=[up[0]+(mod?85:100),up[1]+43,up[2]],guardEnd=terminal(gp,green,'G',30);
 // Shield contact on the guarded fixture; it is not a third target parameter.
 h.cable(root,[[up[0]+25,up[1]+10,up[2]+(mod?32:37)],[up[0]+55,up[1]+30,up[2]+36],guardEnd],green,1.4);
 if(mod) {
  // Through-board feedthroughs lead to the internal arms; visible loops do not
  // create an extra branch or connect the two independent detector nodes.
  for(const [id,end] of [['P',U.left],['S',S.left],['X',U.right],['B',S.right],['K',K.right]]) {
   const x=fx+(['S','P'].includes(id)?-89:89),y=end[1]+(id==='K'?24:-31);
   cylinder(root,3,1,[x,y,fz+.5],gold);
   h.cable(root,[end,[x,y+9,fz+13],[x,y,fz+1]],['S','P'].includes(id)?red:m.rubber,1.25);
  }
  cylinder(root,3,1,[915,167,Z+.5],gold);
  h.cable(root,[guardEnd,[913,155,fz+25],[915,167,Z+1]],green,1.4);
 } else {
  const high=terminal([715,132,Z],red,'P');
  const supply=terminal([715,180,Z],red,'S');
  h.cable(root,[supply,[760,246,166],[785,260,118],[784,-57,85],S.left],red,1.8);
  const g=terminal([715,-68,Z],green,'G');
  h.cable(root,[g,[765,-197,142],[1075,-170,80],[1080,160,90],guardEnd],green,1.8);
  const a=terminal([715,84,Z],m.black,'X');
  const b=terminal([715,36,Z],blue,'B');
  const k=terminal([715,-16,Z],gold,'K');
  h.cable(root,[k,[759,-146,148],[814,-167,82],[990,-152,70],[1015,-109,70],K.right],gold,1.8);
  h.cable(root,[high,[758,145,157],[794,130,118],U.left],red,2);
  h.cable(root,[a,[767,212,155],[1008,214,109],[1040,124,84],U.right],m.rubber,2);
  h.cable(root,[b,[755,-110,148],[798,-140,74],[1032,-128,70],[1027,-42,72],S.right],blue,2);
 }
 // A physically printed circuit diagram, not an overlay or a solution readout.
 const schematic=texture(1400,950,c=>{
  c.fillStyle=mod?'#e1e5db':'#e7dcc0';c.fillRect(0,0,1400,950);
  c.strokeStyle='#314647';c.fillStyle='#203a3d';c.lineWidth=5;c.textAlign='center';c.textBaseline='middle';
  c.font='bold 44px sans-serif';c.fillText('SCHERING / DUT CIRCUIT',700,42);
  const line=pts=>{c.beginPath();pts.forEach((p,i)=>i?c.lineTo(...p):c.moveTo(...p));c.stroke();};
  const arm=(x,y,text,width)=>{c.strokeRect(x-width/2,y-55,width,110);c.font='42px sans-serif';c.fillText(text,x,y,width-12);};
  line([[260,195],[260,110],[1060,110],[1060,195]]);
  line([[260,305],[260,605]]);line([[1060,305],[1060,605]]);
  line([[260,715],[260,820],[1060,820],[1060,715]]);
  line([[260,425],[600,425]]);line([[840,425],[1060,425]]);
  line([[260,490],[540,490],[540,605]]);line([[540,715],[540,756]]);
  arm(260,250,'Cx + Rx',300);arm(1060,250,'Cs',240);arm(260,660,'R3',320);arm(1060,660,'R4 || C4',300);arm(720,425,'D: LEVEL',240);
  c.strokeRect(450,605,180,110);c.font='26px sans-serif';c.fillText('DUT fixture',540,687);
  for(const p of [[260,490],[540,756]]){c.beginPath();c.arc(...p,6,0,TAU);c.fill();}
  c.font='38px sans-serif';c.fillText('S / P',660,81);c.fillText('A / X',178,425);c.fillText('B',1105,425);c.fillText('0',850,850);
  c.font='31px sans-serif';c.fillText('G: 0 / S',540,785);
  c.fillText('D = 1 MΩ || 60 pF',700,929,1350);
 });
 const sp=mod?[789,-159,Z+.15]:[450,12,Z+.15];
 const diagram=panel(root,mod?[210,71]:[147,94],sp,schematic);
 if(diagram)diagram.castShadow=false;

 let maxPenetration=0,minMountClearance=Infinity;
 function sync() {
  for(const id of ['r3','c4']) {
   h.spin(knobs[id],Math.PI/2-TAU*state.winding[id]);
   const kb=new THREE.Box3().setFromObject(knobs[id]),mb=new THREE.Box3().setFromObject(mounts[id]);
   const gap=kb.min.z-mb.max.z;
   minMountClearance=Math.min(minMountClearance,gap);maxPenetration=Math.max(maxPenetration,-gap,0);
  }
  const r=read(),key=JSON.stringify(r);
  lamp.color.set(r.power?'#67cc76':'#253c33');lamp.emissive.set(r.power?'#174524':'#000000');
  for(const d of displays)if(d.last!==key){d.draw(d.tex.canvas.getContext('2d'),r);d.tex.texture.needsUpdate=true;d.last=key;}
 }
 const baseRender=stage.render;sync();
 return {...stage,render(view){sync();baseRender(view);},audit(){return {
  max_recorded_penetration:maxPenetration,min_mount_clearance_mm:minMountClearance,
  swept_clearance_mm:controlClearance(state.variant),
  scope:'mm; shaft envelopes against mounting rings/faceplate; input, transfer and guard controls against shafts, buttons and housing. Fixed joints, feet and intentional terminal/wire contacts are excluded.'
 };}};
}
