import {H} from './coupled-geometry.js';

export function makeScope(stage,h,readDisplay) {
 const {root,box,cylinder,ring,panel,texture,materials:m}=stage;
 const body=stage.mat('#565b57',.3,.55),face=stage.mat('#e8ecea',.1,.7);
 h.housing(root,H.scope.size,H.scope.center,body,4);
 box(root,[294,374,2],[1185,20,127],face);
 h.print(root,'OSC-50 / AC',[270,11],[1185,196,128.1],'#263c34');
 const dials={},caps={};
 const labels={
  scopeSpan:['SPAN','10 ms/rev'],scopeGain:['GAIN','0.025 V/div/rev'],
  scopeTrigger:['TRIGGER','0.1 V/rev'],scopeCursor:['CURSOR','10 ms/rev']
 };
 for(const [id,p] of Object.entries(H.controls).filter(([id])=>id.startsWith('scope'))) {
  const button=['scopeClear','scopeCapture'].includes(id);
  cylinder(root,button?15:24,3,[p[0],p[1],129.5],m.metal);
  if(button) {
   const cap=cylinder(root,12,5,p,m.black);caps[id]=cap;stage.register(id,cap,['press']);
   h.print(cap,id==='scopeCapture'?'TRIG':'CLR',[20,6],[0,0,2.6],'#ffffff');
   h.print(root,id==='scopeCapture'?'CAPTURE':'CLEAR',[68,7],[p[0],p[1]-24,128.1],'#263c34');
  } else {
   ring(root,23,25,2,[p[0],p[1],132],m.metal,'z');
   const knob=h.dialKnob(root,p,22);dials[id]=knob;stage.register(id,knob,['turn']);
   h.print(root,labels[id][0],[68,7],[p[0],p[1]-34,128.1],'#263c34');
   h.print(root,labels[id][1],[70,6],[p[0],p[1]+33,128.1],'#263c34');
  }
 }
 box(root,[279,189,3],[1185,95,128.2],m.black);
 const screen=texture(640,480,()=>{});
 panel(root,H.scopeScreen.size,H.scopeScreen.center,screen);
 const tube=h.terminal(root,[1009,25,138],m.black);
 const ac=h.terminal(root,[1047,25,128],m.black);
 h.cable(root,[tube,[1025,25,158],ac],m.rubber,1.8);
 let last='';
 function sync(state,r) {
  for(const [id,knob] of Object.entries(dials)) {
   const turns=id==='scopeSpan'?state.scopeSpanMs/10:id==='scopeGain'?state.scopeGainV/.025:
    id==='scopeTrigger'?state.scopeTriggerV/.1:state.scopeCursorMs/10;
   h.spin(knob,-turns*2*Math.PI);
  }
  caps.scopeCapture.position.z=H.controls.scopeCapture[2]-
   (['ARMED','SWEEP'].includes(state.scopeStatus)?1.5:0);
  if(!screen)return;
  const pixels=readDisplay.scopePixels(),key=JSON.stringify([r,pixels]);
  if(key===last)return;
  last=key;
  const c=screen.canvas.getContext('2d');
  c.fillStyle='#18261f';c.fillRect(0,0,640,480);
  if(r.power) {
   c.strokeStyle='#465e50';c.lineWidth=1;
   for(let x=120;x<=520;x+=50){c.beginPath();c.moveTo(x,42);c.lineTo(x,442);c.stroke();}
   for(let y=42;y<=442;y+=50){c.beginPath();c.moveTo(120,y);c.lineTo(520,y);c.stroke();}
   c.fillStyle='#a6beac';c.font='16px monospace';c.textAlign='right';
   for(let j=-4;j<=4;j++)c.fillText((-j*r.scopeGainV).toFixed(3)+' V',112,247+j*50);
   c.textAlign='left';c.font='16px monospace';
   c.fillText(`${r.scopeStatus}  ${r.scopeSpanMs} ms  ${r.scopeGainV.toFixed(3)} V/div`,18,23);
   c.textAlign='right';c.fillText(`TRIG ${r.scopeTriggerV.toFixed(3)} V`,622,23);
   c.textAlign='left';
   if(pixels.length) {
    c.strokeStyle='#d9ed6c';c.lineWidth=1.5;c.beginPath();
    pixels.forEach((p,i)=>i?c.lineTo(120+i,242-p):c.moveTo(120,242-p));c.stroke();
   }
   const x=120+400*r.scopeCursorMs/r.scopeSpanMs;
   c.strokeStyle='#d07c83';c.beginPath();c.moveTo(x,42);c.lineTo(x,442);c.stroke();
   c.fillStyle='#dce6df';c.font='18px monospace';
   c.fillText(`CURSOR ${r.scopeCursorMs.toFixed(1)} ms  ${r.scopeClipped?'CLIP':
    r.scopeCursorV===null?'--':r.scopeCursorV.toFixed(4)+' V'}`,65,470);
  }
  screen.texture.needsUpdate=true;
 }
 return {sync};
}
