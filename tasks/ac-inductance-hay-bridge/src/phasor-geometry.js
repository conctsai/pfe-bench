// Phasor apparatus only. Mechanical coordinates: mm, Z up; electrical units explicit.
export const P = Object.freeze({
 sourceOhm:50, referenceOhm:330.00,
 inputOhm:Object.freeze([1e6,1e6]),
 gain:Object.freeze([1.00000,.99960]),
 bandwidthHz:Object.freeze([1e6,.95e6]),
 delayS:Object.freeze([0,40e-9]),
 adcBits:14, recordSamples:2048, maxSampleRateHz:10e6,
 frequencyMin:100, frequencyMax:2000, frequencyPitch:100, frequencyStep:1,
 amplitudeMin:.100, amplitudeMax:5.000, amplitudePitch:.500, amplitudeStep:.001,
 timeDivUS:Object.freeze([50,100,200,500,1000,2000,5000]),
 voltDiv:Object.freeze([.05,.1,.2,.5,1,2,5]),
 switchPitch:8, // eight 45-degree detents/revolution; 270-degree captive travel
 controls:Object.freeze({
  ch1:Object.freeze([650,-126,335]), ch2:Object.freeze([650,-126,247]),
  timebase:Object.freeze([650,-126,159]), run:Object.freeze([650,-124,77]),
  frequency:Object.freeze([900,-249,113]), amplitude:Object.freeze([1035,-249,113]),
  output:Object.freeze([1108,-247,57])
 }),
 knobRadius:20, knobEnvelope:21.5,
 screen:Object.freeze({x:357,y:-117,z:260,width:435,height:255}),
 nodes:Object.freeze({
  A:Object.freeze([832,296,53]), B:Object.freeze([1100,296,53]),
  G:Object.freeze([1100,112,53])
 })
});

export const PHASOR_FRONT = Object.freeze({
 horizontal:5, vertical:43, zoom:.88, target:[625,45,160]
});
