/*
 * Metallic Paint shader adapted for the VYBE website from React Bits.
 * Copyright (c) 2026 David Haz — MIT + Commons Clause.
 * Original visual model: Paper Liquid Metal. See THIRD_PARTY_NOTICES.txt.
 * The renderer, text layout and lifecycle below are adapted for buildless HTML.
 */
function getVybeMetalScissor(width, height, imageWidth, imageHeight, bounds, scale) {
  if (bounds[2] < bounds[0]) return [0, 0, 0, 0];
  const aspect = imageWidth / imageHeight;
  const boxH = Math.min(width / aspect, height) * scale;
  const boxW = boxH * aspect;
  const left = (width - boxW) / 2, top = (height - boxH) / 2;
  const margin = 8 + 2 * boxH / imageHeight;
  const x0 = Math.max(0, Math.floor((left + bounds[0] / imageWidth * boxW - margin) / 2) * 2);
  const x1 = Math.min(width, Math.ceil((left + (bounds[2] + 1) / imageWidth * boxW + margin) / 2) * 2);
  const y0 = Math.max(0, Math.floor((height - top - (bounds[3] + 1) / imageHeight * boxH - margin) / 2) * 2);
  const y1 = Math.min(height, Math.ceil((height - top - bounds[1] / imageHeight * boxH + margin) / 2) * 2);
  return [x0, y0, Math.max(0, x1 - x0), Math.max(0, y1 - y0)];
}

