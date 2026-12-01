/*
 * Liquid edge pass adapted from Flex Carousel, React Bits.
 * Copyright (c) 2026 David Haz — MIT + Commons Clause.
 * The VYBE renderer uses a 2D card scene and native WebGL 2, without OGL.
 * See THIRD_PARTY_NOTICES.txt.
 */
function createProjectLens(canvas) {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: false,
    premultipliedAlpha: true,
    depth: false
  });
  if (!gl) return null;

  const vertexSource = `#version 300 es
    layout(location = 0) in vec2 position;
    void main() { gl_Position = vec4(position, 0., 1.); }
  `;
  const fragmentSource = `#version 300 es
    precision highp float;
    uniform sampler2D tScene;
    uniform vec2 uResolution;
    uniform float uDpr;
    uniform vec2 uCenter;
    uniform vec2 uHalf;
    uniform float uAngle;
    uniform float uInner;
    uniform float uOuter;
    uniform float uFlow;
    uniform float uDispersion;
    uniform float uStrength;
    out vec4 fragColor;
    void main() {
      vec2 frag = gl_FragCoord.xy / uDpr;
      vec2 uv = frag / uResolution;
      vec2 rel = frag - vec2(uCenter.x, uResolution.y - uCenter.y);
      float ca = cos(uAngle), sa = sin(uAngle);
      vec2 local = vec2(ca * rel.x + sa * rel.y, -sa * rel.x + ca * rel.y);
      vec2 k = max(abs(local) / uHalf, vec2(1e-5));
      float nd = length(k);
      vec2 grad = k * sign(local) / uHalf / max(nd, 1e-5);
      float glen = max(length(grad), 1e-6);
      float edge = (nd - 1.) / glen;
      vec2 outward = grad / glen;
      vec2 normal = vec2(ca * outward.x - sa * outward.y, sa * outward.x + ca * outward.y);
      vec2 along = vec2(-normal.y, normal.x);
      float t = clamp((edge + uInner) / (uInner + uOuter), 0., 1.);
      float ramp = t * t * t * (t * (t * 6. - 15.) + 10.);
      float slope = 16. * t * t * (1. - t) * (1. - t);
      float reachX = rel.x / (uResolution.x * .5);
      float side = smoothstep(.02, .3, abs(reachX)) * sign(reachX);
      float lift = ramp * side * uFlow * uStrength;
      vec2 swirl = along * along.y * side * slope * uFlow * uStrength * .35;
      vec2 shifted = uv + (vec2(0., -lift) - swirl) / uResolution;
      vec2 texels = uResolution * uDpr;
      vec2 gx = dFdx(shifted), gy = dFdy(shifted);
      gx *= min(1., 3. / max(length(gx * texels), 1e-4));
      gy *= min(1., 3. / max(length(gy * texels), 1e-4));
      vec4 color = textureGrad(tScene, shifted, gx, gy);
      vec2 spread = vec2(0., side * slope * uFlow * uStrength) / uResolution * uDispersion;
      float spreadPx = length(spread * texels);
      if (color.a > .002 && spreadPx > .25) {
        vec3 base = color.rgb / color.a;
        vec3 sumColor = vec3(0.), sumWeight = vec3(0.);
        for (int i = 0; i < 12; i++) {
          float s = (float(i) + .5) / 12.;
          vec4 sampleColor = textureGrad(tScene, shifted + spread * (s - .5), gx, gy);
          vec3 weight = max(1. - abs(vec3(s) - vec3(.15, .5, .85)) * 2.6, 0.) * sampleColor.a;
          sumColor += sampleColor.rgb * (weight / max(sampleColor.a, .002));
          sumWeight += weight;
        }
        vec3 split = mix(base, sumColor / max(sumWeight, vec3(1e-4)), clamp(sumWeight * 2., 0., 1.));
        color.rgb = mix(color.rgb, clamp(split, 0., 1.) * color.a, smoothstep(.25, 1.5, spreadPx));
      }
      fragColor = color;
    }
  `;
  const compile = (type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const message = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error(message);
    }
    return shader;
  };
  const program = gl.createProgram();
  const vertex = compile(gl.VERTEX_SHADER, vertexSource);
  const fragment = compile(gl.FRAGMENT_SHADER, fragmentSource);
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);

  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const names = ['tScene', 'uResolution', 'uDpr', 'uCenter', 'uHalf', 'uAngle', 'uInner', 'uOuter', 'uFlow', 'uDispersion', 'uStrength'];
  const uniforms = Object.fromEntries(names.map(name => [name, gl.getUniformLocation(program, name)]));
  gl.uniform1i(uniforms.tScene, 0);
  gl.uniform1f(uniforms.uAngle, 62 * Math.PI / 180);
  gl.uniform1f(uniforms.uDispersion, .45 * .12);
  let textureWidth = 0;
  let textureHeight = 0;
  let viewWidth = 0;
  let viewHeight = 0;
  let viewDpr = 0;

  return {
    draw(scene, { width, height, dpr, strength }) {
      if (gl.isContextLost()) throw new Error('Carousel rendering context lost');
      if (canvas.width !== scene.width || canvas.height !== scene.height) {
        canvas.width = scene.width;
        canvas.height = scene.height;
        gl.viewport(0, 0, scene.width, scene.height);
      }
      gl.useProgram(program);
      gl.bindVertexArray(vao);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      // Allocate storage only on resize; keep the same pixels and mip filtering.
      if (textureWidth !== scene.width || textureHeight !== scene.height) {
        textureWidth = scene.width;
        textureHeight = scene.height;
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, textureWidth, textureHeight, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      }
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, scene);
      gl.generateMipmap(gl.TEXTURE_2D);
      if (width !== viewWidth || height !== viewHeight || dpr !== viewDpr) {
        viewWidth = width; viewHeight = height; viewDpr = dpr;
        const halfW = width * .37, halfH = width * .59;
        const spanW = Math.max(halfW, 1), spanH = Math.max(halfH, 1);
        const reach = Math.max(4, .38 * (spanW + spanH) * .5);
        gl.uniform2f(uniforms.uResolution, width, height);
        gl.uniform1f(uniforms.uDpr, dpr);
        gl.uniform2f(uniforms.uCenter, width / 2, height / 2);
        gl.uniform2f(uniforms.uHalf, halfW, halfH);
        gl.uniform1f(uniforms.uInner, reach);
        gl.uniform1f(uniforms.uOuter, reach * 1.6);
        gl.uniform1f(uniforms.uFlow, .34 * (spanW + spanH) * .45);
      }
      gl.uniform1f(uniforms.uStrength, strength);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    dispose() {
      gl.deleteTexture(texture);
      gl.deleteBuffer(buffer);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(program);
    }
  };
}
