// Beam splitter and image plane in source-head coordinates, in millimetres.
export const RETURN_HEAD=Object.freeze({
 objectX:31.1,
 splitterX:73,
 splitterWidth:48,
 splitterHeight:42,
 screenSize:34,
 pupil:6,
 pinhole:.065
});
export const SOURCE_CARRIER={size:[132,82,16],offset:30};
export const MIRROR={radius:23,inner:26.2,outer:32,face:-2.2,
 carrierRadius:24.3,gimbalInner:24.8,gimbalOuter:25.7,
 tiltLimit:2};
export const mirrorLead=s=>s.instrument.mount==='fine'?.08:.24;
export const SCREEN_DISTANCE=RETURN_HEAD.splitterX-RETURN_HEAD.objectX;
export const screenPosition=source=>[source.x+RETURN_HEAD.splitterX,source.y-SCREEN_DISTANCE,source.z];
export const RETURN_VIEW={horizontal:13,vertical:24,zoom:1.08,target:[423,0,94]};
