// New apparatus only. All lengths are mm; optical axis +X, Z up.
export const G = Object.freeze({
 design:'wire-diffraction', wavelengthNm:632.8, focalMm:500,
 beamRadiusMm:1.20, beamVerticalRadiusMm:3, powerW:.001,
 lensRadiusMm:60, lensThicknessMm:8,
 axisY:85, axisZ:155, sourceExitX:230, sourceClearRadiusMm:54, sourceMaxX:235, wireX:320, lensX:400,
 wireToLensMm:80, wireFrameHalfWidth:72, wireFrameHalfHeight:39,
 pixelMm:.0025, pixels:8192, pixelHeightMm:.2,
 receiverYawDeg:35, // fixed mechanical head mounting, independent of target RNG
 neutralDensity:1e-2, exposureS:.001, quantumEfficiency:.6,
 electronsPerADU:2, darkADU:16, maxADU:65535,
 focusMin:470, focusMax:530, focusPitch:2, focusSpeed:8,
 wireMin:-8, wireMax:8, wirePitch:.5, wireSpeed:4,
 cursorPitch:.05, cursorResolution:.0001,
 spans:Object.freeze([.64,1.28,2.56,5.12,10.24]),
 gains:Object.freeze([1,4,16]),
 monitor:Object.freeze([655,-200,91]), monitorSize:Object.freeze([390,236]),
 controls:Object.freeze({
  laser:[130,-151,41], focus:[290,-151,41], wire:[405,-151,41],
  cursorA:[564,-354,41], cursorB:[703,-354,41],
  span:[845,-354,41], gain:[921,-354,41]
 })
});
// Physical array coordinate s; the carriage encoder is the optical-axis
// intercept of this sloping face, not the face's closest point to the lens.
export function receiverCoordinates(s,focus,yaw=G.receiverYawDeg){
 const angle=yaw*Math.PI/180,c=Math.cos(angle),t=Math.sin(angle);
 return {axial:focus+s*t,transverse:s*c,cosine:c,sine:t};
}
export function receiverPoint(s,focus){
 const p=receiverCoordinates(s,focus);
 return [G.lensX+p.axial,G.axisY+p.transverse,G.axisZ];
}
export function guideReceiverIntersection(y,focus){
 const t=Math.tan(G.receiverYawDeg*Math.PI/180);
 const axial=(focus+t*y)/(1+t*y/G.focalMm);
 return [G.lensX+axial,G.axisY+y*(1-axial/G.focalMm),G.axisZ];
}
export const FRONT = {horizontal:20,vertical:43,zoom:.94,target:[505,-90,90]};
export const detectorView = () => ({horizontal:0,vertical:78,zoom:3.00,target:[655,-204,97]});
// Native display and both cursor handwheels in one manually reachable view.
export const measuringView = () => ({horizontal:0,vertical:78,zoom:2.40,target:[655,-223,72]});
export const controlsView = () => ({horizontal:0,vertical:78,zoom:1.50,target:[520,-234,57]});
export const calibrationView = () => ({horizontal:0,vertical:78,zoom:2.30,target:[260,-136,42]});
export const specimenView = () => ({horizontal:-55,vertical:20,zoom:6.5,target:[320,85,151]});
export const opticsView = () => ({horizontal:12,vertical:33,zoom:1.25,target:[575,85,31]});

// Assembly envelopes exclude intended fastened joints and bearings. The focus
// and transverse carriages are the only translating assemblies. Optical clear
// apertures and stops are shared with the renderer, not diameter-derived stops.
export function mechanicalAudit(s) {
 const gaps = {
  source_wire:G.wireX-32-G.sourceMaxX,
  source_beam:G.sourceClearRadiusMm-3*G.beamRadiusMm,
  wire_lens:G.lensX-31-(G.wireX+32),
  lens_detector:s.focus-24-31,
  focus_low:s.focus-G.focusMin, focus_high:G.focusMax-s.focus,
  wire_low:s.wireOffset-G.wireMin, wire_high:G.wireMax-s.wireOffset,
  frame_beam:62-3.5-Math.abs(s.wireOffset)-3*G.beamRadiusMm,
  clamp_beam:s.specimenMesh.length/2-3.5-3*G.beamVerticalRadiusMm,
  lens_beam:G.lensRadiusMm-3*G.beamRadiusMm,
  monitor_mount:G.axisY+s.wireOffset-77-(-78),
  cross_slide_main_rail:42-34,
 };
 const penetration=Math.max(0,...Object.values(gaps).map(x=>-x));
 return {mode:'bounded-servo-carriages + scalar Fresnel/Babinet',
  max_penetration:penetration, max_recorded_penetration:Math.max(s.maxPenetration??0,penetration),
  clearances_mm:gaps, optical_axis_mm:[G.axisY,G.axisZ],
  wire_to_lens_mm:G.wireToLensMm, lens_to_sensor_mm:s.focus,
  hard_stops_mm:{focus:[G.focusMin,G.focusMax],wire:[G.wireMin,G.wireMax]},
  time:s.time, frame_time:s.capture.time};
}
