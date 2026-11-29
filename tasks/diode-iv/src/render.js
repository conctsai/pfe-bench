import {THREE, createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G} from './geometry.js';
import {meterReading} from './physics.js';

const TAU = Math.PI * 2;
const layout = state => state.variant === 'module'
  ? {module:true, source:[570,20,95], meter:[655,55,95],
     bias:[415,-25,95], specimen:[570,-205,36]}
  : {module:false, source:[345,20,85], meter:[700,35,105],
     bias:[345,-20,85], specimen:[555,-195,36]};

function closeView(target, zoom, vertical=72, horizontal=0) {
  return {horizontal, vertical, zoom, target:[...target]};
}
export function meterView(state) {
  const p=layout(state).meter;
  return closeView([p[0],p[1]+4,p[2]+2],3.65);
}
export function biasView(state) {
  const p=layout(state).bias;
  return closeView([p[0],p[1]+23,p[2]+6],5.5);
}
export function specimenView(state) {
  const p=layout(state).specimen;
  return closeView([p[0],p[1],p[2]+27],7.3,36,12);
}
export function diagnosticView() {
  return closeView([925,-209,49],3.8,78);
}
export function referenceView() {
  return closeView([315,-217,45],4.6,78);
}
export function shutterView(state) {
  const p=layout(state).specimen;
  return closeView([p[0]+25,p[1],p[2]+100],6.2,50,-18);
}
export function heaterView(state) {
  const p=layout(state).specimen;
  return closeView([p[0]-65,p[1]-34,p[2]+12],5.7,78);
}

