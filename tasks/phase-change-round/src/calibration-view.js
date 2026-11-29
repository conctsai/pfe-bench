import {THREE,cameraFor} from '../shared/stage.js';
// Author-reference reading adapter, not an evaluator tool or procedure gate.
// Each value set is exactly the set printed on one native panel. Readings
// are acquired anew from the CURRENT rendered view, never from a cache of a
// different panel. Build-only tests use the identical plane geometry.
export function calibrationPresenter(stage,state){
  const entries=new Map();let presented=null;
  function panel(scope,size,pos,texture,values,glyphHeight){
    let object=stage.panel(stage.root,size,pos,texture,'y');
    if(!object){object=stage.mesh(stage.root,new THREE.PlaneGeometry(...size),stage.materials.white,pos);object.rotation.x=Math.PI/2;}
    entries.set(scope,{object,size,values:structuredClone(values),glyphHeight});return object;
  }
  const shown=o=>{for(let p=o;p;p=p.parent)if(!p.visible||p.userData.ignoreRay)return false;return true;};
  function read(scope){
    const entry=entries.get(scope);
    if(!entry||!presented||presented.step!==state.action_index)throw Error('Calibration panel not currently presented');
    const {object,size,glyphHeight}=entry,camera=cameraFor(presented.view),ray=new THREE.Raycaster();
    const normal=new THREE.Vector3(0,0,1).transformDirection(object.matrixWorld);
    const centre=object.getWorldPosition(new THREE.Vector3());
    if(normal.dot(camera.position.clone().sub(centre).normalize())<.4)throw Error('Calibration face not visible');
    let minGlyphPixels=Infinity;
    for(const u of [-.48,-.24,0,.24,.48])for(const v of [-.47,-.24,0,.24,.47]){
      const p=object.localToWorld(new THREE.Vector3(u*size[0],v*size[1],0));
      const ndc=p.clone().project(camera);
      if(Math.abs(ndc.x)>.99||Math.abs(ndc.y)>.99||ndc.z<-1||ndc.z>1)throw Error('Calibration panel outside image');
      const glyph=object.localToWorld(new THREE.Vector3(u*size[0],v*size[1]+glyphHeight,0)).project(camera);
      minGlyphPixels=Math.min(minGlyphPixels,Math.hypot((glyph.x-ndc.x)*640,(glyph.y-ndc.y)*360));
      ray.setFromCamera(new THREE.Vector2(ndc.x,ndc.y),camera);
      const first=ray.intersectObject(stage.root,true).find(h=>shown(h.object));
      if(first?.object!==object)throw Error('Calibration panel occluded');
    }
    if(minGlyphPixels<11)throw Error('Calibration lettering below native reading size');
    return {values:structuredClone(entry.values),acquisition:{scope,step:presented.step,
      view:structuredClone(presented.view),minGlyphPixels:Number(minGlyphPixels.toFixed(2))}};
  }
  return {panel,read,present(view){presented={view:structuredClone(view),step:state.action_index};}};
}
