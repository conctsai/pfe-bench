// Image-only landmarks for placement and timed crossings. No scene/camera data.
function imageOK(im){if(im?.width!==1280||im?.height!==720||!(im.data instanceof Uint8ClampedArray)||im.data.length!==1280*720*4)throw Error('Expected actual 1280x720 RGBA');}
function rgb(im,x,y){const k=(Math.round(y)*im.width+Math.round(x))*4;return [im.data[k],im.data[k+1],im.data[k+2]];}
const dark=c=>Math.max(...c)<150;
function groups(a){const r=[];for(const n of a){if(!r.length||n>r.at(-1).at(-1)+1)r.push([]);r.at(-1).push(n);}return r;}
export function spherePixels(im,rect,min=4,max=100,background=null){
 imageOK(im);if(background)imageOK(background);
 const ink=(x,y)=>background?Math.max(...rgb(im,x,y).map((v,i)=>Math.abs(v-rgb(background,x,y)[i])))>24:dark(rgb(im,x,y));
 const [x0,y0,x1,y1]=rect.map(Math.round),w=x1-x0+1,h=y1-y0+1,seen=new Uint8Array(w*h),found=[];
 for(let sy=0;sy<h;sy++)for(let sx=0;sx<w;sx++){
  const seed=sy*w+sx;if(seen[seed]||!ink(x0+sx,y0+sy))continue;
  const stack=[seed],pts=[];seen[seed]=1;let l=sx,r=sx,t=sy,b=sy;
  while(stack.length){const q=stack.pop(),x=q%w,y=Math.floor(q/w);pts.push([x,y]);l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
   for(const [xx,yy]of [[x-1,y],[x+1,y],[x,y-1],[x,y+1]])if(xx>=0&&xx<w&&yy>=0&&yy<h){const k=yy*w+xx;if(!seen[k]&&ink(x0+xx,y0+yy)){seen[k]=1;stack.push(k);}}
  }
  const ww=r-l+1,hh=b-t+1;if(ww<min||hh<min||ww>max||hh>max||l===0||t===0||r===w-1||b===h-1||ww/hh<.78||ww/hh>1.28)continue;
  const cx=(l+r)/2,cy=(t+b)/2,rx=ww/2,ry=hh/2,fill=pts.length/(ww*hh);
  if(fill<.62||fill>.90)continue;
  // Reject flattened/cut silhouettes rather than returning the private centre
  // of a partly visible sphere. At native small-ball resolution each quadrant
  // must reach the circular perimeter, not just share a plausible bounding box.
  const sectors=new Set();let outside=0;
  for(const [x,y]of pts){const dx=(x-cx)/rx,dy=(y-cy)/ry,q=dx*dx+dy*dy;if(q>1.25)outside++;if(q>.48&&q<1.22)sectors.add((Math.floor((Math.atan2(dy,dx)+Math.PI)*12/(2*Math.PI)))%12);}
  if(sectors.size<12||outside>Math.max(1,pts.length*.03))continue;
  const change=background?pts.reduce((sum,[x,y])=>sum+rgb(im,x0+x,y0+y).reduce((s,v,i)=>s+v-rgb(background,x0+x,y0+y)[i],0)/3,0)/pts.length:0;
  found.push({x:Math.round(x0+cx),y:Math.round(y0+cy),width:ww,height:hh,fill,change});
 }
 return found;
}
export function alignmentBackground(before,after){
 // A public 6 mm nudge separates the two complete silhouettes. Build an
 // internal background-subtraction model from the two ACTUAL observations.
 // This array is never displayed or used in place of a returned instrument PNG.
 const circles=spherePixels(after,[120,50,1160,620],18,100,before);
 const old=circles.filter(c=>c.change>25),now=circles.filter(c=>c.change< -25);
 if(old.length!==1||now.length!==1)throw Error('Public nudge requires two complete visible silhouettes '+JSON.stringify(circles));
 if(Math.abs(old[0].x-now[0].x)<(old[0].width+now[0].width)/2+1)throw Error('Nudge silhouettes overlap');
 const background={width:before.width,height:before.height,data:new Uint8ClampedArray(before.data)},b=old[0];
 for(let y=Math.floor(b.y-b.height/2)-2;y<=Math.ceil(b.y+b.height/2)+2;y++)for(let x=Math.floor(b.x-b.width/2)-2;x<=Math.ceil(b.x+b.width/2)+2;x++){const k=(y*1280+x)*4;for(let c=0;c<4;c++)background.data[k+c]=after.data[k+c];}
 return {background,before:old[0],after:now[0]};
}
export function alignmentPixels(im,background){
 imageOK(im);if(!background)throw Error('Alignment requires a public-move image calibration');
 // Background subtraction separates a reflective sphere from distant posts
 // without labelling a projected 3D centre. Occluded silhouettes still fail.
 const spheres=spherePixels(im,[120,50,1160,620],18,100,background);
 if(spheres.length!==1)throw Error('A complete isolated sphere silhouette is required '+JSON.stringify(spheres));
 const sphere=spheres[0],columns=[];
 const gray=c=>Math.max(...c)<165&&Math.max(...c)-Math.min(...c)<25;
 function longest(x,a,b){let n=0,best=0;for(let y=a;y<=b;y++){n=gray(rgb(im,x,y))?n+1:0;best=Math.max(best,n);}return best;}
 for(let x=480;x<=780;x++)if(longest(x,10,sphere.y-70)>=45&&longest(x,sphere.y+20,Math.min(710,sphere.y+185))>=65)columns.push(x);
 const runs=groups(columns).filter(g=>g.length>=25&&g.length<=95);
 if(runs.length!==1)throw Error('Both jaw shafts must define an unobstructed visible axis '+JSON.stringify({sphere,runs:runs.map(g=>[g[0],g.at(-1)]),raw:groups(columns).map(g=>[g[0],g.at(-1)]),samples:[580,600,620,640,660].map(x=>[x,longest(x,10,sphere.y-70),longest(x,sphere.y+20,Math.min(710,sphere.y+185))])}));
 const axis=Math.round((runs[0][0]+runs[0].at(-1))/2);
 return {sphere,axis};
}
export function indexPixelRows(im,x0,x1,y0=15,y1=705){
 imageOK(im);const rows=[];
 for(let y=y0;y<=y1;y++){let n=0;for(let x=x0;x<=x1;x++)if(Math.max(...rgb(im,x,y))<100)n++;if(n>=.75*(x1-x0+1))rows.push(y);}
 return groups(rows).filter(g=>g.length<=10).map(g=>Math.round((g[0]+g.at(-1))/2));
}
export function timingPixels(im){
 imageOK(im);const indices=indexPixelRows(im,641,647,300,420);
 if(indices.length!==1)throw Error('Close timing view requires an unobstructed native index '+JSON.stringify(indices));
 const balls=spherePixels(im,[1000,30,1240,670],14,35);
 if(balls.length>1)throw Error('Ambiguous close-up sphere silhouettes');
 return {ball:balls[0]??null,index:indices[0]};
}
export function fallPixels(im){
 imageOK(im);const indices=indexPixelRows(im,488,493,100,680);
 if(indices.length!==2||indices[1]-indices[0]<200)throw Error('Both native marker indices must be visible '+JSON.stringify(indices));
 const balls=spherePixels(im,[603,40,677,682],4,12);
 if(balls.length>1)throw Error('Ambiguous falling-sphere silhouettes '+JSON.stringify(balls));
 return {ball:balls[0]??null,upper:indices[0],lower:indices[1]};
}
