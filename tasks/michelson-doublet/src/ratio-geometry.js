// Teaching apparatus dimensions in mm. Z is up; the optical axis is at Z=145.
// No displacement encoder is fitted to this geared DC scan stage.
export const G = Object.freeze({
 design:'two-laser-ratio', referenceNm:632.800,
 splitter:[530,0,145], combiner:[340,0,145], analyzer:[530,-105,145],
 moving:[740,0,145], fixed:[530,170,145],
 detectorR:[690,-105,145], detectorX:[530,-200,145],
 movingArm:210, fixedArm:170, launch:190, screenR:265, screenX:200,
 waist:2.5, aperture:.08, pdFraction:.9, responsivity:.45, transimpedance:4.7e6,
 travel:4, carriageSize:[48,52,16], carriageZ:60,
 stopOffset:32, stopSize:[8,64,20], railRadius:2.5, railBore:2.7,
 screwRadius:2, screwBore:2.15, screwPitch:.5, gearbox:10,
 speedPitch:10, tiltPitch:.0001, tiltLimit:.0006,
 motorTau:.22, adcStep:.0005, detectorTau:.0012, acTau:.4, hysteresis:.035,
 counterMax:999999, historySeconds:1.6, historyStep:.002,
});
export const FRONT = {horizontal:12,vertical:52,zoom:1.0,target:[571,-55,69]};
export const counterView = () => ({horizontal:0,vertical:78,zoom:3.0,target:[700,-300,82.3]});
export const sourceView = () => ({horizontal:4,vertical:65,zoom:2.2,target:[278,-41,22.3]});
export const opticsView = () => ({horizontal:6,vertical:61,zoom:1.85,target:[530,-4,80]});
export const driveView = () => ({horizontal:0,vertical:76,zoom:3.8,target:[929,139,86]});
export const signalView = () => ({horizontal:0,vertical:80,zoom:4.3,target:[952,-94,90.3]});
