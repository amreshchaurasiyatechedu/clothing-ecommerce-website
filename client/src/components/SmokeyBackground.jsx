import { useEffect, useRef } from 'react'

const vertexShaderSource = `
attribute vec2 a_position;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`

const fragmentShaderSource = `
precision mediump float;
uniform vec2 iResolution;
uniform float iTime;
uniform vec2 iMouse;
uniform vec3 u_color;

void main() {
  vec2 centeredUV = (2.0 * gl_FragCoord.xy - iResolution.xy) / min(iResolution.x, iResolution.y);
  float time = iTime * 0.5;
  vec2 mouse = iMouse / iResolution;
  vec2 rippleCenter = 2.0 * mouse - 1.0;
  vec2 distortion = centeredUV;

  for (float i = 1.0; i < 8.0; i++) {
    distortion.x += 0.5 / i * cos(i * 2.0 * distortion.y + time + rippleCenter.x * 3.1415);
    distortion.y += 0.5 / i * cos(i * 2.0 * distortion.x + time + rippleCenter.y * 3.1415);
  }

  float wave = abs(sin(distortion.x + distortion.y + time));
  float glow = 1.0 - smoothstep(0.2, 0.9, wave);
  gl_FragColor = vec4(u_color * glow, glow);
}
`

function compileShader(gl, type, source) {
  const shader = gl.createShader(type)
  if (!shader) throw new Error('Unable to create smokey background shader.')

  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader)
    gl.deleteShader(shader)
    throw new Error(`Smokey background shader compilation failed: ${message}`)
  }
  return shader
}

function createProgram(gl) {
  const vertex = compileShader(gl, gl.VERTEX_SHADER, vertexShaderSource)
  let fragment
  try {
    fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentShaderSource)
  } catch (error) {
    gl.deleteShader(vertex)
    throw error
  }

  const program = gl.createProgram()
  if (!program) {
    gl.deleteShader(vertex)
    gl.deleteShader(fragment)
    throw new Error('Unable to create smokey background program.')
  }

  gl.attachShader(program, vertex)
  gl.attachShader(program, fragment)
  gl.deleteShader(vertex)
  gl.deleteShader(fragment)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const message = gl.getProgramInfoLog(program)
    gl.deleteProgram(program)
    throw new Error(`Smokey background program linking failed: ${message}`)
  }
  return program
}

function parseColor(color) {
  const match = /^#?([0-9a-f]{6})$/i.exec(color)
  if (!match) throw new Error(`Invalid smokey background color: ${color}`)
  const value = match[1]
  return [
    Number.parseInt(value.slice(0, 2), 16) / 255,
    Number.parseInt(value.slice(2, 4), 16) / 255,
    Number.parseInt(value.slice(4, 6), 16) / 255,
  ]
}

export function SmokeyBackground({ color = '#d9bd79', className = '' }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return undefined

    const gl = canvas.getContext('webgl', { alpha: true, antialias: false })
    if (!gl) {
      console.error('Smokey background unavailable: this browser does not support WebGL.')
      return undefined
    }

    let program
    let buffer
    let animationFrame = 0
    let disposed = false
    let reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let isHovering = false
    const pointer = { x: 0, y: 0 }
    const [red, green, blue] = parseColor(color)

    try {
      program = createProgram(gl)
      buffer = gl.createBuffer()
      if (!buffer) throw new Error('Unable to create smokey background geometry.')

      gl.useProgram(program)
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
        gl.STATIC_DRAW,
      )

      const position = gl.getAttribLocation(program, 'a_position')
      gl.enableVertexAttribArray(position)
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0)

      const resolution = gl.getUniformLocation(program, 'iResolution')
      const time = gl.getUniformLocation(program, 'iTime')
      const mouse = gl.getUniformLocation(program, 'iMouse')
      const tint = gl.getUniformLocation(program, 'u_color')
      const startedAt = performance.now()

      gl.uniform3f(tint, red, green, blue)

      const render = (now) => {
        if (disposed) return
        const pixelRatio = Math.min(window.devicePixelRatio || 1, 2)
        const width = Math.round(canvas.clientWidth * pixelRatio)
        const height = Math.round(canvas.clientHeight * pixelRatio)
        if (!width || !height) {
          if (!reducedMotion) animationFrame = requestAnimationFrame(render)
          return
        }
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width
          canvas.height = height
          gl.viewport(0, 0, width, height)
        }

        gl.useProgram(program)
        gl.uniform2f(resolution, width, height)
        gl.uniform1f(time, (now - startedAt) / 1000)
        gl.uniform2f(
          mouse,
          isHovering ? pointer.x * pixelRatio : width / 2,
          isHovering ? height - pointer.y * pixelRatio : height / 2,
        )
        gl.drawArrays(gl.TRIANGLES, 0, 6)
        if (!reducedMotion) animationFrame = requestAnimationFrame(render)
      }

      const resizeObserver = new ResizeObserver(() => {
        if (!reducedMotion && !animationFrame) animationFrame = requestAnimationFrame(render)
      })
      const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
      const syncMotion = () => {
        reducedMotion = motionQuery.matches
        if (reducedMotion) {
          cancelAnimationFrame(animationFrame)
          animationFrame = 0
          render(performance.now())
        } else if (!animationFrame) {
          animationFrame = requestAnimationFrame(render)
        }
      }
      const onPointerMove = (event) => {
        const bounds = canvas.getBoundingClientRect()
        pointer.x = event.clientX - bounds.left
        pointer.y = event.clientY - bounds.top
      }
      const onPointerEnter = () => { isHovering = true }
      const onPointerLeave = () => { isHovering = false }

      resizeObserver.observe(canvas)
      motionQuery.addEventListener('change', syncMotion)
      canvas.addEventListener('pointermove', onPointerMove)
      canvas.addEventListener('pointerenter', onPointerEnter)
      canvas.addEventListener('pointerleave', onPointerLeave)
      animationFrame = requestAnimationFrame(render)

      return () => {
        disposed = true
        cancelAnimationFrame(animationFrame)
        resizeObserver.disconnect()
        motionQuery.removeEventListener('change', syncMotion)
        canvas.removeEventListener('pointermove', onPointerMove)
        canvas.removeEventListener('pointerenter', onPointerEnter)
        canvas.removeEventListener('pointerleave', onPointerLeave)
        if (buffer) gl.deleteBuffer(buffer)
        if (program) gl.deleteProgram(program)
      }
    } catch (error) {
      console.error('Smokey background could not be initialized:', error)
      if (buffer) gl.deleteBuffer(buffer)
      if (program) gl.deleteProgram(program)
      return undefined
    }
  }, [color])

  return (
    <div className={`smokey-background${className ? ` ${className}` : ''}`} aria-hidden="true">
      <canvas ref={canvasRef} />
    </div>
  )
}
