import {createStage, THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G, FRONT} from './geometry.js';
import {FIELD, rasterizeField, visibleProfile} from './readout.js';
import {makeComparator} from './comparator-render.js';

const P = Object.freeze({
  axisX:630, axisY:45, objectiveZ:230,
  railX:724, spineX:766,
  meterX:950, meterY:-35.3, meterZ:270,
  baseTop:34
});
const TAU = Math.PI * 2;

export function meterView(state) {
  return {...FRONT, horizontal:0, vertical:0, zoom:3.8,
    target:[P.meterX,P.meterY,260]};
}
export function alignmentView() {
  return {...FRONT, horizontal:0, vertical:8, zoom:2.25,
    target:[835,-25,227]};
}
export function comparisonView() {
  return {...FRONT,horizontal:0,vertical:0,zoom:3.05,
    target:[949,-42,220]};
}
export function comparatorView() {
  return {...FRONT,horizontal:-8,vertical:8,zoom:4.4,
    target:[933,-49,118]};
}
export function chipView() {
  return {...FRONT,horizontal:-35,vertical:30,zoom:14,target:[632,45,205.5]};
}
export function controlsView() {
  return {...FRONT, horizontal:-8, vertical:14, zoom:4.6,
    target:[718,-27,186]};
}
export function stageView(state) {
  return {...FRONT, horizontal:-24, vertical:34, zoom:4.6,
    target:[642,35,P.objectiveZ-18-9]};
}
export function headView(state) {
  return {...FRONT, horizontal:-24, vertical:20, zoom:3.6,
    target:[630,45,363]};
}

