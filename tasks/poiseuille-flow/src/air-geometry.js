// trapped-air only. Native mechanical coordinates are mm, Z up.
const freeze=o=>{if(o&&typeof o==='object'){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
export const A=freeze({
 temperatureC:20, atmospherePa:101325, densityKgM3:998,
 viscosityRelativeTolerance:.04,
 outlet:{radiusMM:.250,lengthMM:200,outerMM:2.0,radiusUncertaintyMM:.0005,lengthUncertaintyMM:.2},
 feed:{radiusMM:.500,lengthMM:150,outerMM:2.2},
 side:{radiusMM:.750,lengthMM:260,leadMM:135,outerMM:2.5,initialXMM:60,areaUncertaintyMM2:.004},
 gas:{deadML:.0300,deadUncertaintyML:.0002,initialML:.350,minML:.200,maxML:.600,
  perTurnML:.050,speedMLPerS:.050,radiusMM:2,barrelMM:55,connectorMM:40,connectorRadiusMM:.45,
  volumeUncertaintyML:.001,ventResistancePaSPerML:20000},
 pump:{capacityML:10,radiusMM:6,barrelMM:96,initialML:10,
  rateMinMLMin:0,rateMaxMLMin:4.8,perTurnMLMin:.6,tauRunS:.6,tauStopS:.25,
  pressureLimitPa:32000,refillMLPerS:.30,sourceML:30,sourceRadiusMM:16,sourceHeightMM:55},
 junctionLiquidML:.020,
 resolution:{xMM:.1,volumeML:.0001,timeS:.1,gasML:.001,barometerKPa:.01,rateMLMin:.01},
 integrationStepS:.01,
 table:{size:[1160,650,28],center:[580,30,-14]},
 layout:{
  junction:[500,100,120],sideStart:[500,235,120],gasNose:[800,235,120],
  pumpNose:[350,100,120],source:[147,235,7],waste:[730,100,5],
  pumpBase:{center:[253,100,36],size:[278,82,60]},
  gasBase:{center:[880,235,36],size:[190,76,60]},
  controller:{center:[234,-130,54],size:[264,220,96],faceZ:102},
  gasController:{center:[922,-142,54],size:[218,194,96],faceZ:102},
  reader:{center:[577,-130,44],size:[266,210,76],faceZ:82},
  pumpScreen:[234,-82,107],gasScreen:[922,-107,107],
  meniscusScreen:[577,-78,87],barometerScreen:[577,-174,87],
  certificate:[953,36,7],
  controls:{rate:[154,-180,112],run:[236,-169,109.5],refill:[306,-169,109.5],zero:[271,-213,109.5],
   gas:[867,-196,112],vent:[979,-187,109.5]}
 }
});
export const AIR_FRONT=freeze({horizontal:6,vertical:51,zoom:1.02,target:[579,30,70]});
export const SIDE_AREA_MM2=Math.PI*A.side.radiusMM**2;
export const SIDE_CAPACITY_ML=SIDE_AREA_MM2*A.side.lengthMM/1000;
export const FIXED_LIQUID_ML=Math.PI*A.feed.radiusMM**2*A.feed.lengthMM/1000
 +Math.PI*A.outlet.radiusMM**2*A.outlet.lengthMM/1000
 +SIDE_AREA_MM2*A.side.leadMM/1000+A.junctionLiquidML;
export const gasVolumeML=(xMM,syringeML,auxGasML=0)=>syringeML+A.gas.deadML+SIDE_AREA_MM2*(A.side.lengthMM-xMM)/1000+auxGasML;

// A connected ungraduated chamber, with its own new connector (not the original
// calibrated 0.0300 mL union/vent stub). SI storage and native meshes use exactly
// the same bore volumes. End caps are outside these internal axial lengths.
export function auxiliaryGeometry(totalML) {
 if(!totalML)return null;
 const connectorRadiusMM=.6,connectorLengthMM=66,chamberRadiusMM=3;
 // The branch starts on the original bore axis. Subtract the half-cylinder
 // intersection already included in the ORIGINAL connector certificate, so
 // the new drilled T does not double-count connected gas. Integrate with z=r sin θ
 // to remove the endpoint square root; Simpson is smooth at both endpoints.
 const r=A.gas.connectorRadiusMM,R=connectorRadiusMM,n=256,h=Math.PI/n;
 let intersection=0;
 for(let i=0;i<=n;i++) {
  const theta=-Math.PI/2+i*h,c=Math.cos(theta),z=r*Math.sin(theta);
  const f=2*r*r*c*c*Math.sqrt(R*R-z*z);
  intersection+=(i===0||i===n?1:i%2?4:2)*f;
 }
 const jointOverlapMM3=intersection*h/3;
 const connectorML=(Math.PI*connectorRadiusMM**2*connectorLengthMM-jointOverlapMM3)/1000;
 return {connectorStart:[770,235,120],connectorEnd:[770,301,120],connectorRadiusMM,connectorLengthMM,jointOverlapMM3,
  chamberStart:[770,301,120],chamberRadiusMM,chamberLengthMM:(totalML-connectorML)*1000/(Math.PI*chamberRadiusMM**2)};
}
