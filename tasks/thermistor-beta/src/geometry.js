const freeze = o => {
 Object.values(o).forEach(v => {
  if (v && typeof v === 'object') freeze(v);
 });
 return Object.freeze(o);
};

export const G = freeze({
 taskId: 'thermistor-beta',
 r0Ohm: 10000,
 sourceV: 1.2,
 // Calibrated resistor wired across the two detector terminals, outside the bead.
 detectorLoadOhm: 10000,
 referenceK: 298.15,
 targetMin: 18,
 targetMax: 72,
 setPitch: 7,
 meterFullScaleMV: 600,
 initialTargetC: 40,
 ambientDefaultC: 22,
 ambientMinC: 18,
 ambientMaxC: 32,
 integrationStepS: .25,

 // Lumped regulated thermal plant. Cooling remains available with heater off.
 // Sensor heat capacity = sensorTauS * sensorConductanceWPerK.
 thermal: {
  digital: {
   bathTauS: 24, sensorTauS: 4, sensorConductanceWPerK: .008
  },
  analog: {
   bathTauS: 22, sensorTauS: 6, sensorConductanceWPerK: .002
  }
 }
});

export const FRONT = freeze({
 horizontal: 14, vertical: 26, zoom: 1.15, target: [450, 0, 120]
});
