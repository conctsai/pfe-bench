import {THREE, createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G} from './geometry.js';

const TAU = 2 * Math.PI;
const layout = state => {
  const enclosed = state.variant === 'enclosed';
  return {enclosed, face:enclosed ? 74 : 37,
    source:[290,22,enclosed ? 74 : 76],
    meter:[770,22,enclosed ? 74 : 88], loadTop:enclosed ? 74 : 53};
};
export function meterView(state) {
  const [x,y,z] = layout(state).meter;
  return {horizontal:0, vertical:76, zoom:4.5, target:[x,y+28,z+6]};
}
export function railView() {
  return {horizontal:0, vertical:78, zoom:4.1, target:[G.left+G.length/2,-4,G.z]};
}
export function contactView(state) {
  return {horizontal:-28, vertical:48, zoom:7,
    target:[G.left+state.position,8,G.z+1.5]};
}
export function sourceView(state) {
  const [x,y,z]=layout(state).source;
  return {horizontal:0, vertical:76, zoom:4.5, target:[x,y+28,z+3.6]};
}
export function loadView(state) {
  return {horizontal:0, vertical:76, zoom:4.1, target:[534,-107,layout(state).loadTop+23]};
}

export function makeRenderer(canvas, state, renderSize, read) {
  const stage = createStage(canvas,{renderSize});
  const {root, materials:m, box, cylinder, ring, panel, texture} = stage;
  const h = hardware(stage), L = layout(state);
  const cream = stage.mat('#e6e3d7',.08,.72);
  const wood = stage.mat('#99734a',.03,.85);
  const navy = stage.mat('#244c60',.38,.44);
  const red = stage.mat('#b5302b',.15,.5);
  const green = stage.mat('#268466',.12,.55);
  const brass = stage.mat('#bd9850',.7,.32);
  const ceramic = stage.mat('#e4ddbe',.08,.68);
  const carbon = stage.mat('#3f4140',.02,.95);
  const label = (text,size,pos,color='#203743') => h.print(root,text,size,pos,color);
  const displays = [];
  box(root,[980,590,22],[535,0,-11],m.bench);

  if (!L.enclosed) {
    h.housing(root,[686,342,31],[536,0,21.5],wood,7);
    for (const [p,w,d] of [[L.source,148,182],[L.meter,160,190]]) {
      // Feet meet the board at Z=37; the separate face sits ABOVE the housing.
      h.housing(root,[w,d,p[2]-45],[p[0],p[1],(p[2]+41)/2],navy,6);
      box(root,[w-6,d-6,2],[p[0],p[1],p[2]-1],cream);
    }
    h.housing(root,[288,108,9],[534,-107,47.5],m.black,5);
    box(root,[280,100,1],[534,-107,52.5],cream);
    void 0;
    void 0;
  } else {
    // Hollow case: the central service opening really exposes the mechanism.
    box(root,[686,342,8],[536,0,18],navy);
    for (const x of [196,876]) box(root,[6,342,50],[x,0,47],navy);
    for (const y of [-168,168]) box(root,[674,6,50],[536,y,47],navy);
    for (const [w,d,x,y] of [[188,330,293,0],[192,330,777,0],
      [294,98,534,116],[294,112,534,-109]])
      box(root,[w,d,2],[x,y,73],cream);
    for (const x of [387,681]) box(root,[3,119,4],[x,7.5,73],m.metal);
    for (const y of [-52,67]) box(root,[297,3,4],[534,y,73],m.metal);
    for (const x of [211,861]) for (const y of [-153,153]) {
      cylinder(root,8,14,[x,y,7],m.rubber);
      stage.bolt(root,[x,y,75],2.5);
    }
    for (let i=0;i<10;i++) box(root,[1,9,3],[879.1,-56+i*12,47],m.ink);
    void 0;
    void 0;
  }

  // Native mm geometry: the resistive contact runs from X=420 to X=620.
  const mid = G.left + G.length/2, guideZ = G.z-6, screwZ = G.z-16;
  const supportBottom = L.enclosed ? 22 : 37;
  for (const x of [G.left-5,G.left+G.length+5])
    box(root,[18,55,56-supportBottom],[x,23,(56+supportBottom)/2],m.black);
  box(root,[264,98,8],[mid,15,60],cream);
  for (const x of [G.left-12,G.left+G.length+12]) {
    box(root,[8,43,27],[x,33,77.5],m.black);
    for (const y of [21,45]) stage.bolt(root,[x,y,91.6],2);
  }
  for (const y of [21,45])
    cylinder(root,2.5,224,[mid,y,guideZ],m.steel,'x');
  cylinder(root,2.2,248,[mid,33,screwZ],m.steel,'x');
  const thread = new THREE.Group();
  thread.position.set(mid,33,screwZ); root.add(thread);
  const helix = Array.from({length:1001},(_,i)=>{
    const x=-112+224*i/1000, a=TAU*x/G.pitch;
    return new THREE.Vector3(x,2.6*Math.cos(a),2.6*Math.sin(a));
  });
  stage.mesh(thread,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helix),
    1000,.55,6,false),brass);
  const positionKnob = stage.knob(root,[G.left+244,33,screwZ],16,'x');
  stage.register('position',positionKnob,['turn']);
  void 0;
  void 0;

  const stopFaces = [G.left+G.min-8,G.left+G.max+8];
  for (const x of [stopFaces[0]-2,stopFaces[1]+2])
    for (const y of [21,45]) ring(root,2.55,5,4,[x,y,guideZ],brass,'x');
  for (const x of [G.left,G.left+G.length]) {
    box(root,[9,12,20],[x,0,74],ceramic);
    cylinder(root,3.4,7,[x,0,87.5],brass); // Clamped wire at Z=90.
  }
  const resistiveWire=cylinder(root,.65,G.length,[mid,G.y,G.z],m.steel,'x');
  // The elevated rule has a solid riser down to the mechanism base (Z=64).
  box(root,[220,28,20],[mid,-23,74],cream);
  box(root,[220,28,2],[mid,-23,85],m.metal);
  const rule = texture(2200,280,c=>{
    c.fillStyle='#f4f0dc'; c.fillRect(0,0,2200,280);
    c.fillStyle=c.strokeStyle='#172c36'; c.textAlign='center';
    for(let mm=0;mm<=G.length;mm++) {
      const x=(10+mm)*10, major=mm%10===0;
      c.lineWidth=major?3:1.5;
      c.beginPath(); c.moveTo(x,8); c.lineTo(x,major?93:mm%5===0?68:43); c.stroke();
      if(mm%20===0) { c.font='48px sans-serif'; c.fillText(String(mm),x,156); }
    }
    c.font='36px sans-serif'; c.fillText('mm',1100,235);
  });
  const ruleFace=panel(root,[220,28],[mid,-23,86.1],rule);
  if(ruleFace) ruleFace.castShadow=false;

  const carriage = new THREE.Group(); root.add(carriage);
  box(carriage,[16,18,10],[0,33,86],navy);
  for(const y of [21,45]) ring(carriage,2.65,4.8,16,[0,y,guideZ],m.metal,'x');
  ring(carriage,2.25,5.2,14,[0,33,screwZ],brass,'x');
  box(carriage,[12,10,4],[0,33,80],navy);
  // Insulated spring mount, conducting leaf and dark contact shoe. The lumped
  // electrical contact is HERE, before the leaf's output stud and green lead.
  box(carriage,[8,12,.5],[0,31,91.25],ceramic);
  box(carriage,[2.2,45,1],[0,11,92],brass);
  box(carriage,[5,10,1],[0,29,92],brass); // Wider output-stud attachment pad.
  // Flat brush underside is tangent to the 0.65 mm radius wire, not embedded.
  const tip=box(carriage,[6.5,5,1.1],[0,0,91.2],carbon);
  tip.name='contact-brush'; // The leaf and shoe meet above the contact surface.
  const index=box(carriage,[.7,9,.5],[0,-13,88.4],red);
  box(carriage,[2,2,4],[0,-9,90.1],brass);
  cylinder(carriage,2.4,1.2,[0,33,93.1],brass); // W output stud on the leaf.
  stage.bolt(carriage,[0,33,94.2],2);
  cylinder(root,3,17,[G.left+232.5,33,screwZ],m.metal,'x');
  function display(pos,w,height,title,footer,value) {
    box(root,[w+7,height+7,3],[pos[0],pos[1],pos[2]+2],m.black);
    const tex=texture(1024,Math.round(1024*height/w),()=>{});
    const face=panel(root,[w,height],[pos[0],pos[1],pos[2]+3.6],tex);
    if(face) face.castShadow=false;
    displays.push({tex,title,footer,value,last:null});
  }
  function drawDisplay(d) {
    if(!d.tex) return;
    const value=d.value();
    if(value===d.last) return;
    const c=d.tex.canvas.getContext('2d'), w=c.canvas.width, ht=c.canvas.height;
    c.fillStyle='#dceaca'; c.fillRect(0,0,w,ht);
    c.fillStyle='#18362e'; c.textBaseline='middle'; c.textAlign='left';
    c.font=`600 ${ht*.135}px sans-serif`; c.fillText(d.title,w*.045,ht*.15);
    c.font=`600 ${ht*.47}px monospace`; c.textAlign='right';
    c.fillText(value,w*.955,ht*.53,w*.92);
    c.font=`${ht*.10}px sans-serif`; c.textAlign='left';
    
    d.tex.texture.needsUpdate=true; d.last=value;
  }
  const [sx,sy,sz]=L.source, [mx,my,mz]=L.meter;
  label('REGULATED SOURCE',[125,10],[sx,sy+72,sz+.3]);
  display([sx,sy+28,sz],121,51,'SUPPLY','CONSTANT DC OUTPUT',
    ()=>`${G.volts.toFixed(3)} V`);
  label('DC VOLTMETER',[137,11],[mx,my+76,mz+.3]);
  display([mx,my+30,mz],136,58,'WIPER / 0 V','DC V   •   RESOLUTION 0.001 V',
    ()=>`${(read ? read().voltage : state.voltage).toFixed(3)} V`);
  void 0;

  function terminal(pos,color,text) {
    const end=h.terminal(root,pos,color);
    void 0;
    return end;
  }
  const source0=terminal([sx-23,sy-61,sz+1],m.black,'0 V');
  const source5=terminal([sx+23,sy-61,sz+1],red,'+5 V');
  const meterW=terminal([mx-24,my-65,mz+1],green,'W');
  const meter0=terminal([mx+24,my-65,mz+1],m.black,'0 V');
  for(const x of [G.left-24,G.left+G.length+24])
    box(root,[22,22,8],[x,0,60],cream);
  const wire0=terminal([G.left-24,0,65],m.black,'0 V');
  const wire5=terminal([G.left+G.length+24,0,65],red,'+5 V');
  const wiperOut=terminal([667,85,L.face+1],green,'W');

  // The known load is a real resistor, switched between the wiper and ground.
  const lz=L.loadTop;
  box(root,[80,30,18],[500,-103,lz+14],ceramic);
  for(const x of [462,538]) {
    box(root,[12,34,4],[x,-103,lz+2],m.black); // Bolted mounting feet.
    box(root,[4,32,20],[x,-103,lz+14],m.metal);
  }
  for(const x of [447,553]) cylinder(root,1.2,26,[x,-103,lz+14],m.steel,'x');
  label(`${G.load.toFixed(1)} Ω`,[70,12],[500,-99,lz+23.2]);
  label('STANDARD LOAD',[72,6],[500,-111,lz+23.2]);
  const loadSwitch=h.toggle(root,[620,-103,lz+1.5]);
  stage.register('load',loadSwitch.base,['press']);
  label('LOAD',[64,10],[620,-61,lz+.3]);
  label('OUT',[32,8],[593,-79,lz+.3]);
  label('IN',[32,8],[649,-79,lz+.3]);
  void 0;
  const load0=terminal([415,-103,lz+1],m.black,'0 V');
  const loadW=terminal([656,-120,lz+1],green,'W');
  // Insulated, permanently connected patch leads. None crosses the mm rule or LCDs.
  const wire=(points,color,r=1.6)=>h.cable(root,points,color,r);
  const routeZ=lz+32;
  wire([source5,[338,-64,sz+18],[385,-68,routeZ],[534,-55,routeZ],
    [656,-53,routeZ],[658,-17,91],wire5],red);
  wire([source0,[267,-85,sz+12],[359,-97,lz+34],[381,-51,89],
    [383,-10,83],wire0],m.rubber);
  wire([wire0,[405,0,88],[G.left,0,G.z]],m.rubber,1.2);
  wire([wire5,[635,0,88],[G.left+G.length,0,G.z]],red,1.2);
  wire([load0,[383,-89,lz+10],[383,-39,77],wire0],m.rubber);
  wire([meter0,[805,-99,mz+25],[780,-164,lz+26],
    [535,-173,lz+20],[427,-157,lz+20],load0],m.rubber);
  // One downstream W net: brush stud → flex → W post → meter W → load W.
  // There is no meter connection to the ideal wire tap upstream of the brush.
  wire([wiperOut,[684,80,mz+13],[684,-64,mz+23],
    [722,-76,mz+24],meterW],green,1.35);
  wire([meterW,[741,-96,mz+15],[689,-133,lz+28],loadW],green,1.35);

  // Switch terminals enter its enclosed SPST contact assembly through the face.
  for(const x of [606,634]) cylinder(root,2.6,3,[x,-103,lz+1.5],brass);
  wire([load0,[425,-103,lz+15],[434,-103,lz+14]],m.steel,1.2);
  wire([[566,-103,lz+14],[587,-103,lz+14],[601,-103,lz+5],
    [606,-103,lz+3.5]],green,1.35);
  wire([loadW,[648,-117,lz+19],[639,-103,lz+12],
    [634,-103,lz+3.5]],green,1.35);
  function flexCurve(x) {
    return new THREE.CatmullRomCurve3([
      [x,33,94],[x,54,100],[x,62,83],[(x+667)/2,65,83],
      [661,81,wiperOut[2]+12],wiperOut
    ].map(p=>new THREE.Vector3(...p)));
  }
  const flex=stage.mesh(root,new THREE.TubeGeometry(
    flexCurve(G.left+state.position),64,1.25,10,false),green);
  let lastPosition=state.position;
  // One continuous mechanical coordinate drives both the contact and its index.
  let maxPenetration=0;
  function sync() {
    carriage.position.x=G.left+state.position;
    if(state.position!==lastPosition) {
      flex.geometry.dispose();
      flex.geometry=new THREE.TubeGeometry(flexCurve(carriage.position.x),64,1.25,10,false);
      lastPosition=state.position;
    }
    const angle=-TAU*(state.position-G.length/2)/G.pitch;
    h.spin(positionKnob,angle);
    thread.rotation.x=angle;
    loadSwitch.lever.rotation.y=state.loaded ? .48 : -.48;
    for(const d of displays) drawDisplay(d);
    root.updateWorldMatrix(true,true);
    const bounds=new THREE.Box3().setFromObject(carriage);
    const indexBounds=new THREE.Box3().setFromObject(index);
    const brushBounds=new THREE.Box3().setFromObject(tip);
    const wireBounds=new THREE.Box3().setFromObject(resistiveWire);
    maxPenetration=Math.max(maxPenetration,stopFaces[0]-bounds.min.x,
      bounds.max.x-stopFaces[1],86.1-indexBounds.min.z,
      wireBounds.max.z-brushBounds.min.z,0);
  }
  const baseRender=stage.render;
  sync();
  return {
    ...stage,
    render(view) { sync(); baseRender(view); },
    audit() {
      return {
        max_recorded_penetration:maxPenetration,
        contact_mm:tip.getWorldPosition(new THREE.Vector3()).x-G.left,
        index_mm:index.getWorldPosition(new THREE.Vector3()).x-G.left,
        index_clearance_mm:new THREE.Box3().setFromObject(index).min.z-86.1,
        brush_wire_separation_mm:new THREE.Box3().setFromObject(tip).min.z-
          new THREE.Box3().setFromObject(resistiveWire).max.z,
        stop_clearance_mm:[carriage.position.x-8-stopFaces[0],
          stopFaces[1]-carriage.position.x-8],
        scope:'mm; actual carriage bounds versus stop faces; index versus rule; '+
          'signed brush-underside minus wire-crown separation (tangent contact included). '+
          'Screw/nut engagement and fixed construction joints, including leaf/shoe, excluded. '+
          'Flexible insulated lead routing is visual, not an elastic-cable simulation.'
      };
    }
  };
}
