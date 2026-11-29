// Native angular lens rasterizer. The sole scene input is actual ray radiance.
// This has no cart/recording/target fields and applies equally to all geometry.
export function makeAngularLens(THREE,renderer,optics,video) {
 if(!renderer)return {render(){},destroy(){}};
 const n=video.rayTextureSize;
 const target=new THREE.WebGLRenderTarget(n,n,{minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter});
 target.samples=4;
 const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
 const material=new THREE.ShaderMaterial({
  uniforms:{rays:{value:target.texture},size:{value:new THREE.Vector2(video.sensorWidth,video.sensorHeight)},
   center:{value:new THREE.Vector2(optics.centerUPX,optics.centerVPX)},f:{value:optics.focalPX},overscan:{value:n}},
  vertexShader:'void main(){gl_Position=vec4(position.xy,0.0,1.0);}',
  fragmentShader:`uniform sampler2D rays;uniform vec2 size,center;uniform float f,overscan;
   void main(){
    vec2 raw=vec2(gl_FragCoord.x,size.y-gl_FragCoord.y);
    vec2 angular=(raw-center)/f;
    float theta=length(angular);
    float gain=theta>0.000001?tan(theta)/theta:1.0;
    vec2 ray=angular*gain;
    vec2 uv=vec2(0.5)+f/overscan*vec2(ray.x,-ray.y);
    if(theta>=1.5707963||min(uv.x,uv.y)<0.0||max(uv.x,uv.y)>1.0)
      gl_FragColor=vec4(0.0,0.0,0.0,1.0);
    else gl_FragColor=texture2D(rays,uv);
    #include <colorspace_fragment>
   }`,depthTest:false,depthWrite:false,
 });
 const plane=new THREE.Mesh(new THREE.PlaneGeometry(2,2),material);scene.add(plane);
 return {
  render(source,pinhole){renderer.setRenderTarget(target);renderer.render(source,pinhole);
   renderer.setRenderTarget(null);renderer.render(scene,camera);},
  destroy(){target.dispose();plane.geometry.dispose();material.dispose();},
 };
}
