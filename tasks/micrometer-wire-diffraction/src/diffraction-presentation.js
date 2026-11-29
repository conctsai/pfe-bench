// Numeric presentation boundary. Sensor profiles never enter this interface.
// Layouts are the native instrument's printed glyph rectangles, not hit regions.
import {G} from './diffraction-geometry.js';
import {project} from '../shared/stage.js';

const rounded=(x,n)=>Number(x.toFixed(n));
export function numericPresentation(r){
 const cursor=v=>Object.freeze({x:rounded(v.x,4),adu:Math.round(v.adu)});
 return Object.freeze({power:r.power,focusMm:rounded(r.focusMm,3),
  focusCommandMm:rounded(r.focusCommandMm,3),wireMm:rounded(r.wireMm,3),
  wireCommandMm:rounded(r.wireCommandMm,3),wavelengthNm:rounded(r.wavelengthNm,1),
  focalMm:rounded(r.focalMm,2),beamRadiusMm:rounded(r.beamRadiusMm,3),wireLensMm:rounded(r.wireLensMm,2),
  pixelMm:rounded(r.pixelMm*1000,2)/1000,darkADU:Math.round(r.darkADU),spanMm:rounded(r.spanMm,3),gain:r.gain,
  frameTime:rounded(r.frameTime,3),A:cursor(r.A),B:cursor(r.B)});
}
const panels={
 monitor:{centre:[...G.monitor.slice(0,2),91.1],size:G.monitorSize,texture:[2048,1240]},
 focus:{centre:[290,-106,41.15],size:[128,55],texture:[768,330]},
 wire:{centre:[405,-106,41.15],size:[76,55],texture:[768,330]},
 source:{centre:[130,-105,41.15],size:[151,63],texture:[768,320]}
};
const box=(panel,rect,font)=>({panel,rect,font});
const header=box('monitor',[40,82,2006,128],31);
const stateLine=box('monitor',[40,142,1980,195],34);
const time=box('monitor',[1510,18,2006,65],28);
const actual=id=>box(id,[50,80,718,159],65);
const command=id=>box(id,[80,176,688,227],35);
const fields=Object.freeze({
 wavelengthNm:[header,box('source',[55,68,713,132],48)],focalMm:[header],pixelMm:[header],
 beamRadiusMm:[box('source',[35,185,733,234],30)],wireLensMm:[stateLine],
 darkADU:[box('monitor',[146,380,1984,433],25)],
 focusMm:[stateLine,actual('focus')],wireMm:[stateLine,actual('wire')],gain:[stateLine],
 focusCommandMm:[command('focus')],wireCommandMm:[command('wire')],
 spanMm:[box('monitor',[80,872,2044,934],27)],frameTime:[time],
 A:[box('monitor',[43,1000,975,1120],34)],B:[box('monitor',[1065,1000,2006,1120],34)],
 power:[box('monitor',[1060,1140,2008,1210],29)]
});
function worldPoint(panel,x,y){
 const p=panels[panel];return [p.centre[0]+(x/p.texture[0]-.5)*p.size[0],
  p.centre[1]+(.5-y/p.texture[1])*p.size[1],p.centre[2]];
}
export function glyphIsVisible(stage,view,spec){
 const [x0,y0,x1,y1]=spec.rect,cx=(x0+x1)/2,cy=(y0+y1)/2;
 // Use the evaluator's 1280 x 720 raster, even when author video is larger.
 const p=project(view,worldPoint(spec.panel,cx,cy-spec.font/2));
 const q=project(view,worldPoint(spec.panel,cx,cy+spec.font/2));
 if(Math.hypot((p.x-q.x)*1280,(p.y-q.y)*720)<10)return false;
 const u=project(view,worldPoint(spec.panel,cx-spec.font/4,cy));
 const v=project(view,worldPoint(spec.panel,cx+spec.font/4,cy));
 if(Math.hypot((u.x-v.x)*1280,(u.y-v.y)*720)<3)return false;
 for(const [x,y] of [[x0,y0],[cx,y0],[x1,y0],[x0,cy],[cx,cy],[x1,cy],[x0,y1],[cx,y1],[x1,y1]]){
  const point=worldPoint(spec.panel,x,y),uv=project(view,point);
  if(uv.x<.002||uv.x>.998||uv.y<.002||uv.y>.998)return false;
  // Printed planes intentionally ignore picking. Their solid face is at most
  // 0.15 mm behind the ink, whereas an occluding chassis is much farther away.
  const hit=stage.focus(uv.x,uv.y);
  if(!hit||Math.hypot(...hit.map((v,i)=>v-point[i]))>.8)return false;
 }
 return true;
}
const stamp=s=>JSON.stringify([s.action_index,s.capture.time,s.time,s.power,s.flux,
 s.focus,s.focusTarget,s.wireOffset,s.wireTarget,s.cursorA,s.cursorB,s.span,s.gain]);

export function numericFacade(stage,state){
 let presented=null,view=null,presentedStamp=null;
 const audit=[];
 return {
  acquire(numbers,camera){presented=numbers;view=structuredClone(camera);presentedStamp=stamp(state);},
  read(request){
   if(!presented||presentedStamp!==stamp(state))throw Error('Native presentation is stale: render the current action first');
   if(!Array.isArray(request)||!request.length)throw Error('Request named printed readings');
   const wanted=[...new Set([...request,...(request.some(k=>k==='A'||k==='B')?['frameTime']:[])])];
   const result={};
   for(const key of wanted){
    if(!Object.hasOwn(fields,key))throw Error('Not a numeric instrument readout: '+key);
    if(!fields[key].some(spec=>glyphIsVisible(stage,view,spec)))throw Error('Native readout is not visibly resolved: '+key);
    result[key]=presented[key];
   }
   audit.push({step:state.action_index,fields:wanted,frameTime:result.frameTime??null});
   return Object.freeze(result);
  },
  audit:()=>structuredClone(audit)
 };
}
