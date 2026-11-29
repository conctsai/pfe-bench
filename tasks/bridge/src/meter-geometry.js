// Meter bridge. All scene/travel dimensions are millimetres, Z up.
const freeze = o => { if(o && typeof o === 'object'){Object.values(o).forEach(freeze);Object.freeze(o);}return o; };
export const MB = freeze({
 lengthMm:1000, travelMinMm:20, travelMaxMm:980,
 standardOhm:100, standardLeadOhm:.001, unknownLeadOhm:.001,
 wireDiameterMm:.4, resistivityOhmM:4.8e-7, alphaPerK:2e-5,
 endOhm:[.0003,.0003], ambientK:293.15, densityKgM3:8400,
 heatCapacityJKgK:390, convectionWM2K:18,
 emfV:1.5, sourceOhm:15, capacitorF:.0022,
 coilOhm:120, protectionOhm:10000, fullScaleUA:25,
 fullScaleAngle:50*Math.PI/180, needleLimit:1.04,
 inertiaKgM2:1.5e-8, naturalFrequency:11, dampingRatio:.75,
 meterResolutionUA:.1, lengthResolutionMm:.1,
 traversePitchMm:50, finePitchMm:1, fineMinMm:-10, fineMaxMm:10,
 carriageMassKg:.18, driveStiffnessNM:250, driveDampingNSM:14, driveForceN:2.8,
 probeUpMm:2.4, probeOvertravelMm:.4, probeMassKg:.008,
 probeStiffnessNM:160, probeDampingNSM:2.27, contactSpringNPerMm:.5,
 zeroPerTurn:.2,
 wire:{a:[-500,78,50],b:[500,78,50]},
 board:{size:[1140,400,36],center:[0,120,24]},
 railY:-46,railZ:53,carriageWidth:60,
 ruler:{size:[1020,52],center:[0,8,44.1]},
 controls:{traverse:[-455,-229,72],fine:[-325,-229,72],zero:[-20,-321,91],power:[285,-234,70],protect:[415,-234,70]},
 meter:{pivot:[-20,-261,88.4],needleLength:101,face:[-20,-209,87.2]},
});
export const METER_FRONT=freeze({horizontal:0,vertical:63,zoom:.86,target:[0,-5,40]});
export const meterView=()=>({horizontal:0,vertical:82,zoom:3.8,target:[-20,-230,88]});
export const wireView=()=>({horizontal:0,vertical:82,zoom:1.2,target:[0,95,43]});
export const standardView=()=>({horizontal:0,vertical:76,zoom:3.7,target:[270,238,76]});
export const driveView=()=>({horizontal:0,vertical:74,zoom:3.6,target:[-385,-226,71]});
export const contactView=s=>({horizontal:0,vertical:82,zoom:6.5,target:[s.positionMm-500+43,35,45]});
export const sideView=s=>({horizontal:15,vertical:30,zoom:5.5,target:[s.positionMm-500,19,63]});
