// Actual native raster transfer. No detected edge or inferred index appears.
export const FIELD_SIZE = 512;
export const FIELD_ROW = 224;
// Read strips clear of the physical 0.8-mm tick strokes (near rows 175/337).
// The browser reads the painted reticle too; do not mistake an etched tick
// for a transmitted-light transition. These rows still lie inside the pupil.
export const UPPER_ROW = 160;
export const LOWER_ROW = 352;

const encode = intensity => Math.round(255 * Math.max(0,Math.min(1,intensity)) ** (1/2.2));
function dimensions(pattern) {
 const n=Math.round(Math.sqrt(pattern.length));
 return n*n===pattern.length && n>32 ? n : 0;
}
function pixel(pattern,n,x,y) {
 if(!n) {
  const q=x/511*(pattern.length-1),i=Math.floor(q),f=q-i;
  return encode((pattern[i]??0)+((pattern[Math.min(i+1,pattern.length-1)]??0)-(pattern[i]??0))*f);
 }
 const u=x/511*(n-1),v=y/511*(n-1),i=Math.floor(u),j=Math.floor(v),f=u-i,g=v-j;
 const a=pattern[j*n+i],b=pattern[j*n+Math.min(i+1,n-1)];
 const c=pattern[Math.min(j+1,n-1)*n+i],d=pattern[Math.min(j+1,n-1)*n+Math.min(i+1,n-1)];
 return encode((a+(b-a)*f)*(1-g)+(c+(d-c)*f)*g);
}
export function fieldRedColumns(pattern,power,row=FIELD_ROW) {
 const out=new Uint8Array(FIELD_SIZE);
 if(!power)return out;
 const n=dimensions(pattern);
 for(let x=0;x<FIELD_SIZE;x++)out[x]=pixel(pattern,n,x,row);
 return out;
}
export function fieldRedRaster(pattern,power) {
 const out=new Uint8Array(FIELD_SIZE*FIELD_SIZE);
 if(!power)return out;
 const n=dimensions(pattern);
 for(let y=0;y<FIELD_SIZE;y++)for(let x=0;x<FIELD_SIZE;x++)
  out[y*FIELD_SIZE+x]=pixel(pattern,n,x,y);
 return out;
}
