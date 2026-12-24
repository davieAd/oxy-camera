/* GPU color pipeline + monitoring assists (Safari has no ctx.filter). */
function Grader(canvas){
 const gl=canvas.getContext('webgl',{antialias:false,preserveDrawingBuffer:false});
 if(!gl)return null;
 const vs='attribute vec2 p;varying vec2 v;uniform float mir;void main(){v=vec2(mir>.5?.5-p.x*.5:.5+p.x*.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}';
 const fs=`precision mediump float;varying vec2 v;uniform sampler2D t;uniform vec2 px;
 uniform float ev,temp,tint,con,sat,flatk,split,zeb,peak,fc,time;
 float L(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
 void main(){vec3 c=texture2D(t,v).rgb;
  c*=pow(2.,ev);
  c*=vec3(1.+temp*.25+tint*.08,1.-tint*.16,1.-temp*.25+tint*.08);
  c=mix(c,c*.72+.12,flatk);
  c=(c-.5)*con+.5;
  c=mix(vec3(L(c)),c,sat);
  c+=split*mix(vec3(-.04,.02,.06),vec3(.06,.01,-.05),smoothstep(.2,.8,L(c)));
  c=clamp(c,0.,1.);float l=L(c);
  if(fc>.5){c=l<.03?vec3(.45,0.,.6):l<.1?vec3(0.,.2,.9):(l>.38&&l<.46)?vec3(.1,.75,.2):(l>.52&&l<.6)?vec3(1.,.55,.65):l>.97?vec3(1.,0.,0.):l>.9?vec3(1.,.9,0.):vec3(l);}
  if(zeb>0.&&l>=zeb&&mod((v.x/px.x+v.y/px.y)*.5-time*30.,12.)<6.)c=vec3(0.);
  if(peak>.5){float m=L(texture2D(t,v).rgb);float d=abs(m-L(texture2D(t,v+vec2(px.x,0.)).rgb))+abs(m-L(texture2D(t,v+vec2(0.,px.y)).rgb));if(d>.14)c=vec3(1.,.1,.1);}
  gl_FragColor=vec4(c,1.);}`;
 const sh=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));return s};
 let pr,u={};
 function init(){
  pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,vs));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,fs));gl.linkProgram(pr);gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
  const a=gl.getAttribLocation(pr,'p');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  for(const [k,x] of [['WRAP_S','CLAMP_TO_EDGE'],['WRAP_T','CLAMP_TO_EDGE'],['MIN_FILTER','LINEAR'],['MAG_FILTER','LINEAR']])gl.texParameteri(gl.TEXTURE_2D,gl['TEXTURE_'+k],gl[x]);
  for(const n of ['px','ev','temp','tint','con','sat','flatk','split','zeb','peak','fc','time','mir'])u[n]=gl.getUniformLocation(pr,n);
 }
 init();
 canvas.addEventListener('webglcontextlost',e=>e.preventDefault());
 canvas.addEventListener('webglcontextrestored',init);
 return {draw(video,p,maxW){
  const vw=video.videoWidth,vh=video.videoHeight;if(!vw||gl.isContextLost())return;
  const k=Math.min(1,maxW/Math.max(vw,vh)),w=Math.round(vw*k),h=Math.round(vh*k);
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  gl.viewport(0,0,w,h);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,video);
  gl.uniform2f(u.px,1/w,1/h);
  for(const n of ['ev','temp','tint','con','sat','flatk','split','zeb','peak','fc','mir'])gl.uniform1f(u[n],+p[n]||0);
  gl.uniform1f(u.time,performance.now()/1000%100);
  gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
 }};
}