export function makeRenderer(canvas, state, renderSize) {
  const stage = createStage(canvas,{renderSize});
  const {root,box,cylinder,ring,mesh,materials:m,mat,texture,panel}=stage;
  const hw = hardware(stage);
  const enamel = mat('#284f59',.48,.3);
  const pale = mat('#d6dbd3',.3,.43);
  const brass = mat('#c4a66b',.72,.28);
  const glass = mat('#91bbba',.12,.2);
  glass.transparent=true; glass.opacity=.36;
  glass.side=THREE.DoubleSide;glass.depthWrite=false;
  const darkGlass = mat('#14252a',.35,.17);
  const green = mat('#739d77',.2,.35);
  const lamp = mat('#b9dec2',0,.35);
  const amber = mat('#e1a756',.3,.35);
  let maxPenetration=0;

  function group(parent=root, pos=[0,0,0]) {
    const g=new THREE.Group(); g.position.set(...pos); parent.add(g); return g;
  }
  function label(text,size,pos,color='#25333a',parent=root,axis='z') {
    return hw.print(parent,text,size,pos,color,axis);
  }
  function yRing(parent,inner,outer,length,pos,material) {
    // stage.ring has no Y-axis option.
    const r=ring(parent,inner,outer,length,pos,material,'z');
    r.rotation.x=Math.PI/2;
    return r;
  }
  function controlKnob(parent,id,pos,r) {
    const k=cylinder(parent,r,10,pos,m.black,'y');
    cylinder(k,r-1,1,[0,-5.5,0],m.metal,'y');
    for(let i=0;i<40;i++) {
      const a=i*TAU/40;
      const ridge=box(k,[1.15,8,1.15],
        [r*Math.cos(a),0,r*Math.sin(a)],m.black);
      ridge.rotation.y=-a;
    }
    box(k,[r*.68,.3,1.5],[r*.48,-6.15,0],m.ink);
    stage.register(id,k,['turn']);
    return k;
  }

  // Bench and cast, vibration-isolated microscope foot.
  box(root,[1160,480,24],[600,45,-12],m.bench);
  for(const x of [537,753]) for(const y of [-65,151])
    cylinder(root,13,8,[x,y,4],m.rubber);
  hw.housing(root,[270,265,20],[645,45,24],enamel,25);
  box(root,[135,55,1],[610,-51,34.6],pale);
  


  // Rigid stand is outside the complete moving-stage envelope.
  box(root,[44,50,337],[P.spineX,100,202.5],enamel);
  box(root,[48,54,10],[P.spineX,100,39],m.black);
  box(root,[160,54,24],[708,100,370],enamel);
  box(root,[28,72,24],[669,59.5,370],enamel);
  ring(root,19.5,25,10,[630,45,369],enamel,'z');
  for(const z of [62,346])
    stage.bolt(root,[789,100,z],4,'x');
  for(const y of [20,100]) {
    cylinder(root,4,146,[P.railX,y,173],m.steel);
    box(root,[46,15,12],[743,y,94],enamel);
    box(root,[46,15,12],[743,y,252],enamel);
  }

  // Fixed transmitted-light train, safely below the lowest stage position.
  cylinder(root,36,10,[630,45,40],m.black);
  cylinder(root,28,78,[630,45,84],enamel);
  cylinder(root,31,8,[630,45,127],m.black);
  cylinder(root,22,40,[630,45,151],m.metal);
  ring(root,15,26,8,[630,45,175],m.black,'z');
  const condenserTop=cylinder(root,14.5,1,[630,45,178.7],lamp);
  condenserTop.name='condenser-top';
  for(let i=0;i<24;i++) {
    const a=i*TAU/24;
    cylinder(root,1.2,6,[630+25*Math.cos(a),45+25*Math.sin(a),175],m.black);
  }

  // Focus drive and its exposed controls.
  box(root,[54,77,61],[766,35,133],enamel);
  cylinder(root,8,21,[766,-13.5,133],m.metal,'y');
  const focus=controlKnob(root,'focus',[766,-29,133],25);
  // Operating specifications, not a focal setting or an alignment recipe.
  box(root,[73,1.5,32],[753,-12,177],pale);
  label('FOCUS  /  DISTANCE',[67,7],[753,-12.8,187],'#25333a',root,'y');
  label(`${G.distanceMin} ... ${G.distanceMax} mm`,[65,7],
    [753,-12.8,177],'#25333a',root,'y');
  

  function openPlate(parent, width, depth, thickness, z, aperture, material, center=[P.axisX,P.axisY]) {
    const w=width/2,d=depth/2;
    const outline=new THREE.Shape();
    outline.moveTo(-w,-d);outline.lineTo(w,-d);
    outline.lineTo(w,d);outline.lineTo(-w,d);outline.closePath();
    const hole=new THREE.Path();
    hole.absarc(0,0,aperture,0,TAU,true);
    outline.holes.push(hole);
    const body=new THREE.ExtrudeGeometry(outline,{depth:thickness,bevelEnabled:false,curveSegments:40});
    return mesh(parent,body,material,[center[0],center[1],z-thickness/2]);
  }

  const spindle=group(root,[734,62,174]);
  cylinder(spindle,3.2,140,[0,0,0],m.steel);
  const helix=[];
  const threadSegments=Math.ceil(140/G.focusPitch*12);
  for(let i=0;i<=threadSegments;i++){
    const distance=140*i/threadSegments,a=TAU*distance/G.focusPitch;
    helix.push(new THREE.Vector3(3.4*Math.cos(a),3.4*Math.sin(a),distance-70));
  }
  mesh(spindle,new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(helix),threadSegments,.25,6,false),brass);

  // Working distance is defined to the etched-plane centre on the cradle.
  const carriage=group();
  const carriagePlate=openPlate(carriage,170,140,12,-10,16,enamel);
  carriagePlate.name='carriage-plate';
  openPlate(carriage,166,136,1,-3.5,16,m.black);
  box(carriage,[21,8,7],[722,62,-10],m.metal);
  ring(carriage,3.9,7.5,14,[734,62,-10],m.metal,'z');
  for(const y of [20,100]) {
    ring(carriage,4.3,8,20,[P.railX,y,-10],m.metal,'z');
    box(carriage,[1,10,8],[715.5,y,-10],m.metal);
  }
  for(const x of [554,706]) for(const y of [-16,106])
    stage.bolt(carriage,[x,y,-2.5],2.1);

  const panCarrier=group(carriage,[P.axisX,P.axisY,0]);
  const slide=group(panCarrier);
  openPlate(slide,90,42,1.2,-2.3,14,m.metal,[0,0]);
  const carrierGlass=openPlate(slide,76,26,1.2,-1.05,6,glass,[0,0]);
  carrierGlass.name='micrometer-carrier-glass';
  for(const x of [-40,40]) {
    box(slide,[4,34,1.2],[x,0,-1.1],m.black);
    for(const y of [-11.5,11.5])box(slide,[7,5,.3],[Math.sign(x)*39.5,y,-.30],m.steel);
  }
  // A real small chip tilts inside the carrier aperture. The large glass
  // carrier remains seated: no tilted slide passes through its support.
  const tiltFrame=group(slide,[0,0,G.samplePivotLiftMM]);
  tiltFrame.name='micrometer-tilt-cradle';
  box(tiltFrame,[4,4,.2],[0,0,-.1-G.sampleFilmMM/2],glass).name='micrometer-chip';
  for(const x of [-2.15,2.15])box(tiltFrame,[.3,5,.35],[x,0,-.1],m.metal);
  for(const y of [-2.25,2.25])box(tiltFrame,[4,.3,.25],[0,y,-.125],m.metal);
  for(const sign of [-1,1]) {
    const pin=cylinder(tiltFrame,.35,1.3,[0,sign*2.8,0],m.steel,'y');
    pin.name=`chip-hinge-pin-${sign}`;
    const bearing=ring(slide,.38,.8,1.2,[0,sign*3.6,G.samplePivotLiftMM],m.metal,'z');
    bearing.rotation.x=Math.PI/2;
    bearing.name=`chip-hinge-bearing-${sign}`;
    for(const x of [-.8,.8])box(slide,[.4,4,.4],[x,sign*5,-.25],m.metal);
  }
  slide.name='micrometer-slide';carriage.name='focus-carriage';
  for(let i=G.sampleFirstId;i<=G.sampleLastId;i++) {
    const line=box(tiltFrame,[G.sampleLineWidthMM,
      i%5===0?G.sampleMajorLengthMM:G.sampleMinorLengthMM,G.sampleFilmMM],
      [i*G.samplePitchMM,0,0],m.ink);
    line.name=`micrometer-line-${i}`;
  }
  box(carriage,[98,14,.6],[628,-17,-2.7],pale);
  
  label(`${G.samplePitchMM.toFixed(3)} mm / DIV   ·   40 DIV`,
    [91,6],[628,-13.5,-2.35],'#283b40',carriage);
  cylinder(carriage,4,13,[553,-31,-10],m.metal,'y');
  const azimuth=controlKnob(carriage,'azimuth',[553,-42,-10],10);
  box(carriage,[30,22,.6],[560,-2,-2.4],pale);
  label('AZIMUTH',[30,6],[560,-7,-2.04],'#283b40',carriage);
  
  
  cylinder(carriage,5,12,[682,-31,-10],m.metal,'y');
  const pan=controlKnob(carriage,'pan',[682,-42,-10],12);
  cylinder(carriage,3.5,12,[712,-31,-10],m.metal,'y');
  const tilt=controlKnob(carriage,'tilt',[712,-42,-10],9);
  box(carriage,[30,22,.6],[698,-10,-2.4],pale);
  label('TILT',[28,6],[698,-16,-2.04],'#283b40',carriage);
  
  
  box(carriage,[91,1.2,23],[619,-26,-12],pale);
  label(`PAN X  ${G.panMin.toFixed(0)} ... +${G.panMax.toFixed(0)} mm`,
    [86,7],[619,-26.7,-7],'#25333a',carriage,'y');
  

  // Separate optical barrel. Objective's lowest surface is Z=230.
  ring(root,5.5,10.5,9,[630,45,234.5],m.black,'z');
  const objectiveFace=cylinder(root,5.3,.8,[630,45,P.objectiveZ],glass);
  objectiveFace.name='objective-front-lens';
  cylinder(root,14,18,[630,45,248],m.metal);
  ring(root,10,17,6,[630,45,260],brass,'z');
  ring(root,15,20,100,[630,45,313],enamel,'z');
  for(const z of [269,355])
    ring(root,19.8,22,6,[630,45,z],m.black,'z');
  label('160',[22,9],[630,24.8,320],'#edf1e8',root,'y');
  

  function ocular(x,y,z) {
    ring(root,10.5,13,20,[x,y,z],m.black,'z');
    cylinder(root,9.5,1,[x,y,P.objectiveZ+G.tubeLengthMM],glass);
    ring(root,9.8,16,8,[x,y,z+14],m.rubber,'z');
    cylinder(root,9.5,1,[x,y,z+17.4],darkGlass);
    ring(root,12.9,14.5,4,[x,y,z-7],m.metal,'z');
    for(let i=0;i<32;i++) {
      const a=i*TAU/32;
      cylinder(root,.65,6,[x+14*Math.cos(a),y+14*Math.sin(a),z-7],m.black);
    }
  }
  if(state.variant==='binocular') {
    box(root,[70,42,25],[630,45,375.5],enamel);
    cylinder(root,10,18,[630,45,381],m.metal,'x');
    ocular(612,45,400); ocular(648,45,400);
    
  } else {
    ring(root,10.5,17,25,[630,45,377.5],enamel,'z');
    ocular(630,45,400);
  }

  // Angular relay readout with a physically visible power pushbutton.
  for(const x of [838,1062])
    cylinder(root,11,8,[x,38,4],m.rubber);
  hw.housing(root,[265,130,18],[950,38,23],pale,14);
  box(root,[38,36,149],[950,38,106.5],enamel);
  box(root,[310,26,170],[950,-22,260],enamel);
  box(root,[290,1.8,122],[950,-36,270],m.black);
  label('OPTICAL COMPARATOR',[180,9],[950,-35.2,338],
    '#e6eeea',root,'y');
  label('ILLUMINATION',[102,8],[894,-35.2,193],
    '#e6eeea',root,'y');
  const power=cylinder(root,11,8,[1058,-40,194],m.black,'y');
  stage.register('power',power,['press']);
  cylinder(power,8.5,.8,[0,-4.5,0],m.metal,'y');
  label('⏻',[10,10],[0,-4.95,0],'#17252c',power,'y');
  cylinder(root,4,1,[1010,-35.8,194],m.black,'y');
  const indicator=cylinder(root,2.8,1,[1010,-36.8,194],green,'y');
  for(const x of [807,1093]) for(const z of [185,335])
    stage.bolt(root,[x,-35.7,z],2,'y');
  hw.cable(root,[[960,51,30],[1010,108,21],[863,188,15],
    [785,167,22],[756,118,40]],m.rubber,2.5);

  const comparator=makeComparator(stage,state,controlKnob);
  const screen=texture(1400,560,()=>{});
  panel(root,[282,112.8],[950,-37.02,270],screen,'y');
  let lastMarks=null,fieldRaster=null;
  function drawMeter() {
    if(lastMarks===state.marks)return;
    lastMarks=state.marks;
    fieldRaster=rasterizeField(state.marks,state.fiducial);
    if(!screen)return;
    const c=screen.canvas.getContext('2d');
    c.fillStyle='#0a151b';c.fillRect(0,0,1400,560);
    c.fillStyle='#cbdacb';c.font='23px sans-serif';c.textAlign='left';
    c.fillText('COMPARISON FIELD',70,37);
    const image=c.createImageData(FIELD.width,FIELD.height);
    image.data.set(fieldRaster.pixels);c.putImageData(image,FIELD.left,FIELD.top);
    c.strokeStyle='#657574';c.lineWidth=2;
    c.strokeRect(FIELD.left,FIELD.top,FIELD.width,FIELD.height);
    c.font='23px sans-serif';c.textAlign='center';
    c.fillStyle='#80d59b';c.fillText('A',375,464);
    c.fillStyle='#ec9475';c.fillText('B',1030,464);
    c.fillStyle='#bacdc5';c.font='20px sans-serif';
    
    c.fillText(`SLIDE ${G.samplePitchMM.toFixed(3)} mm / DIV`,700,541);
    screen.texture.needsUpdate=true;
  }

  function update() {
    const surface=P.objectiveZ-state.distanceMM-G.samplePivotLiftMM;
    carriage.position.z=surface;
    panCarrier.position.x=P.axisX+state.panMM;
    slide.rotation.z=state.azimuthDeg*Math.PI/180;
    tiltFrame.rotation.y=-state.tiltDeg*Math.PI/180;
    // Viewed from the exposed -Y face, positive Y rotation is clockwise.
    focus.rotation.y=TAU*state.winding.focus;
    spindle.rotation.z=focus.rotation.y;
    pan.rotation.y=TAU*state.winding.pan;
    azimuth.rotation.y=TAU*state.winding.azimuth;
    tilt.rotation.y=TAU*state.winding.tilt;
    comparator.update();
    lamp.emissive.set(state.power?'#aac793':'#000000');
    lamp.emissiveIntensity=state.power?.7:0;
    indicator.material=state.power?amber:green;
    drawMeter();

    // Swept-envelope clearances, including the two annular guide fits.
    const clearances=[
      state.distanceMM-.4-(2.3*Math.abs(Math.sin(state.tiltDeg*Math.PI/180))+
        .075*Math.abs(Math.cos(state.tiltDeg*Math.PI/180))), // cradle to objective
      surface-16-179.2,                  // carriage underside to condenser
      surface-20-100,                    // guide collar to lower stop
      246-surface,                       // guide collar to upper stop
      739-715,                           // carriage to fixed spine
      720-715,                           // carriage to guide rods
      3.9-(3.4+.25),                  // focus nut/thread clearance
      4.3-4,                             // annular collar bore to rail
      surface-16-P.baseTop,
      85-Math.abs(state.panMM)-Math.hypot(48,21),
      70-Math.hypot(48,21),
      6-Math.hypot(2.3+.275,3.45+.35), // tilted assembly inside carrier aperture
      .38-.35,                         // tilt trunnion to bearing bore
      comparator.clearance()
    ];
    maxPenetration=Math.max(maxPenetration,0,...clearances.map(v=>-v));
  }

  return {
    ...stage,
    render(view=FRONT) {
      update();
      stage.render(view);
    },
    // Reference-only pixel access: precisely the raster drawn on the relay.
    // No inferred readings are added to world state or the public response.
    readAngularProfile() {return visibleProfile(fieldRaster);},
    readImage() {
      if(!fieldRaster)throw Error('Observation relay has not been rendered');
      return {...fieldRaster,pixels:fieldRaster.pixels.slice()};
    },
    readEncoder() {return comparator.readEncoder();},
    audit() {
      update();
      return {
        max_recorded_penetration:maxPenetration,
        scope:'mm; moving carriage, slide and specimen versus objective, '+
          'condenser, base, spine, guide rods and travel stops; rotating-slide '+
          'envelope, tilted-chip aperture, comparator beam/play/datum and window included. Fixed '+
          'joints, roller/slot contact, bearings and optical interfaces are intentional.'
      };
    }
  };
}
