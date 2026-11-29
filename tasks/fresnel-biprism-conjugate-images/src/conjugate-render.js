import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G} from './geometry.js';
import {C,CONJUGATE_FRONT,micrometerGeometry} from './conjugate-geometry.js';
import {conjugateReading} from './conjugate-readout.js';
import {lensSag} from './conjugate-optics.js';
import {group,convexGlass,buildMicrometer} from './conjugate-hardware.js';
import {drawEyepiece,drawLensPlate,drawPrismPlate} from './conjugate-display.js';
export {eyepieceView,lensView,scaleView,mechanismView,railView} from './conjugate-display.js';

export function makeConjugateRenderer(canvas,state,renderSize,readDisplay=()=>conjugateReading(state)) {
 const stage=createStage(canvas,{renderSize:renderSize??[1280,720]});
 const {root,materials:m,box,cylinder,ring,texture,panel,mesh}=stage,hw=hardware(stage);
 const navy=stage.mat('#254554',.45,.36),brass=stage.mat('#b99a60',.65,.33);
 const green=stage.mat('#75aa7c',.15,.4),glass=stage.mat('#b9e4e6',.08,.12);
 glass.transparent=true;glass.opacity=.33;glass.depthWrite=false;glass.side=THREE.DoubleSide;
 const label=(p,text,size,pos,color='#e6e9e6')=>hw.print(p,text,size,pos,color,'y');
 function knob(p,id,x,y,z,r=8) {
  cylinder(p,r+1.4,2,[x,y+5.6,z],m.metal,'y');
  const k=cylinder(p,r,10,[x,y,z],m.black,'y');
  box(k,[1,.2,r*.45],[0,-5.15,r*.55],m.white).userData.ignoreRay=true;
  stage.register(id,k,['turn']);return k;
 }
 function carriage(p,halfX,depth=148,y=-18) {
  const b=box(p,[2*halfX,depth,12],[0,y,38],navy);b.name='rail-carriage';
  for(const x of [-halfX+8,halfX-8])for(const yy of [-32,32])stage.bolt(p,[x,yy,44.6],2.7);
  box(p,[.8,16,.5],[0,-51,44.3],brass);return b;
 }
 box(root,[1090,310,16],[425,-18,8],m.bench);
 for(const y of [-32,32]) {
  box(root,[990,14,12],[420,y,26],m.metal);
  box(root,[990,2,1],[420,y,32.5],m.steel);
 }
 box(root,[970,17,3],[425,-51,22],m.white);
 const ruler=texture(2910,96,c=>{
  c.fillStyle='#eeeddf';c.fillRect(0,0,2910,96);c.fillStyle='#24343b';c.strokeStyle='#24343b';
  c.font='24px sans-serif';c.textAlign='center';
  for(let x=-50;x<=900;x+=5) {
   const u=(x+60)*3;c.beginPath();c.moveTo(u,0);c.lineTo(u,x%50===0?42:x%10===0?28:15);c.stroke();
   if(x%50===0)c.fillText(String(x),u,77);
  }
 });
 panel(root,[970,17],[425,-51,23.6],ruler);
 hw.print(root,'X / mm',[42,10],[926,-51,23.7]);

 const source=group(root),sourceBase=carriage(source,C.sourceHalfX);
 cylinder(source,8,43,[-43,0,65.5],m.metal);
 cylinder(source,24,76,[-48,0,C.axisZ],navy,'x');
 ring(source,3,15,8,[-5,0,C.axisZ],m.black,'x');
 // The optical slit and rendered jaw gap agree (0.030 mm).
 for(const sign of [-1,1])box(source,[.6,9.985,24],[0,sign*5.0075,C.axisZ],m.ink);
 box(source,[75,8,38],[-28,-67,70],navy);
 label(source,'X = 0 mm',[66,8],[-28,-71.2,83]);
 const power=cylinder(source,7,4,[-28,-74,58],m.black,'y');stage.register('power',power,['press']);
 const lamp=cylinder(source,2.5,1,[-9,-71.7,59],green,'y');

 const prism=group(root),prismBase=carriage(prism,C.prismHalfX);
 cylinder(prism,5,44,[0,0,66],m.steel);
 const hh=C.prismHeight/2,w=C.prismHalfWidth;
 for(const y of [-w-1.5,w+1.5])box(prism,[6,3,2*hh+6],[-.6,y,C.axisZ],m.black);
 for(const z of [-hh-1.5,hh+1.5])box(prism,[6,2*w,3],[-.6,0,C.axisZ+z],m.black);
 for(const sign of [-1,1]) {
  const edge=-w*Math.tan(G.apexDeg*Math.PI/180),front=edge-G.prismEdgeThickness,y=sign*w;
  const v=[[front,0,-hh],[front,y,-hh],[edge,y,-hh],[0,0,-hh],
   [front,0,hh],[front,y,hh],[edge,y,hh],[0,0,hh]];
  const ix=[0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7];
  if(sign<0)for(let k=0;k<ix.length;k+=3)[ix[k+1],ix[k+2]]=[ix[k+2],ix[k+1]];
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(v.flat(),3));
  geo.setIndex(ix);geo.computeVertexNormals();mesh(prism,geo,glass,[0,0,C.axisZ]);
 }
 box(prism,[82,6,30],[0,-77,81],navy);
 const prismTex=texture(800,280,()=>{});panel(prism,[78,26],[0,-80.2,81],prismTex,'y');
 const prismKnob=knob(prism,'prism',0,-87,55);

 const lens=group(root),lensBase=carriage(lens,C.lensHalfX,168,0);
 for(const x of [-18,18])box(lens,[5,82,4],[x,27,47],m.steel);
 cylinder(lens,1.6,114,[15,17,49],m.steel,'y');
 const lensSlide=group(lens);
 box(lensSlide,[50,28,6],[0,0,51],navy);
 cylinder(lensSlide,5,38,[0,0,73],m.steel);
 ring(lensSlide,C.glassRadius,C.mountRadius,8,[0,0,C.axisZ],m.black,'x');
 // The clear aperture mask is physically present, in front of the glass.
 ring(lensSlide,C.pupilRadius,C.glassRadius,.4,[-2.2,0,C.axisZ],m.ink,'x');
 ring(lensSlide,C.pupilRadius,C.glassRadius,.4,[2.2,0,C.axisZ],m.ink,'x');
 convexGlass(stage,lensSlide,glass);
 box(lens,[56,6,39],[0,-80,84],navy);
 const lensTex=texture(640,440,()=>{});panel(lens,[52,31],[0,-83.2,86],lensTex,'y');
 const lensKnob=knob(lens,'lens',-15,-90,55,7.5);
 const retractKnob=knob(lens,'retract',15,-90,55,7.5);

 const eye=group(root),eyeBase=carriage(eye,C.screenHalfX,178,-31);
 cylinder(eye,8,33,[21,0,60.5],m.metal);
 ring(eye,12,15,32,[16,0,C.axisZ],navy,'x');
 ring(eye,7,11,14,[39,0,C.axisZ],m.black,'x');
 const micro=buildMicrometer(stage,eye,hw);
 box(eye,[180,12,104],[0,-98,93],navy);
 box(eye,[168,.8,82],[0,-104.4,102],m.black);
 const eyeTex=texture(1600,800,()=>{});
 panel(eye,[164,78],[0,-104.9,102],eyeTex,'y');
 const screenKnob=knob(eye,'screen',-58,-111,52,9);
 const scanKnob=knob(eye,'scan',50,-111,52,9);
 // A flexible torsion shaft couples the accessible Y handwheel to the drum.
 hw.cable(eye,[[50,-105,52],[48,-87,50],[34,-73,65],[24,-69,80]],m.rubber,1.5);
 for(const dx of [-83,83])for(const z of [47,139])stage.bolt(eye,[dx,-105, z],1.8,'y');

 const rays=Array.from({length:4},()=>{
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(new Float32Array(15),3));
  const line=new THREE.Line(geo,new THREE.LineBasicMaterial({color:'#bf923b',transparent:true,opacity:.26}));
  line.userData.ignoreRay=true;root.add(line);return line;
 });
 function redraw(tex,draw,meter) {
  if(!tex)return;draw(tex.canvas.getContext('2d'),meter);tex.texture.needsUpdate=true;
 }
 let previous='',maxPenetration=0,maxContactError=0;
 function sync() {
  prism.position.x=state.prismX;lens.position.x=state.lensX;eye.position.x=state.screenX;
  lensSlide.position.y=state.lensShift;micro.sync(state.scanY);
  for(const [id,k] of [['prism',prismKnob],['lens',lensKnob],['retract',retractKnob],['screen',screenKnob],['scan',scanKnob]])
   k.rotation.y=2*Math.PI*state.winding[id];
  lamp.material=state.power?green:m.rubber;
  for(let i=0;i<rays.length;i++) {
   const points=state.rays[i],line=rays[i];line.visible=!!points;
   if(!points)continue;
   const array=line.geometry.attributes.position.array;
   array.fill(0);points.forEach((p,j)=>array.set(p,j*3));
   line.geometry.attributes.position.needsUpdate=true;line.geometry.setDrawRange(0,points.length);line.geometry.computeBoundingSphere();
  }
  const key=JSON.stringify([state.prismX,state.lensX,state.screenX,state.scanY,state.lensShift,state.power]);
  if(key!==previous) {
   const reading=readDisplay();redraw(prismTex,drawPrismPlate,reading);redraw(lensTex,drawLensPlate,reading);
   redraw(eyeTex,drawEyepiece,reading);previous=key;
  }
  root.updateWorldMatrix(true,true);
  const bounds=[sourceBase,prismBase,lensBase,eyeBase].map(o=>new THREE.Box3().setFromObject(o));
  for(let i=1;i<bounds.length;i++)maxPenetration=Math.max(maxPenetration,bounds[i-1].max.x-bounds[i].min.x);
  const tip=micro.spindle.localToWorld(new THREE.Vector3(0,18,0));
  const contact=micro.contact.localToWorld(new THREE.Vector3(0,-3,0));
  maxContactError=Math.max(maxContactError,tip.distanceTo(contact));
 }
 const baseRender=stage.render;sync();
 return {...stage,
  render(view=CONJUGATE_FRONT){sync();baseRender(view);},
  audit(){sync();return {
   max_recorded_penetration:maxPenetration,
   micrometer_contact_error:maxContactError,
   lens_edge_thickness:C.lensThickness-2*lensSag(C.glassRadius),
   spindle_advance:micrometerGeometry(state.scanY).reading,
   scope:'mm; actual rail-carriage mesh envelopes and spindle/reticle contact; fixed fasteners, nested optical mounts and screw/nut joints excluded.'
  };}
 };
}
