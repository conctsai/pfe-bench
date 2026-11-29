import {THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {WINCH,feedY,reelVertices} from './winch.js';
export function makeWinchRenderer(stage,s){
 const {root,materials:m,mesh,box,cylinder,texture,panel,register}=stage,h=hardware(stage),rotor=new THREE.Group();root.add(rotor);rotor.position.set(...WINCH.center);
 // Engraved helical guide, not intersecting raised threads. Rope sits above the
 // core in this ideal no-slip single-layer reel.
 const points=[];for(let y=-7.5;y<=7.5;y+=.025){const t=(y-WINCH.feedStart)/WINCH.pitch*2*Math.PI;points.push(new THREE.Vector3(14.605*Math.cos(Math.PI+t),y,14.605*Math.sin(Math.PI+t)));}
 const groove=new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:'#586a73'}));groove.userData.ignoreRay=true;rotor.add(groove);
 box(rotor,[8,.15,1],[9,-10.1,0],m.white);
 const ropeMat=new THREE.MeshStandardMaterial({color:'#a37c3a',roughness:.8}),coil=mesh(root,new THREE.BufferGeometry(),ropeMat),lead=mesh(root,new THREE.BufferGeometry(),ropeMat);coil.userData.ignoreRay=lead.userData.ignoreRay=true;
 const dial=texture(512,512,c=>{c.fillStyle='#e5eadf';c.fillRect(0,0,512,512);c.fillStyle='#172b39';c.strokeStyle='#172b39';c.textAlign='center';c.textBaseline='middle';c.font='35px sans-serif';c.fillText('REEL',256,49);c.fillText('OFF',256,115);c.fillText('OUT',70,256);c.fillText('IN',440,256);for(let n=-3;n<=3;n++){const a=n*Math.PI/6-Math.PI/2;c.beginPath();c.moveTo(256+130*Math.cos(a),256+130*Math.sin(a));c.lineTo(256+150*Math.cos(a),256+150*Math.sin(a));c.stroke();}});
 const label=panel(root,[76,76],[-130,-21.05,943],dial,'y');if(label){label.material.polygonOffset=true;label.material.polygonOffsetFactor=-1;label.material.polygonOffsetUnits=-2;}
 const knob=stage.knob(root,[-130,-28,943],10,'y');const index=knob.children.at(-1);index.position.x=5;index.scale.x=.42;register('winch:speed',knob,['turn']);h.print(root,'SELF LOCKING',[69,7],[-130,-21.2,905],'#cad5d5','y');
 const led=cylinder(root,2.5,1,[-98,-22,910],m.rubber,'y');let last=null;
 return ()=>{
  h.spin(knob,Math.PI/2-s.winch.command*2*Math.PI);rotor.rotation.y=s.winch.angle;led.material=s.winch.stalled?m.ink:m.rubber;
  if(last!==s.winch.angle){last=s.winch.angle;coil.geometry.dispose();lead.geometry.dispose();const vertices=reelVertices(last);coil.visible=last>.001;if(coil.visible)coil.geometry=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(vertices.map(v=>new THREE.Vector3(...v))),Math.max(16,vertices.length),.35,8,false);lead.geometry=new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(0,0,1000),new THREE.Vector3(0,feedY(last),1060)),1,.35,8,false);}
 };
}
