// Input coordinates only. All resulting motion still goes through engine.move.
// Library coordinates: +X right, +Y down, +Z toward the initial front camera.
export function cameraBasis(view) {
  const h=view.horizontal*Math.PI/180, v=view.vertical*Math.PI/180;
  const sh=Math.sin(h),ch=Math.cos(h),sv=Math.sin(v),cv=Math.cos(v);
  return [[ch,0,-sh],[sh*sv,cv,ch*sv],[sh*cv,-sv,ch*cv]];
}
export function toWorldDelta(delta, frame, view) {
  if(frame===undefined||frame==='world')return [...delta];
  if(frame!=='camera')throw new Error('Unknown move frame');
  const basis=cameraBasis(view);
  return [0,1,2].map(i=>delta.reduce((sum,a,j)=>sum+a*basis[j][i],0));
}
