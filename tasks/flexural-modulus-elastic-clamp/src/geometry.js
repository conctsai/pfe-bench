// World coordinates and hardware travel in mm. X: beam axis; Z: vertical.
const freeze = o => {
 if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); }
 return o;
};
export const G = freeze({
 frequency: {min:70, max:900, coarsePitch:20, finePitch:1, resolution:.1},
 drive: {min:.2, max:2, pitch:.2, resolution:.01},
 gap: {min:.5, max:3, pitch:.25, resolution:.01},
 jaws: {
  length: {min:240, max:380, pitch:10, resolution:.1},
  width: {min:12, max:42, pitch:2, resolution:.01},
  thickness: {min:1, max:9, pitch:.5, resolution:.01}
 },
 support: {left:[.16,.30], right:[.70,.84], pitch:2, resolution:.1},
 massResolutionG:.01, amplitudeResolutionUM:.001, amplitudeMaxUM:50,
 sweepRateHzS:8, modulusTolerance:.03,
 bench: {size:[1160,650,26], center:[600,0,-13]},
 layouts: {
  bench: {
   beamStart:[505,105,108], rail:{center:[710,105,20],size:[500,180,26]},
   suspensionTop:190,
   source:{center:[240,-20,58],size:[225,330,100],top:108},
   receiver:{center:[1025,-125,63],size:[230,260,110],top:118},
   metrology:{center:[655,-154,39],size:[465,160,62],top:70},
   controls:{coarse:[208,-64,117],fine:[284,-64,117],drive:[240,-144,117],
    power:[166,30,116],excitation:[305,30,116],sweep:[306,-142,116],
    measure:[847,-192,79],length:[517,-190,79],width:[626,-190,79],
    thickness:[738,-190,79]},
   frequencyFace:[240,70,111],amplitudeFace:[1025,-54,121],
   traceFace:[1025,-159,121],dimensionFace:[643,-123,73]
  },
  module: {
   housing:{center:[610,-24,48],size:[750,450,80]},
   beamStart:[450,92,142],rail:{center:[650,92,103],size:[445,138,22]},
   suspensionTop:225,
   source:{center:[337,-94,90],size:[178,258,1],top:90},
   receiver:{center:[866,-94,90],size:[185,258,1],top:90},
   metrology:{center:[605,-130,90],size:[290,170,1],top:90},
   controls:{coarse:[303,-99,99],fine:[372,-99,99],drive:[336,-183,99],
    power:[281,-11,98],excitation:[395,-11,98],sweep:[405,-183,98],
    measure:[733,-180,99],length:[493,-180,99],width:[570,-180,99],
    thickness:[648,-180,99]},
   frequencyFace:[339,31,93],amplitudeFace:[866,-44,93],
   traceFace:[866,-148,93],dimensionFace:[605,-84,93]
  }
 }
});
export const FRONT = freeze({horizontal:12,vertical:49,zoom:1.04,target:[600,0,65]});
export const layout = state => G.layouts[state.variant];
