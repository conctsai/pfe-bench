import * as THREE from './lib3d/vendor/three.module.js';

// A metal face with actual recessed V-sided graduations, not an overlaid ruler.
// Carrier and cuts share the same mechanical slider displacement. Their
// relative offset is a fixed engraving calibration, not a separate reading.
export function engravedScale(parent,{min,max,pitch,y0,y1,z,left,right,vernier,face,ink}) {
  const surface=new THREE.BufferGeometry(),cuts=new THREE.BufferGeometry();
  const top=new THREE.Mesh(surface,face),bottom=new THREE.Mesh(cuts,ink);
  top.receiveShadow=false;bottom.receiveShadow=false;parent.add(top,bottom);
  function update(offset,carrier,width) {
    const vertices=[],grooves=[];
    function quad(dst,a,b,c,d){dst.push(...a,...b,...d,...b,...c,...d);}
    function rect(dst,x0,x1,a,b,h){if(x1>x0&&b>a)quad(dst,[x0,a,h],[x1,a,h],[x1,b,h],[x0,b,h]);}
    for(let i=min;i<=max;i++){
      const x=offset+i*pitch,l=i===min?carrier+left:x-pitch/2,r=i===max?carrier+right:x+pitch/2;
      const a=vernier?y0:(i%10===0?5.3:i%5===0?6.5:7.6),b=vernier?(i%5===0?11.7:11.1):y1;
      const w=Math.min(width,pitch*.8)/2,inner=w*.8,depth=.003;
      rect(vertices,l,r,y0,a,z);rect(vertices,l,r,b,y1,z);
      rect(vertices,l,x-w,a,b,z);rect(vertices,x+w,r,a,b,z);
      // Slightly sloping walls and a dark etched bottom; there is no metal face
      // spanning the incision. Both ruler planes remain exactly 0.3 mm apart.
      quad(grooves,[x-w,a,z],[x-inner,a,z-depth],[x-inner,b,z-depth],[x-w,b,z]);
      rect(grooves,x-inner,x+inner,a,b,z-depth);
      quad(grooves,[x+inner,a,z-depth],[x+w,a,z],[x+w,b,z],[x+inner,b,z-depth]);
    }
    for(const [g,v] of [[surface,vertices],[cuts,grooves]]){
      const old=g.getAttribute('position');
      if(old&&old.array.length===v.length){old.array.set(v);old.needsUpdate=true;}
      else g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));
      g.computeVertexNormals();g.computeBoundingSphere();
    }
  }
  return {update,destroy(){surface.dispose();cuts.dispose();}};
}
