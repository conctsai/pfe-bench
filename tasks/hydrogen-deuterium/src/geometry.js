// Mechanical dimensions: mm. Instrument faces are in XY; Z is up.
export const G = Object.freeze({
 channels: 1024,
 pixelPitchUm: 8,
 slitImageMagnification: 2, // fixed 2:1 entrance-slit image at the CCD
 readoutSeconds: .150,
 serialTimeConstantS: .000820, // 100 kohm / 8.2 nF analogue serial front end
 logScaleCount: 8000, // ADC counts per natural-log unit
 logKneeCount: 20, // calibrated linear-equivalent input count scale
 standardNm: Object.freeze([653.2882, 659.8953]), // Ne I, standard air
 rydbergPerM: 10973731.568160,
 electronProtonMass: 1 / 1836.15267343,
 electronDeuteronMass: 1 / 3670.48296788,
 airIndex: 1.00027625,
 slit: Object.freeze({min:10, max:120, pitch:10, quantum:1}), // micrometres
 exposure: Object.freeze({min:.1, max:5, pitch:.5, quantum:.1}), // seconds
 cursor: Object.freeze({min:0, max:1023, pitch:40, quantum:1}),
 adcMax: 65535,
 readNoiseCount: 2,
 adcQuantum: 1,
 ratioTolerance: Object.freeze({absolute:.025, relative:.05}),
 layouts: Object.freeze({
  bench: {
   source:[205,90,112], sourceSize:[210,245,104],
   optics:[540,105,130], opticsSize:[390,230,122],
   console:[735,-157,99], consoleSize:[555,245,91],
   screen:[735,-112,102], screenSize:[477,120],
   controls:{power:[135,-1,118], source:[265,-1,118],
    slit:[425,47,136], exposure:[535,-226,105],
    acquire:[617,-222,106], gate:[672,-222,106],
    left:[774,-226,105], right:[902,-226,105], zoom:[980,-222,106]},
   tube:[205,119,141], plate:[540,157,133]
  },
  module: {
   console:[570,0,115], consoleSize:[670,410,107],
   source:[335,110,115], optics:[640,139,115],
   screen:[640,-2,118], screenSize:[477,120],
   controls:{power:[283,-116,121], source:[355,-116,121],
    slit:[431,-119,121], exposure:[529,-119,121],
    acquire:[607,-115,122], gate:[662,-115,122],
    left:[760,-119,121], right:[855,-119,121], zoom:[711,-168,122]},
   tube:[320,85,146], plate:[632,138,118]
  }
 })
});

export const FRONT = Object.freeze({
 horizontal:9, vertical:57, zoom:1.02, target:[555,0,68]
});
export const layoutFor = state => G.layouts[state.variant];
export function spectrumView(state) {
 const p=layoutFor(state).screen;
 return {horizontal:0, vertical:82, zoom:2.55, target:[p[0],p[1],p[2]+3]};
}
export function controlsView(state) {
 const p=layoutFor(state).controls.left;
 return {horizontal:0, vertical:77, zoom:2.25, target:[p[0]-110,p[1]+16,p[2]]};
}
export function sourceView(state) {
 const p=layoutFor(state).tube;
 return {horizontal:16, vertical:45, zoom:4, target:[...p]};
}
export function calibrationView(state) {
 const p=layoutFor(state).plate;
 return {horizontal:0, vertical:82, zoom:4.1, target:[...p]};
}
