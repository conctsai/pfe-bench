// Mechanical coordinates: mm, Z up. Microscope image coordinates: native pixels.
const freeze = o => {
 if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); }
 return o;
};
export const G = freeze({
 pixels:512, temperatureK:298.15, exposureS:.010,
 calibrationUm:40, micrometerDivisionUm:10,
 particles:12, bufferFrames:384, chamberHalfWidthUm:120,
 centroidResolutionPx:.05, trackingMaxSigmaPx:3.6,
 focus:{min:-8, max:8, pitch:2, step:.05, unit:'µm'},
 cursor:{min:0, max:511, pitch:32, step:.1, unit:'px'},
 interval:{min:.05, max:1, pitch:.1, step:.05, unit:'s'},
 frame:{min:0, max:383, pitch:32, step:1},
 lag:{min:1, max:8, pitch:1, step:1},
 tolerance:{absolute:.035, relative:.10},
 bench:{size:[1120,650,28], center:[590,20,-14]},
 layouts:{
  bench:{
   scope:[285,48,0], stageZ:150,
   console:{size:[470,410,112], center:[790,0,62], top:118},
   screen:{size:[410,256.25], center:[790,44,124.5]},
   controls:{
    focus:[615,-123,128], cursorA:[685,-123,128], cursorB:[755,-123,128],
    interval:[825,-123,128], frame:[895,-123,128], lag:[965,-123,128],
    power:[630,-184,125], slide:[735,-184,125], record:[840,-184,125], clear:[945,-184,125]
   }
  },
  module:{
   scope:[330,52,116], stageZ:152,
   console:{size:[730,410,110], center:[570,0,61], top:116},
   screen:{size:[400,250], center:[705,44,122.5]},
   controls:{
    focus:[325,-123,126], cursorA:[430,-123,126], cursorB:[535,-123,126],
    interval:[640,-123,126], frame:[745,-123,126], lag:[850,-123,126],
    power:[415,-184,123], slide:[555,-184,123], record:[695,-184,123], clear:[835,-184,123]
   }
  }
 }
});
export const layout = state => G.layouts[state.variant];
export const FRONT = freeze({horizontal:10, vertical:48, zoom:1.03, target:[570,15,125]});
export const screenView = state => ({horizontal:0, vertical:82, zoom:2.6, target:[...layout(state).screen.center]});
export const controlView = state => ({horizontal:0, vertical:80, zoom:state.variant === 'module' ? 2.2 : 2.65, target:[state.variant === 'bench' ? 790 : 590,-141,layout(state).console.top]});
export const specimenView = state => ({horizontal:-24, vertical:28, zoom:4.4, target:[layout(state).scope[0],48,layout(state).stageZ+35]});
