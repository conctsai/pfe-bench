import {THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {CH,chBlade} from './constant-head-geometry.js';

export function buildConstantHeadSource(stage,mat,state) {
 const {root,box,cylinder,ring,mesh,texture,panel,materials:m}=stage,h=hardware(stage);
 const [x,y]=CH.tank,z=CH.nozzle[2],floor=z-25,top=z+CH.headMaxMm+15,crest=z+CH.crestMm;
 const label=(text,size,p,axis='y')=>h.print(root,text,size,p,'#253e47',axis);
 for(const dx of [-60,60])for(const dy of [-42,42])cylinder(root,5,floor-10,[x+dx,y+dy,(floor-10)/2],m.metal);
 box(root,[162,122,10],[x,y,floor-5],mat.teal);
 for(const dy of [-52,52]){const b=box(root,[148,4,top-floor],[x,y+dy,(top+floor)/2],mat.glass);b.castShadow=false;}
 // The right wall is genuinely drilled; the shutter travels OUTSIDE its flange.
 const sh=new THREE.Shape();sh.moveTo(-50,floor);sh.lineTo(50,floor);sh.lineTo(50,top);sh.lineTo(-50,top);sh.closePath();
 const hole=new THREE.Path();hole.absarc(0,z,CH.holeMm/2,0,2*Math.PI,true);sh.holes.push(hole);
 const geo=new THREE.ExtrudeGeometry(sh,{depth:4,bevelEnabled:false,curveSegments:32});geo.translate(0,0,-2);
 const wall=mesh(root,geo,mat.glass,[322,y,0]);wall.rotation.set(Math.PI/2,Math.PI/2,0);wall.castShadow=false;
 // Open 80 mm overflow notch on the opposite wall, crest 240 mm above hole.
 box(root,[4,100,crest-floor],[178,y,(floor+crest)/2],mat.glass).castShadow=false;
 for(const dy of [-45,45])box(root,[4,10,top-crest],[178,y+dy,(top+crest)/2],mat.glass).castShadow=false;
 box(root,[2,80,2],[177,y,crest-1],m.steel);
 for(const dy of [-53,53])box(root,[152,5,5],[x,y+dy,top],m.metal);
 for(const dx of [-73,73])box(root,[5,110,5],[x+dx,y,top],m.metal);
 const body=box(root,[140,100,1],[x,y,floor],mat.water);body.castShadow=false;
 const surface=mesh(root,new THREE.PlaneGeometry(140,100),mat.surface,[x,y,floor]);surface.castShadow=false;
 const ruler=texture(160,2048,c=>{
  c.fillStyle='#f8f4e7';c.fillRect(0,0,160,2048);c.fillStyle=c.strokeStyle='#233c48';c.textBaseline='middle';c.font='48px sans-serif';
  for(let mm=0;mm<=320;mm+=2){const yy=2048-mm/320*2048;c.lineWidth=mm%20?2:4;c.beginPath();c.moveTo(mm%20?112:75,yy);c.lineTo(160,yy);c.stroke();if(mm%20===0&&mm>0&&mm<320)c.fillText(String(mm),3,yy);}
  c.strokeStyle='#ad4b32';c.lineWidth=5;c.beginPath();c.moveTo(0,512);c.lineTo(160,512);c.stroke();
 });
 panel(root,[25,320],[219,16.7,460],ruler,'y');
 label('h / mm',[37,12],[219,16.5,646]);label('0 = HOLE',[60,10],[224,16.5,291]);
 label('CREST 240',[70,10],[270,16.5,CH.nozzle[2]+CH.crestMm]);
 // Open chute, independently drained; never connected to the weighed receiver.
 box(root,[70,88,3],[143,y,518.5],m.metal);
 for(const dy of [-43,43])box(root,[70,3,34],[143,y+dy,537],mat.teal);
 box(root,[3,88,34],[109.5,y,537],mat.teal);
 ring(root,8,11,12,[126,y,514],m.metal,'z');
 h.cable(root,[[126,y,508],[126,y,95],[100,175,35],[80,310,25]],m.metal,9);
 label('OVERFLOW',[75,11],[143,24,508]);
 const sheet=box(root,[2,80,1],[175,y,crest],mat.surface);sheet.castShadow=false;
 const troughWater=box(root,[62,80,1],[143,y,521],mat.water);troughWater.castShadow=false;
 // Bounded external regulated feed, not a head-setting control.
 box(root,[58,54,72],[92,174,40],mat.teal);
 h.cable(root,[[-20,215,22],[52,210,22],[92,184,45]],m.rubber,5);
 h.cable(root,[[92,174,76],[92,174,653],[290,174,653],[290,86,653]],m.metal,4.5);
 ring(root,3.2,4.5,9,[290,86,648.5],m.metal,'z');
 label('FEED 0–100 mL/s',[130,12],[127,143,91]);
 h.cable(root,[[147,-23,68],[147,25,68],[92,147,55]],m.metal,3);
 const feed=stage.knob(root,CH.feed,18,'y');stage.register('feed',feed,['turn']);
 label('FEED / 10 mL/s / rev',[139,10],[147,-32,40]);
 const inlet=cylinder(root,2,1,[290,86,640],mat.surface);inlet.castShadow=false;
 ring(root,CH.holeMm/2,12,10,[319,y,z],mat.brass,'x');
 const b=chBlade(state.gate),blade=box(root,b.size,b.center,m.steel);
 // Keep the drive casing in front of the free-jet plane, returning only ABOVE the blade.
 h.cable(root,[[373,-35,267],[373,35,267],[337,35,325],[330,70,325]],m.metal,3);
 const gate=stage.knob(root,CH.gate,18,'y');stage.register('gate',gate,['turn']);
 box(root,[104,2,22],[373,-39,235],mat.cream);
 label('GATE / 4 rev OPEN',[100,10],[373,-40.5,235]);
 return {update(r){
  const depth=25+state.headM*1000,surfaceZ=z+state.headM*1000;
  body.scale.z=depth;body.position.z=floor+depth/2;surface.position.z=surfaceZ;
  blade.position.z=chBlade(state.gate).center[2];h.spin(gate,-state.gate/CH.gatePitch*2*Math.PI);h.spin(feed,-state.feedMlS/CH.feedPitchMlS*2*Math.PI);
  const excess=Math.max(0,state.headM*1000-CH.crestMm);
  sheet.visible=troughWater.visible=excess>0;sheet.scale.z=20+excess;sheet.position.z=520+(20+excess)/2;
  troughWater.scale.z=Math.max(.1,excess*.5);troughWater.position.z=520+Math.max(.1,excess*.5)/2;
  inlet.visible=r.pump&&r.feedMlS>0;const drop=644-surfaceZ;
  inlet.scale.z=drop;inlet.position.z=(644+surfaceZ)/2;
  const q=state.feedMlS*1e-6,v0=q/(Math.PI*.0032**2);
  const radius=Math.sqrt(q/(Math.PI*Math.sqrt(v0*v0+CH.g*drop/1000)))*1000;
  inlet.scale.x=inlet.scale.y=radius/2;
 }};
}
