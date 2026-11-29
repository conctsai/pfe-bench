import {THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {WINDOW,traceWindow} from './window-optics.js';

export function makeWindowReceiver(stage,origin,axis,incident) {
 const {root,box,cylinder,ring,mesh,mat}=stage,hw=hardware(stage);
 const ex=axis.clone().cross(new THREE.Vector3(0,1,0)).normalize();
 const ey=axis.clone().cross(ex).normalize();
 const at=(x,y,z)=>origin.clone().addScaledVector(ex,x).addScaledVector(ey,y).addScaledVector(axis,z);
 const along=z=>at(0,0,z);
 const enamel=mat('#284f59',.45,.35),pale=mat('#d6dbd3',.3,.5),metal=mat('#8c9da4',.75,.3);
 // The cylindrical edge is blackened; only the two coated plane faces transmit.
 const glass=mat('#182328',.05,.65);
 const coat=mat('#91a5ae',.65,.2);coat.transparent=true;coat.opacity=.40;coat.side=THREE.DoubleSide;
 const c=along(WINDOW.entranceMM+WINDOW.thicknessMM/2);
 const body=mesh(root,new THREE.CylinderGeometry(WINDOW.radiusMM,WINDOW.radiusMM,WINDOW.thicknessMM,64,1,true),glass,c.toArray());
 body.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis);body.name='comparator-window-body';
 for(const [name,z] of [['front',WINDOW.entranceMM],['rear',WINDOW.entranceMM+WINDOW.thicknessMM]]) {
  const face=mesh(root,new THREE.CircleGeometry(WINDOW.radiusMM,64),coat,along(z).toArray());
  face.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),axis);face.name=`comparator-window-${name}`;
 }
 const mount=ring(root,WINDOW.radiusMM,4.2,.8,c.toArray(),metal,'z');
 mount.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),axis);
 mount.name='comparator-window-mount';
 const down=new THREE.Vector3(0,0,-1).addScaledVector(axis,axis.z).normalize();
 const foot=c.clone().addScaledVector(down,4.2);
 box(root,[1,1,foot.z-90],[foot.x,foot.y,(foot.z+90)/2],enamel);

 // The red receiver has an absorbing central coating directly on its plane.
 // It is not a floating obstruction and it does not mask the green channel.
 const sensorMat=mat('#163a40',.25,.25);sensorMat.side=THREE.DoubleSide;
 sensorMat.polygonOffset=true;sensorMat.polygonOffsetFactor=-1;sensorMat.polygonOffsetUnits=-1;
 const stopMat=mat('#080b0c',0,.9);stopMat.side=THREE.DoubleSide;
 stopMat.polygonOffset=true;stopMat.polygonOffsetFactor=-2;stopMat.polygonOffsetUnits=-2;
 const sensor=mesh(root,new THREE.CircleGeometry(5.7,64),sensorMat,along(WINDOW.detectorMM).toArray());
 sensor.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),axis);sensor.name='comparator-position-sensor';
 const stop=mesh(root,new THREE.CircleGeometry(WINDOW.stopRadiusMM,64),stopMat,along(WINDOW.detectorMM).toArray());
 stop.quaternion.copy(sensor.quaternion);stop.name='comparator-central-stop';

 for(const x of [826,1054])box(root,[3,4,8],[x,-44,85],metal);
 box(root,[244,1.5,28],[940,-46,68],pale);
 const label=(text,z,size=7)=>hw.print(root,text,[236,size],[940,-46.9,z],'#263a40','y');
 label(`MIRROR TO RX ${WINDOW.detectorMM.toFixed(3)} mm   GREEN RELAY f ${WINDOW.detectorMM.toFixed(3)} mm`,76);
 label(`WINDOW  t ${WINDOW.thicknessMM.toFixed(3)} mm   n ${WINDOW.index.toFixed(3)}   CLEAR DIA ${(2*WINDOW.radiusMM).toFixed(3)} mm`,68,6);
 label(`FACE R ${WINDOW.reflectance.toFixed(3)}    REF STOP DIA ${(2*WINDOW.stopRadiusMM).toFixed(3)} mm`,60,6);

 const rays=[];
 for(let i=0;i<WINDOW.maxOrders;i++) {
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array((2*WINDOW.maxOrders+5)*3),3));
  const material=new THREE.LineBasicMaterial({color:'#f26b3c',transparent:true});
  const line=new THREE.Line(geometry,material);line.frustumCulled=false;
  line.name=i===0?'comparator-reflection-ray':`comparator-ghost-ray-${i}`;
  root.add(line);rays.push(line);
 }
 function update(outgoing,power) {
  const den=outgoing.dot(axis),trace=traceWindow(outgoing.dot(ex)/den,outgoing.dot(ey)/den,WINDOW,true);
  const start=origin.clone().addScaledVector(incident,-11.5);
  for(let i=0;i<rays.length;i++) {
   const line=rays[i],order=trace.orders[i];line.visible=!!(power&&order);
   if(!order)continue;
   const points=[start,origin,...order.path.map(p=>at(...p))],attribute=line.geometry.attributes.position;
   points.forEach((p,j)=>attribute.setXYZ(j,p.x,p.y,p.z));attribute.needsUpdate=true;
   line.geometry.setDrawRange(0,points.length);
   line.material.opacity=Math.min(1,.9*WINDOW.sourceGain*order.power);
  }
 }
 function clearance() {
  // Continuous solid-cylinder bound to the mirror's Y-axis bearing, not just
  // a chief-ray test. Window axis and dimensions also have independent tests.
  const transverse=Math.hypot(axis.x,axis.z);
  return WINDOW.entranceMM*transverse-WINDOW.radiusMM*Math.sqrt(1-transverse**2)-3.7;
 }
 return {update,clearance};
}