async function createVybeMetal(host, options, motion) {
  const canvas = host.querySelector('canvas');
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return;
  const vertexSource = `#version 300 es
    layout(location = 0) in vec2 a_position;
    uniform vec2 u_resolution;
    uniform float u_imageAspect;
    uniform float u_scale;
    out vec2 v_imageUV;
    void main() {
      gl_Position = vec4(a_position, 0., 1.);
      vec2 imageBox;
      imageBox.x = min(u_resolution.x / u_imageAspect, u_resolution.y) * u_imageAspect;
      imageBox.y = imageBox.x / u_imageAspect;
      v_imageUV = a_position * .5 * (u_resolution / imageBox) / u_scale + .5;
      v_imageUV.y = 1. - v_imageUV.y;
    }`;
  const fragmentSource = `#version 300 es
    precision highp float;
    uniform sampler2D u_image;
    uniform vec2 u_resolution;
    uniform float u_time;
    uniform float u_softness;
    uniform float u_repetition;
    uniform float u_dispersion;
    uniform float u_distortion;
    uniform float u_contour;
    uniform float u_angle;
    uniform vec2 u_tilt;
    uniform float u_reveal;
    in vec2 v_imageUV;
    out vec4 fragColor;
    #define PI 3.14159265358979323846
    vec2 rotate(vec2 uv, float th) { return mat2(cos(th),sin(th),-sin(th),cos(th)) * uv; }
    vec3 permute(vec3 x) { return mod(((x * 34.) + 1.) * x, 289.); }
    float snoise(vec2 v) {
      const vec4 C = vec4(.211324865405187,.366025403784439,-.577350269189626,.024390243902439);
      vec2 i = floor(v + dot(v,C.yy));
      vec2 x0 = v - i + dot(i,C.xx);
      vec2 i1 = x0.x > x0.y ? vec2(1.,0.) : vec2(0.,1.);
      vec4 x12 = x0.xyxy + C.xxzz; x12.xy -= i1;
      i = mod(i,289.);
      vec3 p = permute(permute(i.y + vec3(0.,i1.y,1.)) + i.x + vec3(0.,i1.x,1.));
      vec3 m = max(.5 - vec3(dot(x0,x0),dot(x12.xy,x12.xy),dot(x12.zw,x12.zw)),0.);
      m = m*m; m = m*m;
      vec3 x = 2.*fract(p*C.www)-1.;
      vec3 h = abs(x)-.5;
      vec3 ox = floor(x+.5);
      vec3 a0 = x-ox;
      m *= 1.79284291400159 - .85373472095314 * (a0*a0+h*h);
      vec3 g;
      g.x = a0.x*x0.x+h.x*x0.y;
      g.yz = a0.yz*x12.xz+h.yz*x12.yw;
      return 130.*dot(m,g);
    }
    float colorChanges(float c1,float c2,float stripe,vec3 w,float blur,float bump) {
      float ch = mix(c2,c1,smoothstep(0.,2.*blur,stripe));
      float border = w[0];
      ch = mix(ch,c2,smoothstep(border,border+2.*blur,stripe));
      bump = smoothstep(.2,.8,bump);
      border = w[0]+.4*(1.-bump)*w[1];
      ch = mix(ch,c1,smoothstep(border,border+2.*blur,stripe));
      border = w[0]+.5*(1.-bump)*w[1];
      ch = mix(ch,c2,smoothstep(border,border+2.*blur,stripe));
      border = w[0]+w[1];
      ch = mix(ch,c1,smoothstep(border,border+2.*blur,stripe));
      float gradientT = (stripe-w[0]-w[1])/w[2];
      float gradient = mix(c1,c2,smoothstep(0.,1.,gradientT));
      return mix(ch,gradient,smoothstep(border,border+.5*blur,stripe));
    }
    float blurEdge(vec2 uv,vec2 dudx,vec2 dudy,float centerSample) {
      vec2 r = 6. / vec2(textureSize(u_image,0));
      float sum = 4.*centerSample;
      sum += 2.*textureGrad(u_image,uv+vec2(0.,-r.y),dudx,dudy).r;
      sum += 2.*textureGrad(u_image,uv+vec2(0.,r.y),dudx,dudy).r;
      sum += 2.*textureGrad(u_image,uv+vec2(-r.x,0.),dudx,dudy).r;
      sum += 2.*textureGrad(u_image,uv+vec2(r.x,0.),dudx,dudy).r;
      sum += textureGrad(u_image,uv+vec2(-r.x,-r.y),dudx,dudy).r;
      sum += textureGrad(u_image,uv+vec2(r.x,-r.y),dudx,dudy).r;
      sum += textureGrad(u_image,uv+vec2(-r.x,r.y),dudx,dudy).r;
      sum += textureGrad(u_image,uv+vec2(r.x,r.y),dudx,dudy).r;
      return sum/16.;
    }
    void main() {
      float t = .3*(u_time+2.8);
      vec2 uv = v_imageUV;
      vec2 dudx = dFdx(uv), dudy = dFdy(uv);
      vec4 img = textureGrad(u_image,uv,dudx,dudy);
      float cycleWidth = u_repetition;
      vec2 rotatedUV = rotate(uv-.5,(-u_angle+70.)*PI/180.)+.5;
      float edge = pow(blurEdge(uv,dudx,dudy,img.r),1.6)*smoothstep(0.,.4,u_contour);
      float inside = step(0.,uv.x)*step(uv.x,1.)*step(0.,uv.y)*step(uv.y,1.);
      float opacity = img.g*inside;
      float depth = img.r;
      float diagBLtoTR = rotatedUV.x-rotatedUV.y;
      float diagTLtoBR = rotatedUV.x+rotatedUV.y;
      vec3 color1 = vec3(.98,.98,1.);
      vec3 color2 = vec3(.1,.1,.1+.1*smoothstep(.7,1.3,diagTLtoBR));
      vec2 gradUV = uv-.5-u_tilt*vec2(.18,-.12);
      float dist = length(gradUV+vec2(0.,.2*diagBLtoTR));
      gradUV = rotate(gradUV,(.25-.2*diagBLtoTR)*PI);
      float direction = gradUV.x;
      float safeY = clamp(uv.y,0.,1.);
      float bump = (1.-pow(1.8*dist,1.2))*pow(safeY,.3);
      float thinStrip1 = .12/cycleWidth*(1.-.4*bump);
      float thinStrip2 = .07/cycleWidth*(1.+.4*bump);
      float wideStrip = 1.-thinStrip1-thinStrip2;
      float n = snoise(uv-t);
      edge += (1.-edge)*u_distortion*n;
      direction += diagBLtoTR;
      direction -= 2.*n*diagBLtoTR*(smoothstep(0.,1.,edge)*(1.-smoothstep(0.,1.,edge)));
      direction *= mix(1.,1.-edge,smoothstep(.5,1.,u_contour));
      direction -= 1.7*edge*smoothstep(.5,1.,u_contour);
      direction += .2*pow(u_contour,4.)*(1.-smoothstep(0.,1.,edge));
      bump *= clamp(pow(safeY,.1),.3,1.);
      direction *= .1+(1.1-edge)*bump;
      direction *= .4+.6*(1.-smoothstep(.5,1.,edge));
      direction += .18*(smoothstep(.1,.2,uv.y)*(1.-smoothstep(.2,.4,uv.y)));
      direction += .03*(smoothstep(.1,.2,1.-uv.y)*(1.-smoothstep(.2,.4,1.-uv.y)));
      direction *= .5+.5*pow(uv.y,2.);
      direction *= cycleWidth;
      direction -= t+dot(u_tilt,vec2(.35,.2));
      float colorDispersion = clamp(1.-bump,0.,1.);
      float dispersionRed = colorDispersion+.03*bump*n;
      dispersionRed += 5.*(smoothstep(-.1,.2,uv.y)*(1.-smoothstep(.1,.5,uv.y)))*(smoothstep(.4,.6,bump)*(1.-smoothstep(.4,1.,bump)));
      dispersionRed -= diagBLtoTR;
      float dispersionBlue = colorDispersion*1.3;
      dispersionBlue += (smoothstep(0.,.4,uv.y)*(1.-smoothstep(.1,.8,uv.y)))*(smoothstep(.4,.6,bump)*(1.-smoothstep(.4,.8,bump)));
      dispersionBlue -= .2*edge;
      dispersionRed *= u_dispersion/20.;
      dispersionBlue *= u_dispersion/20.;
      float softness = .05*u_softness;
      float blur = softness+.5*smoothstep(1.,10.,u_repetition)*smoothstep(0.,1.,edge);
      blur += (1.-smoothstep(100.,500.,min(u_resolution.x,u_resolution.y)))*smoothstep(0.,1.,edge);
      float rExtraBlur = softness*(.05+.1*(u_dispersion/20.)*bump);
      float gExtraBlur = softness*.05/max(.001,abs(1.-diagBLtoTR));
      vec3 w = vec3(thinStrip1*cycleWidth,thinStrip2*cycleWidth,wideStrip);
      w[1] -= .02*smoothstep(0.,1.,edge+bump);
      float stripeR = fract(direction+dispersionRed), stripeG = fract(direction), stripeB = fract(direction-dispersionBlue);
      vec3 color = vec3(
        colorChanges(color1.r,color2.r,stripeR,w,blur+fwidth(stripeR)+rExtraBlur,bump),
        colorChanges(color1.g,color2.g,stripeG,w,blur+fwidth(stripeG)+gExtraBlur,bump),
        colorChanges(color1.b,color2.b,stripeB,w,blur+fwidth(stripeB),bump)
      );
      float pour = u_reveal*1.25-.1;
      opacity *= smoothstep(1.-pour,1.15-pour,depth)*smoothstep(0.,.25,u_reveal);
      float grain = (fract(sin(dot(.014*gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453123)-.5)/256.;
      fragColor = vec4((color+grain)*opacity,opacity);
    }`;
  const compile = (type, source) => {
    const shader = gl.createShader(type); gl.shaderSource(shader, source); gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const message = gl.getShaderInfoLog(shader); gl.deleteShader(shader); throw new Error(message);
    }
    return shader;
  };
  const program = gl.createProgram();
  const vertex = compile(gl.VERTEX_SHADER, vertexSource), fragment = compile(gl.FRAGMENT_SHADER, fragmentSource);
  gl.attachShader(program, vertex); gl.attachShader(program, fragment); gl.linkProgram(program);
  gl.deleteShader(vertex); gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,1,1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
  const names = ['u_image','u_resolution','u_imageAspect','u_scale','u_time','u_softness','u_repetition','u_dispersion','u_distortion','u_contour','u_angle','u_tilt','u_reveal'];
  const uniforms = Object.fromEntries(names.map(name => [name,gl.getUniformLocation(program,name)]));
  const source = document.createElement('canvas');
  const size = 320, pad = 32, family = getComputedStyle(host).fontFamily;
  let ctx = source.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;
  ctx.font = `800 ${size}px ${family}`;
  const metrics = ctx.measureText('VYBE');
  const ascent = metrics.actualBoundingBoxAscent || size*.8, descent = metrics.actualBoundingBoxDescent || 0;
  const left = metrics.actualBoundingBoxLeft || 0, right = metrics.actualBoundingBoxRight || metrics.width;
  source.width = Math.ceil(left+right+pad*2); source.height = Math.ceil(ascent+descent+pad*2);
  ctx.font = `800 ${size}px ${family}`; ctx.fillStyle = '#000'; ctx.fillText('VYBE',pad+left,pad+ascent);
  const original = ctx.getImageData(0,0,source.width,source.height);

  // Poisson relaxation produces rounded depth across the letters, matching the
  // reference's liquid surface instead of a flat linear distance bevel.
  const small = document.createElement('canvas');
  small.height = 256; small.width = Math.round(source.width/source.height*small.height);
  const sc = small.getContext('2d', { willReadFrequently: true });
  if (!sc) return;
  const w = small.width, h = small.height;
  sc.drawImage(source,0,0,w,h);
  const pixels = sc.getImageData(0,0,w,h), field = new Float32Array(w*h), red = [], black = [];
  const mask = new Uint8Array(w*h);
  for (let i=0;i<mask.length;i++) mask[i] = pixels.data[i*4+3] > 0 ? 1 : 0;
  for (let y=1;y<h-1;y++) for (let x=1;x<w-1;x++) {
    const i=y*w+x;
    if (mask[i] && mask[i-1] && mask[i+1] && mask[i-w] && mask[i+w] && mask[i-w-1] && mask[i-w+1] && mask[i+w-1] && mask[i+w+1]) ((x+y)%2 ? black : red).push(i);
  }
  const relax = list => { for (const i of list) field[i] = 1.9*((.01+field[i-1]+field[i+1]+field[i-w]+field[i+w])/4)-.9*field[i]; };
  for (let iteration=0;iteration<40;iteration++) {
    relax(red); relax(black);
    if (iteration%4===3) await new Promise(resolve => setTimeout(resolve,0));
  }
  let peak=1e-6;
  for (const value of field) peak=Math.max(peak,value);
  for (let i=0;i<mask.length;i++) {
    const at=i*4, depth=mask[i] ? Math.round(255*(1-Math.max(0,field[i])/peak)) : 255;
    pixels.data[at]=pixels.data[at+1]=pixels.data[at+2]=depth; pixels.data[at+3]=255;
  }
  sc.putImageData(pixels,0,0);
  ctx.clearRect(0,0,source.width,source.height); ctx.drawImage(small,0,0,source.width,source.height);
  const packed=ctx.getImageData(0,0,source.width,source.height);
  const bounds = [source.width, source.height, -1, -1];
  for(let i=0;i<packed.data.length;i+=4) {
    packed.data[i+1]=original.data[i+3]; packed.data[i+2]=255; packed.data[i+3]=255;
    if (original.data[i+3]) {
      const pixel = i / 4, x = pixel % source.width, y = Math.floor(pixel / source.width);
      if (x < bounds[0]) bounds[0] = x;
      if (y < bounds[1]) bounds[1] = y;
      if (x > bounds[2]) bounds[2] = x;
      if (y > bounds[3]) bounds[3] = y;
    }
  }
  if (gl.isContextLost()) return;
  const texture=gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,source.width,source.height,0,gl.RGBA,gl.UNSIGNED_BYTE,packed.data);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.uniform1i(uniforms.u_image,0); gl.uniform1f(uniforms.u_imageAspect,source.width/source.height);
  gl.uniform1f(uniforms.u_scale,options.scale); gl.uniform1f(uniforms.u_softness,options.softness);
  gl.uniform1f(uniforms.u_repetition,options.density); gl.uniform1f(uniforms.u_dispersion,options.dispersion);
  gl.uniform1f(uniforms.u_distortion,options.distortion); gl.uniform1f(uniforms.u_contour,options.edgeBend); gl.uniform1f(uniforms.u_angle,options.angle);
  const imageWidth = source.width, imageHeight = source.height;
  // Pixel data has been uploaded; these temporary 2D buffers are no longer used.
  source.width = source.height = 1;
  small.width = small.height = 1;
  ctx = null;
  let frame=0, visible=false, lost=false, last=0, time=0, reveal=motion.matches?1:0;
  const pointer={x:0,y:0,targetX:0,targetY:0};
  let scissor = [0, 0, 0, 0];
  const resize=() => {
    let dpr=Math.min(devicePixelRatio||1,2);
    const pixels=host.clientWidth*host.clientHeight*dpr*dpr;
    if(pixels>2800000) dpr*=Math.sqrt(2800000/pixels);
    const width = Math.max(1,Math.round(host.clientWidth*dpr)), height = Math.max(1,Math.round(host.clientHeight*dpr));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    gl.viewport(0,0,canvas.width,canvas.height); gl.uniform2f(uniforms.u_resolution,canvas.width,canvas.height);
    scissor = getVybeMetalScissor(width, height, imageWidth, imageHeight, bounds, options.scale);
  };
  const draw=() => {
    gl.useProgram(program); gl.bindVertexArray(vao);
    gl.uniform1f(uniforms.u_time,time); gl.uniform2f(uniforms.u_tilt,pointer.x,pointer.y);
    gl.uniform1f(uniforms.u_reveal,reveal);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    if (scissor[2] && scissor[3]) {
      gl.enable(gl.SCISSOR_TEST); gl.scissor(...scissor);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
      gl.disable(gl.SCISSOR_TEST);
    }
  };
  const tick=now => {
    frame=0;
    if(!visible||lost||document.hidden) { last=0; return; }
    const dt=last?Math.min((now-last)/1000,.05):1/60; last=now;
    if(motion.matches) reveal=1;
    else { time+=dt*options.speed; reveal=Math.min(1,reveal+dt/1.6); }
    pointer.x+=(pointer.targetX*options.mouseTilt-pointer.x)*.07;
    pointer.y+=(pointer.targetY*options.mouseTilt-pointer.y)*.07;
    draw(); host.classList.add('is-ready');
    if(!motion.matches) frame=requestAnimationFrame(tick);
  };
  const wake=() => { if(!frame&&visible&&!lost&&!document.hidden) frame=requestAnimationFrame(tick); };
  const move=event => {
    if(motion.matches) return;
    const rect=host.getBoundingClientRect();
    pointer.targetX=(event.clientX-rect.left)/rect.width*2-1; pointer.targetY=(event.clientY-rect.top)/rect.height*2-1; wake();
  };
  const leave=() => { pointer.targetX=pointer.targetY=0; };
  const visibility=() => { last=0; if(document.hidden) { cancelAnimationFrame(frame); frame=0; } else wake(); };
  const changeMotion=() => { last=0; wake(); };
  const onResize=() => { if(!lost) { resize(); if(reveal>0) draw(); wake(); } };
  const resizeObserver='ResizeObserver' in window ? new ResizeObserver(onResize) : null;
  resizeObserver?.observe(host); if(!resizeObserver) addEventListener('resize',onResize);
  const intersection='IntersectionObserver' in window ? new IntersectionObserver(entries => {
    visible=entries.some(entry=>entry.isIntersecting);
    if(!visible) { cancelAnimationFrame(frame); frame=0; last=0; } else wake();
  }) : null;
  intersection?.observe(host); if(!intersection) visible=true;
  const dispose=() => {
    cancelAnimationFrame(frame); resizeObserver?.disconnect(); intersection?.disconnect();
    host.removeEventListener('pointermove',move); host.removeEventListener('pointerleave',leave);
    document.removeEventListener('visibilitychange',visibility); motion.removeEventListener('change',changeMotion);
    removeEventListener('resize',onResize); canvas.removeEventListener('webglcontextlost',onLost); canvas.removeEventListener('webglcontextrestored',onRestored);
    gl.deleteTexture(texture); gl.deleteBuffer(buffer); gl.deleteVertexArray(vao); gl.deleteProgram(program);
  };
  const onLost=event => { event.preventDefault(); lost=true; cancelAnimationFrame(frame); frame=0; host.classList.remove('is-ready'); };
  const onRestored=() => { dispose(); createVybeMetal(host,options,motion).catch(error=>console.warn('VYBE Metallic Paint:',error)); };
  host.addEventListener('pointermove',move); host.addEventListener('pointerleave',leave);
  document.addEventListener('visibilitychange',visibility); motion.addEventListener('change',changeMotion);
  canvas.addEventListener('webglcontextlost',onLost); canvas.addEventListener('webglcontextrestored',onRestored);
  resize(); wake();
  return dispose;
}
