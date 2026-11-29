// Millimetre instrument geometry; all dimensions are documented in sources/.
import * as THREE from './lib3d/vendor/three.module.js';
export {JAW_BOTTOM,JAW_TOP,SUPPORT} from './mechanical_dimensions.js';
export function jawOutline(sign=1) {
  // Straight lapped measuring edge, relieved throat and curved tapered back.
  return [[0,18],[0,50],[-2.2,50],[-3.8,46],[-5.4,35],[-8.8,22],[-9.5,18]].map(([x,y])=>[sign*x,y]);
}
export function profileGeometry(points,depth=6,bevel=.18) {
  const shape=new THREE.Shape();points.forEach(([x,y],i)=>i?shape.lineTo(x,y):shape.moveTo(x,y));shape.closePath();
  const g=new THREE.ExtrudeGeometry(shape,{depth:depth-2*bevel,bevelEnabled:true,bevelSize:bevel,bevelThickness:bevel,bevelSegments:3,steps:1});
  g.translate(0,0,-depth/2+bevel);return g;
}
export function knurlGeometry(radius,height) {
  const vertices=[],indices=[],N=128,M=16;
  for(let j=0;j<=M;j++)for(let i=0;i<=N;i++){
    const a=i/N*Math.PI*2,z=(j/M-.5)*height;
    const diamond=Math.abs(Math.sin(a*24+j/M*Math.PI*4)*Math.sin(a*24-j/M*Math.PI*4));
    const edge=Math.min(1,j/2,(M-j)/2),r=radius-.22+edge*.22+edge*.15*diamond;
    vertices.push(r*Math.cos(a),r*Math.sin(a),z);
  }
  for(let j=0;j<M;j++)for(let i=0;i<N;i++){const k=j*(N+1)+i;indices.push(k,k+1,k+N+2,k,k+N+2,k+N+1);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.setIndex(indices);g.computeVertexNormals();return g;
}
