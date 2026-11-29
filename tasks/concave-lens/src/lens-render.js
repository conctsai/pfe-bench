// Lens-only adapter. The shared renderer and all its sibling branches are used
// unchanged. The new instruments suppress its legacy F texture, not its optics.
import {makeOpticsRenderer} from './render.js';
import {THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {rad} from './physics.js';
import {isFixed,stampedCalibration,scaleOffset,COLLIMATOR,RETURN,TARGET_RADIUS} from './lens-design.js';
import {readScale} from './lens-world.js';
import {MIRROR_FACE,MIRROR_APERTURE} from './lens-rays.js';

const titles={conjugates:'FINITE CONJUGATES',collimated:'COLLIMATED BEAM',autocollimation:'AUTOCOLLIMATION / EFL'};
export const CALIBRATION_POINT=[1060,147.9,130];
export function makeDesignRenderer(canvas,s,options={},observer){
 // Drawing proxy only: the shared F-source channel is not part of these designs.
 const drawing={...s,power:false};
 const base=makeOpticsRenderer(canvas,drawing,options),h=hardware(base);
 const {root,materials:m,box,ring,cylinder,panel,texture,mesh,knob,register,objects,targets}=base;
 const screenTexture=texture(1024,1024,()=>{});
 // Transfer the native rail millimetres to the exposed front edge beside the
 // verniers. The legacy scale's short ticks lie partly under the carriers.
 // This fixed strip and its supports clear the moving cursor blades by 0.1 mm.
 box(root,[1200,6,1],[600,-55.4,25.6],m.metal);
 for(const x of [50,350,650,950,1150])box(root,[8,14,5.1],[x,-49,22.55],m.metal);
 const fineRail=texture(8192,128,c=>{
  c.fillStyle='#e8e6da';c.fillRect(0,0,8192,128);c.fillStyle='#15242b';c.font='20px sans-serif';c.textAlign='center';
  for(let mm=0;mm<=1200;mm++){
   const x=mm/1200*8192,length=mm%10===0?84:mm%5===0?60:42;
   c.fillRect(x,128-length,mm%10===0?2:1, length);
   if(mm%10===0)c.fillText(String(mm),x,28);
  }
 });
 panel(root,[1200,6],[600,-55.4,26.12],fineRail);
 const stopControl=id=>{const t=targets.get(id);if(t)t.object.visible=false;targets.delete(id);};
 for(const d of Object.values(s.devices)){
  const o=objects[d.id],datum=scaleOffset(d.id);
  if(isFixed(s,d.id)){
   delete o.carrier.userData.control;targets.delete(d.id);
   for(const name of ['lock','fine',...(d.id==='source'?['height','lateral']:[])])stopControl(d.id+':'+name);
   h.print(o.carrier,'BOLTED',[37,8],[0,-30,22.7],'#f2e6b2');
  }
  // Ten divisions over nine native millimetres: a real 0.1 mm vernier.
  box(o.carrier,[1.2,33,.4],[datum,-61,6.4],m.white);
  const vernier=texture(640,400,c=>{
   c.fillStyle='#e8e6da';c.fillRect(0,0,640,400);c.fillStyle='#192b31';c.strokeStyle='#192b31';
   for(let i=0;i<=10;i++){const x=(3.5+i*.9)/16*640;c.fillRect(x,0,2,i%5===0?150:95);}
   c.font='48px sans-serif';c.textAlign='center';for(const i of [0,5,10])c.fillText(String(i),(3.5+i*.9)/16*640,220);
   c.font='40px sans-serif';c.fillText('0.1 mm',320,340);
  });
  box(o.carrier,[16,20,.5],[datum+4.5,-68.5,6.4],m.metal);
  panel(o.carrier,[16,20],[datum+4.5,-68.5,6.66],vernier);
 }
 const lens=objects.lens;
 h.print(lens.carrier,'STOP 12 mm',[40,6],[0,10,22.7],'#e2dfc9');
 // Calibration is an independently engraved cardinal-plane datum transfer,
 // finite to 0.01 mm with a stated 0.02 mm uncertainty. No f is displayed.
 const cal=stampedCalibration(s.glass);
 const certificate=texture(1200,600,c=>{
  c.fillStyle='#ece8d7';c.fillRect(0,0,1200,600);c.fillStyle='#172f38';c.textAlign='left';
  c.font='bold 42px sans-serif';c.fillText(titles[s.instrument.design],35,65);
  c.font='36px monospace';c.fillText('CAL: offsets from rail cursor C',35,140);
  const signed=x=>(x>=0?'+':'')+x.toFixed(2);
  c.fillText('V1  '+signed(cal.V1)+' mm     H1  '+signed(cal.H1)+' mm',35,225);
  c.fillText('V2  '+signed(cal.V2)+' mm     H2  '+signed(cal.H2)+' mm',35,305);
  c.fillText('H1 / H2 = principal planes',35,390);
  c.fillText('V1 / V2 = glass vertices',35,452);
  c.fillText('datum uncertainty: +/-0.02 mm',35,545);
 });
 box(root,[180,3,90],[1060,150,130],m.black);
 panel(root,[177,88],CALIBRATION_POINT,certificate,'y');
 for(const x of [993,1127]){box(root,[8,8,100],[x,150,35],m.metal);box(root,[26,32,3],[x,150,-16.5],m.black);}
 // Replace only the emitting mask; the lamp, rail, mounts and stop are native.
 const source=objects.source,mask=texture(256,320,c=>{c.fillStyle='#131912';c.fillRect(0,0,256,320);c.fillStyle='#dedbc4';c.font='22px sans-serif';c.textAlign='center';c.fillText('25 um',128,292);});
 if(source.opticalFace)source.opticalFace.visible=false;
 panel(source.top,[25,32],[31.11,0,0],mask,'x');
 const hole=mesh(source.top,new THREE.CircleGeometry(TARGET_RADIUS,32),new THREE.MeshBasicMaterial({color:'#ffffd4',side:THREE.DoubleSide}),[31.13,0,0]);
 hole.rotation.y=Math.PI/2;
 let mirrorPivot=null;const mirrorKnobs={};
 if(s.instrument.design==='collimated'){
  box(source.carrier,[200,82,16],[133,0,14],m.black);
  box(source.carrier,[16,20,52],[190,0,48],m.metal);
  ring(source.top,12,COLLIMATOR.radius,198,[131.1,0,0],m.black);
  ring(source.top,12,18,5,[229.1,0,0],m.metal);
  const glass=new THREE.MeshPhysicalMaterial({color:'#98ccda',transparent:true,opacity:.32,side:THREE.DoubleSide,roughness:.08});
  cylinder(source.top,12,1.2,[229.9,0,0],glass,'x');cylinder(source.top,12,1.2,[231.3,0,0],glass,'x');
  box(source.top,[140,2,20],[135,-17,0],m.black);
  h.print(source.top,'SEALED COLLIMATOR | PARALLEL',[136,8],[135,-18.1,4],'#f3efcd','y');
  h.print(source.top,'L 200 mm | beam 24 mm',[120,6],[135,-18.1,-5],'#f3efcd','y');
 }else if(s.instrument.design==='autocollimation'){
  box(source.carrier,[34,82,16],[50,0,14],m.black);
  box(source.top,[62,60,4],[54,-15,-34],m.metal);
  ring(source.top,RETURN.apertureRadius,5,1,[31.1+RETURN.apertureDistance,0,0],m.black);
  box(source.top,[2,2,27],[41.1,0,-18.5],m.metal);
  box(source.top,[14,14,20],[65,0,-22],m.metal);
  box(source.top,[14,7,14],[65,-33.9,-25],m.metal);
  const cube=new THREE.MeshPhysicalMaterial({color:'#b4dadc',transparent:true,opacity:.12,side:THREE.DoubleSide,roughness:.08,depthWrite:false});
  // Open-air, 2 micrometre pellicle, not a solid refracting glass cube.
  // Its equal unfolded arms therefore do not hide a glass-path correction.
  for(const sign of [-1,1]){
   box(source.top,[1.5,1.5,26],[RETURN.splitter+sign*12,sign*12,0],m.black);
   const bar=box(source.top,[35.4,1.5,1.5],[RETURN.splitter,0,sign*12.75],m.black);bar.rotation.z=Math.PI/4;
  }
  const split=mesh(source.top,new THREE.PlaneGeometry(24*Math.SQRT2,24),cube,[RETURN.splitter,0,0]);split.rotation.set(Math.PI/2,0,Math.PI/4,'ZYX');
  for(const x of [45,85])box(source.top,[2,4,42],[x,RETURN.detectorY,0],m.black);
  for(const z of [-20,20])box(source.top,[38,4,2],[65,RETURN.detectorY,z],m.black);
  if(screenTexture){screenTexture.texture.repeat.set(36/84,36/84);screenTexture.texture.offset.set((1-36/84)/2,(1-36/84)/2);}
  panel(source.top,[36,36],[65,RETURN.detectorY,0],screenTexture,'y');
  h.print(source.top,'RETURN',[35,5],[65,-36.01,-20],'#f1e2ba','y');
  h.print(source.carrier,'O = receiver equivalent plane',[67,6],[33,-30,22.7],'#f1e2ba');
  // Replace the sibling mirror head, keeping its ordinary rail/mast hardware.
  const o=objects.mirror,keep=new Set([o.plate,o.stem,targets.get('mirror:lateral')?.object]);
  for(const child of [...o.top.children])if(!keep.has(child))o.top.remove(child);
  ring(o.top,28.5,32,6,[0,0,0],m.black);
  mirrorPivot=new THREE.Group();o.top.add(mirrorPivot);
  cylinder(mirrorPivot,28,2,[0,0,0],m.metal,'x');
  const face=mesh(mirrorPivot,new THREE.CircleGeometry(MIRROR_APERTURE,96),new THREE.MeshStandardMaterial({color:'#c6e2e6',metalness:.96,roughness:.04,side:THREE.DoubleSide}),[MIRROR_FACE,0,0]);face.rotation.y=Math.PI/2;
  for(const [name,z]of [['pitch',13],['yaw',-13]]){
   const k=knob(o.top,[0,-40,z],5,'y');register('mirror:'+name,k,['turn']);mirrorKnobs[name]=k;
  }
  h.print(o.carrier,'PLANE MIRROR',[48,7],[0,-30,22.7],'#e6edeb');
 }else if(objects.screen.opticalFace)objects.screen.opticalFace.visible=false;
 if(s.devices.screen){
  if(objects.screen.opticalFace)objects.screen.opticalFace.visible=false;
  panel(objects.screen.top,[84,84],[-3.11,0,0],screenTexture,'x');
 }
 let last=null;
 function render(view){
  hole.visible=s.power;
  if(mirrorPivot){
   mirrorPivot.rotation.set(...s.devices.mirror.angles.map(rad),'ZYX');
   for(const [name,index]of [['pitch',1],['yaw',2]])h.spin(mirrorKnobs[name],-s.devices.mirror.angles[index]/.25*2*Math.PI);
  }
  const image=observer.image();
  if(screenTexture&&image!==last){
   const c=screenTexture.canvas.getContext('2d'),rgba=c.createImageData(1024,1024);
   for(let i=0;i<image.pixels.length;i++){rgba.data[4*i]=rgba.data[4*i+1]=rgba.data[4*i+2]=image.pixels[i];rgba.data[4*i+3]=255;}
   c.putImageData(rgba,0,0);screenTexture.texture.needsUpdate=true;last=image;
  }
  base.render(view);
 }
 return {...base,render,screenImage:observer.image,screenReading:observer.reading,
  scaleReading:id=>readScale(s,id),calibrationReading:()=>({...cal}),
  imagePoint:()=>s.devices.screen?[s.devices.screen.x-3.11,s.devices.screen.y,s.devices.screen.z]:[s.devices.source.x+65,s.devices.source.y+RETURN.detectorY,s.devices.source.z]};
}
