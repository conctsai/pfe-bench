// Scanning Hg apparatus only. Mechanical geometry is in mm, optical travel in nm.
export const G=Object.freeze({
 c:299792458, n:1.000277, lambdaAir:546.075e-9, gapMm:10.000,
 reflectivity:.94, linewidthHz:1.0e8,
 piezoNmPerV:8, electrostrictionPerV:.00055, maxHV:100,
 travelNm:900, sensorGapNm:10000, sensorAreaM2:4e-6,
 massKg:.008, springNPerM:200000, dampingRatio:.75, driverTau:.003,
 currentTau:.14, fieldTau:.055, hallTau:.045, lampTau:.6, detectorTau:.0007,
 dt:.0005, forwardFraction:.85, adcMax:4095, adcVolts:5,
 photonPowerW:.5e-9, quantumEfficiency:.18, multiplication:1e5, transimpedance:1e6,
 beamY:175, beamZ:112, mirrorX:455, mirrorRadius:18, poleGap:28,
 hallPoint:[130,184,112], sourcePoint:[130,175,112], detectorPoint:[610,175,112],
 bench:{size:[1140,680,24],center:[555,0,-12]},
 controls:{
  lamp:{point:[62,-133,94],type:'press',label:'LAMP'},
  magnet:{point:[123,-133,94],type:'press',label:'MAGNET'},
  reverse:{point:[184,-133,94],type:'press',label:'REVERSE'},
  current:{point:[235,-165,96],min:0,max:2,perTurn:.2,label:'CURRENT / A'},
  bias:{point:[375,-100,96],min:0,max:95,perTurn:5,label:'BIAS / V'},
  span:{point:[462,-100,96],min:5,max:95,perTurn:5,label:'SPAN / V'},
  period:{point:[550,-100,96],min:2,max:10,perTurn:1,label:'PERIOD / s'},
  run:{point:[380,-180,94],type:'press',label:'RUN / STOP'},
  clear:{point:[442,-180,94],type:'press',label:'CLEAR'},
  analyzer:{point:[535,-180,96],min:0,max:90,perTurn:30,label:'ANALYZER / deg'},
  cursorA:{point:[765,-160,112],min:0,max:900,perTurn:20,label:'CURSOR A / nm'},
  cursorB:{point:[888,-160,112],min:0,max:900,perTurn:20,label:'CURSOR B / nm'},
  gain:{point:[1012,-160,112],min:.5,max:3,perTurn:.5,label:'PMT GAIN'}
 },
 panels:{field:[160,-28,96.2],drive:[470,-7,96.2],scope:[875,13,112.2],conditions:[760,287,2.2]},
});
export const FRONT={horizontal:6,vertical:64,zoom:.95,target:[555,0,65]};
const close=(target,zoom,vertical=82,horizontal=0)=>({horizontal,vertical,zoom,target:[...target]});
export const fieldView=()=>close([160,-74,96],3.1);
export const driveView=()=>close([470,-77,96],3.0);
export const scopeView=()=>close([875,-23,112],2.4);
export const conditionsView=()=>close([760,287,3],2.05,85);
export const opticalView=()=>close([365,175,103],1.85,36,25);

export function mechanicalAudit(s){
 const clearances={
  mirror_gap_mm:G.gapMm+s.displacementNm*1e-6,
  piezo_lower_stop_mm:s.displacementNm*1e-6,
  piezo_upper_stop_mm:(G.travelNm-s.displacementNm)*1e-6,
  capacitive_sensor_clearance_mm:(G.sensorGapNm-s.displacementNm)*1e-6,
  lamp_pole_clearance_mm:G.poleGap/2-5,
  hall_pole_clearance_mm:G.poleGap/2-.25,
  lamp_hall_clearance_mm:184-175-2-5,
  mirror_mount_radial_clearance_mm:.4,
  knob_panel_clearance_mm:96-3.5-91.2,
 };
 const penetration=Math.max(0,...Object.values(clearances).map(x=>-x));
 return {...clearances,max_penetration:penetration,
  max_recorded_penetration:Math.max(s.maxRecordedPenetration??0,penetration),
  stop_contacts:s.stopContacts??0,
  model:'Constrained axial piezo mass/spring/damper with inelastic end stops; fixed transverse optical rail and uniform pole gap'};
}
