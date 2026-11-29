import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {C,DRIVES,bOrigin,conjugateGaps} from './conjugate-geometry.js';
import {drawConjugateCamera,drawConjugateGlass} from './conjugate-image.js';

export const conjugateMeterView=()=>({horizontal:0,vertical:0,zoom:3.0,target:[...C.monitor]});
export const conjugateLayoutView=()=>({horizontal:0,vertical:65,zoom:1.12,target:[598,0,60]});
export const conjugateARailView=s=>({horizontal:0,vertical:65,zoom:5.8,target:[s.aScreenMM,-197,40]});
export const conjugateBRailView=s=>({horizontal:0,vertical:82,zoom:3.6,target:[bOrigin(s)+160,189,52]});
export const conjugateScreenView=s=>({horizontal:-58,vertical:9,zoom:8,
  target:s.channel==='B'?[bOrigin(s)+s.bScreenMM-.3,145,150]:[s.aScreenMM-.3,-145,150]});
export const conjugateAssemblyView=()=>({horizontal:15,vertical:38,zoom:2.4,target:[588,0,132]});

export function makeConjugateRenderer(canvas,state,renderSize=[2560,1440]) {
  const s=createStage(canvas,{renderSize}),h=hardware(s),m=s.materials,root=s.root;
  const teal=s.mat('#286b72',.5,.34),brass=s.mat('#bd9a59',.6,.32);
  const cream=s.mat('#e5dfc9',0,.7),glass=s.mat('#9bcada',.05,.16);
  glass.transparent=true;glass.opacity=.35;glass.depthWrite=false;
  const emitters={};
  const group=(pos=[0,0,0],parent=root)=>{const g=new THREE.Group();g.position.set(...pos);parent.add(g);return g;};
  const print=(parent,text,size,pos,axis='z',color='#e4e9dd')=>h.print(parent,text,size,pos,color,axis);
  const ring=(parent,ri,ro,len,pos,mat=m.black)=>s.ring(parent,ri,ro,len,pos,mat,'x');
  function frontPanel(parent,size,pos,tex) {
    const p=s.panel(parent,size,pos,tex,'x');if(p)p.rotation.set(Math.PI/2,-Math.PI/2,0);return p;
  }
  function scaleTexture(lo,hi) {
    const W=Math.min(4096,Math.ceil((hi-lo)*8)),px=W/(hi-lo),H=Math.ceil(22*px);
    return s.texture(W,H,c=>{
      c.fillStyle='#e8e2ca';c.fillRect(0,0,W,H);
      c.fillStyle='#223c46';c.strokeStyle='#223c46';c.textAlign='center';c.font=`${4*px}px sans-serif`;
      for(let n=lo;n<=hi;n++) {
        const x=(n-lo)*px,major=n%10===0;
        c.lineWidth=(major?.22:.13)*px;c.beginPath();c.moveTo(x,.7*px);
        c.lineTo(x,(major?9:n%5===0?6:3.5)*px);c.stroke();
        if(major)c.fillText(String(n),x,18*px);
      }
    });
  }
  function rail(parent,lo,hi,y,z,width=58,scaleSide=-1,engraved=true) {
    s.box(parent,[hi-lo+18,width+18,12],[(hi+lo)/2,y,z-14],teal);
    for(const offset of [-21,21]) {
      s.cylinder(parent,4,hi-lo,[(hi+lo)/2,y+offset,z],m.steel,'x');
      for(const x of [lo,hi])s.box(parent,[8,14,16],[x,y+offset,z],m.black);
    }
    if(engraved) {
      const sy=y+scaleSide*52;
      s.box(parent,[hi-lo,22,1],[(hi+lo)/2,sy,z-7],cream);
      s.panel(parent,[hi-lo,22],[(hi+lo)/2,sy,z-6.45],scaleTexture(lo,hi));
    }
  }
  function carriage(parent,x,y,z,width=32,scaleSide=-1) {
    const g=group([x,y,0],parent);
    for(const dy of [-21,21])ring(g,4.4,7.5,width,[0,dy,z]);
    s.box(g,[width,70,6],[0,0,z+11],teal);
    ring(g,3.4,6.5,width,[0,0,z],brass);
    s.box(g,[8,10,4],[0,0,z+8.4],m.metal);
    // Fine index lies directly above the ruler in the carrier's plane.
    if(scaleSide) {
      s.box(g,[.6,23,.8],[0,scaleSide*51,z-5.5],m.ink);
      s.box(g,[3,8,16],[0,scaleSide*37,z+2],m.metal);
    }
    return g;
  }
  function motorScrew(parent,lo,hi,y,z,pitch) {
    const g=group([(lo+hi)/2,y,z],parent);
    s.cylinder(g,2.6,hi-lo,[0,0,0],m.steel,'x');
    const points=[],n=Math.ceil((hi-lo)/pitch*24);
    for(let i=0;i<=n;i++) {
      const x=(hi-lo)*(i/n-.5),a=2*Math.PI*x/pitch;
      points.push(new THREE.Vector3(x,2.75*Math.cos(a),2.75*Math.sin(a)));
    }
    s.mesh(g,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),n,.25,5,false),brass);
    for(const x of [lo,hi])ring(parent,3.4,6,5,[x,y,z]);
    s.box(parent,[25,18,18],[hi+16,y,z],m.black);
    return g;
  }
  function slitObject(parent,id,x,y,z,scaleSide) {
    const g=carriage(parent,x,y,z,id==='A'?32:24,scaleSide);
    s.box(g,[16,18,47],[0,0,z+37.5],m.black);
    s.box(g,[24,44,134],[-12,0,C.axisZ],teal);
    s.box(g,[.5,39,126],[.1,0,C.axisZ],m.ink);
    const lamp=s.mat('#dce7b0',0,.65);emitters[id]=lamp;
    s.box(g,[.15,C.slitWidth,C.slitHeight],[.43,0,C.axisZ],lamp);
    print(g,'OBJECT '+id,[40,10],[-12,-22.1,103],'y');
    return g;
  }
  function groundGlass(parent,id,x,y,z,scaleSide) {
    const g=carriage(parent,x,y,z,id==='A'?32:24,scaleSide);
    s.box(g,[14,18,C.axisZ-23-(z+14)],[0,0,(C.axisZ-23+z+14)/2],m.black);
    for(const dy of [-19,19])s.box(g,[4,4,30],[0,dy,C.axisZ],brass);
    for(const dz of [-17,17])s.box(g,[4,42,4],[0,0,C.axisZ+dz],brass);
    s.box(g,[.6,34,28],[.6,0,C.axisZ],m.ink);
    const tex=s.texture(1024,512,c=>{c.fillStyle='#192d32';c.fillRect(0,0,1024,512);});
    frontPanel(g,[16,8],[-.03,0,C.axisZ],tex);
    // Screen plane x=0 is the encoded coordinate; camera lens is behind it.
    ring(g,18,21,34,[21,0,C.axisZ]);s.cylinder(g,21,3,[39.5,0,C.axisZ],teal,'x');
    print(g,'SCREEN '+id,[45,9],[18,-21.1,135],'y');
    return {group:g,tex};
  }
  function sample(parent,id,x,y) {
    const g=group([x,y,0],parent);
    for(const dx of [-15,15])s.ring(g,3.4,6,24,[dx,0,60],m.black,'z').rotation.x=Math.PI/2;
    s.ring(g,3.4,6.5,20,[0,0,60],brass,'z').rotation.x=Math.PI/2;
    s.box(g,[8,10,2],[0,0,66.5],m.metal);
    s.box(g,[36,32,6],[0,0,70],teal);
    s.box(g,[16,16,64],[0,0,105],m.black);
    ring(g,C.apertureRadius,15,6,[0,0,C.axisZ],id==='A'?teal:brass);
    // A positive biconvex element, identified only by specimen letter.
    const profile=[];
    for(let i=0;i<=24;i++){const r=C.lensRadius*i/24;profile.push(new THREE.Vector2(r,-.65-1.3*(1-(r/C.lensRadius)**2)));}
    for(let i=24;i>=0;i--){const r=C.lensRadius*i/24;profile.push(new THREE.Vector2(r,.65+1.3*(1-(r/C.lensRadius)**2)));}
    const geo=new THREE.LatheGeometry(profile,64);geo.rotateZ(-Math.PI/2);
    const lens=s.mesh(g,geo,glass,[0,0,C.axisZ]);lens.castShadow=false;
    print(g,id==='A'?'A  OBJECTIVE':'B  OCULAR',[70,13],[0,-16.5,181],'y','#203b43');
    s.box(g,[72,1.5,16],[0,-15.7,181],cream);
    s.box(g,[3,3,10],[0,0,169],brass);
    s.box(g,[3,16,3],[0,-7.5,174],brass);
    for(const dx of [-15,15])s.box(g,[6,18,2],[dx,0,66.5],m.metal);
    return g;
  }

  s.box(root,[1240,700,24],[615,22,-12],m.bench);
  // Complete conjugate rail A: real object, sample and independently driven screen.
  rail(root,40,1030,C.laneA,30,64,-1);
  print(root,'A  /  CONJUGATE RAIL',[205,13],[270,-238,11],'z','#263e45');
  const objectA=slitObject(root,'A',state.aObjectMM,C.laneA,30,-1);
  const screenA=groundGlass(root,'A',state.aScreenMM,C.laneA,30,-1);
  const aObjectScrew=motorScrew(root,34,142,-145,30,C.aObjectPitch);
  const aScreenScrew=motorScrew(root,650,1020,-145,30,C.aScreenPitch);
  for(const [x,sy] of [[C.lensAX,-197]]) {
    s.box(root,[.6,23,.8],[x,sy,24.5],m.ink);
    print(root,'LENS A',[52,9],[x,sy-20,21],'z','#263e45');
  }
  // Central ocular carriage carries the entire B metrology rail and cross slide.
  rail(root,600,745,0,30,58,-1,false);
  s.box(root,[160,22,1],[660,-78,22],cream);
  s.panel(root,[160,22],[660,-78,22.55],scaleTexture(120,280));
  print(root,'SEPARATION  /  mm',[132,9],[660,-101,21],'z','#263e45');
  const tubeScrew=motorScrew(root,600,741,0,30,C.lengthPitch);
  const bStage=carriage(root,C.lensAX+state.lengthMM,0,30,36,0);
  s.box(bStage,[36,160,10],[0,75,47],teal);
  s.box(bStage,[.6,18,.8],[0,-78,24],m.ink);
  const bRail=group([-C.lensBLocal,0,0],bStage);
  rail(bRail,-8,324,C.laneB,50,60,1);
  print(bRail,'B  /  LOCAL DATUM  •  mm',[185,11],[135,222,36],'z','#263e45');
  const objectB=slitObject(bRail,'B',state.bObjectMM,C.laneB,50,1);
  const screenB=groundGlass(bRail,'B',state.bScreenMM,C.laneB,50,1);
  const bObjectScrew=motorScrew(bRail,5,75,145,50,C.bObjectPitch);
  const bScreenScrew=motorScrew(bRail,160,316,145,50,C.bScreenPitch);
  s.box(bRail,[.6,23,.8],[C.lensBLocal,197,44.5],m.ink);
  print(bRail,'LENS B',[52,9],[C.lensBLocal,213,45],'z','#263e45');
  // Cross guides physically retain each specimen throughout transfer.
  for(const dx of [-15,15]) {
    s.cylinder(root,3,205,[C.lensAX+dx,-72.5,60],m.steel,'y');
    for(const y of [-180,35])s.box(root,[12,12,42],[C.lensAX+dx,y,39],m.black);
    s.cylinder(bStage,3,205,[dx,72.5,60],m.steel,'y');
    for(const y of [-35,180])s.box(bStage,[12,12,16],[dx,y,57],m.black);
  }
  const aCrossBase=group([C.lensAX,-72.5,0]);aCrossBase.rotation.z=Math.PI/2;
  const bCrossBase=group([0,72.5,0],bStage);bCrossBase.rotation.z=Math.PI/2;
  const aCrossScrew=motorScrew(aCrossBase,-102.5,102.5,0,60,8);
  const bCrossScrew=motorScrew(bCrossBase,-102.5,102.5,0,60,8);
  const sampleA=sample(root,'A',C.lensAX,state.aSlideMM);
  const sampleB=sample(bStage,'B',0,state.bSlideMM);

  // The central source has only one point, and no angle or size calibration.
  h.housing(root,[86,77,14],[177,0,16],m.black);
  s.box(root,[63,58,122],[177,0,88],teal);
  ring(root,18,22,18,[216,0,C.axisZ]);
  emitters.INF=s.mat('#dce7b0',0,.55);
  s.cylinder(root,17.8,.5,[225.3,0,C.axisZ],emitters.INF,'x');
  print(root,'POINT',[48,11],[177,-29.1,122],'y');
  print(root,'COLLIMATOR',[78,10],[177,-50,23],'z','#263e45');
  s.box(root,[45,48,14],[883,0,19],teal);
  s.box(root,[18,18,96],[883,0,74],m.black);
  ring(root,26,30,61,[882.5,0,C.axisZ]);
  s.cylinder(root,25.8,.6,[852.5,0,C.axisZ],glass,'x');
  s.cylinder(root,30,3,[914.5,0,C.axisZ],teal,'x');
  print(root,'INF CAMERA',[77,12],[882,-30.1,150],'y');

  // Remote encoder handwheels, not auto-focus buttons. Every motion requires
  // physical time through wait; the monitor shows actual encoder positions.
  h.housing(root,[866,99,16],[555,-274,22],m.black);
  const knobs={};
  const controls=[
    ['power',170,'LIGHT','ON / OFF'],['channel',250,'VIEW / LIGHT','A / B / INF'],
    ['object-a',350,'A OBJECT','10 mm/rev'],['screen-a',435,'A SCREEN','20 mm/rev'],
    ['dock-a',510,'A TRANSFER','RAIL / AXIS'],
    ['object-b',610,'B OBJECT','5 mm/rev'],['screen-b',695,'B SCREEN','5 mm/rev'],
    ['dock-b',770,'B TRANSFER','RAIL / AXIS'],['tube',875,'SEPARATION','12 mm/rev'],
  ];
  for(const [id,x,label,units] of controls) {
    const turning=Boolean(DRIVES[id]);
    const control=turning?h.dialKnob(root,[x,-255,39],14):s.cylinder(root,11,7,[x,-255,36],m.rubber);
    knobs[id]=control;s.register(id,control,[turning?'turn':'press']);
    print(root,label,[id==='channel'?76:78,9],[x,-287,30.2]);
    print(root,units,[73,8],[x,-305,30.2],'z','#afc7c5');
  }
  print(root,'MOTOR-DRIVEN RAILS',[284,10],[551,-226,14],'z','#263e45');
  h.cable(root,[[949,-248,24],[1048,-232,11],[1090,140,10],[982,286,45]],m.rubber,2);
  h.cable(root,[[130,-249,24],[63,-234,10],[58,-100,10],[172,-40,15]],m.rubber,2);

  s.box(root,[358,15,268],[978,276,291],m.black);
  s.box(root,[339,1.5,247],[978,267.5,291],m.metal);
  s.box(root,[26,22,143],[978,285,89.5],m.black);
  h.housing(root,[151,82,14],[978,282,14],teal);
  print(root,'OPTICAL RAIL CAMERAS',[264,11],[978,267.3,421],'y');
  const cameraTex=s.texture(1680,1220,c=>drawConjugateCamera(c,state));
  const panel=s.panel(root,C.monitorSize,C.monitor,cameraTex,'y');if(panel)panel.castShadow=false;

  let previous=null,recorded=0;
  const screws={'object-a':aObjectScrew,'screen-a':aScreenScrew,
    'object-b':bObjectScrew,'screen-b':bScreenScrew,tube:tubeScrew};
  function update() {
    objectA.position.x=state.aObjectMM;screenA.group.position.x=state.aScreenMM;
    objectB.position.x=state.bObjectMM;screenB.group.position.x=state.bScreenMM;
    bStage.position.x=C.lensAX+state.lengthMM;
    sampleA.position.y=state.aSlideMM;sampleB.position.y=state.bSlideMM;
    aCrossScrew.rotation.x=-2*Math.PI*(state.aSlideMM-C.laneA)/8;
    bCrossScrew.rotation.x=-2*Math.PI*state.bSlideMM/8;
    for(const [id,d] of Object.entries(DRIVES)) {
      screws[id].rotation.x=-2*Math.PI*state.winding[id];
      h.spin(knobs[id],-2*Math.PI*(state.command[id]-d.lo)/d.pitch);
    }
    for(const [id,lamp] of Object.entries(emitters)) {
      const on=state.lit&&state.channel===id;
      lamp.emissive.set(on?'#b5d780':'#000000');lamp.emissiveIntensity=on?1.2:0;
      lamp.color.set(on?'#edf9c3':'#29373a');
    }
    if(previous!==state.image) {
      if(cameraTex) {drawConjugateCamera(cameraTex.canvas.getContext('2d'),state);cameraTex.texture.needsUpdate=true;}
      for(const [id,screen] of [['A',screenA],['B',screenB]])if(screen.tex) {
        const c=screen.tex.canvas.getContext('2d');
        if(state.channel===id)drawConjugateGlass(c,state.image);
        else {c.fillStyle='#192d32';c.fillRect(0,0,c.canvas.width,c.canvas.height);}
        screen.tex.texture.needsUpdate=true;
      }
      previous=state.image;
    }
    recorded=Math.max(recorded,...Object.values(conjugateGaps(state)).map(g=>Math.max(0,-g)));
  }
  update();
  return {...s,render(view){update();s.render(view);},audit(){return {
    max_recorded_penetration:recorded,
    scope:'Actual conjugate-rail carriers, object/lens/screen ordering, guide-end stops, A/B sample cross-slide sweeps, ocular-stage travel, telescope lens/camera gaps, shaft/bush and screw/nut radial clearance. Fixed mounting contacts, flexible cables and optical images excluded.'
  };}};
}
