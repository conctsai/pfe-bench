import {CRT,rasterizeTraces} from './crt-raster.js';

// Complete native CRT image: the same opaque bitmap is put on the real
// canvas and retained in geometry-only tests. No trace-only observation path.
export function composeCrtImage(lines,{kind='analog',power=true,focus=1,intensity=.8,cursor={axis:'OFF'}}={}){
 const {width:w,height:h,dx,dy}=CRT,pixels=new Uint8ClampedArray(w*h*4),bg=kind==='analog'?[8,35,25]:[16,29,39];
 for(let k=0;k<pixels.length;k+=4){pixels[k]=bg[0];pixels[k+1]=bg[1];pixels[k+2]=bg[2];pixels[k+3]=255;}
 const paint=(x,y,rgb,a=1)=>{if(x<0||x>=w||y<0||y>=h||a<=0)return;const k=4*(y*w+x);for(let c=0;c<3;c++)pixels[k+c]=pixels[k+c]*(1-a)+rgb[c]*a;};
 const line=(axis,pos,from,to,color,width=1,dashed=false)=>{
  for(let p=Math.floor(pos-width/2);p<=Math.ceil(pos+width/2);p++){
   const coverage=Math.max(0,Math.min(p+1,pos+width/2)-Math.max(p,pos-width/2));
   for(let t=Math.max(0,Math.floor(from));t<Math.ceil(to);t++)if(!dashed||t%7<4)paint(axis==='X'?p:t,axis==='X'?t:p,color,coverage);
  }
 };
 if(kind==='digital'&&!power)return {width:w,height:h,pixels};
 for(let i=1;i<50;i++)if(i%5)line('X',i*dx/5,0,h,[36,79,61],.6);
 for(let i=1;i<40;i++)if(i%5)line('Y',i*dy/5,0,w,[36,79,61],.6);
 for(let i=0;i<=10;i++)line('X',i*dx,0,h,[73,122,97],.9);
 for(let i=0;i<=8;i++)line('Y',i*dy,0,w,[73,122,97],.9);
 line('X',5*dx,0,h,[115,146,127],1.2);line('Y',4*dy,0,w,[115,146,127],1.2);
 for(let i=0;i<=50;i++)line('X',i*dx/5,4*dy-4,4*dy+4,[115,146,127],.8);
 for(let i=0;i<=40;i++)line('Y',i*dy/5,5*dx-4,5*dx+4,[115,146,127],.8);
 if(!power)return {width:w,height:h,pixels};
 const glyphs={A:['01110','10001','10001','11111','10001','10001','10001'],B:['11110','10001','10001','11110','10001','10001','11110']};
 if(cursor.axis!=='OFF')for(const [name,v,color]of [['A',cursor.a,[228,240,247]],['B',cursor.b,[239,156,207]]]){
  const x=(v+5)*dx,y=(4-v)*dy;
  if(cursor.axis==='X')line('X',x,0,h,color,.8,true);else line('Y',y,0,w,color,.8,true);
  const gx=Math.max(2,Math.min(w-12,cursor.axis==='X'?Math.round(x+3):4)),gy=Math.max(2,Math.min(h-16,cursor.axis==='X'?4:Math.round(y-17)));
  glyphs[name].forEach((row,j)=>[...row].forEach((bit,i)=>{if(bit==='1')for(let a=0;a<2;a++)for(let b=0;b<2;b++)paint(gx+2*i+a,gy+2*j+b,color);}));
 }
 let trace=rasterizeTraces(lines).pixels;
 // Defocus acts on the displayed beam. Placement may not bypass this blur.
 const radius=kind==='analog'?Math.ceil((1-focus)*2.5):0;
 if(radius>0&&lines.length){
  for(const vertical of [false,true]){
   const out=new Uint8ClampedArray(trace.length),n=2*radius+1;
   for(let y=0;y<h;y++)for(let x=0;x<w;x++)for(let c=0;c<4;c++){
    let sum=0;for(let d=-radius;d<=radius;d++){const xx=vertical?x:x+d,yy=vertical?y+d:y;if(xx>=0&&xx<w&&yy>=0&&yy<h)sum+=trace[4*(yy*w+xx)+c];}
    out[4*(y*w+x)+c]=sum/n;
   }trace=out;
  }
 }
 const brightness=.2+.75*intensity;
 for(let k=0;k<pixels.length;k+=4){const a=trace[k+3]/255*brightness;if(a>0)for(let c=0;c<3;c++)pixels[k+c]=pixels[k+c]*(1-a)+trace[k+c]*brightness;}
 return {width:w,height:h,pixels};
}
