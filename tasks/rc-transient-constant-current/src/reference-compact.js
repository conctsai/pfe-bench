// Author-only elimination of actions that leave the world and camera unchanged.
// No measurements, waiting time, physical controls or public API are merged.
export function compactReference(iterator, view, front) {
 const close=(a,b)=>Math.abs(a-b)<1e-8;
 return {next() {
  for (;;) {
   const action=iterator.next().value??null;
   if (!action) return null;
   const v=view();
   if (action.action==='front' && close(v.horizontal,front.horizontal) && close(v.vertical,front.vertical)
    && close(v.zoom,front.zoom) && v.target.every((x,i)=>close(x,front.target[i]))) continue;
   if (action.action==='look' && close(action.horizontal??0,0) && close(action.vertical??0,0)
    && close(action.zoom??1,1) && close(action.focus_x??.5,.5) && close(action.focus_y??.5,.5)) continue;
   // Retain explicit rotary touches: the public apparatus coverage check
   // includes controls whose requested setting happens to equal the initial one.
   return action;
  }
 }};
}
