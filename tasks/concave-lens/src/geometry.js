// Millimetres. The rear post is a fixed solid column; the bored collar and
// cantilever slide along it. No shaft changes length or enters the optical head.
export const MOUNT = Object.freeze({
  minZ:102,maxZ:155,postY:82,postRadius:5,postBottom:42,
  collarInner:5.15,collarOuter:9,collarHeight:6,
  plate:[28,63,4],arm:[20,82,4],armY:33,
  foot:[28,104,16],footY:40,stem:[17,20,4],
});
export const isImagingTask=s=>['lens','concave-lens','autocollimation'].includes(s.task);
export const PINHOLE_RADIUS=.0125;
export const DIAPHRAGM_X=-7;
export const glassFor=(s,id)=>id==='concave'?s.negativeGlass:s.glass;
export const opticalHead=d=>({...d,z:d.z+(d.withdrawal??0)});
// Native rail cursors are placed beneath these actual optical surfaces.
export function opticalPlaneOffset(s,id){
  if(s.task==='autocollimation'&&id==='lens')return -s.glass.thickness/2;
  return id==='source'?31.1:['screen','intermediate'].includes(id)?(isImagingTask(s)?-3.1:-29.5):0;
}
export function mountGeometry(s,id){
  const circular=['lens','concave','polarizer','analyzer','mirror'].includes(id);
  const radius=['lens','concave'].includes(id)?glassFor(s,id).aperture+7:id==='mirror'?32:38;
  const headHalfHeight=id==='source'?32:['screen','intermediate'].includes(id)?(isImagingTask(s)?45:24):radius;
  // Circular fixed housings have a 1 mm welded saddle engagement. Its upper
  // face still clears the rotating inner ring and every optical aperture.
  const stemTop=-headHalfHeight+(circular?1:0);
  const stemZ=stemTop-MOUNT.stem[2]/2;
  const plateZ=stemTop-MOUNT.stem[2]-MOUNT.plate[2]/2;
  const armZ=plateZ-MOUNT.plate[2]/2-MOUNT.arm[2]/2;
  return {headHalfHeight,stemZ,plateZ,armZ,postTop:MOUNT.maxZ+armZ+6,
    rotorRadius:id==='polarizer'||id==='analyzer'?34:null};
}
export function withdrawalGeometry(s,id){
 const radius=mountGeometry(s,id).headHalfHeight;
 const guideY=radius+11,tabSize=[10,8,6],stopSize=[10,8,6];
 return {radius,stroke:120,tabSize,stopSize,tab:[12,guideY,0],
  stops:[[12,guideY,-6.01],[12,guideY,126.01]]};
}
export function mountClearances(s){
  return Object.values(s.devices).map(d=>{
    const g=mountGeometry(s,d.id),headHalfY=d.id==='source'?32.5:g.headHalfHeight;
    return {id:d.id,
      headToPost:MOUNT.postY-MOUNT.postRadius-d.y-headHalfY,
      armToBase:d.z+g.armZ-MOUNT.arm[2]/2-MOUNT.postBottom,
      collarToBase:d.z+g.armZ-MOUNT.collarHeight/2-MOUNT.postBottom,
      collarBore:MOUNT.collarInner-MOUNT.postRadius,
      postUpperEngagement:g.postTop-(d.z+g.armZ+MOUNT.collarHeight/2),
      rotorToSaddle:g.rotorRadius===null?null:-(g.stemZ+MOUNT.stem[2]/2)-g.rotorRadius,
      rotorRadialClearance:g.rotorRadius===null?null:34.1-g.rotorRadius,
    };
  });
}
