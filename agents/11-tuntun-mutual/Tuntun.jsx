import React, { useEffect, useRef } from 'react'

// Control fields in the original 1024 × 1024 illustration, top left origin.
const vertex = `#version 300 es
out vec2 uv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = vec2(p.x, 1.0-p.y);
  gl_Position = vec4(p*2.0-1.0,0,1);
}`
const fragment = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D art;
uniform float t, busy, blink;
uniform vec2 gaze;
float field(vec2 delta, vec2 size) {
  vec2 v = delta / size;
  return exp(-dot(v,v));
}
void main() {
  vec2 p = uv*1024.0;
  float wave = sin(t*2.3);
  p.y += 8.0*wave;
  vec2 head = p-vec2(512,351);
  p -= field(head,vec2(306,221))*gaze*vec2(32,19);
  p.x -= (p.x-512.0)*0.021*wave*field(p-vec2(512,606),vec2(230,166));
  float fin = smoothstep(166.0,320.0,abs(p.x-512.0))*field(vec2(0,p.y-608.0),vec2(1,102));
  p.y += fin*(25.0+21.0*busy)*sin(t*3.1+sign(p.x-512.0)*0.43);
  p.y += smoothstep(651.0,889.0,p.x)*smoothstep(649.0,766.0,p.y)*39.0*sin(t*2.75-0.6);
  vec2 eye = vec2(abs(p.x-512.0)-125.0,p.y-337.0);
  float lid = 1.0-smoothstep(38.0,58.0,abs(eye.x));
  float d = abs(eye.y);
  float folded = mix(40.0,4.0,blink*lid);
  float remap = d<folded ? d*40.0/folded : 40.0+(d-folded)*20.0/(60.0-folded);
  if (d<60.0) p.y += sign(eye.y)*(remap-d);
  p.y += 5.0*busy*sin(t*10.0)*field(p-vec2(512,400),vec2(76,20));
  color = texture(art,p/1024.0);
}`

export default function Tuntun({ src, busy }) {
  const canvas = useRef(null)
  const working = useRef(busy)
  working.current = busy
  useEffect(() => {
    const el = canvas.current
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    if (motion.matches) return
    const gl = el.getContext('webgl2', { alpha: true, premultipliedAlpha: false })
    if (!gl) return
    const program = gl.createProgram()
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type)
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
      gl.deleteShader(shader)
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program)
      return
    }
    gl.useProgram(program)
    const uniform = name => gl.getUniformLocation(program, name)
    const time = uniform('t'), gaze = uniform('gaze'), blink = uniform('blink'), active = uniform('busy')
    const texture = gl.createTexture()
    let frame, previous = 0, x = 0, y = 0, tx = 0, ty = 0, amount = 0
    function look(e) {
      const b = el.getBoundingClientRect()
      tx = Math.tanh((e.clientX-b.left-b.width/2)/180)
      ty = Math.tanh((e.clientY-b.top-b.height/2)/180)
    }
    function draw(ms) {
      frame = requestAnimationFrame(draw)
      if (document.hidden || ms-previous < 30) return
      previous = ms
      x += (tx-x)*0.15
      y += (ty-y)*0.15
      amount += (Number(working.current)-amount)*0.2
      gl.uniform1f(time, ms/1000)
      gl.uniform1f(active, amount)
      gl.uniform2f(gaze, x, y)
      gl.uniform1f(blink, Math.pow(Math.max(0, Math.cos(ms*0.00184)), 165))
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    const img = new Image()
    img.onload = () => {
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img)
      gl.generateMipmap(gl.TEXTURE_2D)
      window.addEventListener('pointermove', look)
      frame = requestAnimationFrame(draw)
      el.style.opacity = '1'
      el.previousElementSibling.style.visibility = 'hidden'
    }
    img.src = src
    return () => {
      img.onload = null
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', look)
      gl.deleteTexture(texture)
      gl.deleteProgram(program)
    }
  }, [src])
  return <>
    <img src={src} alt="长江江豚" />
    <canvas ref={canvas} aria-hidden="true" width="256" height="256"
      style={{ position:'absolute', inset:0, width:'100%', height:'100%', opacity:0 }} />
  </>
}
