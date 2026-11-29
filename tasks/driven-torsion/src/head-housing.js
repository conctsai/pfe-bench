import {THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G} from './geometry.js';

// Fixed six-wall enclosure; no camera-dependent mask or rotating seal.
// Existing rotor, pointer, spring, brake and optical pickup remain inside.
export function makeHeadHousing(stage,frame,radius) {
 const {box,panel,texture}=stage,H=G.headHousing,h=hardware(stage);
 const shell=new THREE.Group();shell.name='fixed-optical-head-housing';frame.add(shell);
 const skin=stage.mat('#315f66',0,.68),edge=stage.mat('#203d43',0,.75);
 const b=radius+H.margin,t=H.wall,z=(H.front+H.back)/2;
 const depth=H.front-H.back-t;
 function wall(name,size,position) {
  const mesh=box(shell,size,position,skin);mesh.name='head-shell-'+name;return mesh;
 }
 const walls=[
  wall('front',[2*b,2*b,t],[0,0,H.front]),
  wall('back',[2*b,2*b,t],[0,0,H.back]),
  wall('left',[t,2*b,depth],[-b+t/2,0,z]),
  wall('right',[t,2*b,depth],[b-t/2,0,z]),
  wall('top',[2*b-2*t,t,depth],[0,b-t/2,z]),
  wall('bottom',[2*b-2*t,t,depth],[0,-b+t/2,z])
 ];
 for(const x of [-b+12,b-12])for(const y of [-b+12,b-12])
  stage.bolt(shell,[x,y,H.front+t/2+.4],3);
 for(const x of [-b+5,b-5])box(shell,[1,2*b-12,.25],[x,0,H.front+t/2+.15],edge);
 const face=texture(1024,320,c=>{
  c.fillStyle='#e7e2cc';c.fillRect(0,0,1024,320);
  c.strokeStyle='#263f44';c.lineWidth=8;c.strokeRect(4,4,1016,312);
  c.fillStyle='#233b43';c.textAlign='center';c.textBaseline='middle';
  c.font='bold 49px sans-serif';c.fillText('ENCLOSED OPTICAL HEAD',512,70);
  c.font='38px sans-serif';c.fillText('BALANCED A / B  •  NONCONTACT',512,158);
  c.font='34px sans-serif';c.fillText('INTERNAL ANGULAR TRAVEL  ±30°',512,245);
 });
 panel(shell,[Math.min(246,2*b-30),72],[0,12,H.front+t/2+.2],face);
 // Sealed stationary electrical feedthroughs: the exterior cables end at
 // these actual connector tips, not at arbitrary intersections with a wall.
 const ports={};
 for(const [id,x,label,color] of [
  ['drive',48,'DRIVE',stage.mat('#ac3c32',.3,.43)],
  ['encoder',-48,'A / B',stage.mat('#397ba0',.35,.35)]
 ]) {
  const port=new THREE.Group();port.name='head-feedthrough-'+id;
  port.position.set(x,-20,H.back-t/2);port.rotation.y=Math.PI;shell.add(port);
  const tip=h.terminal(port,[0,0,0],color);
  h.print(port,label,[34,8],[0,17,.2],'#e7e2cc');
  port.updateWorldMatrix(true,false);
  ports[id]=port.localToWorld(new THREE.Vector3(...tip)).toArray();
 }
 return {shell,walls,ports};
}
