// Render only geometry already computed by the dynamic support model.
import {THREE} from '../shared/stage.js';
export function dynamicPlaten(stage,parent,shape,material) {
 const geometry=new THREE.BufferGeometry(),object=stage.mesh(parent,geometry,material);
 object.position.z=28; // local top offsets retain sub-micrometre mesh motion
 object.userData.component='dynamic-platen';
 function update(s) {
  const x=s.xEdges,y=s.yEdges,N=x.length,vertices=[];
  const top=(i,j)=>[x[i],y[j],s.heights[j*N+i]-28],bottom=(i,j)=>[x[i],y[j],-28];
  const tri=(a,b,c)=>vertices.push(...a,...b,...c);
  const quad=(a,b,c,d)=>{tri(a,b,c);tri(b,d,c);};
  for(let j=0;j<y.length-1;j++)for(let i=0;i<N-1;i++) {
   quad(top(i,j),top(i+1,j),top(i,j+1),top(i+1,j+1));
   quad(bottom(i,j+1),bottom(i+1,j+1),bottom(i,j),bottom(i+1,j));
  }
  for(let i=0;i<N-1;i++) {
   quad(bottom(i,0),bottom(i+1,0),top(i,0),top(i+1,0));
   const j=y.length-1;quad(bottom(i+1,j),bottom(i,j),top(i+1,j),top(i,j));
  }
  for(let j=0;j<y.length-1;j++) {
   quad(bottom(0,j+1),bottom(0,j),top(0,j+1),top(0,j));
   quad(bottom(N-1,j),bottom(N-1,j+1),top(N-1,j),top(N-1,j+1));
  }
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.computeVertexNormals();geometry.computeBoundingBox();geometry.computeBoundingSphere();
 }
 update(shape);return {object,update};
}
export function renderedPlateHeight(shape,x,y) {
 const ex=shape.xEdges,ey=shape.yEdges;let i=0,j=0;
 while(i<ex.length-2 && x>ex[i+1])i++;while(j<ey.length-2 && y>ey[j+1])j++;
 const u=(x-ex[i])/(ex[i+1]-ex[i]),v=(y-ey[j])/(ey[j+1]-ey[j]),N=ex.length;
 const at=(a,b)=>shape.heights[b*N+a];
 return u+v<=1?(1-u-v)*at(i,j)+u*at(i+1,j)+v*at(i,j+1)
  :(u+v-1)*at(i+1,j+1)+(1-u)*at(i,j+1)+(1-v)*at(i+1,j);
}
