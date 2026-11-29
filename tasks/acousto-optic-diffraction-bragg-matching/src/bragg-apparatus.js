import {THREE} from '../shared/stage.js';
import {B,radians} from './bragg-geometry.js';

export function buildBraggOptics(stage,h) {
 const {root,materials:m,box,cylinder,ring,texture,panel}=stage;
 const [bx,cy]=B.pivot,bz=B.beamZ,dark=stage.mat('#254751',.6,.35),gold=stage.mat('#c39447',.7,.3);
 const glass=stage.mat('#87cfb7',.1,.12);glass.transparent=true;glass.opacity=.3;glass.depthWrite=false;
 const print=(parent,t,size,p,color='#213e48',axis='z')=>h.print(parent,t,size,p,color,axis);
 const yr=(parent,inner,outer,length,pos,mat)=>{const o=ring(parent,inner,outer,length,pos,mat,'z');o.rotation.x=Math.PI/2;return o;};
 box(root,[192,842,14],[bx,72,7],m.metal);
 for(const dx of [-84,84])cylinder(root,6,800,[bx+dx,67,23],m.steel,'y');
 for(const y of [-327,461])box(root,[192,18,25],[bx,y,20],dark);
 function carriage(y){box(root,[174,38,10],[bx,y,35],dark);for(const dx of [-75,75])stage.bolt(root,[bx+dx,y,40.5],2.5);}
 const ly=B.laserY,len=B.laserLength;
 for(const y of [ly-len*.28,ly+len*.28]){
  carriage(y);cylinder(root,8,80,[bx,y,80],m.metal);box(root,[50,16,9],[bx,y,123],dark);
 }
 cylinder(root,22,len,[bx,ly,bz],m.white,'y');
 for(const y of [ly-len*.34,ly+len*.34])yr(root,22,26,8,[bx,y,bz],dark);
 cylinder(root,23,5,[bx,ly-len/2,bz],dark,'y');yr(root,5,23,6,[bx,ly+len/2,bz],dark);
 cylinder(root,5,.8,[bx,ly+len/2+3.5,bz],glass,'y');
 const lp=print(root,'632.8 nm',[120,12],[bx,ly,bz+22.2]);if(lp)lp.rotation.z=Math.PI/2;
 // Native-angle limited rotation stage. The long crystal is NOT the old thin wafer.
 box(root,[164,152,10],[bx,cy,19],dark);
 const bs=B.bearing,bearing=ring(root,bs.inner,bs.outer,bs.height,[bx,cy,bs.z],dark,'z');bearing.name='stage.annular-bearing';
 const rotor=new THREE.Group();rotor.position.set(bx,cy,0);root.add(rotor);rotor.name='goniometer.rotor';
 const rr=B.rotor;
 cylinder(rotor,rr.shaftRadius,rr.shaftHeight,[0,0,rr.shaftZ],m.steel).name='stage.shaft';
 cylinder(rotor,rr.radius,rr.height,[0,0,rr.z],m.metal).name='stage.platter';
 cylinder(rotor,9,68,[0,0,92],m.steel).name='crystal.pedestal';
 box(rotor,[8,3,4],[65,0,54],gold).name='stage.stop-arm';
 box(rotor,B.stop.lugSize,[B.stop.radius,0,54],gold).name='stage.stop-lug';
 const stops=[];
 for(const sign of [-1,1]){
  const a=radians(sign*B.angle.max),x=B.stop.radius,y=sign*(B.stop.lugSize[1]/2+B.stop.size[1]/2+B.stop.gapMm);
  const o=box(root,B.stop.size,[bx+x*Math.cos(a)-y*Math.sin(a),cy+x*Math.sin(a)+y*Math.cos(a),54],m.steel);
  o.rotation.z=a;o.name=sign<0?'stage.lower-stop':'stage.upper-stop';stops.push(o);
 }
 const crystalMount=new THREE.Group();rotor.add(crystalMount);crystalMount.name='crystal.mount';
 box(crystalMount,[64,60,5],[0,0,128.5],dark);
 // An open four-post cage exposes the full crystal length; the optical
 // entrance/exit and the top viewing aperture are not opaque cover plates.
 for(const dx of [-24,24])for(const dy of [-25.5,25.5])box(crystalMount,[5,5,44],[dx,dy,148],m.metal);
 for(const dx of [-24,24])box(crystalMount,[5,56,5],[dx,0,171],dark);
 for(const dy of [-25.5,25.5])box(crystalMount,[53,5,5],[0,dy,171],dark);
 box(crystalMount,[26,B.interactionMm,24],[0,0,bz],glass).name='crystal.active-slab';
 box(crystalMount,[6,B.interactionMm,24],[-16,0,bz],gold).name='crystal.transducer';
 box(crystalMount,[6,B.interactionMm,24],[16,0,bz],m.rubber).name='crystal.absorber';
 h.cable(crystalMount,[[-31,-8,128],[-36,-6,142],[-19,0,148]],m.rubber,1.4).name='crystal.rf-service-loop';
 const rfPort=h.terminal(root,[bx-85,cy,29],gold);
 h.cable(root,[[372,-179,92],[437,-110,72],[475,26,40],rfPort],m.rubber,1.8);
 // Fourier collector: position is deliberately not measured. Three separated
 // integrating apertures receive left / direct / right angular channels.
 carriage(B.lensY);cylinder(root,9,70,[bx,B.lensY,75],m.metal);
 yr(root,29.3,38,8,[bx,B.lensY,bz],dark);
 cylinder(root,B.lensRadius,2,[bx,B.lensY,bz],glass,'y');
 const sy=B.lensY+B.lensFocalMm;carriage(sy);
 for(const dx of [-40,40])cylinder(root,6,72,[bx+dx,sy+14,76],m.metal);
 box(root,[112,28,80],[bx,sy+15,bz+8],dark);
 const target=texture(1400,1000,()=>{}),targetFace=panel(root,[110,78],[bx,sy,bz+8],target,'y');
 if(targetFace)targetFace.castShadow=false;
 const data=h.terminal(root,[1105,276,79],dark);
 h.cable(root,[[bx+58,sy+15,bz],[736,474,100],[832,389,33],[1105,337,44],data],m.rubber,2.3);
 const beams=Array.from({length:24},()=>{
  const mat=new THREE.MeshBasicMaterial({color:'#ff553c',transparent:true,opacity:.3,depthWrite:false});
  const o=stage.mesh(root,new THREE.CylinderGeometry(.13,.13,1,8),mat);o.castShadow=false;o.receiveShadow=false;o.userData.ignoreRay=true;return o;
 });
 function segment(i,a,b,power){
  const o=beams[i];o.visible=power>1e-5;if(!o.visible)return;
  const av=new THREE.Vector3(...a),bv=new THREE.Vector3(...b),delta=bv.clone().sub(av);
  o.position.copy(av.add(bv).multiplyScalar(.5));o.scale.y=delta.length();
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());o.material.opacity=.4*Math.sqrt(power);
 }
 const point=p=>[bx+p[0],cy+p[1],bz];
 function update(d,angleDeg){
  rotor.rotation.z=radians(angleDeg);
  crystalMount.rotation.z=radians(d.scene.crystalYawDeg-angleDeg);
  beams.forEach(o=>o.visible=false);
  segment(0,[bx,ly+len/2+4,bz],point(d.scene.entry),d.laser?1:0);
  segment(1,point(d.scene.entry),point(d.scene.middle),d.laser?1:0);
  for(const [j,o] of d.scene.orders.entries()){
   const lens=[bx+o.lensX,B.lensY,bz],focus=[bx+o.focusX,sy,bz];
   segment(2+3*j,point(d.scene.middle),point(o.exit),o.powerMw);
   segment(3+3*j,point(o.exit),lens,o.powerMw);
   segment(4+3*j,lens,focus,Math.abs(o.lensX)<=B.lensRadius?o.powerMw:0);
  }
  if(target){
   const c=target.canvas.getContext('2d'),w=c.canvas.width,ht=c.canvas.height,ppm=w/110,axis=ht*(.5+8/78);
   c.fillStyle='#dce5dc';c.fillRect(0,0,w,ht);c.textAlign='center';c.textBaseline='middle';c.fillStyle='#24454d';
   for(const [i,[lo,hi]] of B.detector.windows.entries()){
    c.fillStyle='#14232b';c.fillRect(w/2+lo*ppm,axis-4*ppm,(hi-lo)*ppm,8*ppm);
    c.fillStyle='#24454d';c.font='40px monospace';c.fillText(String(i+1),w/2+(lo+hi)/2*ppm,axis+8*ppm);
   }
   for(const o of d.scene.orders){
    if(o.powerMw<1e-5||Math.abs(o.lensX)>B.lensRadius||!B.detector.windows.some(([l,r])=>o.focusX>=l&&o.focusX<=r))continue;
    const x=w/2+o.focusX*ppm,grad=c.createRadialGradient(x,axis,0,x,axis,ppm*.45);
    grad.addColorStop(0,`rgba(255,210,124,${Math.sqrt(o.powerMw)})`);grad.addColorStop(.2,`rgba(255,64,35,${Math.sqrt(o.powerMw)})`);grad.addColorStop(1,'rgba(255,50,20,0)');
    c.fillStyle=grad;c.fillRect(x-ppm*.45,axis-ppm*.45,ppm*.9,ppm*.9);
   }
   target.texture.needsUpdate=true;
  }
 }
 return {rotor,crystalMount,bearing,stops,beams,update};
}
