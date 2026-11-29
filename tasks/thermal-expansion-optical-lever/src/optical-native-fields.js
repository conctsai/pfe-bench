// The only array-policy numeric interface. Every field has a physical marked
// surface, native resolution, projected pixel bound and real occlusion test.
import {THREE} from '../shared/stage.js';
import {nativeFrameReader} from './optical-native-view.js';
import {METROLOGY as M} from './optical-metrology.js';

export function opticalNativeFields({stage,rawRead,renderSize,p,lever,carriage,screen,rules}) {
 const reader=nativeFrameReader(stage.root,rawRead,renderSize);
 const add=(a,b)=>a.map((v,i)=>v+b[i]),scaled=(a,t)=>a.map(v=>v*t);
 const point=(object,v)=>object.localToWorld(new THREE.Vector3(...v)).toArray();
 const normal=object=>new THREE.Vector3(0,0,1).transformDirection(object.matrixWorld).toArray();
 const text=(value,centre,height,width=20)=>({value,normal:[0,0,1],
  points:[centre,add(centre,[-width/2,0,0]),add(centre,[width/2,0,0])],
  glyphs:[[centre,add(centre,[0,height,0])]],minimumGlyphPixels:10});
 reader.define('L0mm',v=>text(v.L0mm,[p.lengthPlate[0],-10,29.1],4,36));
 reader.define('referenceC',v=>text(v.referenceC,[p.lengthPlate[0],-22,29.1],3.5,30));
 reader.define('channelPositionsMm',v=>{
  if(!v.channelPositionsMm)return null;
  const centres=v.channelPositionsMm.map((_,k)=>[27+(491-384)/768*66,-85+(520-223-112*k)/1040*85,82.2]);
  return {value:v.channelPositionsMm,normal:[0,0,1],points:centres,
   glyphs:centres.map(q=>[q,add(q,[0,5.5,0])]),minimumGlyphPixels:11};
 });
 // Channel identifier and value are both literal glyphs on this one LCD.
 const lcdSpec=value=>({value,normal:[0,0,1],
  points:[[-273,-76,82.2],[-251,-87,82.2],[-229,-89,82.2]],
  glyphs:[[[-273,-76,82.2],[-273,-72.5,82.2]],[[-258,-89,82.2],[-258,-78,82.2]]],minimumGlyphPixels:12});
 reader.define('temperatureC',v=>lcdSpec(v.temperatureC));
 reader.define('temperatureChannel',v=>lcdSpec(v.temperatureChannel));

 for(const rule of rules) {
  const makePoint=(q,v,z=.044)=>point(lever,add(rule.start,add(scaled(rule.direction,q),add(scaled(rule.outward,v),[0,0,z]))));
  const glyph=(q)=>[makePoint(q,4.4),makePoint(q,5.7)];
  // Origin values are exact coincidence readings, not fractional estimates.
  reader.define(rule.id+'ZeroMm',()=>({value:0,normal:normal(lever),
   points:[makePoint(0,6,.095),makePoint(0,5.05)],glyphs:[glyph(0)],minimumGlyphPixels:15}));
  reader.define(rule.id+'IndexMm',v=>({value:v.footSidesMm?.[rule.id+'mm'],normal:normal(lever),
   points:[makePoint(rule.lengthMm,4,.095),makePoint(Math.floor(rule.lengthMm/10)*10,5.05),
    makePoint(Math.floor(rule.lengthMm*2)/2,2.15)],
   quantum:[makePoint(rule.lengthMm,4),makePoint(rule.lengthMm+M.footRuleReadMm,4)],minimumQuantumPixels:1.5,
   glyphs:[glyph(Math.floor(rule.lengthMm/10)*10)],minimumGlyphPixels:15}));
 }
 reader.define('distanceMm',v=>{
  const x=carriage.position.x,label=-430+Math.round(v.distanceMm/100)*100;
  return {value:v.distanceMm,normal:[0,0,1],
   points:[[x,-43.5,30.1],[label,-67.5,28.6],[x,-50,28.6]],
   quantum:[[x,-50,28.6],[x+1,-50,28.6]],minimumQuantumPixels:2,
   glyphs:[[[label,-67.5,28.6],[label,-62,28.6]]],minimumGlyphPixels:12};
 });
 reader.define('receiverPitchDeg',v=>{
  if(v.receiverPitchDeg===undefined)return null;
  const phi=v.receiverPitchDeg*Math.PI/180,mark=Math.round(v.receiverPitchDeg/10)*10*Math.PI/180;
  const arc=(r,a,y=-60.51)=>point(carriage,[-r*Math.sin(a),y,p.pivotZ+r*Math.cos(a)]);
  return {value:v.receiverPitchDeg,normal:[0,-1,0],
   points:[arc(25,phi,-62.4),arc(32,mark),arc(27,phi+(v.receiverPitchDeg<28?2:-2)*Math.PI/180)],
   quantum:[arc(27,phi),arc(27,phi+M.pitchReadDeg*Math.PI/180)],minimumQuantumPixels:1,
   glyphs:[[arc(32,mark),point(carriage,[-32*Math.sin(mark),-60.51,p.pivotZ+32*Math.cos(mark)+2.7])]],minimumGlyphPixels:14};
 });
 const spotSpec=(v,coarse)=>{
  if(v.scaleMm===undefined)return null;
  const s=v.scaleMm,label=Math.floor(s/10)*10,q=coarse?1:.2;
  return {value:coarse?Math.round(s):s,normal:normal(screen),
   points:[point(screen,[0,-s,.05]),point(screen,[23,-label,.005]),point(screen,[4,-Math.round(s),.005])],
   quantum:[point(screen,[0,-s,.05]),point(screen,[0,-s-q,.05])],minimumQuantumPixels:coarse?2:1.6,
   glyphs:[[point(screen,[23,-label,.005]),point(screen,[23,-label+3.2,.005])]],minimumGlyphPixels:10};
 };
 reader.define('scaleCoarseMm',v=>spotSpec(v,true));
 reader.define('scaleMm',v=>spotSpec(v,false));
 return reader;
}
