// Live camera/ground-glass textures, from the radiance samples in world.read().
// No fitted circle or numerical diameter is drawn over the optical image.
export function drawRadiance(c, image, cx, cy, pixelsPerMM, rect) {
  const maxR=(image.levels.length-1)*image.pitchMM*pixelsPerMM;
  const gradient=c.createRadialGradient(cx,cy,0,cx,cy,maxR);
  for (let i=0;i<image.levels.length;i++) {
    const v=image.levels[i]/255;
    gradient.addColorStop(i/(image.levels.length-1),
      `rgb(${Math.round(17+211*v)},${Math.round(29+217*v)},${Math.round(34+177*v)})`);
  }
  c.fillStyle=gradient; c.fillRect(...rect);
}

export function drawCamera(c,state) {
  const W=1600,H=1100,left=80,right=1520,cy=455;
  const scale=(right-left)/(2*state.image.halfMM);
  c.fillStyle='#132128'; c.fillRect(0,0,W,H);
  c.fillStyle='#dde6df'; c.font='32px sans-serif'; c.textAlign='left';
  c.textAlign='right'; c.font='25px sans-serif';
  drawRadiance(c,state.image,W/2,cy,scale,[left,85,right-left,740]);
  if (state.screenMode==='screen') {
    const at=v=>W/2+v*scale;
    // Graticule is calibrated in the ground-glass plane, not in output angle.
    c.strokeStyle='rgba(94,125,125,.36)'; c.lineWidth=1.2;
    for (let n=-9;n<=9;n++) {
      c.beginPath();c.moveTo(at(n),85);c.lineTo(at(n),825);c.stroke();
    }
    c.strokeStyle='#acbda8'; c.lineWidth=1.4;
    c.beginPath();c.moveTo(left,cy);c.lineTo(right,cy);c.stroke();
    c.fillStyle='#e5e1c9';c.fillRect(left,838,right-left,156);
    c.strokeStyle='#20353b';c.fillStyle='#20353b';c.lineWidth=2;
    c.font='32px sans-serif';c.textAlign='center';
    for(let i=-100;i<=100;i++) {
      const x=at(i/10),major=i%10===0;
      c.beginPath();c.moveTo(x,846);
      c.lineTo(x,major?883:i%5===0?873:861);c.stroke();
      if(major)c.fillText(String(i/10),x,932);
    }
    c.font='26px sans-serif';c.fillText('mm',W/2,980);
  } else {
    c.strokeStyle='#657c7c';c.lineWidth=2;
    // Unnumbered fiducials only: this channel cannot compare angular sizes.
    for(const sign of [-1,1]) {
      c.beginPath();c.moveTo(W/2+sign*36,cy);c.lineTo(W/2+sign*64,cy);c.stroke();
      c.beginPath();c.moveTo(W/2,cy+sign*36);c.lineTo(W/2,cy+sign*64);c.stroke();
    }
  }
  c.fillStyle='#abbfb9';c.font='38px monospace';c.textAlign='center';
  if(state.screenMode==='screen'){const i=Math.round(state.cursorMM/state.image.pitchMM);c.fillText(`r ${state.cursorMM.toFixed(2)} mm    L ${String(state.image.levels[i]).padStart(3,'0')}`,W/2,1050);}
}

export function drawGroundGlass(c,state) {
  c.fillStyle='#c5d0c7';c.fillRect(0,0,512,512);
  if(state.screenMode!=='screen')return;
  const scale=512/26;
  drawRadiance(c,state.image,256,256,scale,[0,0,512,512]);
  c.fillStyle='#e5e1c9';c.fillRect(256-10*scale,256+5.3*scale,20*scale,2.2*scale);
  c.strokeStyle='#243a3c';c.fillStyle='#243a3c';c.lineWidth=.65;
  c.font='12px sans-serif';c.textAlign='center';
  for(let i=-100;i<=100;i++) {
    const x=256+i/10*scale, y=256+5.4*scale;
    c.beginPath();c.moveTo(x,y);c.lineTo(x,y+(i%10===0?8:i%5===0?5:3));c.stroke();
    if(i%20===0)c.fillText(String(i/10),x,y+23);
  }
}
