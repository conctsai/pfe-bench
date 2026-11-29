// Approved explicit teaching material model. Units are stated at each interface.
// NIST mass attenuation endpoints are primary data; packing, coherent fraction,
// detector efficiency and the hypothetical Al-like FCC identity are assumptions.
export const MATERIAL = Object.freeze({
 hcKeVNm: 1.239841984, wavelengthNm: .15406, avogadro: 6.02214076e23,
 packing: .5, coherentFraction: .02, glassMuPerMm: 7.58, detectorEfficiency: .8,
 sourceN0PerSecond: 1486055000.1899483,
 Al: Object.freeze({massGPerMol: 26.9815385, atomsPerCell: 4, massAtten8: 50.33, massAtten10: 26.23}),
 Si: Object.freeze({massGPerMol: 28.085, atomsPerCell: 8, massAtten8: 64.68, massAtten10: 33.89})
});
export function massAttenuationCm2PerG(element, energyKeV = MATERIAL.hcKeVNm / MATERIAL.wavelengthNm) {
 const m = MATERIAL[element];
 if (!m || !Number.isFinite(energyKeV) || energyKeV < 8 || energyKeV > 10) throw Error('Mass attenuation interpolation outside 8–10 keV');
 const t = Math.log(energyKeV / 8) / Math.log(10 / 8);
 return Math.exp(Math.log(m.massAtten8) + t * Math.log(m.massAtten10 / m.massAtten8));
}
export function materialFor(sample, latticeNm, packing = MATERIAL.packing) {
 if (!['Si', 'FCC'].includes(sample) || !(Number.isFinite(latticeNm) && latticeNm > 0) ||
     !(Number.isFinite(packing) && packing >= 0 && packing <= 1)) throw Error('Invalid powder material');
 const element = sample === 'Si' ? 'Si' : 'Al', m = MATERIAL[element];
 const a = sample === 'Si' ? .54310 : latticeNm;
 const densityGPerCm3 = m.atomsPerCell * m.massGPerMol / (MATERIAL.avogadro * (a * 1e-7) ** 3);
 const muPerMm = massAttenuationCm2PerG(element) * densityGPerCm3 * packing / 10;
 return Object.freeze({element, latticeNm: a, densityGPerCm3, packing,
  muPerMm, coherentMuPerMm: MATERIAL.coherentFraction * muPerMm});
}
// The fourth original RNG draw is a multiplicative source fluctuation only.
export function sourceRateFromDraw(u4) {
 if (!(Number.isFinite(u4) && u4 >= 0 && u4 < 1)) throw Error('Invalid source draw');
 return MATERIAL.sourceN0PerSecond * (4800 + 800 * u4) / 5200;
}
