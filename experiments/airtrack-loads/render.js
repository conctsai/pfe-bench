import {THREE,project} from '../shared/stage.js';
import {DOCK_X,HANGER,TRAY_SOLIDS,PLATE_SECTIONS,plateVertices} from './geometry.js';

function prismGeometry(height){
 const vertices=[],triangles=[];
 for(const polygon of PLATE_SECTIONS){
  const start=vertices.length/3,n=polygon.length;
  for(const p of plateVertices(polygon,height))vertices.push(...p);
  for(let i=1;i<n-1;i++){
   triangles.push(start,start+i+1,start+i);
   triangles.push(start+n,start+n+i,start+n+i+1);
  }
  for(let i=0;i<n;i++){
   const a=start+i,b=start+(i+1)%n;
   triangles.push(a,b,b+n,a,b+n,a+n);
  }
 }
 const geo=new THREE.BufferGeometry();
 geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
 geo.setIndex(triangles);
 const meshGeometry=geo.toNonIndexed();
 geo.dispose();
 meshGeometry.computeVertexNormals();
 return meshGeometry;
}

export function makeLoadFixture(stage,h,track,hanger,s,local){
 const {root,materials:m,box,cylinder,ring,register,mesh}=stage;
 const brass=new THREE.MeshStandardMaterial({color:'#c5a45d',roughness:.4,metalness:.68});
 const finish=new THREE.MeshStandardMaterial({color:'#9b8c65',roughness:.34,metalness:.73});
 for(const part of TRAY_SOLIDS)box(root,part.size,part.pos,m[part.material]);
 for(const [x,z] of [[1061,92.7],[1143,92.7]])for(const y of [-132,-112])stage.bolt(root,[x,y,z],2.2);
 cylinder(hanger,HANGER.radius,HANGER.baseHeight,[0,0,HANGER.baseTop-HANGER.baseHeight/2],m.steel);
 cylinder(hanger,HANGER.stemRadius,HANGER.stemTop-HANGER.baseTop,[0,0,(HANGER.stemTop+HANGER.baseTop)/2],m.steel);
 const eye=ring(hanger,1.6,3.3,2,[0,0,24],m.metal,'z');
 eye.rotation.x=Math.PI/2;
 const badge=box(hanger,[30,1.4,7],[0,-18.5,HANGER.baseTop+1],m.black);
 badge.rotation.x=.06;
 h.print(hanger,`${(s.ballast.baseMass*1000).toFixed(2)} g`,[27,5.2],[0,-19.25,HANGER.baseTop+1],'#f2eed8','y');
 const weights=s.ballast.weights.map((w,i)=>{
  const group=new THREE.Group();
  root.add(group);
  mesh(group,prismGeometry(w.height),i?brass:finish);
  h.print(group,`${(w.mass*1000).toFixed(2)} g`,[19,4.8],[0,-10,w.height/2+.045],'#222a2c');
  register(w.id,group,['pick']);
  return {w,group};
 });
 box(track,[29,14,22],local([DOCK_X,-54,259]),m.black);
 box(track,[38,18,6],local([DOCK_X,-48,245]),m.blue);
 const pad=box(track,[21,4,11],local([DOCK_X,-49,259]),m.rubber);
 const button=cylinder(track,8,5,local([DOCK_X,-64,259]),m.metal,'y');
 register('brake',button,['press']);
 h.print(track,'140',[20,7],local([DOCK_X,-61.1,272]),'#e2eeed','y');
 return {
  update(){
   pad.position.y=s.ballast.braked?-44:-49;
   button.position.y=s.ballast.braked?-62:-64;
   for(const {w,group} of weights){
    group.position.set(...w.position);
    group.rotation.z=w.yaw;
   }
  },
  controlPoint(id,view){
   const w=s.ballast.weights.find(weight=>weight.id===id);
   if(!w)return null;
   const point=project(view,[w.position[0]+9*Math.sin(w.yaw),w.position[1]-9*Math.cos(w.yaw),w.position[2]+w.height/2+.02]);
   return stage.hit(point.x,point.y)?.id===id?point:null;
  }
 };
}
