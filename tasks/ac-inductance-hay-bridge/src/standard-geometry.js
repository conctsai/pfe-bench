// Standard-inductor comparison bridge only. Lengths in mm, Z up.
export const S = Object.freeze({
 // A--Zx--B--P--D; A--Ls,rs--E--Rb--C--Q--D. Detector B minus C.
 pOhm:1000.00, qOhm:100.00, detectorOhm:1e6, sourceRmsV:1.000,
 // Two series-connected air-core windings: L1=L2=6.750 mH, |M|max=5.750 mH.
 // Rotor zero is series-opposing. Positive geared travel increases Ls.
 self1MH:6.750, self2MH:6.750, mutualMH:5.750, standardLossOhm:3.600,
 rotorMin:0, rotorMax:180, rotorPitch:18, rotorStep:.01,
 boxMin:0, boxMax:35, boxPitch:5, boxStep:.01,
 frequencyMin:400, frequencyMax:1000, frequencyPitch:100, frequencyStep:1,
 detectorTauS:.18, meterLimitMV:1000, meterStepMV:.01,
 // Mounted instruments; coordinates are also used for ray and swept-volume audits.
 controls:Object.freeze({
  rotor:Object.freeze([1000,111,83]), box:Object.freeze([1045,-42,83]),
  frequency:Object.freeze([280,-203,110]), power:Object.freeze([172,-203,109])
 }),
 knobRadius:21, knobEnvelope:22.5,
 dial:Object.freeze({x:1000,y:216,z:76.2,radius:64,needleLength:57}),
 nodes:Object.freeze({
  A:Object.freeze([793,308,51]), B:Object.freeze([615,30,51]),
  C:Object.freeze([1025,-116,51]), D:Object.freeze([805,-292,51]),
  E:Object.freeze([1210,99,51])
 })
});
export const STANDARD_FRONT = Object.freeze({
 horizontal:3, vertical:66, zoom:.88, target:[700,6,55]
});
