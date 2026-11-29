// The camera and the actual ground glasses paint the SAME live samples.
// No fitted focus marker, focal length, magnification or arithmetic overlay.
const color=v=>`rgb(${Math.round(13+224*v)},${Math.round(28+215*v)},${Math.round(32+167*v)})`;
export function drawSlit(c,image,rect) {
  const [x,y,w,h]=rect,g=c.createLinearGradient(x,0,x+w,0);
  for(let i=0;i<image.levels.length;i++)g.addColorStop(i/(image.levels.length-1),color(image.levels[i]/255));
  c.fillStyle=g;c.fillRect(x,y,w,h);
}
export function drawPoint(c,image,rect) {
  const [x,y,w,h]=rect,scale=Math.min(w,h)/(2*image.halfMM);
  const radius=(image.levels.length-1)*image.pitchMM*scale;
  const g=c.createRadialGradient(x+w/2,y+h/2,0,x+w/2,y+h/2,radius);
  for(let i=0;i<image.levels.length;i++)g.addColorStop(i/(image.levels.length-1),color(image.levels[i]/255));
  c.fillStyle=g;c.fillRect(x,y,w,h);
}
export function drawConjugateCamera(c,state) {
  const W=1680,H=1220;
  c.fillStyle='#17272e';c.fillRect(0,0,W,H);
  c.fillStyle='#e3ece2';c.font='40px sans-serif';c.textAlign='left';
  c.fillText(state.channel==='INF'?'INFINITY CAMERA':'GROUND GLASS  /  '+state.channel,54,66);
  c.textAlign='right';c.font='29px sans-serif';
  c.fillStyle=state.lit?'#94e5b3':'#e8c487';
  c.fillText(!state.power?'LIGHT OFF':state.lit?'LIVE':'DOCK INTERLOCK',W-54,66);
  const imageRect=[80,108,1520,650];
  if(state.image.kind==='slit')drawSlit(c,state.image,imageRect);
  else drawPoint(c,state.image,imageRect);
  c.strokeStyle='#6a8c8d';c.lineWidth=2;c.strokeRect(...imageRect);
  c.textAlign='center';c.fillStyle='#a8c2bc';c.font='27px sans-serif';
  c.fillText(state.channel==='INF'?'COLLIMATED POINT  •  NO ANGULAR SCALE':'CENTRAL SLIT IMAGE  •  CAMERA AUTO GAIN',W/2,802);
  c.fillStyle='#dce2cf';c.fillRect(54,845,W-108,260);
  c.fillStyle='#294048';c.font='29px sans-serif';
  if(state.channel==='INF') {
    c.textAlign='left';c.fillText('COMMON AXIS  /  mm',94,898);
    c.font='32px sans-serif';c.fillText('LENS SEPARATION',94,977);
    c.textAlign='right';c.font='94px monospace';
    c.fillText(state.encoders.separationMM.toFixed(1),W-104,1034);
  } else {
    const rail=state.encoders[state.channel];
    c.textAlign='left';
    c.fillText(state.channel==='A'?'A RAIL  /  mm':'B RAIL  /  mm  •  LOCAL DATUM',94,898);
    const fields=[['OBJECT',rail.objectMM],['LENS '+state.channel,rail.lensMM],['SCREEN',rail.screenMM]];
    fields.forEach(([label,value],i)=>{
      const x=300+i*540;c.textAlign='center';c.font='29px sans-serif';c.fillText(label,x,961);
      c.font='83px monospace';c.fillText(value.toFixed(1),x,1060);
    });
  }
  c.fillStyle='#bfd2c6';c.font='28px sans-serif';c.textAlign='center';
  const location=x=>x==='rail'?'RAIL':x==='axis'?'AXIS':'IN TRANSIT';
  c.fillText(`A: ${location(state.docks.A)}     B: ${location(state.docks.B)}`,W/2,1174);
}
export function drawConjugateGlass(c,image) {
  if(image.kind==='slit')drawSlit(c,image,[0,0,c.canvas.width,c.canvas.height]);
  else {c.fillStyle='#25383b';c.fillRect(0,0,c.canvas.width,c.canvas.height);}
}
