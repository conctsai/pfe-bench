import {THREE} from '../shared/stage.js';
import {G} from './geometry.js';

// Actual thin annular-sector prisms: radial stripe and aperture boundaries
// coincide with the angular-overlap calibration. No screen-space mask.
export function sectorGeometry(inner,outer,centre,width,thickness,segments=8) {
 const p=[],ix=[];
 for(let i=0;i<=segments;i++) {
  const a=centre-width/2+width*i/segments;
  for(const [r,z] of [[inner,-thickness/2],[outer,-thickness/2],[outer,thickness/2],[inner,thickness/2]])
   p.push(r*Math.cos(a),r*Math.sin(a),z);
  if(i<segments)for(let k=0;k<4;k++) {
   const a0=4*i+k,b0=4*i+(k+1)%4;
   ix.push(a0,b0+4,b0,a0,a0+4,b0+4);
  }
 }
 ix.push(0,1,2,0,2,3);
 const e=4*segments;ix.push(e,e+2,e+1,e,e+3,e+2);
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
 g.setIndex(ix);g.computeVertexNormals();return g;
}
export function makeBinaryTrack(stage,rotor,radius,z) {
 const e=G.encoder,r=radius-5,group=new THREE.Group();group.name='binary-reflective-track';rotor.add(group);
 const dark=stage.mat('#303030',0,.65),bright=stage.mat('#e6e6e6',0,.65);
 stage.ring(group,r-e.trackWidthMM/2,r+e.trackWidthMM/2,.06,[0,0,z],dark,'z');
 for(let n=0;n<e.periods;n++) {
  const mesh=stage.mesh(group,sectorGeometry(r-e.trackWidthMM/2,r+e.trackWidthMM/2,
   2*Math.PI*n/e.periods,e.brightWidthDeg*Math.PI/180,.02),bright);
  mesh.position.z=z+.04;
 }
 return group;
}
export function makeAperture(stage,frame,radius,channel,z,material) {
 const e=G.encoder,r=radius-5;
 const centre=Math.PI-(channel==='B'?e.separationDeg/e.periods:0)*Math.PI/180;
 const width=e['aperture'+channel+'_Deg']*Math.PI/180;
 const mesh=stage.mesh(frame,sectorGeometry(r-e.apertureRadialMM/2,r+e.apertureRadialMM/2,centre,width,.30),material);
 mesh.position.z=z;mesh.name='optical-aperture-'+channel;return mesh;
}
