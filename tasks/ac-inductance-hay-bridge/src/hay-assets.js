import {THREE} from '../shared/stage.js';

export function sectionalWinding(stage,parent,position) {
 const {cylinder,ring,mat}=stage;
 const body=new THREE.Group();body.position.set(...position);parent.add(body);
 body.name='sectional-winding';
 const former=mat('#b5bbb8',.1,.62),copper=mat('#bb7351',.82,.3);
 cylinder(body,11.8,156,[0,0,0],former,'x');
 for(const x of [-78,78])ring(body,11.8,15.8,2,[x,0,0],former);
 const turns=new THREE.InstancedMesh(new THREE.TorusGeometry(13.4,.5,8,48),copper,128);
 const transform=new THREE.Object3D();
 for(let layer=0;layer<2;layer++)for(let i=0;i<64;i++) {
  transform.position.set(-68+i*2.15,0,0);
  transform.rotation.set(0,Math.PI/2,0);
  transform.scale.setScalar(1+layer*.085);transform.updateMatrix();
  turns.setMatrixAt(layer*64+i,transform.matrix);
 }
 turns.name='enamelled-turns';turns.castShadow=true;turns.receiveShadow=true;body.add(turns);
 for(const [name,inner,outer,color,opacity]of [
  ['inner-insulation',11.95,12.3,'#d2d8d3',.35],
  ['interlayer-film',13.92,13.98,'#9abf9d',.4],
  ['outer-insulation',15.15,15.3,'#76a79b',.23]
 ]) {
  const material=mat(color,0,.42);
  material.transparent=true;material.opacity=opacity;material.depthWrite=false;
  const shape=new THREE.Shape();shape.absarc(0,0,outer,0,2*Math.PI,false);
  const bore=new THREE.Path();bore.absarc(0,0,inner,0,2*Math.PI,true);shape.holes.push(bore);
  const geometry=new THREE.ExtrudeGeometry(shape,{depth:145,bevelEnabled:false,curveSegments:48});
  geometry.translate(0,0,-72.5);geometry.rotateY(Math.PI/2);
  const sleeve=new THREE.Mesh(geometry,material);sleeve.name=name;body.add(sleeve);
 }
 return body;
}
