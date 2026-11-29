import {THREE, createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G, FRONT} from './geometry.js';
import {visibleReadings} from './world.js';
import {barrelScale, opticalAngle} from './physics.js';

const TAU = 2 * Math.PI;
const D = {
  x0:470, y:35, z:125, pistonLength:6,
  glandX:556, nutX:620, screwLength:144,
  consoleX:820
};
const bore = Math.sqrt(G.pistonAreaMM2 / Math.PI);
const axial = v => v * 1000 / G.pistonAreaMM2;
const travel = v => (v-G.volumeMin)*1000/G.pistonAreaMM2;
const screwPitch = G.volumePitch*1000/G.pistonAreaMM2;
const fmt = (v, digits=1) => Number.isFinite(v) ? v.toFixed(digits) : '--';

export function meterView() {
  return {horizontal:0, vertical:8, zoom:2.7, target:[812,-85,166]};
}
export function headView() {
  return {horizontal:0, vertical:8, zoom:4, target:[685,-48,196]};
}
export function opticalView() {
  return {horizontal:0, vertical:24, zoom:5.1, target:[557,-65,166]};
}
export function screwView() {
  return {horizontal:-58, vertical:35, zoom:4.2, target:[670,35,125]};
}
export function cylinderView(state) {
  return {
    horizontal:24, vertical:18, zoom:5.4,
    target:[D.x0+(state.faceMM ?? axial(state.volumeML))+38,25,123]
  };
}
export function bathView() {
  return {horizontal:12, vertical:26, zoom:3.5, target:[388,54,103]};
}
export function gaugeView() {
  return {horizontal:0, vertical:12, zoom:5, target:[380,-104,109]};
}

