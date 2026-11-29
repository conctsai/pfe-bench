import {THREE} from '../shared/stage.js';

// Real rectangular opening. The optional downstream flare makes the front plane
// the unique optical limiting rectangle; no unmodelled parallel-wall vignetting.
// Local X is beam/receiver-normal, Y tangential, Z vertical. Dimensions in mm.
export function rectangularAperture(stage, parent, {name, position, width, height,
 outerWidth, outerHeight, thickness, flare = 0, material}) {
 if (!(width > 0 && height > 0 && thickness > 0 && outerWidth > width + 2*thickness*flare &&
       outerHeight > height + 2*thickness*flare && flare >= 0)) throw Error('Invalid aperture hardware');
 const vertices = [], indices = [];
 const corners = (x,w,h) => [[x,-w/2,-h/2],[x,w/2,-h/2],[x,w/2,h/2],[x,-w/2,h/2]];
 const points = [...corners(0,outerWidth,outerHeight), ...corners(0,width,height),
  ...corners(thickness,outerWidth,outerHeight), ...corners(thickness,width+2*thickness*flare,height+2*thickness*flare)];
 points.forEach(p=>vertices.push(...p));
 const quad=(a,b,c,d)=>indices.push(a,b,c,a,c,d);
 for(let i=0;i<4;i++) {
  const j=(i+1)%4;
  quad(i,4+i,4+j,j);                 // front annulus, inward-facing -X
  quad(8+i,8+j,12+j,12+i);           // back annulus
  quad(i,j,8+j,8+i);                 // exterior wall
  quad(4+i,12+i,12+j,4+j);           // aperture wall, flared downstream if requested
 }
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
 geometry.setIndex(indices); geometry.computeVertexNormals();
 const mesh=stage.mesh(parent,geometry,material,position); mesh.name=name;
 return mesh;
}
