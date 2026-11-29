import {THREE, box, label, tick, material} from './scene.js';
import {clamp} from './core.js';
function groupAt(parent, position) { const g = new THREE.Group(); g.position.set(...position); parent.add(g); return g; }
// Textures are generated locally once and updated only by explicit set() calls.
export function createSurface(parent, {position = [0, 0, 0], width = 90, height = 58, pixels = 2048} = {}) {
  const group = groupAt(parent, position), canvas = document.createElement('canvas');
  canvas.width = pixels; canvas.height = Math.round(pixels * height / width);
  const ctx = canvas.getContext('2d'), texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace; texture.generateMipmaps = false; texture.minFilter = THREE.LinearFilter; texture.magFilter = THREE.LinearFilter;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({map: texture, side: THREE.DoubleSide}));
  mesh.scale.y = -1; group.add(mesh);
  return {group, canvas, ctx, texture, mesh, update(draw) { ctx.save(); draw(ctx, canvas.width, canvas.height); ctx.restore(); texture.needsUpdate = true; }};
}
export function createLinearScale(stage, parent, {position = [0, 0, 0], min = 0, max = 30, step = .5, major = 5, mmPerUnit = 2, height = 10, pointer = true, align = 'start'} = {}) {
  const group = groupAt(parent, position), width = (max - min) * mmPerUnit;
  box(group, [width + 6, height, .4], [width / 2, 0, -.22], '#f4f3e9', false);
  const n = Math.round((max - min) / step);
  for (let i = 0; i <= n; i++) {
    const value = min + i * step, x = i * step * mmPerUnit, big = Math.abs(value / major - Math.round(value / major)) < 1e-8;
    const length = big ? 3.5 : 2;
    tick(stage, group, x, align === 'end' ? 3.5 - length : 0, length, .01);
    if (big) label(group, String(+value.toFixed(6)), [x, -2.1, .02], {width: 5, height: 2.5});
  }
  const mark = new THREE.Group(); group.add(mark); mark.visible = pointer;
  // Pointer is itself the native reading, no precise moving body or plate edge.
  tick(stage, mark, 0, 3.7, 2.8, .04, '#a52a25', 2.4);
  return {group, mark, set(value) { mark.position.x = (value - min) * mmPerUnit; },
    halfDivision: step * mmPerUnit / 2};
}
export function createVernier(stage, parent, {position = [0, 0, 0], range = 150, divisions = 50, mainStep = 1, heightDifference = .3} = {}) {
  const group = groupAt(parent, position);
  const main = createLinearScale(stage, group, {max: range, step: mainStep, major: 10 * mainStep, mmPerUnit: 1, pointer: false, align: 'end'});
  const marks = new THREE.Group(), carrier = new THREE.Group(); group.add(carrier, marks);
  const pitch = mainStep * (divisions - 1) / divisions;
  box(carrier, [divisions * pitch + 4, 5, heightDifference], [divisions * pitch / 2, 6, heightDifference / 2], '#f4f3e9', false);
  for (let i = 0; i <= divisions; i++) {
    tick(stage, marks, i * pitch, 3.5, i % 5 === 0 ? 1.8 : 1.1, heightDifference + .007);
    if (i % 5 === 0) label(marks, String(i), [i * pitch, 6.4, heightDifference + .008], {width: 2.5, height: 1.5});
  }
  return {group, main, marks, carrier, leastCount: mainStep / divisions,
    set(value, carrierPosition = 0) { marks.position.x = value; carrier.position.x = carrierPosition; }};
}
// A real cylindrical scale around the X axis, with a stationary front index.
export function createDrum(parent, {position = [0, 0, 0], radius = 8, length = 12, divisions = 50, pitch = .5} = {}) {
  const group = groupAt(parent, position), rotor = new THREE.Group(); group.add(rotor);
  const c = document.createElement('canvas'); c.width = 4096; c.height = 512;
  const ctx = c.getContext('2d'); ctx.fillStyle = '#f4f3e9'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#142229'; ctx.font = '72px DejaVu Sans'; ctx.textAlign = 'center';
  for (let i = 0; i < divisions; i++) { const x = i * c.width / divisions; ctx.fillRect(x, 0, 4, i % 5 === 0 ? 200 : 110); if (i % 5 === 0) { ctx.save(); ctx.translate(x, 310); ctx.transform(0, -1, -1, 0, 0, 0); ctx.textBaseline = 'middle'; ctx.fillText(String(i), 0, 0); ctx.restore(); } }
  const texture = new THREE.CanvasTexture(c); texture.generateMipmaps = false; texture.minFilter = THREE.LinearFilter; texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 128), new THREE.MeshBasicMaterial({map: texture})); mesh.rotation.z = -Math.PI / 2; rotor.add(mesh);
  box(group, [length + 4, .15, .08], [0, 0, radius + .15], '#a52a25', false);
  return {group, rotor, set(value) { rotor.rotation.x = -2 * Math.PI * value / pitch; }, halfDivision: Math.PI * radius / divisions};
}
const SEGMENTS = {0: 'ab cdef'.replaceAll(' ', ''), 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgecd', 7: 'abc', 8: 'abcdefg', 9: 'abfgcd', '-': 'g'};
export function drawDigits(ctx, text, x, y, height, color = '#94e8bf') {
  const w = height * .52, t = height * .085;
  for (const ch of String(text)) {
    ctx.fillStyle = color;
    if (ch === '.') { ctx.fillRect(x, y + height - t, t, t); x += t * 2; continue; }
    const rects = {a: [t, 0, w - 2*t, t], g: [t, height/2-t/2, w-2*t, t], d: [t,height-t,w-2*t,t], f:[0,t,t,height/2-1.5*t], b:[w-t,t,t,height/2-1.5*t], e:[0,height/2+t/2,t,height/2-1.5*t], c:[w-t,height/2+t/2,t,height/2-1.5*t]};
    for (const seg of SEGMENTS[ch] ?? '') { const [a,b,c,d] = rects[seg]; ctx.fillRect(x+a,y+b,c,d); }
    x += w + t * 1.5;
  }
}
export function createDigital(parent, options = {}) {
  const surface = createSurface(parent, {width: 35, height: 10, pixels: 1536, ...options});
  return {...surface, set(value, {decimals = 2, unit = '', brightness = 1} = {}) {
    surface.update((ctx,w,h) => { ctx.fillStyle = '#101d1b'; ctx.fillRect(0,0,w,h); ctx.globalAlpha = clamp(brightness,0,1); drawDigits(ctx, typeof value === 'string' ? value : value.toFixed(decimals), w*.035, h*.12, h*.72); if (unit) { ctx.font = `${h*.24}px DejaVu Sans`; ctx.fillText(unit,w*.8,h*.85); } });
  }};
}
export function createReadingWindow(parent, options = {}) {
  const surface = createSurface(parent, {width: 30, height: 9, pixels: 1536, ...options});
  return {...surface, set(text) { surface.update((ctx,w,h) => { ctx.fillStyle='#182026';ctx.fillRect(0,0,w,h);ctx.fillStyle='#eee9d8';ctx.fillRect(8,8,w-16,h-16);ctx.fillStyle='#142229';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=`${h*.78}px DejaVu Sans Mono`;ctx.fillText(String(text),w/2,h/2,w-35); }); }};
}
export function createDial(stage, parent, {position = [0,0,0], radius = 15, min = 0, max = 100, divisions = 50, start = -135, end = 135} = {}) {
  const group = groupAt(parent, position), face = new THREE.Mesh(new THREE.CircleGeometry(radius, 96), material('#f4f3e9')); group.add(face);
  for (let i=0;i<=divisions;i++) {
    const angle=(start+(end-start)*i/divisions)*Math.PI/180, major=i%5===0;
    const g=new THREE.Group();g.rotation.z=angle;group.add(g);
    tick(stage,g,0,-radius*.9,major?radius*.17:radius*.1,.01);
    if(major) label(group,String(+(min+(max-min)*i/divisions).toFixed(2)),[Math.sin(angle)*radius*.63,-Math.cos(angle)*radius*.63,.02],{width:5,height:2});
  }
  const needle = box(group,[.3,radius*.78,.06],[0,-radius*.39,.06],'#a52a25',false), pivot=new THREE.Group();group.remove(needle);pivot.add(needle);group.add(pivot);
  return {group,set(value){pivot.rotation.z=(start+(end-start)*(value-min)/(max-min))*Math.PI/180;},halfDivision:radius*.8*(end-start)*Math.PI/180/divisions/2};
}
// Samples use DIVISIONS, centered at (0,0); +Y is upward on the native screen.
// The task owns signal/trigger/coupling physics. Explicit phase gives deterministic
// unlocked traces without wall-clock animation or randomness during rendering.
export function createScope(parent, {position = [0,0,0], width = 90, height = 58, xDivs = 10, yDivs = 8, margin = 5, pixels = 2048} = {}) {
  const surface = createSurface(parent,{position,width,height,pixels});
  const chart = {width:width-2*margin,height:height-2*margin,xDivs,yDivs};
  return {...surface, chart,
    set({mode='waveform',channels=[],xy=[],intensity=.8,focus=1,offset=[0,0]}={}) {
      surface.update((ctx,w,h)=>{
        const scale=w/width, left=margin*scale, top=margin*scale, cw=chart.width*scale, ch=chart.height*scale;
        ctx.fillStyle='#0a201d';ctx.fillRect(0,0,w,h);
        const px=x=>left+(x/xDivs+.5)*cw,py=y=>top+(.5-y/yDivs)*ch;
        ctx.strokeStyle='#466c5b';ctx.lineWidth=.11*scale;
        for(let i=0;i<=xDivs;i++){ctx.beginPath();ctx.moveTo(left+i*cw/xDivs,top);ctx.lineTo(left+i*cw/xDivs,top+ch);ctx.stroke();}
        for(let i=0;i<=yDivs;i++){ctx.beginPath();ctx.moveTo(left,top+i*ch/yDivs);ctx.lineTo(left+cw,top+i*ch/yDivs);ctx.stroke();}
        ctx.lineWidth=2.2;ctx.strokeStyle='#75927a';
        ctx.beginPath();ctx.moveTo(px(0),top);ctx.lineTo(px(0),top+ch);ctx.moveTo(left,py(0));ctx.lineTo(left+cw,py(0));ctx.stroke();
        for(let i=0;i<=xDivs*5;i++){ctx.beginPath();ctx.moveTo(left+i*cw/xDivs/5,py(0)-3*scale/4);ctx.lineTo(left+i*cw/xDivs/5,py(0)+3*scale/4);ctx.stroke();}
        for(let i=0;i<=yDivs*5;i++){ctx.beginPath();ctx.moveTo(px(0)-3*scale/4,top+i*ch/yDivs/5);ctx.lineTo(px(0)+3*scale/4,top+i*ch/yDivs/5);ctx.stroke();}
        ctx.save();ctx.beginPath();ctx.rect(left,top,cw,ch);ctx.clip();
        const traces=mode==='xy'?[{samples:xy,color:'#5aff84'}]:channels;
        for(const trace of traces){
          const points=trace.samples??[]; if(points.length<2)continue;
          ctx.strokeStyle=trace.color??'#5aff84';ctx.globalAlpha=clamp(intensity,0,1);
          ctx.lineJoin='round';ctx.lineCap='round';ctx.lineWidth=(.13+(1-clamp(focus,0,1))*1.0)*scale;
          ctx.filter=focus<.95?`blur(${(1-clamp(focus,0,1))*1.8*scale}px)`:'none';
          ctx.beginPath();points.forEach((p,i)=>{const x=px(p[0]+offset[0]),y=py(p[1]+offset[1]);if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);});ctx.stroke();
        }
        ctx.restore();ctx.filter='none';
      });
    },
    halfMinorDivision: Math.min(chart.width/xDivs,chart.height/yDivs)*.1,
  };
}
export function sineTrace({amplitude=2,cycles=2,phase=0,offset=0,xDivs=10,samples=1601}={}) {
  return Array.from({length:samples},(_,i)=>{const u=i/(samples-1);return [(u-.5)*xDivs,offset+amplitude*Math.sin(2*Math.PI*cycles*u+phase)];});
}
export function xyTrace({xAmplitude=3,yAmplitude=3,xCycles=1,yCycles=1,phase=0,samples=2001}={}) {
  return Array.from({length:samples},(_,i)=>{const t=2*Math.PI*i/(samples-1);return [xAmplitude*Math.sin(xCycles*t),yAmplitude*Math.sin(yCycles*t+phase)];});
}
