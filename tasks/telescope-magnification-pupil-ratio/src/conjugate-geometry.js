// Conjugate-foci apparatus only. Millimetres, seconds; Z up, light along +X.
// A uses the bench datum. B's engraved local rail rides on the ocular stage.
export const C = Object.freeze({
  lensAX:460, lensBLocal:140, laneA:-145, laneB:145, axisZ:150,
  aObjectMin:60, aObjectMax:120, aObjectPitch:10,
  aScreenMin:670, aScreenMax:1000, aScreenPitch:20,
  bObjectMin:20, bObjectMax:60, bObjectPitch:5,
  bScreenMin:176, bScreenMax:300, bScreenPitch:5,
  lengthMin:170, lengthMax:252, lengthPitch:12,
  apertureRadius:8, lensRadius:8, slitWidth:.12, slitHeight:120,
  screenHalfMM:8, screenSamples:1201,
  pointAngle:.00016, relayF:45, spotHalfMM:2.5,
  monitor:[978,266,291], monitorSize:[336,244],
  servoTau:.07, settleMM:.0001,
});
export const CONJUGATE_FRONT = {
  horizontal:12, vertical:27, zoom:1.04, target:[605,0,144]
};

// Jog-wheel counts drive finite-speed, viscously damped positioning stages.
// These limits are mechanical stops, NOT optical focus locations.
export const DRIVES = Object.freeze({
  'object-a':{key:'aObjectMM',lo:C.aObjectMin,hi:C.aObjectMax,pitch:C.aObjectPitch,speed:45},
  'screen-a':{key:'aScreenMM',lo:C.aScreenMin,hi:C.aScreenMax,pitch:C.aScreenPitch,speed:120},
  'object-b':{key:'bObjectMM',lo:C.bObjectMin,hi:C.bObjectMax,pitch:C.bObjectPitch,speed:35},
  'screen-b':{key:'bScreenMM',lo:C.bScreenMin,hi:C.bScreenMax,pitch:C.bScreenPitch,speed:55},
  tube:{key:'lengthMM',lo:C.lengthMin,hi:C.lengthMax,pitch:C.lengthPitch,speed:50},
});
export const SLIDES = Object.freeze({
  'dock-a':{key:'aSlideMM',lo:C.laneA,hi:0,speed:100},
  'dock-b':{key:'bSlideMM',lo:0,hi:C.laneB,speed:100},
});
export const bOrigin = state => C.lensAX+state.lengthMM-C.lensBLocal;
export function docked(value,position) { return Math.abs(value-position)<C.settleMM/2; }

// Same envelopes as the solids in the renderer. Bush/shaft and intentional
// mounting contacts are distinguished from free clearances. Each moving gap
// is affine, so monotone servo travel cannot tunnel through these bounds.
export function conjugateGaps(s) {
  const b=C.lensAX+s.lengthMM;
  return {
    aObjectStart:s.aObjectMM-16-44,
    aObjectToLens:C.lensAX-18-(s.aObjectMM+16),
    aLensToScreen:s.aScreenMM-16-(C.lensAX+18),
    aScreenEnd:1026-(s.aScreenMM+16),
    bObjectStart:s.bObjectMM-12-(-2),
    bObjectToLens:C.lensBLocal-18-(s.bObjectMM+12),
    bLensToScreen:s.bScreenMM-12-(C.lensBLocal+18),
    bScreenEnd:318-(s.bScreenMM+12),
    tubeStart:b-18-604,
    tubeEnd:741-(b+18),
    telescopeLensGap:b-12-(C.lensAX+12),
    telescopeCameraGap:852-(b+12),
    aCrossStart:s.aSlideMM-12-(-174),
    aCrossEnd:29-(s.aSlideMM+12),
    bCrossStart:s.bSlideMM-12-(-29),
    bCrossEnd:174-(s.bSlideMM+12),
    aObjectNutStart:s.aObjectMM-16-(34+2.5),
    aObjectNutEnd:142-2.5-(s.aObjectMM+16),
    aScreenNutStart:s.aScreenMM-16-(650+2.5),
    aScreenNutEnd:1020-2.5-(s.aScreenMM+16),
    bObjectNutStart:s.bObjectMM-12-(5+2.5),
    bObjectNutEnd:75-2.5-(s.bObjectMM+12),
    bScreenNutStart:s.bScreenMM-12-(160+2.5),
    bScreenNutEnd:316-2.5-(s.bScreenMM+12),
    tubeNutStart:b-18-(600+2.5),
    tubeNutEnd:741-2.5-(b+18),
    aCrossNutStart:s.aSlideMM-10-(-175+2.5),
    aCrossNutEnd:30-2.5-(s.aSlideMM+10),
    bCrossNutStart:s.bSlideMM-10-(-30+2.5),
    bCrossNutEnd:175-2.5-(s.bSlideMM+10),
    aToCentralRail:145-41-35,
    bToCentralCamera:145-30-34,
    lensInCell:C.lensRadius- C.apertureRadius,
    railBush:4.4-4,
    crossBush:3.4-3,
    screwNut:3.4-3,
  };
}
