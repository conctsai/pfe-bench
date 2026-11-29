import {THREE} from '../shared/stage.js';
import {G} from './geometry.js';
import {pupilTransmission} from './pupil.js';

export function makePupilHardware(stage,deck,H,px,py) {
 const {texture,panel,box,materials:m}=stage;
 const coating=texture(256,256,c=>{
  const im=c.createImageData(256,256);
  for(let y=0;y<256;y++)for(let x=0;x<256;x++) {
   const u=(x+.5-128)*74/256,v=(y+.5-128)*74/256,k=4*(y*256+x);
   im.data[k+3]=Math.hypot(u,v)>37?0:Math.round(255*(1-pupilTransmission(u,v)));
  }
  c.putImageData(im,0,0);
 });
 // The coating is real geometry in build-only/contact tests as well as WebGL.
 const material=new THREE.MeshBasicMaterial({
  map:coating?.texture??null,color:'#000000',transparent:true,
  side:THREE.DoubleSide,depthWrite:false
 });
 // Internal coating at the objective's principal/pupil plane, not a
 // displaced surface pupil. The glass disc is the ideal objective's housing.
 const mask=stage.mesh(deck,new THREE.CircleGeometry(37,96),material,[px,py,G.objectiveDatumZMm]);
 mask.name='focus-pupil-mask';mask.castShadow=false;
 return {update(z){if(mask)mask.position.z=z;},
  audit(z){return Math.max(0,37-40,20-z,z-G.imagePlaneZMm);}};
}
