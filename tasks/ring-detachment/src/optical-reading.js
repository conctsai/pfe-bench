// Reading of a native displayed optical image, used only by the public-action reference.
// No world pose, ring dimensions, target, or continuous travel enters this extraction.
export function opticalEdges(image) {
 const {width:W,height:H,data}=image,y=Math.floor(H/2)-8;
 const dark=x=>{const i=4*(y*W+x);return data[i]<100&&data[i+1]<110&&data[i+2]<110;};
 const edges=[];
 for(let x=1;x<W;x++)if(dark(x)!==dark(x-1))edges.push(x);
 return edges;
}
export function thinWirePair(image,fieldMm) {
 const e=opticalEdges(image);
 for(let i=0;i+1<e.length;i+=2) {
  const width=(e[i+1]-e[i])*fieldMm/image.width;
  if(e[i]>4&&e[i+1]<image.width-4&&width>.04&&width<.3)return [e[i],e[i+1]];
 }
 return null;
}
