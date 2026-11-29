// Explicit engineering construction, not a manufacturer certificate.
// Dimensions mm, conductivity W/(m K), bulk resistivity ohm m.
// Pads are 1-micron inlays flush with the dielectric support face, never
// protrusions into a metallic hotplate. Feedthrough bores are disjoint.
export const DIELECTRIC={heaterThickness:.60,cellThickness:.20,k:20,rhoMin:1e12};
export const DOCK={travel:.6,tip:.6,bore:.7,pinLength:1.6,centreRadius:3.5,
  returnInner:6,returnOuter:16,returnX:10,padZ:0,inlayThickness:.001};
export const dielectricResistanceArea=()=>
  (DIELECTRIC.heaterThickness+DIELECTRIC.cellThickness)*1e-3/DIELECTRIC.k;
export const pairConductancePerArea=h=>1/(1/h+dielectricResistanceArea());
