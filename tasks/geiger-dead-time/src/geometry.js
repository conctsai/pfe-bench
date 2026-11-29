// All geometry is in mm. Instrument faces lie in XY; Z is vertical.
const freeze = o => {
 if(o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); }
 return o;
};
export const G = freeze({
 gateMin:10, gateMax:1200, gatePitch:60, gateStep:1,
 timeQuantum:.01, countMax:99999999,
 toleranceUS:5, toleranceFraction:.04,
 table:{size:[1100,580,28],center:[600,20,-14]},
 knob:{radius:22, centerOffset:10, halfDepth:3.5, bezelTop:5},
 button:{radius:12, restBottom:5, travel:1.5, bezelTop:3},
 layouts:{
  bench:{
   counter:{center:[785,20,74],size:[470,350,132],faceZ:142},
   screen:{center:[785,77,148.2],size:[400,150]},
   detector:{center:[323,52,38],size:[286,278,60],tube:[323,79,207]},
   controls:{sourceA:[606,-68],sourceB:[666,-68],power:[724,-110],
    gate:[811,-69],start:[931,-48],reset:[931,-112]}
  },
  module:{
   counter:{center:[600,18,70],size:[650,376,124],faceZ:134},
   screen:{center:[475,80,140.2],size:[340,158]},
   detector:{center:[796,67,140],size:[205,220,12],tube:[796,89,258]},
   controls:{sourceA:[326,-65],sourceB:[385,-65],power:[439,-117],
    gate:[513,-73],start:[625,-48],reset:[625,-114]}
  }
 }
});
export const FRONT = freeze({horizontal:8,vertical:51,zoom:1.07,target:[600,12,95]});
export const layout = state => G.layouts[state.variant];

// Full rotational and latching envelopes, excluding intentional mounting
// contacts. Computed from the same coordinates and dimensions as the renderer.
export function controlClearance(variant) {
 const L=G.layouts[variant], [w,d]=L.counter.size, [cx,cy]=L.counter.center;
 const entries=Object.entries(L.controls);
 // stage.knob has 1.1 × 1.2 mm knurl ribs centered on the nominal radius.
 // Their outer corner, not just the cylindrical body, sets its swept envelope.
 const radius=id=>id==='gate'?Math.hypot(G.knob.radius+.55,.6):G.button.radius;
 let lateral=Infinity, edge=Infinity;
 for(let i=0;i<entries.length;i++) {
  const [id,[x,y]]=entries[i], r=radius(id);
  edge=Math.min(edge,w/2-Math.abs(x-cx)-r,d/2-Math.abs(y-cy)-r);
  for(let j=0;j<i;j++) {
   const [other,[u,v]]=entries[j], rr=radius(other);
   lateral=Math.min(lateral,Math.hypot(x-u,y-v)-r-rr);
  }
 }
 const knob=G.knob.centerOffset-G.knob.halfDepth-G.knob.bezelTop;
 const button=G.button.restBottom-G.button.travel-G.button.bezelTop;
 return {knobToBezel:knob,latchedCapToBezel:button,betweenControls:lateral,
  panelEdge:edge,minimum:Math.min(knob,button,lateral,edge)};
}
