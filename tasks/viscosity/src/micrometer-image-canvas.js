// The bridge only copies actual WebGL output; recognition is independently
// replayable from retained PNG/ImageData in micrometer-image-reading.js.
import {makeNativeNumberTemplates,readNativeMicrometerPixels} from './micrometer-image-reading.js';
let templates;
export function requireMicrometerCanvas(canvas){
 if(!canvas||canvas.dataset?.ulabBuildOnly==='1'||typeof document==='undefined'||!canvas.width||!canvas.height)throw Error('Pilot reference requires the actual rendered WebGL canvas (no headless/numerical fallback)');
}
export function copyMicrometerImage(canvas){
 requireMicrometerCanvas(canvas);
 const copy=document.createElement('canvas');copy.width=canvas.width;copy.height=canvas.height;
 const ctx=copy.getContext('2d',{willReadFrequently:true});if(!ctx)throw Error('RGBA copy context unavailable');
 ctx.drawImage(canvas,0,0);return ctx.getImageData(0,0,copy.width,copy.height);
}
export function makeMicrometerImageReader(canvas){
 let overview=null;
 const reject=(image,name)=>{let refused=false;try{readNativeMicrometerPixels(image,templates);}catch{refused=true;}if(!refused)throw Error('Pixel recognizer incorrectly accepted '+name);};
 return {
  rememberOverview(){if(!overview)overview=copyMicrometerImage(canvas);},
  read(){
   const image=copyMicrometerImage(canvas);templates??=makeNativeNumberTemplates(()=>document.createElement('canvas'));
   const reading=readNativeMicrometerPixels(image,templates); // NO catch/fallback
   if(!overview)throw Error('Missing actual overview for wrong-image regression');
   reject(overview,'the wide apparatus view');
   reject({width:image.width,height:image.height,data:new Uint8ClampedArray(image.data.length).fill(255)},'blank pixels');
   const covered={width:image.width,height:image.height,data:new Uint8ClampedArray(image.data)};
   // Negative-test copy only: opaque occlusion of the sleeve datum. The real
   // WebGL canvas, instrument marks and returned measuring image are untouched.
   for(let y=530;y<=582;y++)for(let x=506;x<=722;x++){const k=(y*covered.width+x)*4;covered.data[k]=covered.data[k+1]=covered.data[k+2]=180;covered.data[k+3]=255;}
   reject(covered,'an occluded datum');
   return {...reading,pixel_checks:{wrong_view_rejected:true,blank_rejected:true,occluded_rejected:true}};
  }
 };
}
