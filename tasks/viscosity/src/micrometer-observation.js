// Author-only observation boundary. Control targeting is separate from all
// measurement. There is NO camera, world pose, marker transform or ball feature
// API. Native panels require full visible-presentation checks; moving landmarks
// and marker indices come from actual RGBA pixels.
import {makeMicrometerImageReader,requireMicrometerCanvas,copyMicrometerImage} from './micrometer-image-canvas.js';
import {verifyNativePanel,panelProjection} from './native-panel-visibility.js';
import {alignmentPixels,alignmentBackground,fallPixels,timingPixels,indexPixelRows} from './micrometer-scene-pixels.js';
export function makePilotObservation(stage,{canvas,printed,surfaces}){
 const nativeImage=makeMicrometerImageReader(canvas);let view=null,clockText=null,alignmentOrigin=null,background=null;
 const image=()=>copyMicrometerImage(canvas);
 const mustReject=(fn,label)=>{let rejected=false;try{fn();}catch{rejected=true;}if(!rejected)throw Error('Negative image check accepted '+label);};
 function hideHalf(im,ball,bg=null){
  const copy={width:im.width,height:im.height,data:new Uint8ClampedArray(im.data)};
  for(let y=ball.y-ball.height;y<=ball.y+ball.height;y++)for(let x=ball.x;x<=ball.x+ball.width;x++){
   const k=(y*1280+x)*4;for(let c=0;c<3;c++)copy.data[k+c]=bg?bg.data[k+c]:220;copy.data[k+3]=255;
  }return copy;
 }
 function verify(id,im,options){return verifyNativePanel(stage,surfaces[id],view,im,options);}
 function ruler(im){
  const face=surfaces.ruler,map=panelProjection(face,view),a=map(1+1.6/26,.5),b=map(1+4/26,.5);
  const rows=indexPixelRows(im,Math.ceil(a.x),Math.floor(b.x),65,655);
  if(rows.length!==1)throw Error('Native ruler requires one unobstructed index '+JSON.stringify(rows));
  const index=rows[0],anchors=[];
  for(let mm=0;mm<=530;mm+=10){const p=map(.85,1-mm/530);if(p.y>50&&p.y<index-25)anchors.push({value:mm,p});}
  anchors.sort((a,b)=>b.p.y-a.p.y);if(anchors.length<2)throw Error('Two labelled ruler ticks must be visible above the index');
  const chosen=anchors.slice(0,2);
  for(const a of chosen){
   a.visibility=verify('ruler',im,{rect:[.02,1-(a.value+4.3)/530,.99,1-(a.value-4.3)/530],minWidth:150,minHeight:40});
   const x0=Math.ceil(map(.77,1-a.value/530).x),x1=Math.floor(map(.86,1-a.value/530).x);let total=0,weighted=0;
   for(let y=Math.round(a.p.y)-3;y<=Math.round(a.p.y)+3;y++)for(let x=x0;x<=x1;x++){const k=(y*1280+x)*4;if(Math.max(im.data[k],im.data[k+1],im.data[k+2])<115){total++;weighted+=y;}}
   if(total<8)throw Error('Native labelled ruler tick not present in pixels');a.pixel=Math.round(weighted/total);delete a.p;
  }
  const scale=(chosen[1].pixel-chosen[0].pixel)/(chosen[1].value-chosen[0].value);
  if(Math.abs(scale)<5)throw Error('Insufficient ruler interpolation resolution');
  const value=Math.round((chosen[0].value+(index-chosen[0].pixel)/scale)*2)/2;
  return {value,index_px:index,anchors:chosen,resolution_mm:.5};
 }
 const api=Object.freeze({
  requirePixels:()=>requireMicrometerCanvas(canvas),
  // These coordinates may be used only as ordinary click targets, never as
  // measured landmarks, distance input, or a camera-pose reconstruction.
  control(id){const p=stage.controlPoint(id,view);if(!p)throw Error('Occluded public control '+id);return p;},
  read(id){
   if(id==='micrometer')return nativeImage.read();
   const im=image();
   if(id==='alignment-origin'){alignmentOrigin=im;background=null;return {captured:true};}
   if(id==='alignment-nudge'){
    if(!alignmentOrigin)throw Error('Missing pre-nudge image');const pair=alignmentBackground(alignmentOrigin,im);background=pair.background;const after=alignmentPixels(im,background);
    mustReject(()=>alignmentPixels(hideHalf(im,after.sphere,background),background),'a partly obscured sphere');
    return {before:pair.before,after,pixel_checks:{partial_sphere_rejected:true}};
   }
   if(id==='alignment')return alignmentPixels(im,background);
   if(id==='fall')return fallPixels(im);
   if(id==='timing'){
    const reading=timingPixels(im);
    if(reading.ball&&timingPixels(hideHalf(im,reading.ball)).ball)throw Error('Negative image check accepted a partial timing silhouette');
    const hidden={width:im.width,height:im.height,data:new Uint8ClampedArray(im.data)};
    for(let y=reading.index-8;y<=reading.index+8;y++)for(let x=638;x<=650;x++){const k=(y*1280+x)*4;hidden.data[k]=hidden.data[k+1]=hidden.data[k+2]=220;}
    mustReject(()=>timingPixels(hidden),'an obscured marker index');
    return {...reading,pixel_checks:{partial_sphere_rejected:!!reading.ball,hidden_index_rejected:true}};
   }
   if(id==='ruler:upper'||id==='ruler:lower')return ruler(im);
   if(id==='certificate')return {rows:structuredClone(printed.certificate),visibility:verify(id,im,{rect:[.08,.035,.92,.95],minWidth:400,minHeight:230})};
   if(id==='plate')return {...structuredClone(printed.plate),visibility:verify(id,im,{rect:[.03,.04,.97,.95],minWidth:420,minHeight:200})};
   if(id==='head')return {...structuredClone(printed.head),visibility:verify(id,im,{rect:[.025,.02,.975,.98],minWidth:550,minHeight:58})};
   if(id==='temperature')return {value:printed.temperature,visibility:verify(id,im,{rect:[.02,.02,.99,.98],minWidth:200,minHeight:80})};
   if(id==='timer')return {text:clockText,visibility:verify(id,im,{rect:[.02,.02,.98,.98],minWidth:300,minHeight:120})};
   throw Error('Unknown native reading '+id);
  }
 });
 return {api,update(v,display){view=structuredClone(v);clockText=display;if(canvas&&canvas.dataset?.ulabBuildOnly!=='1')nativeImage.rememberOverview();}};
}
