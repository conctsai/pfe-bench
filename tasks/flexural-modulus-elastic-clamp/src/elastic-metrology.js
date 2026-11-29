// Native metrology of the EC-M cartridge fixture. No specimen or target RNG.
// The index mismatch is a fixed service setting, not an electronic correction.
export const EC_METROLOGY=Object.freeze({
 hPitchMM:.5,hDivisions:50,hQuantumMM:.01,hMaxMM:6,hIndexMM:.040,
 traverseMaxMM:40,traversePitchMM:5,traverseClearMM:30,traverseOpenMM:5,
 lengthQuantumMM:.1,lengthVernierStepMM:.9,lengthVernierDivisions:10
});
export function hIndication(openingMM) {return openingMM+EC_METROLOGY.hIndexMM;}
// Only least-count native marks are delivered to the reference reader. These
// are not dimension encoders and contain no sub-division or corrected opening.
// Renderer geometry is continuous and uses openingMM, not these rounded marks.
export function hNativeMarks(openingMM) {
 const indicated=hIndication(openingMM),sleeveHalfMM=Math.floor(indicated/.5)*.5;
 // A just-hidden next sleeve tick is not reported as exposed: the rounded
 // drum coincidence may be 50 (the same engraved line as 0), then carried.
 return {sleeveHalfMM,thimbleDivision:Math.round((indicated-sleeveHalfMM)*100)};
}
export function lengthNativeMarks(openingMM) {
 const mainMM=Math.floor(openingMM);
 return {mainMM,coincidentDivision:Math.round((openingMM-mainMM)*10)};
}
export function hStation(traverseMM) {
 return traverseMM<=1e-8?'SPECIMEN':traverseMM>=EC_METROLOGY.traverseClearMM?'ANVILS':'TRANSIT';
}