export function makeRenderer(canvas, state, renderSize) {
  const s = createStage(canvas,{renderSize:renderSize ?? [1280,720]});
  const h = hardware(s);
  const {root,materials:m,box,cylinder,ring,mesh} = s;
  const blue=s.mat('#16455d',.5,.3), teal=s.mat('#238f99',.4,.32);
  const red=s.mat('#b04d38',.35,.35), brass=s.mat('#ba9955',.75,.3);
  const glass=s.mat('#c0e6ed',.05,.16);
  Object.assign(glass,{transparent:true,opacity:.19,depthWrite:false});
  const cool=s.mat('#478faa',.1,.4), warm=s.mat('#dca16e',.1,.4);
  const dark=s.mat('#102128',.2,.65);

  function group(parent=root,pos=[0,0,0]) {
    const g=new THREE.Group();g.position.set(...pos);parent.add(g);return g;
  }
  function label(text,size,pos,color='#d9e8ec',axis='y') {
    return h.print(root,text,size,pos,color,axis);
  }
  function pipe(points,material,r=2) { return h.cable(root,points,material,r); }
  function frontScrews(x,y,z,w,ht) {
    for(const dx of [-w/2+6,w/2-6])
      for(const dz of [-ht/2+6,ht/2-6]) s.bolt(root,[x+dx,y,z+dz],1.8,'y');
  }
  function display(w,hgt,pos,pixels=[768,256]) {
    box(root,[w+5,3,hgt+5],[pos[0],pos[1]+2,pos[2]],m.black);
    const tex=s.texture(...pixels,c=>{
      c.fillStyle='#102128';c.fillRect(0,0,...pixels);
    });
    const plane=s.panel(root,[w,hgt],pos,tex,'y');
    if(plane){plane.castShadow=false;plane.receiveShadow=false;}
    return tex;
  }
  function updateTexture(tex,draw) {
    if(!tex)return;
    const c=tex.canvas.getContext('2d');draw(c,tex.canvas.width,tex.canvas.height);
    tex.texture.needsUpdate=true;
  }

  // Instrument bed and isolated feet.
  box(root,[730,390,18],[600,20,-9],m.bench);
  h.housing(root,[640,292,16],[600,25,18],blue,9);
  for(const x of [310,890])for(const y of [-100,150])
    cylinder(root,12,8,[x,y,4],m.rubber);
  box(root,[622,274,2],[600,25,27],m.metal);
  for(const x of [468,556,620]) {
    const top=x===620?104:99;
    box(root,[30,62,6],[x,35,31],blue);
    box(root,[18,20,top-34],[x,35,(top+34)/2],m.metal);
    for(const y of [12,58])s.bolt(root,[x,y,35],2.5);
  }

  // Bore area and all swept lengths are in mm / mm², not schematic.
  const tubeEnd=D.glandX-2;
  const barrel=group(root,[D.x0,D.y,D.z]);
  ring(barrel,bore,bore+2,tubeEnd-D.x0,
    [(tubeEnd-D.x0)/2,0,0],glass,'x');
  cylinder(root,bore+4,6,[D.x0-3,D.y,D.z],m.metal,'x');
  ring(barrel,bore,bore+4,4,[2,0,0],blue,'x');
  ring(barrel,bore,bore+4,4,[tubeEnd-2-D.x0,0,0],blue,'x');
  ring(barrel,5,bore+4,4,[D.glandX-D.x0,0,0],m.metal,'x');
  ring(barrel,4.8,9,5,[D.glandX+4.5-D.x0,0,0],brass,'x');
  for(const rear of [false,true])
    for(let j=0;j<6;j++) {
      const a=j*TAU/6;
      s.bolt(rear?barrel:root,rear?
        [D.glandX+2.1-D.x0,(bore+2)*Math.cos(a),(bore+2)*Math.sin(a)]:
        [D.x0-6,D.y+(bore+2)*Math.cos(a),D.z+(bore+2)*Math.sin(a)],1.2,'x');
    }

  // Separate piston, translating lead screw, and stationary threaded support.
  const carriage=group();
  const pistonSeal=group(carriage);
  cylinder(pistonSeal,bore-.20,D.pistonLength,[3,0,0],m.steel,'x');
  ring(pistonSeal,bore-.20,bore-.10,1,[4,0,0],m.rubber,'x');
  cylinder(carriage,3.7,D.screwLength,[6+D.screwLength/2,0,0],m.steel,'x');
  const threadGroup=group(carriage,[6,0,0]);
  const threadPoints=[];
  const revolutions=D.screwLength/screwPitch;
  for(let i=0;i<=Math.ceil(revolutions*24);i++) {
    const u=i/Math.ceil(revolutions*24), a=-u*revolutions*TAU;
    threadPoints.push(new THREE.Vector3(
      u*D.screwLength,4.02*Math.cos(a),4.02*Math.sin(a)));
  }
  mesh(threadGroup,new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(threadPoints),
    Math.ceil(revolutions*32),.38,6,false),m.metal);
  ring(root,4.7,18,14,[D.nutX,D.y,D.z],blue,'x');
  ring(root,4.7,10,2,[D.nutX+8,D.y,D.z],brass,'x');

  // Register the real knob mesh; its knurling and pointer are mesh children.
  const pistonKnob=cylinder(carriage,19,9,[155,0,0],m.black,'x');
  cylinder(pistonKnob,15,1,[5,0,0],brass,'x');
  for(let j=0;j<40;j++) {
    const a=j*TAU/40;
    cylinder(pistonKnob,.7,8,[0,19*Math.cos(a),19*Math.sin(a)],m.metal,'x');
  }
  box(pistonKnob,[.3,11,1],[5.6,7,0],m.ink);
  s.register('piston',pistonKnob,['turn']);
  label('PISTON',[54,8],[654,9,92],'#203b48');

  // Fine geometric reference: each tick lies at the actual gas-facing piston plane.
  box(root,[63,2,19],[522,7,112],m.white);
  const ruler=s.texture(1008,304,c=>{
    c.fillStyle='#e7e6dd';c.fillRect(0,0,1008,304);
    c.strokeStyle='#263a42';c.fillStyle='#263a42';c.lineWidth=2;
    c.font='29px sans-serif';c.textAlign='center';
    for(let v=G.volumeMin;v<=G.volumeMax;v++) {
      const x=(D.x0+axial(v)-(522-31.5))/63*1008;
      const major=v%10===0 || [48,55,99].includes(v);
      c.beginPath();c.moveTo(x,8);c.lineTo(x,major?100:56);c.stroke();
      if(major)c.fillText(String(v),x,155);
    }
    c.font='25px sans-serif';c.fillText('V / mL at 293.15 K',504,256);
  });
  s.panel(root,[63,19],[522,5.9,112],ruler,'y');
  label('FEP',[18,5],[492,7,133],'#203b48');
  // Moving optical target and independent, fixed zero/span fiducials.
  box(carriage,[1.2,79,2],[8,-39.5,0],m.metal);
  box(carriage,[1.2,2,31],[8,-79,15.5],m.metal);
  const reflector=box(carriage,[1,8,8],[8,-79,31],m.white);
  reflector.material=s.mat('#f4f5f2',.2,.2);
  box(root,[65,5,4],[534,-54,145],m.metal);
  for(const [name,t] of [['48',0],['73.5',G.referenceSpanMM/2],['99',G.referenceSpanMM]]) {
    const x=D.x0+axial(G.volumeMin)+G.opticalFlagOffsetMM+t;
    box(root,[2,2,24],[x,-54,159],m.metal);
    box(root,[1,12,6],[x,-49,174],m.white);
    label(name,[10,5],[x,-55.2,180],'#203b48');
  }
  label('mL / 293.15 K',[51,5],[534,-55.2,188],'#203b48');
  box(root,[27,27,5],[581,-92,34],blue);
  box(root,[8,8,121],[581,-92,97],m.metal);
  const opticalHead=group(root,[G.opticalHeadXMM,G.opticalHeadYMM,G.opticalHeadZMM]);
  box(opticalHead,[23,18,16],[0,0,0],teal);
  ring(opticalHead,3,5,2,[12,0,0],m.black,'x');
  cylinder(opticalHead,2.8,1,[13.2,0,0],glass,'x');
  s.register('optical-head',opticalHead,['pick']);
  const opticalScale=display(42,12,[583,-106,193],[504,144]);
  label('YAW / deg',[39,5],[583,-106,205]);
  // A retractable mirror selector sends the same optical pickup to either
  // fixed fiducial or the moving reflector; there is no automatic traverse.
  for(const x of [568,574,580])ring(root,2,4,3,[x,-83,165],brass,'x');
  pipe([[581,-101,165],[610,-109,164],[661,-102,154],[719,-80,168]],m.rubber,1.2);
  const light=s.mat('#dc473f',.05,.5);
  const opticalRay=pipe([[581,-92,165],[520,-44,156]],light,.25);

  // Reservoirs feed the selector manifold before the two jacket lines.
  for(const [name,x,color,fluid] of [
    ['cold',335,teal,cool],['hot',417,red,warm]
  ]) {
    cylinder(root,33,5,[x,86,31],blue);
    cylinder(root,30,94,[x,86,80.5],glass);
    cylinder(root,27,73,[x,86,70],fluid);
    cylinder(root,32,6,[x,86,130.5],color);
    cylinder(root,9,7,[x,86,137],m.black);
    cylinder(root,3,14,[x+15,86,141],m.metal);
    box(root,[59,7,46],[x,54,88],blue);
    label(name.toUpperCase(),[48,8],[x,49.8,103]);
    label('Pt100 385',[43,10],[x,49.5,84]);
    for(const [index,y] of [78,94].entries()) {
      const portX=x+19;
      const cold=name==='cold';
      const lane=cold?172+10*index:113+9*index;
      const height=cold?166:157;
      const endX=cold?476:495;
      const endY=cold?136+8*index:124+8*index;
      cylinder(root,4,8,[portX,y,137],brass);
      pipe([[portX,y,141],[portX,y,height],
        [portX,lane,height],[endX,lane,height],
        [endX,endY,height],[endX,endY,154]],color,1.6);
      cylinder(root,3.5,5,[endX,endY,151.5],brass);
    }
  }
  h.housing(root,[49,43,22],[486,132,138],blue,5);
  box(root,[16,18,99],[486,132,77.5],m.metal);
  for(const [endX,y,x,bendY] of [[506,119,479,46],[506,145,536,72]]) {
    cylinder(root,3.7,5,[endX,y,151.5],brass);
    cylinder(root,4,9,[x,53,144],brass);
    pipe([[endX,y,154],[endX,y,173],[x,bendY,173],
      [x,53,158],[x,53,148]],m.metal,1.8);
  }
  h.housing(root,[110,67,27],[384,-48,46],blue);
  label('CIRCULATION',[94,9],[384,-82,53]);
  const bathButton=cylinder(root,10,9,[384,-86,37],m.black,'y');
  cylinder(bathButton,7,1,[0,-5,0],teal,'y');
  s.register('bath',bathButton,['press']);
  const coldLamp=cylinder(root,3,1,[352,-82,37],teal,'y');
  const hotLamp=cylinder(root,3,1,[416,-82,37],red,'y');
  label('C',[10,6],[352,-83,47]);
  label('H',[10,6],[416,-83,47]);
  h.housing(root,[68,43,27],[614,-47,48],blue,4);
  label('LINE JACKET',[62,7],[614,-69,56]);
  const lineButton=cylinder(root,8,8,[614,-72,41],m.black,'y');
  s.register('line-bath',lineButton,['press']);
  const lineLamps=[];
  for(const [text,x] of [['A',592],['C',603],['H',625]]) {
    lineLamps.push(cylinder(root,2,1,[x,-69,39],dark,'y'));
    label(text,[7,5],[x,-70,47]);
  }
  pipe([[354,78,147],[354,-6,151],[593,-6,151],[603,-30,102],[603,-47,61]],teal,1.2);
  pipe([[436,94,156],[453,-6,156],[625,-6,156],[625,-30,102],[625,-47,61]],red,1.2);

  // Manually inserted same-material length standard and contact gauge.
  box(root,[124,24,6],[387,-103,81],m.metal);
  box(root,[3,14,30],[338.5,-102,100],m.steel);
  box(root,[100,7,5],[390,-112,90],m.steel);
  const movingJaw=group(root,[340+state.jawMM,-102,100]);
  box(movingJaw,[3,14,30],[1.5,0,0],m.steel);
  box(movingJaw,[11,13,8],[5.5,-10,-10],blue);
  const jawKnob=s.knob(movingJaw,[9,-17,-10],7,'y');
  s.register('jaw',jawKnob,['turn']);
  const rodHolder=group(root,[340,-102,109]);
  const rod=cylinder(rodHolder,3,40,[20,0,0],m.white,'x');
  ring(rodHolder,5,6.5,32,[20,0,0],glass,'x');
  cylinder(root,3,8,[340,-102,84],brass);
  box(root,[7,40,5],[361,-87,100],m.metal);
  const rodLatch=s.knob(root,[326,-119,93],7,'y');
  s.register('rod',rodLatch,['press']);
  label('ROD',[19,5],[326,-119,105],'#203b48');
  box(root,[116,8,42],[380,-114,131],blue);
  label('FEP 40.000 mm / 293.15 K',[97,6],[382,-118.2,143]);
  const jawScale=display(68,18,[379,-120,127],[816,216]);
  pipe([[359,-96,109],[359,-90,70],[374,-74,56]],teal,1.2);
  pipe([[372,-96,109],[372,-90,70],[396,-74,56]],red,1.2);

  // Pressure / temperature takeoffs at the fixed end, outside the moving envelope.
  cylinder(root,5,10,[462,35,151],brass);
  box(root,[19,18,14],[461,35,163],blue);
  // Flexible oil-isolated takeoff and a vertically sliding pressure head.
  cylinder(root,5,8,[461,26,125],brass,'y');
  pipe([[461,35,156],[452,35,156],[452,26,125],[461,26,125]],m.metal,1.4);
  box(root,[12,2,64],[443,19,125],m.white);
  for(let z=100;z<=150;z+=5) {
    box(root,[z%25===0?5:2,.2,.2],[441,17.8,z],m.ink);
    if(z%25===0)label(String(z),[6,3],[446,17.7,z],'#203b48');
  }
  label('mm',[10,4],[443,17.7,155],'#203b48');
  box(root,[42,42,5],[684,-46,34],blue);
  for(const x of [669,699])cylinder(root,2.5,231,[x,-26,152],m.steel);
  const pressureHead=group(root,[684,-46,state.headMM]);
  h.housing(pressureHead,[45,27,30],[0,0,0],teal,4);
  for(const x of [-15,15])ring(pressureHead,2.6,5,14,[x,20,0],brass,'z');
  box(pressureHead,[24,3,5],[0,13.5,0],m.metal);
  cylinder(pressureHead,6,8,[-24,0,0],brass,'x');
  ring(pressureHead,7,11,3,[0,-15,0],brass,'z').rotation.x=Math.PI/2;
  cylinder(pressureHead,6,2,[0,-18,0],glass,'y');
  for(const [x,z] of [[-8,7],[-8,-7],[8,7],[8,-7]]) {
    box(pressureHead,[5,2,2],[x,-15,z],brass);
    for(const dx of [-3.5,3.5])cylinder(pressureHead,.3,2,[x+dx,-15,z],m.metal,'x');
  }
  for(const sign of [-1,1])
    for(const z of [-7,7])
      h.cable(pressureHead,[[0,-16,14*Math.sign(z)],[sign*4.5,-16,z],
        [sign*11.5,-16,z],[sign*16,-16,0]],m.metal,.22);
  s.register('head',pressureHead,['pick']);
  const heightScale=display(47,14,[684,-61,272],[564,168]);
  label('HEAD z / mm',[47,5],[684,-61,284]);
  const oilPipe=pipe([[461,26,125],[452,8,170],[452,-29,200],
    [623,-29,255],[660,-46,state.headMM]],m.rubber,1.6);
  if(state.lineBulbRadiusMM) {
    const bulb=group(root,[627,101,157]);
    mesh(bulb,new THREE.SphereGeometry(state.lineBulbRadiusMM,48,32),glass);
    mesh(bulb,new THREE.SphereGeometry(state.lineBulbRadiusMM+3.5,48,32),glass);
    cylinder(bulb,4,11,[0,0,-state.lineBulbRadiusMM-3],brass);
    ring(bulb,2.5,4,11,[0,0,state.lineBulbRadiusMM+3],brass);
    box(root,[28,28,5],[627,101,32],blue);
    box(root,[8,8,98],[627,101,83],m.metal);
    pipe([[575,108,183],[601,108,196],[627,101,196],
      [627,101,157+state.lineBulbRadiusMM+8.5]],m.rubber,1.7);
    for(const [x,y] of [[619,89],[635,113]])
      pipe([[x,y,136],[x,y,117],[608,y,102],[608,-30,102],[614,-47,61]],teal,1.3);
    for(const [x,y,z] of [[350,86,147],[432,86,147],[298,-48,105],[640,101,171],[482,35,153]]) {
      cylinder(root,2,12,[x,y,z],m.steel);
      pipe([[x,y,z+6],[x,y,z+22],[x,185,z+22],[909,185,189],[909,80,165]],m.rubber,.7);
    }
  }
  cylinder(root,22,65,[298,-48,67],glass);
  cylinder(root,20,49,[298,-48,59],cool);
  ring(root,3,23,4,[298,-48,101],m.metal);
  label('ICE / 273.15 K',[43,7],[298,-71,82]);
  label('OIL',[25,6],[684,-62,242]);
  pipe([[462,45,158],[455,57,175],[575,108,183],
    [708,108,180],[733,80,165]],m.rubber,1.7);

  // Raised instrument console and front-facing native instruments.
  h.housing(root,[210,180,170],[D.consoleX,5,113],blue,8);
  box(root,[196,2,154],[820,-86.5,116],m.black);
  frontScrews(820,-88,116,196,154);
  const gauges=[];
  for(const z of [157,113,78])
    gauges.push(display(170,z===78?22:32,[820,-88.2,z],[850,z===78?110:160]));
  for(const [id,x,z,text] of [
    ['reference',749,43,'P INPUT'],['meter',787,43,'METER'],
    ['optical',825,43,'OPTIC'],['heater',863,43,'HEAT'],['probe',901,43,'RTD']
  ]) {
    const button=cylinder(root,7,7,[x,-92,z],m.black,'y');
    cylinder(button,5,1,[0,-4,0],brass,'y');
    s.register(id,button,['press']);label(text,[33,5],[x,-88.3,56]);
  }
  const currentButton=cylinder(root,6,7,[914,-92,78],m.black,'y');
  cylinder(currentButton,4,1,[0,-4,0],brass,'y');
  s.register('probe-current',currentButton,['press']);
  label('I',[10,5],[914,-89,93]);
  const excitation=s.knob(root,[914,-92,113],7,'y');
  s.register('excitation',excitation,['turn']);
  label('EXC',[17,5],[914,-89,129]);
  const heaterLamp=cylinder(root,2,1,[863,-89,64],dark,'y');
  // Independent reference cartridges feed a manually indexed manifold.
  for(const [p,x] of [[80,753],[160,812],[240,871]]) {
    cylinder(root,12,27,[x,21,216],brass);
    cylinder(root,5,7,[x,21,233],m.black);
    label(p+' kPa',[33,6],[x,7,217]);
    pipe([[x,21,237],[x,-8,241],[725,-8,241],[715,-40,218]],m.metal,1);
  }
  for(const x of [747,895])
    for(let j=0;j<7;j++)box(root,[15,1,1],[x,-88,30+j*2.1],m.metal);

  function drawNumber(tex,title,value,unit,digits=1) {
    updateTexture(tex,(c,w,ht)=>{
      c.fillStyle='#102128';c.fillRect(0,0,w,ht);
      c.fillStyle='#9eafb3';c.textAlign='left';
      c.font=`${ht*.19}px sans-serif`;c.fillText(title,w*.035,ht*.25);
      c.fillStyle='#bbf3d5';c.textAlign='right';
      c.font=`${ht*.51}px monospace`;c.fillText(fmt(value,digits),w*.77,ht*.84);
      c.font=`${ht*.22}px sans-serif`;c.fillText(unit,w*.965,ht*.82);
    });
  }
  let last='', lastHead=null, maxPenetration=0;
  function recordClearance() {
    const scale=barrelScale(state.shellK), face=D.x0+state.faceMM;
    const minFace=axial(G.volumeMin)*scale, maxFace=axial(G.volumeMax)*scale;
    const gaps=[
      .10*scale, face-D.x0,
      D.x0+(D.glandX-2-D.x0)*scale-(face+D.pistonLength),
      D.x0+(D.glandX-2-D.x0)*scale-(face+8.6),
      4.7-(4.02+.38), 5-(4.02+.38),
      714-(face+159.5),
      state.faceMM-minFace,
      maxFace-state.faceMM,
      state.headMM-G.takeoffHeightMM,240-state.headMM,
      state.jawMM-(state.rodInserted?40*barrelScale(state.rodK):0),50-state.jawMM,
      .1,
      171-(156+4), // Fixed fiducials clear the moving optical flag.
      10-4-1, // Flag and stationary fiducial posts, in the lateral direction.
      30-Math.abs(state.yawDegrees),
    ];
    maxPenetration=Math.max(maxPenetration,0,...gaps.map(g=>-g));
  }
  function render(view=FRONT) {
    const scale=barrelScale(state.shellK);
    barrel.scale.setScalar(scale);
    pistonSeal.scale.set(1,scale,scale);
    carriage.position.set(D.x0+state.faceMM,D.y,D.z);
    movingJaw.position.x=340+state.jawMM;
    const rodScale=barrelScale(state.rodK);
    rod.scale.setScalar(rodScale);
    rod.position.x=20*rodScale;
    rodHolder.position.y=state.rodInserted?-102:-72;
    pressureHead.position.z=state.headMM;
    opticalHead.rotation.z=opticalAngle(state.yawDegrees);
    const opticalTravel=state.opticalInput==='ZERO'?0:
      state.opticalInput==='MID'?G.referenceSpanMM/2:
        state.opticalInput==='SPAN'?G.referenceSpanMM:state.faceMM-axial(G.volumeMin);
    const rayKey=state.opticalInput+':'+opticalTravel+':'+state.yawDegrees;
    if(opticalRay.userData.key!==rayKey) {
      const a=opticalAngle(state.yawDegrees);
      const source=[G.opticalHeadXMM+13.2*Math.cos(a),G.opticalHeadYMM+13.2*Math.sin(a),165];
      const target=[D.x0+axial(G.volumeMin)+8+opticalTravel,-44,state.opticalInput==='LIVE'?156:174];
      opticalRay.geometry.dispose();
      opticalRay.geometry=new THREE.TubeGeometry(
        new THREE.LineCurve3(new THREE.Vector3(...source),new THREE.Vector3(...target)),1,.25,6,false);
      opticalRay.userData.key=rayKey;
    }
    if(lastHead!==state.headMM) {
      const curve=new THREE.CatmullRomCurve3([
        [461,26,125],[452,8,170],[452,-29,200],
        [623,-29,255],[660,-46,state.headMM],
      ].map(p=>new THREE.Vector3(...p)));
      oilPipe.geometry.dispose();
      oilPipe.geometry=new THREE.TubeGeometry(curve,64,1.6,12,false);
      lastHead=state.headMM;
    }
    const angle=-TAU*state.winding.piston;
    pistonKnob.rotation.x=angle;threadGroup.rotation.x=angle;
    coldLamp.material=state.bath==='cold'?cool:dark;
    hotLamp.material=state.bath==='hot'?warm:dark;
    heaterLamp.material=state.heater?warm:dark;
    for(let i=0;i<lineLamps.length;i++)lineLamps[i].material=
      state.lineBath===['ambient','cold','hot'][i]?[brass,cool,warm][i]:dark;
    const r=visibleReadings(state);
    const key=JSON.stringify(r);
    if(key!==last) {
      drawNumber(gauges[0],r.channel+' / '+r.pressureInput,r.meter,r.unit,r.unit==='V'?3:r.unit==='ohm'?1:2);
      drawNumber(gauges[1],'OPTIC / '+r.opticalInput,r.opticMM,'mm',2);
      drawNumber(gauges[2],'RTD '+r.probeInput+' / '+fmt(r.probeCurrentMA,2)+' mA',r.probeOHM,'ohm',3);
      drawNumber(heightScale,'',r.headMM,'mm');
      drawNumber(opticalScale,'',r.yawDegrees,'deg');
      drawNumber(jawScale,'',r.jawMM,'mm',3);
      last=key;
    }
    recordClearance();s.render(view);
  }
  function audit() {
    recordClearance();
    return {
      max_recorded_penetration:maxPenetration,
      scope:'mm; thermally dilating barrel/seal, rear gland/optical arm, screw/nut, knob/console, thermal travel stops, fiducial/flag and manual gauge/standard contact clearances; head rail stops 125..240 mm and optical yaw stops +/-30 deg. Static joints excluded.'
    };
  }
  return {...s,render,audit};
}