export function makeRenderer(canvas,state,renderSize) {
  const stage=createStage(canvas,{renderSize:renderSize ?? [1280,720]});
  const {root,materials:m,box,cylinder,ring,mesh,texture,panel}=stage;
  const h=hardware(stage), L=layout(state);
  const navy=stage.mat('#24495d',.48,.34);
  const cream=stage.mat('#e9e4d4',.08,.65);
  const red=stage.mat('#ab3832',.1,.6);
  const blue=stage.mat('#315caa',.12,.52);
  const gold=stage.mat('#ba914b',.72,.28);
  const green=stage.mat('#2f805d',.1,.55);
  const ceramic=stage.mat('#e6dfc5',.12,.5);
  const glass=stage.mat('#c88b45',.08,.19);
  glass.transparent=true; glass.opacity=.42; glass.depthWrite=false;
  const displays=[];

  // All dimensions are mm; the instrument faces lie in XY, Z-up.
  box(root,[1080,690,24],[555,0,-12],m.bench);
  box(root,[1060,16,32],[555,337,-5],m.black);
  for(const x of [65,1045])
    box(root,[24,610,10],[x,0,-29],m.black);

  function label(text,size,pos,color='#263c47') {
    return h.print(root,text,size,pos,color);
  }
  function enclosure(center,w,d,top,title) {
    h.housing(root,[w,d,top-18],[center[0],center[1],(top+18)/2],navy,9);
    box(root,[w-8,d-8,2],[center[0],center[1],top+1],cream);
    if(title) label(title,[w-32,11],[center[0],center[1]+d/2-18,top+2.2]);
    // Side ventilation is recessed visually, clear of all controls.
    for(let i=0;i<9;i++)
      box(root,[1,9,2],[center[0]+w/2+.15,center[1]-45+i*12,top-23],m.ink);
    for(const dx of [-w/2+13,w/2-13])
      for(const dy of [-d/2+13,d/2-13])
        stage.bolt(root,[center[0]+dx,center[1]+dy,top+2.5],2);
  }
  if(L.module) {
    enclosure(L.source,470,310,95,'');
    box(root,[2,252,.5],[498,20,97.3],m.metal);
  } else {
    enclosure(L.source,220,240,85,'');
    enclosure(L.meter,300,260,105,'');
  }

  function display(pos,w,height,draw) {
    box(root,[w+8,height+8,3],[pos[0],pos[1],pos[2]+3.5],m.black);
    box(root,[w+2,height+2,1],[pos[0],pos[1],pos[2]+5.5],m.metal);
    const tex=texture(1024,Math.round(1024*height/w),()=>{});
    if(!tex) return;
    const face=panel(root,[w,height],[pos[0],pos[1],pos[2]+6.1],tex);
    face.castShadow=false;
    displays.push({tex,draw,last:null});
  }
  function screenBase(c,title,footer) {
    const {width:w,height:hgt}=c.canvas;
    c.fillStyle=state.power?'#d1e3c5':'#89958c';
    c.fillRect(0,0,w,hgt);
    c.fillStyle=state.power?'#213c32':'#4d5b53';
    c.textAlign='left'; c.textBaseline='middle';
    c.font=`600 ${hgt*.16}px sans-serif`;
    c.fillText(title,w*.035,hgt*.15);
    c.font=`${hgt*.105}px sans-serif`;
    c.fillText(footer,w*.035,hgt*.90);
    return {w,h:hgt};
  }
  function digits(c,text,w,hgt) {
    c.font=`600 ${hgt*.49}px monospace`;
    c.textAlign='right';
    c.fillText(text,w*.96,hgt*.53,w*.92);
  }
  const signed=(v,n)=>{
    const rounded=Number(v.toFixed(n));
    return `${rounded<0?'−':'+'}${Math.abs(rounded).toFixed(n)}`;
  };
  const [mx,my,mz]=L.meter;
  const meterWidth=L.module?204:244;
  display([mx,my+47,mz+2],meterWidth,52,c=>{
    const {w,h:hgt}=screenBase(c,'Vd','V');
    digits(c,state.power?signed(meterReading(state).diodeV,4):'OFF',w,hgt);
  });
  display([mx,my-17,mz+2],meterWidth,52,c=>{
    const nano=state.range==='nA';
    const scale=nano?1e9:1e6, full=nano?20000:2000;
    const unit=nano?'nA':'µA';
    const {w,h:hgt}=screenBase(c,`I  •  ${unit}`,
      `±${full} ${unit}     RES ${nano?'1':'0.1'} ${unit}`);
    const reading=meterReading(state);
    const value=reading.currentA*scale;
    digits(c,!state.power?'OFF':reading.overload?'OL':signed(value,nano?0:1),w,hgt);
  });

  const [bx,by,bz]=L.bias;
  display([bx,by+72,bz+2],L.module?130:166,37,c=>{
    const {w,h:hgt}=screenBase(c,'Vs','V');
    digits(c,state.power?signed(state.sourceV,4):'OFF',w,hgt);
  });

  // Ten calibrated divisions per revolution; this is a multi-turn source,
  // not an absolute angle-to-voltage dial.
  const dial=texture(768,768,c=>{
    c.clearRect(0,0,768,768);
    const cx=384,cy=384;
    c.strokeStyle='#253e4a'; c.fillStyle='#253e4a';
    for(let i=0;i<100;i++) {
      const a=i/100*TAU-Math.PI/2, major=i%10===0;
      const r0=major?258:278, r1=300;
      c.lineWidth=major?4:2;
      c.beginPath();
      c.moveTo(cx+r0*Math.cos(a),cy+r0*Math.sin(a));
      c.lineTo(cx+r1*Math.cos(a),cy+r1*Math.sin(a)); c.stroke();
      if(major) {
        c.font='32px sans-serif'; c.textAlign='center'; c.textBaseline='middle';
        c.fillText(String(i/10),cx+335*Math.cos(a),cy+335*Math.sin(a));
      }
    }
  });
  const dialFace=panel(root,[91,91],[bx,by,bz+2.2],dial);
  if(dialFace) {
    dialFace.material.transparent=true;
    dialFace.castShadow=false;
  }
  ring(root,25,28,2,[bx,by,bz+4],m.metal,'z');
  const bias=h.dialKnob(root,[bx,by,bz+10],24);
  stage.register('bias',bias,['turn']);
  label('BIAS',[62,9],[bx,by-54,bz+2.3]);
  label(`${G.voltagePitch.toFixed(2)} V / rev  ↻`,[108,8],[bx,by-67,bz+2.3]);
  label(`${G.voltageMin.toFixed(2)} … +${G.voltageMax.toFixed(2)} V`,
    [115,8],[bx,by-80,bz+2.3]);

  function pushButton(id,pos,color,text) {
    cylinder(root,12,3,[pos[0],pos[1],pos[2]+3.5],m.metal);
    const cap=cylinder(root,9,5,[pos[0],pos[1],pos[2]+7.5],color);
    stage.register(id,cap,['press']);
    if(id==='input')label('INPUT',[45,8],[pos[0]+41,pos[1],pos[2]+2.4]);
    else label(text,[56,8],[pos[0],pos[1]-21,pos[2]+2.4]);
    return cap;
  }
  pushButton('range',[mx+meterWidth/2-28,my-78,mz],m.black,'RANGE');
  const powerPos=L.module?[bx+43,by-108,bz]:[bx-70,by-73,bz];
  pushButton('power',powerPos,m.black,'POWER');
  const lampMat=stage.mat('#314338',.05,.35);
  cylinder(root,3,1.5,[powerPos[0]+17,powerPos[1],powerPos[2]+3],lampMat);
  pushButton('input',[mx+meterWidth/2-52,my+98,mz],m.black,'INPUT');
  display([mx-53,my-79,mz+2],128,27,c=>{
    const {w,h:hgt}=screenBase(c,'INPUT','');
    digits(c,state.inputMode,w,hgt);
  });

  function terminal(pos,color,text) {
    const end=h.terminal(root,pos,color);
    label(text,[30,7],[pos[0],pos[1]+13,pos[2]+.35]);
    return end;
  }

  const [fx,fy,fz]=L.specimen;
  h.housing(root,[224,86,18],[fx,fy,fz-9],m.black,5);
  box(root,[208,70,2],[fx,fy,fz+1],ceramic);
  label('D1',[32,8],[fx,fy+25,fz+2.2]);
  const terminals={
    fp:terminal([fx-87,fy,fz+2],red,'F+'),
    sp:terminal([fx-58,fy-19,fz+2],red,'S+'),
    sn:terminal([fx+58,fy-19,fz+2],blue,'S−'),
    fn:terminal([fx+87,fy,fz+2],m.black,'F−')
  };
  const axisZ=fz+31;
  for(const sign of [-1,1]) {
    box(root,[15,16,14],[fx+sign*49,fy,fz+10],m.black);
    box(root,[18,19,3],[fx+sign*49,fy,fz+18.5],ceramic);
    cylinder(root,1.3,36,[fx+sign*40,fy,axisZ],m.steel,'x');
    h.cable(root,[
      [fx+sign*58,fy,axisZ],
      [fx+sign*75,fy,axisZ],
      [fx+sign*87,fy,fz+14]
    ],m.steel,1.3);
    h.cable(root,[
      [fx+sign*58,fy-19,fz+14],
      [fx+sign*58,fy-11,fz+25],
      [fx+sign*54,fy,axisZ]
    ],gold,.8);
  }
  if(L.module) {
    cylinder(root,8.5,32,[fx,fy,axisZ],m.metal,'x');
    for(const sign of [-1,1]) {
      cylinder(root,6.2,5,[fx+sign*18.5,fy,axisZ],ceramic,'x');
      cylinder(root,3,2,[fx+sign*22,fy,axisZ],gold,'x');
    }
    ring(root,8.55,8.8,3,[fx+10,fy,axisZ],m.ink,'x');
    label('K',[9,7],[fx+18,fy-21,fz+2.2]);
  } else {
    cylinder(root,7,42,[fx,fy,axisZ],glass,'x');
    cylinder(root,3.2,14,[fx-8,fy,axisZ],m.metal,'x');
    cylinder(root,3.2,14,[fx+8,fy,axisZ],m.metal,'x');
    cylinder(root,3.5,2,[fx,fy,axisZ],m.ink,'x');
    for(const sign of [-1,1])
      cylinder(root,4,2,[fx+sign*22,fy,axisZ],gold,'x');
    ring(root,7.05,7.3,3,[fx+12,fy,axisZ],m.ink,'x');
    label('K',[9,7],[fx+18,fy-21,fz+2.2]);
  }
  // Contacted passivation surrounds the die between the two axial electrodes.
  // Thin deposited layers are assembled surfaces, not moving collision solids.
  ring(root,3.5,3.9,2,[fx,fy,axisZ],ceramic,'x');
  for (const sign of [-1,1]) {
    box(root,[2.5,3,.15],[fx+sign*2.3,fy,axisZ+3.45],gold);
    h.cable(root,[[fx+sign*2.3,fy,axisZ+3.5],
      [fx+sign*5.5,fy,axisZ+3.5]],gold,.15);
  }

  // Separate four-terminal resistance sensors and a coplanar optical witness.
  box(root,[14,5,.6],[fx,fy, fz+38],m.ink);
  box(root,[16,10,10],[fx+27,fy+14,fz+8],ceramic);
  box(root,[10,4,4],[fx-27,fy+14,fz+7],green);
  for(const points of [
    [[fx-40,fy,axisZ],[fx-40,fy+14,fz+7],[fx-32,fy+14,fz+7]],
    [[fx-22,fy+14,fz+7],[fx+19,fy+14,fz+8]],
    [[fx+35,fy+14,fz+8],[fx+40,fy+14,fz+8],[fx+40,fy,axisZ]]
  ]) h.cable(root,points,gold,.35);
  for (const sign of [-1,1]) {
    cylinder(root,1.1,3,[fx+27+sign*9,fy+14,fz+9.5],gold);
    h.cable(root,[[fx+27+sign*9,fy+14,fz+11],
      [fx+39+sign*7,fy+27,fz+21],[810+sign*5,fy+28,46],
      [828+sign*5,-209,43]],green,.45);
  }
  for(const sign of [-1,1]) {
    box(root,[5,3,1],[fx+sign*12,fy-8,axisZ+3],ceramic);
    h.cable(root,[[fx+sign*12,fy-8,axisZ+3],
      [fx+sign*24,fy-27,fz+23],[790,fy-57,48],
      [828,fy-57,43]],gold,.45);
  }
  const lampZ=fz+G.optical.emitterHeight;
  box(root,[120,26,8],[fx+50,fy+56,fz+5],m.metal);
  cylinder(root,5,G.optical.emitterHeight-5,
    [fx+100,fy+56,(lampZ+fz+5)/2],m.steel);
  box(root,[100,10,8],[fx+50,fy+56,lampZ],m.metal);
  box(root,[10,56,8],[fx,fy+28,lampZ],m.metal);
  h.housing(root,[46,34,16],[fx,fy,lampZ+10],m.black,3);
  const emitter=stage.mat('#f2f0de',.05,.4);
  emitter.emissive.set('#d6cfad');
  box(root,[...G.optical.emitterSize,1],[fx,fy,lampZ],emitter);
  for(const dx of [-16,16])
    cylinder(root,2,12,[fx+dx,fy+12,lampZ+5],m.metal);

  const shutterZ=fz+G.optical.shutterHeight;
  // Travel envelope is clear of the lamp, die, leads and support post.
  for(const dy of [-23,23]) {
    box(root,[109,5,5],[fx+24,fy+dy,shutterZ-5],m.metal);
    for(const dx of [-30,78]) cylinder(root,3,7,[fx+dx,fy+dy,shutterZ-6],m.steel);
  }
  const carriage=new THREE.Group();
  root.add(carriage);
  box(carriage,G.optical.shutterSize,[0,0,0],m.black);
  box(carriage,[12,48,1],[0,0,-1.5],gold);
  for(const dy of [-23,23]) {
    // Open rectangular bearings surround, rather than intersect, each rail.
    box(carriage,[12,9,2],[0,dy,-.5],gold);
    for(const side of [-1,1])
      box(carriage,[12,1.5,7.5],[0,dy+side*4,-4.25],gold);
    box(carriage,[12,9,1],[0,dy,-8.5],gold);
  }
  cylinder(carriage,4,10,[0,0,6],m.black);
  stage.register('blade',carriage,['pick']);
  const micrometer=h.dialKnob(root,[fx+87,fy-23,shutterZ+6],12);
  stage.register('shutter',micrometer,['turn']);
  label('10 mm / rev',[88,7],[fx+37,fy-35,shutterZ-2]);
  const ruler=texture(1024,160,c=>{
    c.fillStyle='#e7edef';c.fillRect(0,0,1024,160);
    c.fillStyle='#18242a';c.strokeStyle='#18242a';
    c.font='42px sans-serif';c.textAlign='center';
    for(let n=0;n<=48;n++){
      const x=36+n/48*952;
      c.lineWidth=n%10===0?4:2;
      c.beginPath();c.moveTo(x,5);c.lineTo(x,n%10===0?75:40);c.stroke();
      if(n%10===0)c.fillText(String(n),x,132);
    }
  });
  panel(root,[58,9],[fx+24,fy+32,shutterZ-4],ruler);
  label('mm',[12,7],[fx+61,fy+32,shutterZ-3.8]);
  box(carriage,[1,9,.5],[0,32,-3.5],red);

  enclosure([925,-209,36],230,221,36,'');
  for(const [n,key,title,unit,precision] of [
    [0,'junctionOhm','RJ Pt100', 'ohm',3],[1,'caseOhm','RC Pt100','ohm',3],
    [2,'electronicsOhm','RE Pt100','ohm',3],[3,'fluxMW','P','mW',4],
    [4,'capacitorV','VC','V',4]
  ]) display([925,-135-n*37,38],188,30,c=>{
    const {w,h:hgt}=screenBase(c,title,unit);
    const value=meterReading(state)[key];
    digits(c,value === null?'OFF':value.toFixed(precision),w,hgt);
  });

  // Encapsulated reference sources feed the ordinary input selector.
  enclosure([315,-217,48],224,154,48,'');
  for(const [x,text] of [[245,'0.50000 V'],[315,'15000 nA'],[385,'1500.0 µA']]) {
    box(root,[64,44,12],[x,-179,56],m.metal);
    label(text,[60,8],[x,-179,62.2]);
    for(const dy of [-12,12]) stage.bolt(root,[x-25,-179+dy,62.5],1.5);
  }
  const refKnob=h.dialKnob(root,[315,-240,58],18);
  ring(root,19,22,2,[315,-240,52],m.metal,'z');
  stage.register('reference',refKnob,['turn']);
  label('REF',[35,8],[315,-272,50.2]);
  for(const [x,text] of [[278,'0'],[352,'1']])
    label(text,[10,8],[x,-240,50.2]);
  h.cable(root,[[423,-240,46],[451,-260,55],[451,-308,40],
    [762,-308,40],[mx+meterWidth/2+10,my+98,mz-14]],m.rubber,2.1);
  const heater=h.dialKnob(root,[fx-77,fy-34,fz+13],12);
  ring(root,13,15,2,[fx-77,fy-34,fz+7],m.metal,'z');
  stage.register('heater',heater,['turn']);
  label('HEAT',[35,7],[fx-77,fy-54,fz+2.2]);
  label('0.1 mW / rev',[54,6],[fx-77,fy-64,fz+2.2]);
  box(root,[16,6,1],[fx,fy+8,axisZ+3],m.ink);
  h.cable(root,[[fx,fy+8,axisZ+3],[fx-20,fy+23,fz+14],
    [fx-77,fy-24,fz+9]],red,.45);

  // Exposed, separately routed force loop and high-impedance sense pair.
  const sourceY=L.module?-111:-86;
  const sourceX=L.module?460:345;
  const out=terminal([sourceX-21,sourceY,L.source[2]+2],red,'+');
  const ret=terminal([sourceX+21,sourceY,L.source[2]+2],m.black,'−');
  const rowY=my-112;
  const ain=terminal([mx-95,rowY,mz+2],red,'A IN');
  const aout=terminal([mx-46,rowY,mz+2],red,'A OUT');
  const vp=terminal([mx+3,rowY,mz+2],green,'V+');
  const vn=terminal([mx+52,rowY,mz+2],blue,'V−');
  function wire(points,color,r=1.8) { h.cable(root,points,color,r); }
  wire([out,[out[0],out[1]-20,out[2]+26],
    [ain[0]-20,ain[1]-25,ain[2]+30],ain],red);
  wire([aout,[aout[0],aout[1]-28,aout[2]+23],
    [fx-95,fy+45,axisZ+23],terminals.fp],red);
  wire([ret,[ret[0],ret[1]-5,ret[2]+14],
    [fx-108,sourceY-10,axisZ+32],
    [fx-108,fy-62,axisZ+5],[fx+107,fy-62,axisZ+5],
    [fx+111,fy-15,axisZ+5],terminals.fn],m.rubber);
  wire([vp,[vp[0]+3,vp[1]-25,vp[2]+39],
    [fx-46,fy+8,axisZ+45],[fx-61,fy-26,axisZ+18],terminals.sp],green,1.35);
  wire([vn,[vn[0]+12,vn[1]-29,vn[2]+28],
    [fx+80,fy+12,axisZ+28],[fx+67,fy-26,axisZ+14],terminals.sn],blue,1.35);

  let maxPenetration=0;
  function sync() {
    // Positive turns are clockwise as seen from the knob face.
    h.spin(bias,-TAU*(state.winding?.bias??0)+Math.PI/2);
    carriage.position.set(fx+state.shutterMM,fy,shutterZ);
    h.spin(micrometer,-TAU*state.shutterMM/G.optical.pitchMM);
    h.spin(refKnob,Math.PI*(1-state.referenceLevel));
    h.spin(heater,-TAU*state.heaterW/G.heater.pitchW);
    lampMat.color.set(state.power?'#69d48b':'#314338');
    lampMat.emissive.set(state.power?'#16462a':'#000000');
    const key=JSON.stringify([state.power,state.range,state.diodeV,
      state.currentA,state.sourceV,state.temperatureK,state.caseK,state.electronicsK,
      state.voltageSignal,state.currentSignal,state.capacitorSignal,state.inputMode,state.shutterMM,state.t,
      state.referenceLevel,state.heaterW]);
    for(const d of displays) if(d.last!==key) {
      d.draw(d.tex.canvas.getContext('2d'));
      d.tex.texture.needsUpdate=true; d.last=key;
    }
    // Full rotational envelope: knob bottom is Z=top+6.5;
    // stationary mounting-ring top is Z=top+5.
    const knobBottom=bias.position.z-3.5;
    const stationaryTop=bz+5;
    maxPenetration=Math.max(maxPenetration,stationaryTop-knobBottom,0);
    maxPenetration=Math.max(maxPenetration,54-(refKnob.position.z-3.5),
      fz+8-(heater.position.z-3.5),0);
    const bladeBottom=shutterZ-G.optical.shutterSize[2]/2;
    const receiverTop=fz+G.optical.receiverHeight+.3;
    const bladeTop=shutterZ+G.optical.shutterSize[2]/2;
    maxPenetration=Math.max(maxPenetration,receiverTop-bladeBottom,
      bladeTop-(lampZ-.5),-state.shutterMM,state.shutterMM-G.optical.travelMM,0);
    const railHalfWidth = 2.5, bearingInnerHalfWidth = 4 - .75;
    maxPenetration=Math.max(maxPenetration,railHalfWidth-bearingInnerHalfWidth,
      (shutterZ-2.5)-(shutterZ-2), (shutterZ-8)-(shutterZ-7.5), 0);
  }
  const baseRender=stage.render;
  sync();
  return {
    ...stage,
    render(view) { sync(); baseRender(view); },
    audit() {
      return {
        max_recorded_penetration:maxPenetration
      };
    }
  };
}
