// Millimetres; manufactured dimensions shared by the rendered enclosure and tests.
// A blind glass tube: inner floor -> solid full-diameter bottom -> outside wall.
export const WELL_BODY=Object.freeze({
 x:330,y:40,outerR:4,innerR:3.5,topZ:283,
 bottomZ:122.8,floorZ:122.9,seatZ:123,
 seatWidth:5.8,seatDepth:3.6,
 armLeft:342,armRight:465,armY:40,armZ:278,armDepth:12,armHeight:12,
 insertX:332.3,insertY:40,shaftR:.55,tipR:.8
});
export function closedWellProfile() {
 const b=WELL_BODY;
 return [[0,b.bottomZ],[b.outerR,b.bottomZ],[b.outerR,b.topZ],
  [b.innerR,b.topZ],[b.innerR,b.floorZ],[0,b.floorZ],[0,b.bottomZ]];
}
// Plausibility calculation for the retained effective digital bath-to-seat path.
// Explicit engineering assumptions, not a fitted or manufacturer-certified result.
// A thin glass window and bonded copper foil exchange heat with quiescent water.
export function closureThermalEstimate() {
 const b=WELL_BODY,A=b.seatWidth*b.seatDepth*1e-6;
 const glassThickness=(b.floorZ-b.bottomZ)*1e-3;
 const foilThickness=(b.seatZ-b.floorZ)*1e-3;
 const kGlass=1.1,kCu=400,hWater=397;
 const resistance=glassThickness/(kGlass*A)+foilThickness/(kCu*A)+1/(hWater*A);
 const glassVolume=Math.PI*b.outerR**2*1e-6*glassThickness;
 const copperVolume=A*foilThickness;
 const beadVolume=4*Math.PI*(1.1e-3)**3/3;
 // Effective oxide/glass bead density 4800 kg/m3, c=580 J/(kg K).
 const capacity=glassVolume*2230*830+copperVolume*8960*385+beadVolume*4800*580;
 return {areaM2:A,conductanceWPerK:1/resistance,capacityJPerK:capacity,
  glassThicknessM:glassThickness,foilThicknessM:foilThickness,
  assumedWaterFilmWPerM2K:hWater,assumedGlassWPerMK:kGlass};
}
