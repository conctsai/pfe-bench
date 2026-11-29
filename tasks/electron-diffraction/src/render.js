import {THREE, createStage, project} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G} from './geometry.js';
import {perpendicularRadiusMM} from './physics.js';

const P = {
  foilX: 600, z: 170,
  supply: [345, -115, 70],
  voltage: [291, -148, 126],
  focus: [356, -148, 126],
  power: [414, -148, 125],
};
const SX = P.foilX + G.screenDistance;
const R = G.screenRadius;
const TAU = 2 * Math.PI;
const HAIRLINE_X = SX + 2.75;

export function meterView(state) {
  return {horizontal:90+G.screenAngleDeg, vertical:0, zoom:4.35,
    target:[SX + 8, state.variant === 'cursor' ? -8 : 0, 151]};
}
export function tubeView() {
  return {horizontal:24, vertical:23, zoom:1.65, target:[558, 0, 126]};
}
export function supplyView() {
  return {horizontal:0, vertical:73, zoom:4.5, target:[345, -115, 113]};
}

export function makeRenderer(canvas, state, renderSize, readDisplay) {
  const s = createStage(canvas, {renderSize});
  const h = hardware(s);
  const {root, materials:m, box, cylinder, ring, mesh} = s;
  const teal = s.mat('#235e64', .55, .32);
  const cream = s.mat('#e7e4d6', .15, .56);
  const copper = s.mat('#a76736', .8, .31);
  const green = s.mat('#55866b', .15, .6);
  const red = s.mat('#a53a35', .2, .5);
  const glass = new THREE.MeshPhysicalMaterial({
    color:'#bfdde0', metalness:0, roughness:.09,
    transparent:true, opacity:.15, depthWrite:false,
    side:THREE.DoubleSide
  });

  function face(text, size, pos, color='#d8eee4') {
    return h.print(root, text, size, pos, color, 'x');
  }
  // stage.ring supports x/z only; rotate the geometry for a Y-axis sleeve.
  function sleeve(parent, inner, outer, length, pos, material) {
    const o = ring(parent, inner, outer, length, pos, material, 'z');
    o.geometry.rotateX(Math.PI / 2);
    return o;
  }
  function plateX(size, pos, material=m.black) {
    return box(root, [3, size[0], size[1]], pos, material);
  }

  // Bench, instrument feet and low-profile chassis.
  box(root, [930, 470, 28], [510, 0, 0], m.bench);
  box(root, [790, 185, 12], [565, 30, 26], teal);
  for (const x of [205, 925])
    for (const y of [-42, 102])
      cylinder(root, 10, 6, [x, y, 17], m.rubber);
  void 0;

  // Rounded HV supply with real top-facing controls.
  h.housing(root, [192, 150, 100], P.supply, teal, 9);
  box(root, [174, 129, 1], [345, -115, 120.6], cream);
  box(root, [145, 41, 2], [339, -83, 122], m.black);
  const supplyTex = s.texture(870, 246, () => {});
  s.panel(root, [141, 37], [339, -83, 123.1], supplyTex);
  void 0;
  h.print(root, 'kV', [21, 8], [291, -177, 121.2]);
  void 0;
  void 0;

  for (const p of [P.voltage, P.focus])
    cylinder(root, 19, 1.2, [p[0], p[1], 122], m.metal);
  const voltage = h.dialKnob(root, P.voltage, 15);
  const focus = h.dialKnob(root, P.focus, 15);
  cylinder(root, 11, 2, [414, -148, 122.5], m.metal);
  const power = cylinder(root, 8, 5, P.power, m.black);
  s.register('voltage', voltage, ['turn']);
  s.register('focus', focus, ['turn']);
  s.register('power', power, ['press']);
  void 0;

  // Index marks indicate rotation without pretending the dial measures voltage.
  for (const [cx, cy] of [[291, -148], [356, -148]]) {
    for (let i=0; i<24; i++) {
      const a=i*TAU/24, mark=box(root, [.65, 2, .15],
        [cx+21*Math.sin(a), cy+21*Math.cos(a), 121.3], m.ink);
      mark.rotation.z=-a;
    }
  }
  const supplyLamp = cylinder(root, 2.4, .7, [420, -80, 121.8], green);

  // Tube wall: closed annular lathe section, not a solid transparent cylinder.
  const outline = [[20,430],[21,443],[23,460],[39,520],[46,590],[46,700]];
  const section = outline.map(([r,x]) => new THREE.Vector2(r, x-580));
  section.push(...outline.slice().reverse().map(([r,x]) =>
    new THREE.Vector2(r-.9, x-580)));
  section.push(section[0].clone());
  const tubeGeo = new THREE.LatheGeometry(section, 112);
  tubeGeo.rotateZ(-Math.PI/2);
  const tube = mesh(root, tubeGeo, glass, [580, 0, P.z]);
  tube.castShadow=false;
  tube.renderOrder=2;

  // Closed glass adapter joins the cylindrical vacuum envelope to the oblique
  // screen seat. Outer/inner walls and both end annuli are explicit geometry.
  const capPositions=[],capIndex=[],capN=112,aCap=G.screenAngleDeg*Math.PI/180;
  for(const [front,radius] of [[false,46],[true,45.5],[false,45.1],[true,44.6]]){
    for(let i=0;i<capN;i++){
      const phi=i*TAU/capN,u=radius*Math.cos(phi),v=radius*Math.sin(phi);
      capPositions.push(front?SX-5*Math.cos(aCap)-u*Math.sin(aCap):700,front?-5*Math.sin(aCap)+u*Math.cos(aCap):u,P.z+v);
    }
  }
  for(const [ra,rb] of [[0,1],[3,2],[2,0],[1,3]])for(let i=0;i<capN;i++){
    const j=(i+1)%capN,x=ra*capN+i,y=ra*capN+j,z=rb*capN+i,w=rb*capN+j;
    capIndex.push(x,z,y,y,z,w);
  }
  const capGeo=new THREE.BufferGeometry();capGeo.setAttribute('position',new THREE.Float32BufferAttribute(capPositions,3));capGeo.setIndex(capIndex);capGeo.computeVertexNormals();
  const cap=mesh(root,capGeo,glass);cap.name='oblique-vacuum-glass-adapter';cap.castShadow=false;cap.renderOrder=2;

  // Rear feedthrough and electron optics. Electrode apertures remain open.
  cylinder(root, 20, 9, [425.5, 0, P.z], cream, 'x');
  ring(root, 20, 24, 5, [432.5, 0, P.z], m.metal, 'x');
  for (const x of [450, 471, 495])
    ring(root, x===450 ? 3 : 5, 11, 6, [x, 0, P.z], copper, 'x');
  const filamentMat = s.mat('#b38950', .45, .5);
  const filament = cylinder(root, .6, 7, [440, 0, P.z], filamentMat, 'y');
  for (const y of [-12,12]) {
    cylinder(root, 1.3, 85, [476, y, P.z], m.steel, 'x');
    cylinder(root, 3, 8, [438, y, P.z], cream, 'x');
  }
  ring(root, 6, 12, 3, [P.foilX, 0, P.z], copper, 'x');
  const foilMaterial = s.mat('#717a76', .65, .65);
  cylinder(root, 6, .08, [P.foilX, 0, P.z], foilMaterial, 'x');
  cylinder(root, 2, 32, [P.foilX, 0, 142], m.metal);

  // Independent cradles support the tube without crossing its glass wall.
  for (const [x,inner,outer] of [[460,25,30],[690,46.5,51]]) {
    ring(root, inner, outer, 8, [x, 0, P.z], m.black, 'x');
    const top=P.z-outer;
    box(root, [40, 62, 8], [x, 0, 36], m.black);
    box(root, [16, 22, top-40], [x, 0, (top+40)/2], m.metal);
    for (const y of [-23,23]) s.bolt(root, [x, y, 40.6], 3);
  }

  // The plane is oblique to the electron axis. Its centre is L beyond the foil.
  const screenChildrenStart = root.children.length;
  // All screen parts share one rigid support frame.
  ring(root, R+.25, R+6, 6, [SX-2, 0, P.z], teal, 'x');
  ring(root, R+.1, R+2, 1, [SX+1.5, 0, P.z], m.steel, 'x');
  cylinder(root, R, .6, [SX-.3, 0, P.z], m.ink, 'x');
  const opticalTex = s.texture(880, 880, () => {});
  const phosphor = s.panel(root, [2*R,2*R], [SX+.02,0,P.z], opticalTex, 'x');
  if (phosphor) {
    phosphor.material.transparent=true;
    phosphor.material.depthWrite=false;
    phosphor.castShadow=false;
    phosphor.renderOrder=1;
  }
  for (let i=0;i<8;i++) {
    const a=i*TAU/8;
    s.bolt(root, [SX+1.1,(R+4)*Math.sin(a),P.z+(R+4)*Math.cos(a)], 1.5,'x');
  }

  // Fixed local voltage repeater / cursor encoder, readable in the meter view.
  box(root, [8,112,27], [SX+3,0,91], teal);
  const readTex = s.texture(1008,216,()=>{});
  plateX([80,8],[SX+4,0,112],teal);
  face(`${G.screenDistance.toFixed(1)} mm   ${G.screenAngleDeg.toFixed(1)}°`,[76,6.5],[SX+5.6,0,112]);
  s.panel(root, [108,23], [SX+7.1,0,91], readTex,'x');
  box(root, [14,16,30], [SX-10,0,64], m.metal);
  box(root, [35,58,8], [SX-10,0,45], m.black);

  let carriage=null, cursorKnob=null;
  if (state.variant==='cursor') {
    // Two transverse rails; annular carriages have 0.2 mm radial clearance.
    for(const y of [-54,54]) box(root,[9,5,104],[SX+3,y,P.z],teal);
    box(root,[10,114,5],[SX+3,0,P.z-53.5],teal);
    for(const y of [-33,33]) box(root,[8,6,12],[SX+3,y,110],m.metal);
    carriage=new THREE.Group();
    root.add(carriage);
    for (const dz of [-51,51]) {
      cylinder(root,1.4,102,[SX+11,0,P.z+dz],m.steel,'y');
      sleeve(carriage,1.6,2.8,6,[SX+11,0,P.z+dz],m.black);
      const sign=Math.sign(dz);
      box(carriage,[SX+11-HAIRLINE_X,1,.75],[(HAIRLINE_X+SX+11)/2,0,P.z+sign*49],m.steel);
      cylinder(carriage,.45,1.5,[HAIRLINE_X,0,P.z+sign*48.6],m.steel);
      for (const y of [-54,54]) {
        box(root,[7,6,8],[SX+11,y,P.z+dz],teal);
        box(root,[10,6,5],[SX+4,y,P.z+dz],m.metal);
      }
    }
    cylinder(carriage,.15,96,[HAIRLINE_X,0,P.z],m.steel);
    plateX([31,31],[SX+4,-73,P.z+38],teal);
    box(root,[6,9,9],[SX+4,-57,P.z+38],teal);
    cursorKnob=s.knob(root,[SX+10,-73,P.z+38],10,'x');
    s.register('cursor',cursorKnob,['turn']);
    face('Y', [8,7],[SX+5.6,-73,P.z+17]);
  }

  const screenAssembly = new THREE.Group(); screenAssembly.position.set(SX,0,P.z);
  const screenParts = root.children.slice(screenChildrenStart); root.add(screenAssembly);
  for (const o of screenParts) screenAssembly.attach(o);
  screenAssembly.rotation.z = G.screenAngleDeg*Math.PI/180;
  screenAssembly.updateWorldMatrix(true,true);

  // HV cables are routed behind the controls and below the glass envelope.
  const hv=h.terminal(root,[409,-54,121.2],red);
  const ret=h.terminal(root,[384,-54,121.2],m.black);
  h.cable(root,[hv,[423,-36,132],[401,-16,128],[408,-12,170]],red,2.2);
  h.cable(root,[ret,[375,-27,120],[390,16,131],[408,12,170]],m.rubber,2.2);
  for (const y of [-12,12]) {
    cylinder(root,4,10,[414,y,P.z],cream,'x');
    cylinder(root,2,5,[406.5,y,P.z],m.metal,'x');
  }
  void 0;

  function display(tex, lines) {
    if (!tex) return;
    const c=tex.canvas.getContext('2d'), w=tex.canvas.width, ht=tex.canvas.height;
    c.fillStyle='#102824'; c.fillRect(0,0,w,ht);
    c.strokeStyle='#53786c'; c.lineWidth=3; c.strokeRect(5,5,w-10,ht-10);
    c.textAlign='center'; c.textBaseline='middle';
    c.fillStyle=state.power?'#bcebc5':'#738b7e';
    c.font=`${lines.length===1 ? ht*.61 : ht*.35}px monospace`;
    lines.forEach((line,i)=>c.fillText(line,w/2,ht*(i+.5)/lines.length,w-24));
    tex.texture.needsUpdate=true;
  }

  let oldProfile=null, oldPower=null;
  function paintField() {
    if (!opticalTex) return;
    const p=state.profile;
    if (oldPower===state.power && oldProfile?.length===p.length &&
        p.every((v,i)=>v===oldProfile[i])) return;
    oldPower=state.power; oldProfile=Array.from(p);
    const c=opticalTex.canvas.getContext('2d'), n=opticalTex.canvas.width;
    const image=c.createImageData(n,n), data=image.data;
    const scale=(n-1)/(2*R);
    for (let y=0;y<n;y++) for (let x=0;x<n;x++) {
      const u=(x-(n-1)/2)/scale, v=((n-1)/2-y)/scale;
      if(Math.hypot(u,v)>R)continue;
      const alpha=G.screenAngleDeg*Math.PI/180;
      // Intersection of the physical diffraction cone and tilted plane.
      const axial=G.screenDistance-u*Math.sin(alpha);
      const radius=perpendicularRadiusMM(u,v);
      if (radius>R) continue;
      const q=radius/R*(G.profileSamples-1);
      const j=Math.min(p.length-2,Math.floor(q)), f=q-j;
      const value=state.power?Math.max(0,p[j]*(1-f)+p[j+1]*f):0;
      // Photographic tone mapping only; all optical positions come from profile.
      const light=1-Math.exp(-3.2*Math.pow(value,.65)), k=4*(y*n+x);
      data[k]=7+light*148; data[k+1]=19+light*229;
      data[k+2]=15+light*167; data[k+3]=255;
    }
    c.putImageData(image,0,0);
    if (state.variant==='grid') {
      c.save();
      c.translate((n-1)/2,(n-1)/2);
      c.strokeStyle='rgba(200,234,217,.58)';
      c.fillStyle='rgba(220,244,228,.85)';
      c.lineWidth=.7; c.beginPath();
      c.moveTo(-R*scale,0); c.lineTo(R*scale,0);
      c.moveTo(0,-R*scale); c.lineTo(0,R*scale); c.stroke();
      c.font='25px sans-serif'; c.textAlign='center'; c.textBaseline='top';
      for (let mm=-43;mm<=43;mm++) {
        const a=mm*scale, tick=(mm%5===0?2.5:1.1)*scale;
        c.beginPath();
        c.moveTo(a,-tick/2); c.lineTo(a,tick/2);
        c.moveTo(-tick/2,a); c.lineTo(tick/2,a); c.stroke();
        if (mm && mm%10===0) {
          c.fillText(String(mm),a,2*scale);
          c.fillText(String(-mm),3.5*scale,a-12);
        }
      }
      c.fillText('mm',29*scale,7*scale);
      c.restore();
    }
    opticalTex.texture.needsUpdate=true;
  }

  let maximum=0;
  function recordClearance() {
    if (!carriage) return;
    const y=carriage.position.y;
    // Analytic swept-envelope checks, in mm; intentional mounted contacts excluded.
    const clearances=[
      (HAIRLINE_X-.15)-(SX+2), // hairline to front screen bezel
      1.6-1.4,             // sleeve bore to rail
      51-2.8-48,           // sleeve outer envelope to wire endpoint
      51-(Math.abs(y)+3),  // carriage axial travel within rails
      51-(R+6),           // fixed rails above/below screen frame
    ];
    maximum=Math.max(maximum,...clearances.map(c=>Math.max(0,-c)));
  }

  let lastDisplay='';
  function sync() {
    h.spin(voltage,-TAU*state.winding.voltage);
    h.spin(focus,-TAU*state.winding.focus);
    if (cursorKnob) h.spin(cursorKnob,-TAU*state.winding.cursor);
    if (carriage) carriage.position.y=state.cursorY;
    supplyLamp.material=state.power?green:m.black;
    filament.material.emissive.set(state.power?'#71320a':'#000000');
    filament.material.emissiveIntensity=state.power?.7:0;
    const kv=`${readDisplay().kV.toFixed(2)} kV`;
    const y=`Y ${state.cursorY>=0?'+':''}${state.cursorY.toFixed(1)} mm`;
    const signature=kv+'|'+y;
    if (signature!==lastDisplay) {
      display(supplyTex,[kv]);
      display(readTex,state.variant==='cursor'?[kv,y]:[kv]);
      lastDisplay=signature;
    }
    paintField();
    recordClearance();
  }
  const stageRender=s.render;
  sync();
  return {
    ...s,
    render(view) { sync(); stageRender(view); },
    // Maintainer reference metrology only. Read the rendered WebGL framebuffer;
    // never inspect the analytic intensity profile or hidden lattice spacing.
    rasterRingObservations(view) {
      if(!canvas)throw Error('Reference requires an actual rendered framebuffer');
      const gl=canvas.getContext('webgl2')||canvas.getContext('webgl');
      const w=canvas.width, ht=canvas.height, pixels=new Uint8Array(w*ht*4);
      gl.readPixels(0,0,w,ht,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      const alpha=G.screenAngleDeg*Math.PI/180;
      const sample=(u,v)=>{
        const pt=project(view,[SX+.02*Math.cos(alpha)-u*Math.sin(alpha),.02*Math.sin(alpha)+u*Math.cos(alpha),P.z+v]);
        const x=Math.round(pt.x*w), y=ht-1-Math.round(pt.y*ht);
        if(x<0||x>=w||y<0||y>=ht)throw Error('Measurement point outside rendered image');
        const k=4*(y*w+x);return 2*pixels[k+1]-pixels[k]-pixels[k+2];
      };
      const readings=[];
      for(const u of [-6.5,6.5])for(const sign of [-1,1]){
        const series=[];
        for(let v=3.5;v<40;v+=.05){
          const score=[-.12,0,.12].reduce((a,du)=>a+sample(u+du,sign*v),0)/3;
          series.push({v,score});
        }
        const smooth=series.map((x,i)=>({...x,score:series.slice(Math.max(0,i-2),i+3).reduce((a,b)=>a+b.score,0)/series.slice(Math.max(0,i-2),i+3).length}));
        const candidates=[];
        for(let i=3;i<smooth.length-3;i++){
          const x=smooth[i];
          if(x.score>38&&x.score>=smooth[i-1].score&&x.score>smooth[i+1].score)candidates.push(x);
        }
        const groups=[];
        for(const c of candidates){const last=groups.at(-1);if(last&&c.v-last.at(-1).v<1)last.push(c);else groups.push([c]);}
        const peaks=groups.map(a=>a.reduce((b,c)=>c.score>b.score?c:b)).sort((a,b)=>b.score-a.score).slice(0,2).sort((a,b)=>a.v-b.v);
        if(peaks.length!==2)throw Error('Rendered ring peaks unresolved: '+JSON.stringify({u,sign,peaks}));
        for(let ring=0;ring<2;ring++)readings.push({ring,uMm:u,vMm:sign*peaks[ring].v,greenContrast:peaks[ring].score});
      }
      return readings;
    },
    audit() {
      recordClearance();
      const screenRearGap=(SX-(R+6)*Math.sin(G.screenAngleDeg*Math.PI/180)-3)-700;
      maximum=Math.max(maximum,Math.max(0,-screenRearGap));
      return {
        max_recorded_penetration:maximum,
        scope:'mm; tilted screen rear envelope/glass rim plus analytic cursor hairline/phosphor, sleeve/rail bore, carriage travel and screen-frame clearances. Fixed assemblies and intentional mounting contacts excluded.'
      };
    }
  };
}
