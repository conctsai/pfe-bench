import {createStage, THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G, FRONT} from './geometry.js';
import {DRIVE} from './drive-physics.js';
import {makeSampler} from './sampler-render.js';
import {makePositionScale, makeSceneRGBReader, positionDisplay,
  paintPositionDisplay} from './position-render.js';

// Millimetres, Z-up. Mechanical interfaces are intentional fitted joints.
const D = {
  railY:86, railTop:80, wheelR:22, axleZ:102, axleX:62,
  chassisZ:136, halfEnvelope:106, acousticZ:244,
  meterX:1320, meterY:-365, motorRailTop:50, motorGap:1
};

export function meterView() {
  return {horizontal:0, vertical:68, zoom:2.05,
    target:[D.meterX,D.meterY,115]};
}
export function trolleyView(state) {
  return {horizontal:-32, vertical:24, zoom:2.9,
    target:[state.x,0,179]};
}
export function trackView() {
  return {horizontal:0, vertical:36, zoom:.46, target:[1350,-80,100]};
}

export function makeRenderer(canvas, state, renderSize) {
  const s=createStage(canvas,{renderSize});
  const positionTime=state.velocityReadout==='position-time';
  const rgbReader=positionTime?makeSceneRGBReader(canvas):null;
  let paintedNative=null;
  const {root,materials:m,box,cylinder,ring,mesh,mat}=s;
  const h=hardware(s);
  const blue=mat('#244e65',.55,.32);
  const pale=mat('#d6dedc',.25,.42);
  const brass=mat('#bba26a',.75,.3);
  const red=mat('#ac463c',.2,.45);
  const green=mat('#427e68',.2,.4);
  const screen=mat('#10272c',.15,.45);
  const graphite=mat('#3f474b',.5,.45);
  const originX=state.x;
  const wheels=[];
  let maxPenetration=0, lastDisplay='';

  function group(parent,pos=[0,0,0]) {
    const g=new THREE.Group(); g.position.set(...pos); parent.add(g); return g;
  }
  function label(text,size,pos,color='#263b45',parent=root,axis='z') {
    return h.print(parent,text,size,pos,color,axis);
  }
  // stage.ring has no Y-axis option.
  function ringY(parent,inner,outer,depth,pos,material) {
    const r=ring(parent,inner,outer,depth,pos,material,'z');
    r.rotation.x=Math.PI/2;
    return r;
  }
  function aperture(parent,x,sign,echoHead=false) {
    cylinder(parent,23,38,[x,0,D.acousticZ],blue,'x');
    cylinder(parent,26,4,[x+sign*21,0,D.acousticZ],m.metal,'x');
    cylinder(parent,20.5,1,[x+sign*23.6,0,D.acousticZ],m.ink,'x');
    ring(parent,20.5,24.5,1.2,[x+sign*24.3,0,D.acousticZ],brass,'x');
    if(echoHead) {
      ring(parent,13,20.5,.55,[x+sign*24.3,0,D.acousticZ],m.steel,'x');
      ring(parent,11.8,12.7,.48,[x+sign*24.3,0,D.acousticZ],brass,'x');
    }
    for(let j=1;j<=(echoHead?3:5);j++)
      ring(parent,j*3.1,j*3.1+.5,.45,
        [x+sign*24.4,0,D.acousticZ],graphite,'x');
    for(let j=0;j<8;j++) {
      const a=j*Math.PI/4;
      const spoke=box(parent,[.4,echoHead?23:38,.55],
        [x+sign*24.6,0,D.acousticZ],graphite);
      spoke.rotation.x=a;
    }
  }

  // Long, supported rail bed and restrained rubber-mounted bench.
  box(root,[3050,780,40],[1350,-170,-20],m.bench);
  box(root,[3050,22,65],[1350,-559,-46],graphite);
  for(const x of [30,900,1810,2730]) {
    for(const y of [-470,150]) {
      cylinder(root,22,215,[x,y,-147.5],graphite);
      cylinder(root,34,12,[x,y,-261],m.rubber);
    }
    box(root,[110,260,22],[x,0,11],graphite);
    for(const y of [-111,111]) s.bolt(root,[x,y,23],4);
  }
  box(root,[2820,310,22],[1350,0,33],blue);
  box(root,[2650,32,5],[1400,0,46.5],graphite);
  box(root,[2640,21,1],[1400,0,D.motorRailTop-.5],m.steel);
  box(root,[2820,8,8],[1350,-155,32],m.metal);
  box(root,[2820,8,8],[1350,155,32],m.metal);
  for(const y of [-D.railY,D.railY]) {
    box(root,[2800,30,16],[1350,y,52],graphite);
    box(root,[2800,18,20],[1350,y,70],m.steel);
    for(let x=0;x<=2700;x+=225) {
      box(root,[30,54,8],[x,y,48],m.metal);
      for(const dy of [-21,21]) s.bolt(root,[x,y+dy,52.7],2.5);
    }
  }
  if(!positionTime) {
    box(root,[2800,33,2],[1350,-132,55],pale);
    for(let x=0;x<=2750;x+=10) {
      const major=x%100===0, medium=x%50===0;
      box(root,[major?.75:.35,major?12:medium?8:4,.15],
        [x,-119-(major?6:medium?4:2),56.12],m.ink);
      if(major) label(String(x),[31,7],[x,-141,56.25]);
    }
    label('mm',[18,7],[-31,-140,56.25]);
  }
  const positionScale=positionTime?makePositionScale(s,state.variant==='echo'):null;
  label('DOPPLER • MOTORIZED ACOUSTIC TRACK',
    [520,16],[1370,128,44.3],'#e0e8e7');

  // Hard stops meet the end buffers, not the wheels or chassis.
  for(const [face,sign] of [
    [G.xMin-D.halfEnvelope,-1],[G.xMax+D.halfEnvelope,1]
  ]) {
    const x=face+sign*10;
    box(root,[20,64,112],[x,0,100],graphite);
    box(root,[58,104,8],[x+sign*12,0,48],m.metal);
    for(const y of [-42,42]) s.bolt(root,[x+sign*12,y,53],3.5);
    box(root,[1.2,45,32],[face+sign*.6,0,D.chassisZ],m.rubber);
    box(root,[8,48,4],[x,0,158],brass);
  }

  // Stationary source, with a separate co-located receive aperture for echo.
  const source=group(root,[0,0,0]);
  box(source,[82,128,12],[-24,0,50],m.metal);
  cylinder(source,14,170,[-24,0,141],graphite);
  cylinder(source,21,14,[-24,0,220],m.metal);
  const echoHead=state.variant==='echo';
  aperture(source,-24.3,1,echoHead);
  for(const y of [-48,48]) s.bolt(source,[-24,y,57],3);
  label(echoHead?'TX / RX':'TX',[65,12],[-20,-54,65]);
  h.cable(root,[[-32,0,230],[-55,35,185],[-70,75,70],
    [-80,125,47],[150,174,16],[820,174,12],[1130,-228,18]],m.rubber,2.8);

  // Trolley: solid tread wheels have visible hubs and rotating spoke marks.
  const trolley=group(root,[state.x,0,0]);
  box(trolley,[180,218,20],[0,0,D.chassisZ],blue);
  box(trolley,[168,204,3],[0,0,147.5],pale);
  // The central linear motor supplies traction; the wheels carry the chassis.
  box(trolley,[65,24,65],[0,0,93.5],graphite);
  const runner=box(trolley,[82,26,10],[0,0,D.motorRailTop+D.motorGap+5],blue);
  for(const x of [-D.axleX,D.axleX]) {
    cylinder(trolley,5,206,[x,0,D.axleZ],m.steel,'y');
    for(const y of [-D.railY,D.railY]) {
      box(trolley,[20,12,27],[x,y*.76,115.5],graphite);
      const w=group(trolley,[x,y,D.axleZ]);
      cylinder(w,D.wheelR,14,[0,0,0],m.rubber,'y');
      for(const side of [-1,1]) {
        ringY(w,8,19,1,[0,side*7.6,0],m.metal);
        cylinder(w,7,1.5,[0,side*8.4,0],brass,'y');
        for(let k=0;k<6;k++) {
          const a=k*Math.PI/3;
          const spoke=box(w,[10,.7,2],
            [13*Math.cos(a),side*8.3,13*Math.sin(a)],graphite);
          spoke.rotation.y=-a;
        }
      }
      wheels.push(w);
    }
  }
  for(const sign of [-1,1]) {
    cylinder(trolley,10,16,[sign*98,0,D.chassisZ],m.rubber,'x');
    for(const y of [-90,90]) s.bolt(trolley,[sign*72,y,150],2.5);
  }
  box(trolley,[62,64,11],[0,0,155],graphite);
  cylinder(trolley,11,70,[0,0,195.5],m.metal);
  cylinder(trolley,18,12,[0,0,224],graphite);
  if(state.variant==='receiver') {
    aperture(trolley,24.3,-1);
    box(trolley,[52,43,22],[48,48,161],graphite);
    label('RX',[34,13],[48,48,172.2]);
    h.cable(trolley,[[8,15,233],[36,29,225],[58,39,194],[48,48,174]],
      m.rubber,1.8);
  } else {
    box(trolley,[9,140,130],[5.25,0,244],m.metal);
    box(trolley,[.7,128,118],[.35,0,244],pale);
    for(const y of [-62,62])
      for(const z of [193,305]) s.bolt(trolley,[-.8,y,z-5],2,'x');
    box(trolley,[28,52,12],[8,0,187],graphite);
  }
  label(state.variant==='echo'?'REFLECTOR':positionTime?'INDEX':'ENCODER',
    positionTime?[70,11]:[90,11],positionTime?[-45,-111,136]:[0,-111,136],
    '#edf0ec',trolley,'y');
  positionScale?.addPointer(trolley);

  // Readout/controller. All registered targets are visible hardware.
  h.housing(root,[590,300,106],[D.meterX,D.meterY,83],pale,12);
  const mx=D.meterX, my=D.meterY;
  if(positionTime&&echoHead)
    for(const x of [-283,283]) for(const y of [-138,138])
      cylinder(root,7,24,[mx+x,my+y,12],m.rubber);
  box(root,[548,145,5],[mx,my+54,139],graphite);
  box(root,[526,124,2],[mx,my+54,142.5],screen);
  const display=s.texture(1578,372,()=>{});
  const displayPanel=s.panel(root,[526,124],[mx,my+54,143.6],display);
  if(displayPanel) displayPanel.castShadow=false;
  label(positionTime?(echoHead?'SAMPLED ECHO / POSITION - TIME':
    'RECIPROCAL FREQUENCY COUNTER / DRIVE'):
    'RECIPROCAL FREQUENCY COUNTER / ENCODER',
    [370,12],[mx,my+139,136.2]);

  const speedPos=[mx-183,my-(positionTime?90:79),141];
  const speed=h.dialKnob(root,speedPos,27);
  s.register('speed',speed,['turn']);
  for(let i=0;i<50;i++) {
    const a=Math.PI/2-i*Math.PI*2/50, major=i%10===0;
    const tick=box(root,[major?7:3,.7,.3],
      [speedPos[0]+40*Math.cos(a),speedPos[1]+40*Math.sin(a),136.4],m.ink);
    tick.rotation.z=a;
    if(major) label((positionTime?i/50*DRIVE.voltsPerTurn:i/100).toFixed(1),[17,7],
      [speedPos[0]+52*Math.cos(a),speedPos[1]+52*Math.sin(a),136.6]);
  }
  label(positionTime?'DRIVE':'SPEED',[67,11],[speedPos[0],my-145,136.3]);
  label(positionTime?`${DRIVE.voltsPerTurn.toFixed(2)} V / rev`:
    `${G.speedPitch.toFixed(1)} m/s / rev`,[99,10],
    [speedPos[0],my-(positionTime?27:19),136.3]);

  const direction=h.toggle(root,[mx-44,my-81,138]);
  s.register('direction',direction.base,['press']);
  label('DIRECTION',[104,11],[mx-44,my-130,136.3]);
  label('−X     +X',[80,10],[mx-44,my-44,136.3]);

  function button(id,x,color,text) {
    cylinder(root,22,3,[x,my-81,138],m.metal);
    const b=cylinder(root,17.5,9,[x,my-81,144],color);
    s.register(id,b,['press']);
    label(text,[87,11],[x,my-130,136.3]);
    return b;
  }
  button('run',mx+88,green,'RUN / STOP');
  button('clear',mx+218,red,'CLEAR');
  const lamp=cylinder(root,4,2,[mx+88,my-45,138],green);
  label('MOTOR',[48,8],[mx+88,my-31,136.3]);
  label(`GATE ${G.gateS.toFixed(2)} s`,[93,9],[mx+216,my-26,136.3]);
  if(positionTime&&echoHead) {
    label('X: 1 mm   CLOCK: 0.001 s',[245,8],[mx+126,my-145,136.3]);
    label('IF LPF 2 kHz',[93,8],[mx+216,my-46,136.3]);
  }
  for(const x of [mx-260,mx+260]) {
    box(root,[18,94,10],[x,my,148],graphite);
    box(root,[12,18,24],[x,my-38,138],graphite);
    box(root,[12,18,24],[x,my+38,138],graphite);
  }

  const sampler=positionTime&&echoHead?makeSampler(s,state):null;

  function updateDisplay() {
    if(positionTime) {
      if(!display) return;
      const native=positionDisplay(state), key=JSON.stringify(native);
      if(key===lastDisplay) return;
      paintPositionDisplay(display,native);
      paintedNative=Object.freeze(native);
      lastDisplay=key;
      return;
    }
    const f=state.frequencyHz, v=state.sampleSpeed;
    const key=[f,v,state.targetSpeed,state.running,state.direction].join('|');
    if(!display||key===lastDisplay) return;
    lastDisplay=key;
    const c=display.canvas.getContext('2d');
    c.fillStyle='#10272c'; c.fillRect(0,0,1578,372);
    c.textAlign='left'; c.textBaseline='middle';
    const text=(str,x,y,size,color='#d5efe3')=>{
      c.fillStyle=color; c.font=`${size}px monospace`; c.fillText(str,x,y);
    };
    text('RECEIVED',30,37,27,'#85aaa7');
    text(f===null?'— — — — —':f.toFixed(1),30,114,92);
    text('Hz',651,124,40);
    text('SOURCE',862,37,27,'#85aaa7');
    text(G.sourceHz.toFixed(0)+' Hz',862,109,57);
    c.fillStyle='#436365'; c.fillRect(28,177,1518,2);
    text('ENCODER',30,210,26,'#85aaa7');
    text(v===null?'— — —':(v>=0?'+':'')+v.toFixed(3),30,267,59);
    text('m/s',395,271,32);
    text('SET',640,210,26,'#85aaa7');
    text(state.targetSpeed.toFixed(3)+' m/s',640,265,43);
    text(state.direction>0?'+X':'−X',1255,265,48);
    text(state.running?'MOTOR ON':'MOTOR OFF',30,339,25,'#9abbb4');
    text(!state.running&&f!==null?'LATCHED':'',1140,339,25,'#9abbb4');
    display.texture.needsUpdate=true;
  }

  function observeClearance() {
    // Exact axis-aligned swept-end checks; cylindrical tread-plane contact.
    const wheelChassisGap=(D.chassisZ-10)-(D.axleZ+D.wheelR);
    const penetration=Math.max(0,G.xMin-state.x,state.x-G.xMax,
      D.railTop-(D.axleZ-D.wheelR),-wheelChassisGap,D.motorRailTop-(runner.position.z-5));
    maxPenetration=Math.max(maxPenetration,penetration);
  }
  function render(view=FRONT) {
    trolley.position.x=state.x;
    for(const w of wheels) w.rotation.y=(state.x-originX)/D.wheelR;
    h.spin(speed,Math.PI/2-2*Math.PI*state.winding.speed);
    direction.lever.rotation.y=state.direction*.34;
    lamp.material=state.running?green:graphite;
    updateDisplay();
    sampler?.update();
    observeClearance();
    s.render(view);
    rgbReader?.rendered();
  }
  function audit() {
    observeClearance();
    return {
      max_recorded_penetration:maxPenetration,
      ...(positionScale?{optical_scale:positionScale.audit()}:{}),
      ...(sampler?{phase_sampler:sampler.audit()}:{}),
      scope:'mm; analytic trolley swept-end envelope versus both hard stops, '+
        'wheel tread versus rail plane, wheel/chassis clearance and linear motor air gap. '+
        'Includes every rendered position; excludes fitted axles, bearings, '+
        'fasteners, supports and other intentional fixed mechanical joints. '+
        'Not a general triangle-mesh collision audit.'
    };
  }
  function readPaintedDisplay() {
    if(!paintedNative) throw Error('No painted position-time display');
    return {...paintedNative};
  }
  return {...s,render,audit,...(positionTime?{
    readSceneRGB:()=>rgbReader.read(),readPaintedDisplay
  }:{})};
}
