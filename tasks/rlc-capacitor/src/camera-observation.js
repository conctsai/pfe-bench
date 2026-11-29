// Observation processing accepts only a complete final observer-camera image.
// The graticule is located by its visible color/rectangular extent, not by
// simulator object coordinates or a private native trace/display layer.
export function locateGraticule(frame){
 const {width:w,height:h,pixels}=frame,rows=new Uint32Array(h),cols=new Uint32Array(w);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const k=4*(y*w+x),r=pixels[k],g=pixels[k+1],b=pixels[k+2];
  if((g>20&&g<175&&r<120&&g>r+8&&g>b+4)||(r<45&&b<70&&g>r+7&&b>g+6)){rows[y]++;cols[x]++;}
 }
 const rowMax=Math.max(...rows),colMax=Math.max(...cols);
 if(rowMax<400||colMax<300)throw Error('No readable graticule in the observer image');
 let x0=w,x1=-1,y0=h,y1=-1;
 for(let x=0;x<w;x++)if(cols[x]>=.6*colMax){x0=Math.min(x0,x);x1=x;}
 for(let y=0;y<h;y++)if(rows[y]>=.6*rowMax){y0=Math.min(y0,y);y1=y;}
 const width=x1-x0+1,height=y1-y0+1;
 if(width<640||height<512||Math.abs(width/height-1.25)>.08)throw Error('Observer image does not resolve the complete native graticule');
 // The three bright native readout strips below the grid must be present.
 let bands=0,run=0,gap=0;
 for(let y=y1+1;y<h;y++){
  let bright=0;for(let x=x0;x<=x1;x++){const k=4*(y*w+x);if(pixels[k]>150&&pixels[k+1]>150&&pixels[k+2]>150)bright++;}
  if(bright>18){run++;gap=0;}else if(run&&++gap>2){if(run>=5)bands++;run=0;gap=0;}
 }
 if(run>=5)bands++;if(bands<3)throw Error('Native readouts are not all visible in the observer image');
 const data=new Uint8ClampedArray(width*height*4);
 for(let y=0;y<height;y++)data.set(pixels.subarray(4*((y+y0)*w+x0),4*((y+y0)*w+x1+1)),4*y*width);
 return {width,height,pixels:data,bounds:{x0,x1,y0,y1}};
}

export function copyObserverCanvas(canvas,scratch){
 scratch.width=canvas.width;scratch.height=canvas.height;
 const c=scratch.getContext('2d',{willReadFrequently:true});
 c.drawImage(canvas,0,0);
 const image=c.getImageData(0,0,scratch.width,scratch.height);
 return {width:scratch.width,height:scratch.height,pixels:image.data};
}
