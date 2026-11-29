// All lengths are mm; laboratory coordinates are Z-up.
function freeze(o) {
 if(o && typeof o==='object') {Object.values(o).forEach(freeze);Object.freeze(o);}
 return o;
}
export const G=freeze({
 samplePitchMM:.050,
 distanceMin:10,distanceMax:26,focusPitch:1.5,
 panMin:-3,panMax:3,panPitch:.20,
 azimuthMin:-40,azimuthMax:40,azimuthPitch:5,
 tiltMin:-25,tiltMax:25,tiltPitch:2.5,
 samplePivotLiftMM:.002,sampleFilmMM:.0001,
 tubeLengthMM:160,referenceMM:250,fieldHalfDeg:7.5,
 sampleFirstId:-20,sampleLastId:20,sampleLineWidthMM:.002,
 sampleMinorLengthMM:.080,sampleMajorLengthMM:.130,
 entrancePupilRadiusMM:1.2,relaySigmaDeg:.025,
 // Separate angular-fiducial comparator; not microscope lens parameters.
 comparatorArmMM:30.000,datumHeightMM:28.000,
 comparatorMinMM:27.30,comparatorMaxMM:28.90,
 comparatorPitchMM:.250,comparatorPlayMM:.012,
 comparatorDatumDeg:70,comparatorBeamAxisDeg:35,
 fiducialRadiusDeg:.070,
});
export const FRONT=freeze({horizontal:14,vertical:25,zoom:1.40,target:[788,10,198]});
