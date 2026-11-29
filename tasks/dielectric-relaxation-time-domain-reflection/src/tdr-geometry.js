// The new fixture is a bulk-fluid five-rod termination, NOT the legacy disc.
// All mechanical coordinates / clearances are mm. Electrical model uses SI.
const freeze=o=>{if(o&&typeof o==='object'){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
export const TDR=freeze({
 design:'time-domain-reflection',
 epsilon0:8.8541878128e-12, z0Ohm:50, incidentV:1, periodS:.005,
 widthMinUs:.010, widthMaxUs:200, widthQuantumUs:.001, widthPitch:.5,
 amplitudeQuantumUv:.1, averageTimeS:.18, readyTimeS:1.8,
 referenceEps:2.50, backgroundEps:3.40,
 // This insulating emulsion has negligible DC transport on the pulse time scale.
 // The background permittivity is not publicly specified.
 rodRadiusMm:1.25, rodSpacingMm:9, rodLengthMm:60,
 rodXY:[[0,0],[9,0],[0,9],[-9,0],[0,-9]],
 mechanics:{
  depthMax:82, depthPitch:10, depthSpeed:16,
  trayPitch:150, traySpeed:60,
  rodTipUp:122, headBottomUp:182, headRadius:17, headHeight:12,
  neckRadius:5, armBottomUp:211, armTopUp:219,
  cupInnerRadius:43, cupOuterRadius:46, cupFloor:22, cupRim:112, fluidTop:100,
  postY:145, postRadius:9, guideBore:9.6,
  upperStopBottom:229, carriageTopUp:229, lowerStopTop:129, carriageBottomUp:211,
  knobRadius:21, knobBottom:-3.5, knobTop:4.7, buttonRadius:10,
 },
 bench:{size:[1100,600,26],center:[600,0,-13]},
 console:{size:[450,330,128],center:[360,40,70],top:136},
 screen:{size:[396,172],center:[360,100,139]},
 controls:{input:[491,-110,140.5],trigger:[360,-65,138.5],cursor:[360,-110,140.5],power:[178,-65,138.5],width:[285,-65,140.5],depth:[424,-65,140.5],bath:[530,-65,138.5]},
 rig:{center:[825,28,9],size:[450,238,18]},
 probeXY:[810,18], cupCenters:[[810,18],[960,18]],
 standard:{center:[651,-220,15],radius:19,height:22},
 standardView:{target:[651,-220,27],zoom:3.2,vertical:83,horizontal:0},
});
export const TDR_FRONT=freeze({horizontal:9,vertical:51,zoom:1.03,target:[600,0,102]});
export const immersedMm=depth=>Math.max(0,Math.min(TDR.rodLengthMm,TDR.mechanics.fluidTop-TDR.mechanics.rodTipUp+depth));
export const wetLengthMm=depth=>{
 const displacement=TDR.rodXY.length*TDR.rodRadiusMm**2/TDR.mechanics.cupInnerRadius**2;
 return Math.max(0,Math.min(TDR.rodLengthMm,(depth-22)/(1-displacement)));
};
const pose=(target,zoom,vertical=80,horizontal=0)=>({target:[...target],zoom,vertical,horizontal});
export const reflectionView=()=>pose(TDR.screen.center,2.8,83);
export const pulseControlsView=()=>pose([360,-42,140],3.3,78);
export const probeView=s=>pose([810,18,142-(s?.depthMm??0)*.5],3.65,28,28);
export const trayView=()=>pose([813,19,69],2.7,59,7);
export const modelView=()=>({...TDR.standardView});
