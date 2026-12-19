import React, { useEffect, useRef } from 'react'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
export default function Machine({ stage }) {
  const ref = useRef()
  useEffect(() => {
    const el = ref.current,
      gl = el.getContext('webgl2', { antialias: true, alpha: true })
    if (!gl) return
    const renderer = new T.WebGLRenderer({ canvas: el, context: gl, alpha: true, antialias: true })
    const scene = new T.Scene(),
      cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 1500)
    cam.position.z = 850
    const pm = new T.PMREMGenerator(renderer),
      room = new RoomEnvironment(),
      env = pm.fromScene(room)
    scene.environment = env.texture
    scene.environmentIntensity = 1.25
    const light = new T.DirectionalLight(0xffffff, 2.5)
    light.position.set(-2, 5, 4)
    scene.add(light)
    const metal = (color, roughness = 0.33, metalness = 0.52) =>
      new T.MeshStandardMaterial({ color, roughness, metalness })
    const white = metal(0xf7fafc),
      silver = metal(0xc2c9d1, 0.28, 0.81),
      dark = metal(0x58616b),
      gold = metal(0xff8c26, 0.4, 0.2)
    function machine(sign) {
      const group = new T.Group()
      scene.add(group)
      function add(geo, mat, x, y, z, angle = 0) {
        const mesh = new T.Mesh(geo, mat)
        mesh.position.set(x, y, z)
        mesh.rotation.z = angle
        group.add(mesh)
        return mesh
      }
      function ring(r, w, z, d, mat) {
        const s = new T.Shape()
        s.absarc(0, 0, r, 0, Math.PI * 2, false)
        const hole = new T.Path()
        hole.absarc(0, 0, r - w, 0, Math.PI * 2, true)
        s.holes.push(hole)
        add(
          new T.ExtrudeGeometry(s, {
            depth: d,
            bevelThickness: 1.1,
            bevelSize: 1.1,
            bevelSegments: 3,
            curveSegments: 72,
          }),
          mat,
          0,
          0,
          z,
        )
      }
      ring(115, 28, -77, 24, silver)
      ring(119, 33, -42, 9, white)
      ring(95, 10, -16, 65, dark)
      ring(133, 33, 15, 20, white)
      ring(130, 26, 41, 3, silver)
      ring(126, 26, 48, 9, white)
      ring(97, 9, 61, 5, silver)
      ring(90, 9, 68, 6, white)
      const fin = new RoundedBoxGeometry(38, 5, 49, 2, 1),
        notch = new T.BoxGeometry(11, 1.6, 1),
        bolt = new T.CylinderGeometry(4, 4, 3, 6)
      for (let i = 0; i < 96; i++) {
        const a = (i * Math.PI) / 48,
          x = Math.cos(a),
          y = Math.sin(a)
        add(fin, i % 24 === 0 ? gold : white, 119 * x, 119 * y, -11, a)
        add(notch, i % 12 === 0 ? gold : silver, 117 * x, 117 * y, 58, a)
        if (i % 12 === 0) add(bolt, dark, 107 * x, 107 * y, 58).rotation.x = Math.PI / 2
      }
      for (let i = 0; i < 6; i++) ring(86, 5, -80 - i * 9, 3, i === 4 ? gold : silver)
      group.rotation.order = 'YXZ'
      group.rotation.y = -sign * 0.88
      group.rotation.x = sign * 0.48
      return group
    }
    const pair = [machine(-1), machine(1)]
    let frame,
      w,
      h,
      x = 0,
      y = 0,
      tx = 0,
      ty = 0
    function render() {
      x += (tx - x) * 0.1
      y += (ty - y) * 0.1
      pair.forEach((m, i) => {
        const s = i ? 1 : -1
        m.position.set(s * (w * 0.445) + x * 12, 12 - y * 10, 0)
        m.rotation.y = -s * 0.88 + x * 0.24
        m.rotation.x = s * 0.48 + y * 0.25
        m.rotation.z = x * 0.25 * s + y * 0.1
      })
      renderer.render(scene, cam)
      frame = Math.abs(x - tx) + Math.abs(y - ty) > 0.005 ? requestAnimationFrame(render) : 0
    }
    const resize = new ResizeObserver(() => {
      w = el.clientWidth
      h = el.clientHeight
      if (!w || !h) return
      const scale = Math.max(0.36, Math.min(0.65, w / 1420))
      renderer.setPixelRatio(Math.min(1.6, devicePixelRatio))
      renderer.setSize(w, h, false)
      Object.assign(cam, { left: -w / 2, right: w / 2, top: h / 2, bottom: -h / 2 })
      cam.updateProjectionMatrix()
      pair.forEach((m) => m.scale.setScalar(scale))
      if (!frame) render()
    })
    resize.observe(el)
    const box = stage.current,
      move = () => {
        tx = +box.style.getPropertyValue('--x')
        ty = +box.style.getPropertyValue('--y')
        if (!frame) frame = requestAnimationFrame(render)
      }
    box.addEventListener('pointermove', move)
    return () => {
      cancelAnimationFrame(frame)
      resize.disconnect()
      box.removeEventListener('pointermove', move)
      scene.traverse((o) => {
        o.geometry?.dispose()
        o.material?.dispose()
      })
      env.dispose()
      pm.dispose()
      room.dispose()
      renderer.dispose()
    }
  }, [])
  return <canvas ref={ref} aria-hidden="true" />
}
