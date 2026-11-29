// Internal beam rasterization and image-only feature extraction.
// rasterizeTraces is used only by the complete display compositor.
// featuresFromImage receives a crop of the final observer camera image,
// including graticule, reticles and brightness; it cannot access samples.
export const CRT={width:640,height:512,dx:64,dy:64};
const COLORS=[[121,229,176],[255,216,117]];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function clip(x0,y0,x1,y1,w,h){
 let lo=0,hi=1;const dx=x1-x0,dy=y1-y0;
 for(const [p,q]of [[-dx,x0],[dx,w-1-x0],[-dy,y0],[dy,h-1-y0]]){
  if(p===0){if(q<0)return null;continue;}const r=q/p;
  if(p<0)lo=Math.max(lo,r);else hi=Math.min(hi,r);if(lo>hi)return null;
 }
 return [x0+lo*dx,y0+lo*dy,x0+hi*dx,y0+hi*dy];
}
export function rasterizeTraces(lines){
 const {width:w,height:h,dx,dy}=CRT,pixels=new Uint8ClampedArray(w*h*4);
 for(const line of lines){
  const color=COLORS[line.channel]??COLORS[0];let last=null;
  for(const [x,y]of line.points){
   const p=[(x+5)*dx,(4-y)*dy];
   if(last){const c=clip(...last,...p,w,h);if(c){const n=Math.max(1,Math.ceil(Math.max(Math.abs(c[2]-c[0]),Math.abs(c[3]-c[1]))*2));
    for(let j=0;j<=n;j++){const u=j/n,ix=clamp(Math.round(c[0]+u*(c[2]-c[0])),0,w-1),iy=clamp(Math.round(c[1]+u*(c[3]-c[1])),0,h-1),k=4*(iy*w+ix);pixels[k]=color[0];pixels[k+1]=color[1];pixels[k+2]=color[2];pixels[k+3]=255;}
   }}last=p;
  }
 }
 return {width:w,height:h,pixels};
}
const round=v=>Math.round(v*100)/100;
export function featuresFromImage(raster){
 if(!raster)return {};const {width:w,height:h,pixels}=raster,output={};
 for(let ch=0;ch<2;ch++){
  const sum=new Float64Array(w),count=new Uint16Array(w);let top=h,bottom=-1;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const k=(y*w+x)*4;
   const r=pixels[k],g=pixels[k+1],b=pixels[k+2];
   // Recognize only the visibly bright green/amber beam in the composited
   // image; grey grid lines and white/magenta reticles are not observations.
   const beam=ch===0?(g>155&&g>r+25&&g>b+18)||(g>125&&g>r+55&&g>b+25):r>120&&r>g+4&&g>b+25;
   if(pixels[k+3]===255&&beam){sum[x]+=y;count[x]++;top=Math.min(top,y);bottom=Math.max(bottom,y);}
  }
  if(bottom<0)continue;
  const columns=[];for(let x=0;x<w;x++)if(count[x])columns.push([x,sum[x]/count[x]]);
  const zeroFalling=[],zeroRising=[];
  for(let i=1;i<columns.length;i++){
   const a=columns[i-1],b=columns[i];if(b[0]-a[0]>3)continue;
   const fall=a[1]<h/2&&b[1]>=h/2,rise=a[1]>h/2&&b[1]<=h/2;if(!fall&&!rise)continue;
   // A local straightedge fit to at most twelve visible pixel-column centers.
   // This is subpixel image interpolation, not a fitted electrical waveform.
   const p=columns.slice(Math.max(0,i-6),Math.min(columns.length,i+6));let sx=0,sy=0,sxx=0,sxy=0;
   for(const [x,y]of p){sx+=x;sy+=y;sxx+=x*x;sxy+=x*y;}const n=p.length,m=(n*sxy-sx*sy)/(n*sxx-sx*sx),intercept=(sy-m*sx)/n;
   const x=Number.isFinite(m)&&Math.abs(m)>1e-5?clamp((h/2-intercept)/m,a[0]-1,b[0]+1):a[0];
   (fall?zeroFalling:zeroRising).push(round(x/(w/10)-5));
  }
  output[ch?'ch2':'ch1']={high:round(4-top/(h/8)),low:round(4-bottom/(h/8)),zeroFalling,zeroRising,clipped:top<=1||bottom>=h-2};
 }
 return output;
}
