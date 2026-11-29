// Bragg cell: all mechanical coordinates in mm, beam along +Y, Z up.
const freeze=o=>{if(o&&typeof o==='object'){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
export const B=freeze({
 design:'bragg-matching', wavelengthNm:632.8, index:2.26, interactionMm:45,
 frequency:{min:75,max:105,pitch:5,resolution:.01},
 amplitude:{min:0,max:1,pitch:.1,resolution:.01},
 angle:{min:-.9,max:.9,pitch:.1,resolution:.0001},
 drive:{rateDegS:.25,tauS:.16}, rfTauS:.18, detectorTauS:.10,
 optical:{inputMw:1,couplingAt064W:1.1,halfOrders:3,focusSigmaMm:.06},
 detector:{fullScaleMw:1.2,bits:16,resolutionMw:.0001,
  windows:[[-9,-1],[-.45,.45],[1,9]]},
 toleranceRelative:.015, mechanicalGateMm:.002,
 base:{size:[1120,900,28],center:[600,70,-14]},
 source:{size:[264,352,72],center:[260,-56,42]},
 controller:{size:[310,300,70],center:[958,-172,41]},
 receiver:{size:[310,310,70],center:[958,205,41]},
 sourceFace:{size:[230,92],center:[260,40,80]},
 angleFace:{size:[274,92],center:[958,-109,78]},
 meterFace:{size:[274,258],center:[958,205,78]},
 controls:{frequency:[204,-78,85],amplitude:[316,-78,85],
  laser:[204,-179,84],rf:[316,-179,84],angle:[958,-228,83]},
 knob:{radius:20,height:7,topZ:4.7,ridgeHalfRadial:.55,ridgeHalfTangential:.6,
  mount:{inner:21,outer:24,height:2,z:-6}},
 button:{radius:9,height:5,travelMm:.6,returnTauS:.08,
  mount:{inner:9.2,outer:11,height:3,z:-2.8}},
 pivot:[600,-32,0],beamZ:148,laserY:-278,laserLength:142,
 rotor:{radius:62,z:54,height:8,shaftRadius:17,shaftZ:37.5,shaftHeight:25},
 bearing:{inner:17.25,outer:76,z:37,height:24},
 stop:{radius:70,lugSize:[6,4,8],size:[8,2,12],gapMm:.006},
 lensY:200,lensFocalMm:250,lensRadius:29,
 calibration:{size:[230,102],center:[295,272,3]},
});
export const BRAGG_FRONT=freeze({horizontal:9,vertical:55,zoom:.78,target:[610,65,62]});
const pose=(target,zoom,vertical=78,horizontal=0)=>({target,zoom,vertical,horizontal});
export const braggViews={
 overview:()=>structuredClone(BRAGG_FRONT),
 source:()=>pose([260,-56,85],2.25),
 angle:()=>pose([958,-172,83],2.65),
 meter:()=>pose([...B.meterFace.center],3.0),
 calibration:()=>pose([...B.calibration.center],4.5),
 crystal:()=>pose([600,-32,140],5.8,37,26),
 stage:()=>pose([636,-32,55],6,67,15),
 detector:()=>pose([600,450,156],7,8,0),
 optics:()=>pose([600,200,148],1.3,68,8),
 button:()=>pose([...B.controls.laser],8,38,20),
};
export const radians=deg=>deg*Math.PI/180;
export function slewAngle(actual,target,seconds) {
 const delta=target-actual,span=Math.abs(delta),{rateDegS:v,tauS:tau}=B.drive;
 const ramp=Math.max(0,(span-v*tau)/v);
 const left=seconds<=ramp?span-v*seconds
  :Math.min(span,v*tau)*Math.exp(-(seconds-ramp)/tau);
 return left<1e-10?target:target-Math.sign(delta)*left;
}
