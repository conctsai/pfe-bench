// Public thermometer calibration; these data are engraved on the Pt100 certificate.
export const PT100=Object.freeze({r0Ohm:100,A:3.9083e-3,B:-5.775e-7,currentA:100e-6,calibrationC:.03});
export function platinumOhm(temperatureC) {
 return PT100.r0Ohm*(1+PT100.A*temperatureC+PT100.B*temperatureC**2);
}
export function platinumPowerW(temperatureC) {
 return PT100.currentA**2*platinumOhm(temperatureC);
}

// Copper AWG26 NTC support pair, separate from the movable low-leak Pt100 insert.
// The rendered bead center and head underside are the thermal path endpoints.
export const STEM=Object.freeze({
 count:2,diameterM:.000405,conductivityWPerMK:400,tipZMM:124.1,headZMM:283
});
export const stemConductanceWPerK=STEM.count*STEM.conductivityWPerMK
 *Math.PI*(STEM.diameterM/2)**2/((STEM.headZMM-STEM.tipZMM)/1000);
