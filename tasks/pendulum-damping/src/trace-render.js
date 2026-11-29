import {THREE} from '../shared/stage.js';
import {TRACE_POSITION,PSD_SIZE} from './optical-trace.js';
export function makeTraceRenderer(stage,trace,hardware){
 const {root,materials:m,texture,panel,register,cylinder}=stage;
 const g=new THREE.Group();g.position.set(...TRACE_POSITION);g.rotation.x=Math.PI/2;root.add(g);
 hardware.housing(g,[260,245,65],[0,0,-34],m.black,6);
 const display=texture(1200,650,()=>{});
 panel(g,[232,126],[0,16,1],display);
 for(const [id,x,label] of [['channel',-95,'INPUT'],['range',-30,'V/div'],['time',35,'s/div'],['cursor',100,'CURSOR']]){
  const k=stage.knob(g,[x,-88,0],11,'z');register('trace:'+id,k,['turn']);
  hardware.print(g,label,[48,10],[x,-65,1],'#d5dfdf');
 }
 const button=new THREE.Group();button.position.set(105,90,0);g.add(button);
 cylinder(button,9,8,[0,0,0],m.metal);register('trace:arm',button,['press']);
 hardware.print(g,'SINGLE',[45,10],[60,90,1],'#d5dfdf');
 // The PSD is coplanar with the bench surface; only its thin optical coating
 // is rendered, so it introduces no unmodelled solid into the bob's sweep.
 const detector=texture(2048,512,c=>trace.paintDetector(c));
 const plane=panel(root,PSD_SIZE,[0,0,.02],detector);
 if(plane){
  plane.userData.ignoreRay=true;plane.receiveShadow=false;
  plane.material.polygonOffset=true;plane.material.polygonOffsetFactor=-1;plane.material.polygonOffsetUnits=-2;
 }
 cylinder(root,.35,.1,[0,0,1000.05],m.white,'z');
 return {update(){
  if(display){trace.paint(display.canvas.getContext('2d'));display.texture.needsUpdate=true;}
  if(detector){trace.paintDetector(detector.canvas.getContext('2d'));detector.texture.needsUpdate=true;}
 }};
}
