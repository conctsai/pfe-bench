// Native mm geometry for the primary soap-film throughput bench.
// The engraved volume references and the ruler are derived from the SAME bore.
import {G,viewOf} from './geometry.js';
const boreRadiusMm=4, areaMm2=Math.PI*boreRadiusMm**2;
const mlToMm=ml=>1000*ml/areaMm2;
export const T=Object.freeze({
 design:'steady-throughput',
 pressureQuantumPa:G.pressureQuantumPa, gaugeTauS:.40,
 meterPressurePa:101325, temperatureK:293.15,
 capillaryLengthMm:200, gasViscosityPas:1.82e-5,
 boreRadiusMm, areaMm2, filmRadiusMm:boreRadiusMm, filmThicknessMm:.12, // wet meniscus seals the bore
 gateAMl:1, gateBMl:3, exitMl:5, gateVolumeMl:2,
 tubeTravelMm:mlToMm(5), gateAMm:mlToMm(1), gateBMm:mlToMm(3),
 timerQuantumS:.01,
 referenceAreaMm2:1000,referenceGravityMps2:9.80665,
 referenceMassG:[0,1.01971621298,4.07886485191,8.15772970382],referenceResidualPa:.020,
 gaugeGapMm:.10,gaugeElectrodeMm2:300,
 gaugeThermalPaPerK:.025,gaugeNoiseBoundPa:.002,
 surfaceTensionNm:.072,waterAntoine:[8.07131,1730.63,233.426],
 referenceColdK:190,referenceFillTauS:2,referenceCondenseTauS:2,
 gasConstant:8.314462618,molarMassG:28.0134,
 witnessAreaCm2:1,witnessWallRatio:.001,sauerbreyHzPerUgCm2:56.60,
 wallCapacityPaL:260,wallHalfPa:8,wallThermalK:1200,wallTauS:150,
 sideConductanceLps:.16,
 side:{center:[349,200,177],innerRadius:78,length:240,wall:4,flangeRadius:90},
 witness:{center:[548,-160,58],size:[220,180,106],top:112},
 witnessScreen:{center:[548,-148,116],size:[196,140]},
 deck:{size:[1230,610,24],center:[650,20,-12]},
 chamber:{center:[578,130,188],innerRadius:92,length:230,wall:4,flangeRadius:112,neckL:.180},
 plate:{center:[578,14,196],size:[174,80]},
 pump:{center:[1100,130,73]},
 valveBody:[835,130,160],
 console:{center:[908,-172,78],size:[440,220,136],top:147},
 screen:{center:[908,-146,151],size:[386,120]},
 meter:{center:[245,-134,69],size:[270,208,118],top:129},
 meterScreen:{center:[245,-113,133],size:[232,124]},
 tubeOrigin:[215,28,155],
 controls:{valve:[835,130,252],inlet:[394,67,168],pump:[753,-243,153],zero:[906,-243,153],source:[1067,-243,153],film:[245,-218,135],meterClock:[325,-218,135],humidityRef:[165,-218,135]}
});
export const volumeL=()=>Math.PI*T.chamber.innerRadius**2*T.chamber.length/1e6+T.chamber.neckL;
export const sideVolumeL=()=>Math.PI*T.side.innerRadius**2*T.side.length/1e6;
export const witnessHzPerPaL=()=>T.sauerbreyHzPerUgCm2*T.witnessWallRatio*
 T.molarMassG*1000/(T.gasConstant*T.temperatureK*T.witnessAreaCm2);
export const filmHeightMm=ml=>1000*ml/T.areaMm2;
export const THROUGHPUT_FRONT=Object.freeze({horizontal:8,vertical:34,zoom:.86,target:[641,18,164]});
export const throughputPlateView=()=>viewOf(T.plate.center,3.7,10);
export const throughputPressureView=()=>viewOf(T.screen.center,3.0,78);
export const throughputCounterView=()=>viewOf(T.meterScreen.center,3.8,78);
export const throughputTubeView=()=>viewOf([237,28,221],3.5,9);
export const throughputValveView=()=>viewOf([835,130,206],4.0,49,10);
export const throughputInletView=()=>viewOf(T.controls.inlet,4.8,65,-10);
export const throughputReferenceView=()=>viewOf([908,22,95],4.0,78);
export const throughputWitnessView=()=>viewOf(T.witnessScreen.center,4.5,78);
export const referencePressurePa=i=>T.referenceResidualPa+T.referenceMassG[i]/1000*T.referenceGravityMps2/(T.referenceAreaMm2/1e6);
