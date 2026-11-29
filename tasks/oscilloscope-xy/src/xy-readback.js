// Author reference readback from the same polyline that is plotted on the screen.
// Extrema at the two cut ends of the acquired trace are incomplete events.
function tangentEvents(points,axis,high,span){
 const other=1-axis,threshold=high-span*.015,events=[];
 for(let i=0;i<points.length;i++){
  if(points[i][axis]<threshold)continue;
  const start=i;
  while(i+1<points.length&&points[i+1][axis]>=threshold)i++;
  if(start===0||i===points.length-1)continue;
  // Equal-height crossings bracket the sinusoidal turning point. Interpolate
  // between them so an ADC plateau does not quantize the transverse location.
  const crossing=j=>j+(threshold-points[j][axis])/(points[j+1][axis]-points[j][axis]);
  const peak=(crossing(start-1)+crossing(i))/2,left=Math.floor(peak);
  events.push(points[left][other]+(peak-left)*(points[left+1][other]-points[left][other]));
 }
 return events;
}

function recurringTangencies(events,span){
 const tolerance=.045*span;
 for(let count=1;count<=4&&events.length>=2*count;count++){
  // Compare corresponding turning points on consecutive traversals. This
  // allows slight drift without merging every visited point into a global bin.
  if(events.slice(count).some((value,i)=>Math.abs(value-events[i])>tolerance))continue;
  const sorted=events.slice(0,count).sort((a,b)=>a-b);
  if(sorted.some((value,i)=>i>0&&value-sorted[i-1]<=tolerance))return null;
  return count;
 }
 return null;
}

export function readXY(trace){
 const points=trace?.points??[];
 if(points.length<100)return null;
 const spans=[],highs=[];
 for(let axis=0;axis<2;axis++){
  const values=points.map(point=>point[axis]),lo=Math.min(...values),hi=Math.max(...values);
  if(hi-lo<.5||lo<-(axis===0?4.9:3.9)||hi>(axis===0?4.9:3.9))return null;
  spans.push(hi-lo);highs.push(hi);
 }
 const right=recurringTangencies(tangentEvents(points,0,highs[0],spans[0]),spans[1]);
 const top=recurringTangencies(tangentEvents(points,1,highs[1],spans[1]),spans[0]);
 return right&&top?{right,top}:null;
}
