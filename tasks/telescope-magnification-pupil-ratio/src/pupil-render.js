import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {P,movingGaps} from './pupil-geometry.js';
import {drawCamera,drawGroundGlass} from './pupil-image.js';

export const pupilMeterView=()=>({horizontal:0,vertical:0,zoom:2.8,target:[...P.monitor]});
export const entranceView=()=>({horizontal:-55,vertical:0,zoom:9.5,target:[395.48,-25,125]});
export const pupilPlaneView=s=>({horizontal:-48,vertical:18,zoom:7,
  target:[P.objectiveX+s.lengthMM+s.viewerMM,-25,140]});
export const pupilRailView=s=>({horizontal:0,vertical:62,zoom:5.8,
  target:[P.objectiveX+s.lengthMM+80,-96,58]});

export function makePupilRenderer(canvas,state,renderSize) {
  const s=createStage(canvas,{renderSize}),h=hardware(s),m=s.materials,root=s.root;
  const teal=s.mat('#296d72',.55,.35),brass=s.mat('#b89959',.65,.32);
  const cream=s.mat('#dddacb',.05,.7),irisMat=s.mat('#939d9f',.58,.42);
  const glass=s.mat('#94c5d8',.04,.2);
  glass.transparent=true;glass.opacity=.28;glass.depthWrite=false;
  const lamp=s.mat('#d0e3b7',.02,.55);
  const group=(pos=[0,0,0],parent=root)=>{const g=new THREE.Group();g.position.set(...pos);parent.add(g);return g;};
  const label=(text,size,pos,axis='z',parent=root,color='#e3e8dc')=>h.print(parent,text,size,pos,color,axis);
  const ring=(parent,ri,ro,len,pos,mat=m.black)=>s.ring(parent,ri,ro,len,pos,mat,'x');
  function frontPanel(parent,size,pos,tex) {
    const panel=s.panel(parent,size,pos,tex,'x');
    if(panel)panel.rotation.set(Math.PI/2,-Math.PI/2,0);
    return panel;
  }
  function lens(parent,x,r) {
    const p=[];
    for(let j=0;j<=24;j++) {const t=j/24;p.push(new THREE.Vector2(r*t,-1-1.5*(1-t*t)));}
    for(let j=24;j>=0;j--) {const t=j/24;p.push(new THREE.Vector2(r*t,1+1.5*(1-t*t)));}
    const g=new THREE.LatheGeometry(p,64);g.rotateZ(-Math.PI/2);
    const o=s.mesh(parent,g,glass,[x,-25,140]);o.castShadow=false;
  }
  function screw(parent,pos,length,radius,pitch) {
    const g=group(pos,parent);s.cylinder(g,radius-.4,length,[0,0,0],m.steel,'x');
    const pts=[],n=Math.ceil(length/pitch*36);
    for(let i=0;i<=n;i++){const x=length*(i/n-.5),a=x/pitch*2*Math.PI;
      pts.push(new THREE.Vector3(x,(radius-.25)*Math.cos(a),(radius-.25)*Math.sin(a)));}
    s.mesh(g,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),n,.25,5,false),brass);
    return g;
  }
  function railTexture(lo,hi,title) {
    return s.texture(1600,280,c=>{
      c.fillStyle='#e5e1cc';c.fillRect(0,0,1600,280);
      c.strokeStyle='#253b42';c.fillStyle='#253b42';c.font='40px sans-serif';c.textAlign='center';
      for(let d=lo;d<=hi;d++) {
        const x=(d-lo)/(hi-lo)*1600,major=d%10===0;
        c.lineWidth=major?3:1.5;c.beginPath();c.moveTo(x,4);
        c.lineTo(x,major?78:d%5===0?55:30);c.stroke();
        if(major)c.fillText(String(d),x,140);
      }
      c.font='35px sans-serif';c.fillText(title,800,232);
    });
  }

  s.box(root,[940,440,24],[610,0,-12],m.bench);
  h.housing(root,[365,158,16],[534,-50,18],m.blue);
  for(const y of [-51,1]) {
    s.cylinder(root,4,310,[525,y,34],m.steel,'x');
    for(const x of [370,680]) {s.box(root,[10,16,16],[x,y,34],m.black);s.bolt(root,[x,y,42.7],2);}
  }
  const mainScrew=screw(root,[527,-107,42],310,3.1,P.lengthPitch);
  for(const x of [370,684])ring(root,3.5,8,7,[x,-107,42]);
  s.cylinder(root,2.7,9,[691,-107,42],m.steel,'x');
  const tube=s.knob(root,[700,-107,42],14,'x');s.register('tube',tube,['turn']);
  s.box(root,[135,27,4],[607.5,-126,28],cream);
  s.panel(root,[135,26],[607.5,-126,30.05],railTexture(140,275,'SEPARATION / mm'));

  // Objective support, hollow nested barrels and the front aperture stop.
  s.box(root,[28,76,6],[414,-25,46],teal);
  s.box(root,[24,24,66],[414,-25,82],m.black);
  ring(root,22,26,7,[400,-25,140],teal);
  ring(root,22,24,56,[436,-25,140],teal);
  ring(root,18.3,22,1,[403.5,-25,140],brass);
  lens(root,400,18);
  const sliding=ring(root,19,21.5,1,[0,-25,140],m.black);
  const segments=96,vertices=[],indices=[],row=(segments+1)*2;
  for(let side=0;side<2;side++)for(let j=0;j<=segments;j++) {
    const a=2*Math.PI*j/segments;
    for(const r of [state.apertureMM/2,22])vertices.push(side?.35:-.35,r*Math.cos(a),r*Math.sin(a));
  }
  const quad=(a,b,c,d)=>indices.push(a,b,c,a,c,d);
  for(let j=0;j<segments;j++) {
    const a=2*j,b=a+row;
    quad(a,a+2,a+3,a+1);quad(b,b+1,b+3,b+2);quad(a,b,b+2,a+2);quad(a+1,a+3,b+3,b+1);
  }
  const irisGeo=new THREE.BufferGeometry();
  irisGeo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  irisGeo.setIndex(indices);irisGeo.computeVertexNormals();
  irisMat.side=THREE.DoubleSide;s.mesh(root,irisGeo,irisMat,[396,-25,140]);
  const iris=s.knob(root,[396,-65,140],9,'y');s.register('iris',iris,['turn']);
  s.cylinder(root,2.4,15,[396,-54,140],m.steel,'y');
  // The entrance ruler is coplanar with the diaphragm, OUTSIDE its clear
  // aperture. It neither obstructs nor substitutes for the actual stop.
  s.box(root,[1,46,12],[396,-25,119.5],cream);
  const entranceTex=s.texture(1408,384,c=>{
    c.fillStyle='#e9e3ce';c.fillRect(0,0,1408,384);
    c.fillStyle='#20333c';c.strokeStyle='#20333c';c.textAlign='center';c.font='48px sans-serif';
    const at=v=>(v+22)/44*1408;
    for(let i=-40;i<=40;i++) {
      const x=at(i/2),major=i%10===0;
      c.lineWidth=major?3:1.8;c.beginPath();c.moveTo(x,8);
      c.lineTo(x,major?89:i%2===0?65:40);c.stroke();
      if(major)c.fillText(String(i/2),x,164);
    }
    c.font='48px sans-serif';c.fillText('mm',704,305);
  });
  frontPanel(root,[44,12],[395.48,-25,119.5],entranceTex);

  const eye=group([400+state.lengthMM,0,0]);
  for(const y of [-51,1])ring(eye,4.4,8,28,[0,y,34]);
  s.box(eye,[28,124,6],[0,-53,46],teal);
  s.box(eye,[22,24,66],[0,-25,82],m.black);
  ring(eye,3.5,7.5,24,[0,-107,42],brass);
  s.box(eye,[.8,25,1],[0,-122,32],m.ink);
  s.box(eye,[3,8,16],[0,-107,39],m.metal);
  ring(eye,18.5,25,22,[-1,-25,140],teal);
  ring(eye,18.3,25,2,[11,-25,140],brass);lens(eye,0,18);

  // Detector rail moves WITH the eyepiece; z is measured from its principal
  // plane. Only the lead screw translates the detector, with physical stops.
  s.box(eye,[150,112,6],[75,-34,46],teal);
  for(const y of [-67,17]) {
    s.cylinder(eye,3,118,[81,y,59],m.steel,'x');
    for(const x of [22,140])s.box(eye,[6,12,14],[x,y,56],m.black);
  }
  const pupilScrew=screw(eye,[84,-89,60],122,2.5,P.viewerPitch);
  for(const x of [23,145])ring(eye,2.9,6,5,[x,-89,60]);
  s.cylinder(eye,2.1,8,[150,-89,60],m.steel,'x');
  const pupil=s.knob(eye,[158,-89,60],12,'x');s.register('pupil',pupil,['turn']);
  s.box(eye,[100,23,1],[80,-107,49.5],cream);
  s.panel(eye,[100,23],[80,-107,50.05],railTexture(10,110,'z / mm'));
  const viewer=group([state.viewerMM+20,0,0],eye);
  for(const y of [-67,17])ring(viewer,3.4,6,18,[0,y,59]);
  ring(viewer,2.9,5.5,16,[0,-89,60],brass);
  s.box(viewer,[18,106,6],[0,-36,67],teal);
  s.box(viewer,[.8,25,1],[0,-107,51.2],m.ink);
  s.box(viewer,[2.5,9,15],[0,-92,59],m.metal);
  s.box(viewer,[20,18,35],[18,-25,87.5],m.black);
  ring(viewer,32,35,41,[21.5,-25,140],m.black);
  ring(viewer,31.8,35,3,[-.5,-25,140],brass);
  s.cylinder(viewer,31.5,.5,[-2.3,-25,140],glass,'x');
  s.cylinder(viewer,35,4,[44,-25,140],teal,'x');
  // A real retractable ground glass in front of the camera. Its insertion
  // selector also changes the camera from infinity focus to screen focus.
  const screenSlide=group([-20,state.screenMode==='screen'?0:46,0],viewer);
  for(const y of [-40.5,-9.5])s.box(screenSlide,[3,3,34],[0,y,140],brass);
  for(const z of [124.5,155.5])s.box(screenSlide,[3,28,3],[0,-25,z],brass);
  const screenTex=s.texture(512,512,c=>drawGroundGlass(c,state));
  frontPanel(screenSlide,[26,26],[-.16,-25,140],screenTex);
  s.panel(screenSlide,[26,26],[.16,-25,140],screenTex,'x');
  // The slide rail and its cantilever are above the entire ray bundle.
  s.cylinder(viewer,2.2,86,[-20,2,176],m.steel,'y');
  const screenBush=s.ring(screenSlide,2.6,4,9,[0,-25,176],m.black,'z');
  screenBush.rotation.x=Math.PI/2;
  s.box(screenSlide,[3,7,17],[0,-25,165.5],brass);
  s.box(viewer,[6,6,5],[20,-25,177.5],m.metal);
  s.box(viewer,[5,70,5],[20,10,180],m.metal);
  s.box(viewer,[40,5,5],[0,45,180],m.metal);
  s.box(viewer,[5,5,5],[-20,45,177.5],m.metal);
  const viewButton=s.cylinder(viewer,8,5,[8,-59,73],m.rubber);s.register('view',viewButton,['press']);
  const cablePath=q=>[[q+66,-25,136],[q+120,-25,100],[q+160,0,15],
    [887,69,15],[873,122,51]].map(p=>new THREE.Vector3(...p));
  const cameraCable=s.mesh(root,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(
    cablePath(400+state.lengthMM+state.viewerMM)),64,2,10,false),m.rubber);
  let cableX=null;

  // Extended illumination: collimated point for alignment, then a translated
  // diffusion membrane supplying a finite angular cone over the whole stop.
  h.housing(root,[78,86,14],[250,-25,14],m.black);
  s.box(root,[60,64,126],[250,-25,83],teal);
  ring(root,24,28,15,[282,-25,140]);
  s.cylinder(root,23.8,.8,[289.5,-25,140],lamp,'x');
  s.cylinder(root,3,126,[315,5,95],m.steel,'y');
  for(const y of [-58,68])s.box(root,[10,8,89],[315,y,47.5],m.black);
  const diffuser=group([315,state.diffuser?-25:45,140]);
  ring(diffuser,25.5,28,2,[0,0,0],brass);
  const membrane=s.mat('#d3ddcc',.02,.65);
  s.cylinder(diffuser,25.5,.6,[0,0,0],membrane,'x');
  s.box(diffuser,[5,7,21],[0,0,-37.5],m.black);
  s.ring(diffuser,3.4,6,9,[0,0,-45],m.black,'z').rotation.x=Math.PI/2;
  h.housing(root,[112,50,14],[273,-142,16],m.black);
  const power=s.cylinder(root,9,5,[245,-142,26],m.rubber);s.register('power',power,['press']);
  const diffuseButton=s.cylinder(root,9,5,[301,-142,26],m.rubber);s.register('diffuser',diffuseButton,['press']);
  h.cable(root,[[250,-119,16],[228,-102,9],[228,-65,14]],m.rubber,2);

  s.box(root,[340,14,244],[873,123,251],m.black);
  s.box(root,[322,2,222],[873,115.2,251],m.metal);
  s.box(root,[27,20,130],[873,133,74],m.black);
  h.housing(root,[160,85,14],[873,132,13],teal);
  // Side-mounted encoder clears the monitor housing throughout rotation.
  // It remains in the same view as the raw radius/level display.
  const cursorKnob=s.knob(root,[1066,111,251],11,'y');s.register('cursor',cursorKnob,['turn']);
  h.print(root,'r / mm',[40,7],[1066,108,225],'#ddddcc','y');
  const cameraTex=s.texture(1600,1100,c=>drawCamera(c,state));
  const display=s.panel(root,P.monitorSize,P.monitor,cameraTex,'y');
  if(display)display.castShadow=false;

  let previous=null,recorded=0;
  function update() {
    const e=400+state.lengthMM;
    eye.position.x=e;viewer.position.x=state.viewerMM+20;
    if(cableX!==e+state.viewerMM) {
      cableX=e+state.viewerMM;cameraCable.geometry.dispose();
      cameraCable.geometry=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cablePath(cableX)),64,2,10,false);
    }
    sliding.position.x=(416+e-13)/2;sliding.scale.x=e-13-416;
    mainScrew.rotation.x=-2*Math.PI*state.winding.tube;
    pupilScrew.rotation.x=-2*Math.PI*state.winding.pupil;
    h.spin(tube,mainScrew.rotation.x);h.spin(pupil,pupilScrew.rotation.x);
    h.spin(iris,-2*Math.PI*state.winding.iris);
    screenSlide.position.y=state.screenMode==='screen'?0:46;
    diffuser.position.y=state.diffuser?-25:45;
    lamp.emissive.set(state.power?'#92aa71':'#000000');lamp.emissiveIntensity=state.power?.65:0;
    membrane.emissive.set(state.power&&state.diffuser?'#92aa71':'#000000');
    membrane.emissiveIntensity=state.power&&state.diffuser?.55:0;
    const attr=irisGeo.attributes.position;
    for(let side=0;side<2;side++)for(let j=0;j<=segments;j++) {
      const i=side*row+2*j,a=2*Math.PI*j/segments;
      attr.setY(i,state.apertureMM/2*Math.cos(a));attr.setZ(i,state.apertureMM/2*Math.sin(a));
    }
    attr.needsUpdate=true;irisGeo.computeVertexNormals();irisGeo.computeBoundingSphere();
    if(previous!==state.image) {
      for(const [tex,draw] of [[cameraTex,drawCamera],[screenTex,drawGroundGlass]])if(tex) {
        draw(tex.canvas.getContext('2d'),state);tex.texture.needsUpdate=true;
      }
      previous=state.image;
    }
    recorded=Math.max(recorded,...Object.values(movingGaps(state.lengthMM,state.viewerMM,
      state.apertureMM,state.screenMode==='screen'?0:46,state.diffuser?0:70)).map(g=>Math.max(0,-g)));
  }
  update();
  return {...s,render(view){update();s.render(view);},audit(){return {
    max_recorded_penetration:recorded,
    scope:'Constrained tube and pupil screws: nested barrels, main/secondary guide ends, bushes and nuts, screen/eyepiece and camera/eyepiece axial gaps, variable iris. Diffuser and ground-glass slides occupy separate axial planes; mounting contacts, cables and camera graphics excluded.'
  };}};
}
