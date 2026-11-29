// band-reflectometer only. Mechanical dimensions are millimetres; Z is up.
const freeze = o => { if (o && typeof o === 'object') {
 Object.values(o).forEach(freeze); Object.freeze(o); } return o; };
const radius = 90, portRadius = 14, theta = 12 * Math.PI / 180;
const h = Math.sqrt(radius ** 2 - portRadius ** 2);
const rayLength = h * Math.cos(theta)
 + Math.sqrt(radius ** 2 - h ** 2 * Math.sin(theta) ** 2);
export const B = freeze({
 design:'band-reflectometer', tolerance:.015,
 bench:{size:[1540,620,24],center:[630,35,-12]},
 sphereCenter:[630,115,230], radius, shellMM:3, portRadius,
 portZ:230-h, incidenceDeg:12, incidenceRad:theta, entryRayMM:rayLength,
 entryPoint:[630-rayLength*Math.sin(theta),115,230-h+rayLength*Math.cos(theta)],
 entranceRadius:5, detectorRadius:5, couponRadius:18,
 goldTag:{centerY:34,rowsY:[41,35,29],size:[54,21]},
 // Small-port, well-mixed sphere calibration (projected port areas / 4πR²).
 fs:portRadius ** 2 / (4*radius**2), fe:25/(4*radius**2), fd:25/(4*radius**2),
 stations:[{id:'GOLD',x:0,rho:null,specular:true},{id:'S10',x:48,rho:.1},{id:'S30',x:96,rho:.3},{id:'S50',x:144,rho:.5},{id:'S70',x:192,rho:.7},{id:'S90',x:240,rho:.9},{id:'SAMPLE',x:288,rho:null},{id:'M30',x:336,rho:.3,specular:true},{id:'M70',x:384,rho:.7,specular:true},
  {id:'T10',x:432,rho:.04,tau:.1},{id:'T30',x:480,rho:.04,tau:.3},
  {id:'T50',x:528,rho:.04,tau:.5},{id:'T70',x:576,rho:.04,tau:.7},
  {id:'T90',x:624,rho:.04,tau:.9},{id:'RT',x:672,rho:.30,tau:.40}],
 bands:[
  {id:'B1',lowUM:3,highUM:5,goldRho:.984,wallRho:.956,capRho:.410,transmission:.72,poleFastS:.002,poleSlowS:.019,poleMonitorS:.0018},
  {id:'B2',lowUM:8,highUM:10,goldRho:.980,wallRho:.963,capRho:.435,transmission:.65,poleFastS:.003,poleSlowS:.016,poleMonitorS:.0022},
  {id:'B3',lowUM:11,highUM:14,goldRho:.975,wallRho:.967,capRho:.460,transmission:.60,poleFastS:.004,poleSlowS:.014,poleMonitorS:.0028}
 ],
 beamRadius:2.5, filterRadius:7, filterPitchRadius:24, wheelRadius:35,
 filterPitchDeg:120, filterMaxDeg:240, filterSpeedDegS:60,
 shutterRadius:8, shutterTravel:22, shutterSpeedMMS:22,
 stationPitch:48,slideTravel:672, slideSpeedMMS:60, liftMax:12, liftPitch:2, liftSpeedMMS:3,
 slideReleaseLift:2, railStart:-78, railEnd:1338,
 collectorRadius:17.8,collectorGapMM:1.5,collectorDepthMM:38,
 collectorWallAbsorptivity:.96,collectorFastS:.006,collectorSlowS:.035,
 driveMinW:10, driveMaxW:50, drivePitch:5,
 sourceAreaMM2:16, coolingAreaMM2:420, sourceEmissivity:.92,
 sourceNA:.22, opticalTransmission:.70, pickoffFraction:.06,
 heatCapacityJK:1.1, conductanceWK:.008, chopperHz:17.3, chopperSectors:4,
 chopperMinHz:6, chopperMaxHz:40, chopperPitchHz:5, motorTauS:.8,
 phasePitchDeg:30, referenceC:25, detectorTempCoeff:.012,
 monitorTempCoeff:-.003, saturationTempCoeff:.006,
 headCapacityJK:18, headConductanceWK:.22, headIdleW:2.2,
 headSourceCoupling:.035, noisePeakMV:.012, noiseTauS:.12, noisePeriodS:.05,
 detectorTauS:.65, monitorTauS:.4, resolutionMV:.01, fullScaleMV:999.99,
 trapRadius:18, capRadius:19, capTravelMM:42, capPitchMM:6, capSpeedMMS:7,
 capInitialMM:18, ft:18**2/(4*radius**2),
 detectorMatrix:[[1.08,.16],[-.09,.91]],monitorMatrix:[[.94,-.11],[.07,1.06]],
 pickupS:.0018,
 controls:{power:[190,-156,124],drive:[279,-156,124],filter:[370,-156,124],
  cap:[423,-156,124],channel:[1101,-153,124],
  frequency:[146,-156,124],phase:[793,-153,124],capture:[1060,-153,124],
  shutter:[841,-153,124],slide:[913,-153,124],lift:[1004,-153,124]},
 sourceBox:{size:[320,236,100],center:[280,-90,64]},
 meterBox:{size:[350,236,100],center:[947,-85,64]},
 sourceFace:{size:[262,116],center:[280,-48,117]},
 meterFace:{size:[254,122],center:[925,-39,117]},
 views:{
  front:{horizontal:14,vertical:39,zoom:.74,target:[630,36,191]},
  source:{horizontal:0,vertical:79,zoom:3.1,target:[280,-67,119]},
  meter:{horizontal:0,vertical:79,zoom:3.2,target:[925,-61,119]},
  sphere:{horizontal:32,vertical:24,zoom:2.0,target:[619,112,279]},
  carriage:{horizontal:14,vertical:14,zoom:3.1,target:[609,107,127]},
  standards:{horizontal:0,vertical:79,zoom:3.0,target:[390,93,134]},
  mirrors:{horizontal:0,vertical:79,zoom:4.0,target:[180,90,134]},
  trap:{horizontal:40,vertical:34,zoom:2.9,target:[666,115,317]}
 }
});
export const BAND_FRONT = B.views.front;
