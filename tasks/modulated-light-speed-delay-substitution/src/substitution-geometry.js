// Delay substitution: all mechanical coordinates are mm, z is vertical.
const freeze=o=>{if(o&&typeof o==='object'){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
export const D=freeze({
 design:'delay-substitution',
 airSpeedMps:299700000, // laboratory air reference, engraved on the calibration plate
 toleranceRelative:.025,
 frequency:{minMHz:20,maxMHz:100,pitchMHz:10,resolutionMHz:.01},
 slide:{minMm:0,maxMm:130,pitchMm:20,resolutionMm:.1,leadMm:5,
  massKg:2.5,stiffnessNm:250,dampingNsM:50,maxForceN:.3125,maxSpeedMmS:25},
 sample:{x:450,parkY:50,widthMm:80,heightMm:60,bottomZ:80,faceAMm:25,faceBMm:275,rulerOriginX:300},
 optics:{entryX:183,mirrorX:660,axisY:180,axisZ:110,separationMm:30,beamHalfWidthMm:1},
 table:{size:[1150,650,26],center:[595,15,-13]},
 meter:{size:[390,370,82],center:[937,15,53]},
 screen:{size:[348,204],center:[937,56,98]},
 controls:{frequency:[877,-112,104.5],sample:[1001,-112,104.5],power:[790,-116,100],zero:[1098,-116,100]},
 legend:{size:[594,196],center:[379,-161,3]},
});
export const thicknessMm=()=>D.sample.faceBMm-D.sample.faceAMm;
export const sampleCenterY=slideMm=>D.sample.parkY+slideMm;
export const FRONT={horizontal:8,vertical:58,zoom:1.02,target:[596,12,65]};
export const meterView=()=>({horizontal:0,vertical:83,zoom:2.48,target:[...D.screen.center]});
export const opticsView=()=>({horizontal:0,vertical:63,zoom:1.7,target:[423,145,91]});
export const thicknessView=s=>({horizontal:0,vertical:82,zoom:3.0,target:[450,sampleCenterY(s.slideMm)-39,85]});
export const travelView=()=>({horizontal:0,vertical:80,zoom:3.1,target:[303,121,57]});
export const legendView=()=>({horizontal:0,vertical:83,zoom:1.91,target:[...D.legend.center]});
