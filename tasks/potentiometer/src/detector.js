// Presentation-level reading, shared by the renderer and author reference.
// The power switch opens the WORKING source, not the detector: its indication
// remains visible (and can still be over range with the cell/key connected).
export function detectorReading(s){
 const digital=s.instrument.detector==='digital',overRange=Math.abs(s.pointer)>10;
 const text=digital?(overRange?'OL':s.pointer.toFixed(2)):null;
 const value=overRange?null:(digital?Number(text):Math.round(s.pointer*100)/100);
 return {
  text,value,overRange,range:10,unit:'µA',sourcePowered:s.power,
  // An analog needle beyond the engraved scale still visibly gives direction;
  // the unsigned digital OL gives neither a magnitude nor a polarity.
  polarity:digital&&overRange?null:Math.sign(overRange?s.pointer:value),
  needle:digital?null:s.pointer
 };
}
