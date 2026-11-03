import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'

const VERTEX_SHADER = `
attribute vec2 a_position;
varying vec2 v_uv;
void main() {
  v_uv = a_position * 0.5 + 0.5;
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`

const FRAGMENT_SHADER = `
precision highp float;
uniform sampler2D u_from;
uniform sampler2D u_to;
uniform float u_progress;
uniform vec2 u_resolution;
uniform float u_fromAspect;
uniform float u_toAspect;
uniform float u_scale;
uniform float u_direction;
uniform float u_edge;
uniform float u_drift;
varying vec2 v_uv;

vec3 permute(vec3 x) {
  return mod(((x * 34.0) + 1.0) * x, 289.0);
}

float snoise(vec2 v) {
  const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
  vec2 i = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod(i, 289.0);
  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
  m = m * m;
  m = m * m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g;
  g.x = a0.x * x0.x + h.x * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

float fbm(vec2 v) {
  float value = 0.0;
  float amplitude = 0.5;
  for (int i = 0; i < 5; i++) {
    value += amplitude * snoise(v);
    v *= 2.0;
    amplitude *= 0.5;
  }
  return value;
}

vec2 mirror(vec2 uv) {
  return 1.0 - abs(1.0 - mod(uv, 2.0));
}

vec2 coverUV(vec2 uv, float imgAspect) {
  float canvasAspect = u_resolution.x / u_resolution.y;
  vec2 scale = (canvasAspect > imgAspect)
    ? vec2(1.0, imgAspect / canvasAspect)
    : vec2(canvasAspect / imgAspect, 1.0);
  return mirror((uv - 0.5) * scale + 0.5);
}

void main() {
  float adjusted = u_progress * (1.0 + 2.0 * u_edge) - u_edge;
  float noise = fbm(v_uv * u_scale + vec2(0.0, u_progress * u_direction)) * 0.5 + 0.5;
  noise = smoothstep(0.0, 2.0, length(texture2D(u_to, coverUV(v_uv, u_toAspect)).rgb) + noise);
  float mixFactor = 1.0 - smoothstep(adjusted - u_edge, adjusted + u_edge, noise);
  vec2 fromUV = coverUV(v_uv + vec2(0.0, noise * u_progress * u_drift * u_direction), u_fromAspect);
  vec2 toUV = coverUV(v_uv + vec2(0.0, noise * (1.0 - u_progress) * -0.5 * u_drift * u_direction), u_toAspect);
  gl_FragColor = mix(texture2D(u_from, fromUV), texture2D(u_to, toUV), mixFactor);
}
`

function compileShader(gl, type, source) {
  const shader = gl.createShader(type)
  if (!shader) throw new Error('Unable to create gallery shader')

  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader)
    gl.deleteShader(shader)
    throw new Error(`Gallery shader compilation failed: ${message}`)
  }
  return shader
}

function createProgram(gl) {
  const vertex = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER)
  const fragment = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER)
  const program = gl.createProgram()
  if (!program) {
    gl.deleteShader(vertex)
    gl.deleteShader(fragment)
    throw new Error('Unable to create gallery program')
  }

  gl.attachShader(program, vertex)
  gl.attachShader(program, fragment)
  gl.deleteShader(vertex)
  gl.deleteShader(fragment)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const message = gl.getProgramInfoLog(program)
    gl.deleteProgram(program)
    throw new Error(`Gallery program linking failed: ${message}`)
  }
  return program
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.decoding = 'async'
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error(`Unable to load gallery image: ${src}`))
    image.src = src
  })
}

function wrapIndex(index, count, loop) {
  if (!count) return 0
  return loop
    ? ((index % count) + count) % count
    : Math.min(Math.max(index, 0), count - 1)
}

function easeInOutQuint(value) {
  const progress = Math.min(Math.max(value, 0), 1)
  return progress < 0.5
    ? 16 * progress ** 5
    : 1 - ((-2 * progress + 2) ** 5) / 2
}

export function MorphGallery({
  items,
  height = 'clamp(430px, 58vw, 680px)',
  duration = 1500,
  noiseScale = 3.5,
  edge = 0.15,
  drift = 0.5,
  loop = true,
  autoplay = 0,
  arrows = true,
  thumbnails = true,
  className = '',
  label = 'YaariFits collection',
}) {
  const canvasRef = useRef(null)
  const previousIndex = useRef(0)
  const activeIndex = useRef(0)
  const renderFrame = useRef(0)
  const renderGallery = useRef(null)
  const tuning = useRef({ duration, noiseScale, edge, drift, reduced: false })
  const [active, setActive] = useState(0)
  const [failed, setFailed] = useState(false)
  const [ready, setReady] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(false)
  const [paused, setPaused] = useState(false)
  const sources = items.map((item) => item.src).join('\n')
  const current = items[active]

  useEffect(() => {
    activeIndex.current = active
  }, [active])

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => setReducedMotion(query.matches)
    sync()
    query.addEventListener('change', sync)
    return () => query.removeEventListener('change', sync)
  }, [])

  useEffect(() => {
    tuning.current = { duration, noiseScale, edge, drift, reduced: reducedMotion }
  }, [duration, noiseScale, edge, drift, reducedMotion])

  const go = useCallback((next) => {
    setActive(wrapIndex(next, items.length, loop))
  }, [items.length, loop])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !items.length) return undefined

    let gl = null
    let program = null
    let buffer = null
    const textures = []
    const aspects = []
    let disposed = false
    let from = activeIndex.current
    let to = activeIndex.current
    let progress = 1
    let startedAt = 0
    let direction = 1
    let drawFrame = null

    const failToFallback = () => {
      if (!disposed) setFailed(true)
    }

    const resize = () => {
      if (!gl || disposed) return
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2)
      const width = Math.round(canvas.clientWidth * pixelRatio)
      const height = Math.round(canvas.clientHeight * pixelRatio)
      if (!width || !height || (canvas.width === width && canvas.height === height)) return
      canvas.width = width
      canvas.height = height
      gl.viewport(0, 0, width, height)
      if (drawFrame) {
        cancelAnimationFrame(renderFrame.current)
        renderFrame.current = requestAnimationFrame(() => {
          renderFrame.current = 0
          drawFrame()
        })
      }
    }

    const observer = new ResizeObserver(resize)
    observer.observe(canvas)

    const draw = () => {
      if (!gl || !program || disposed) return
      const selectedIndex = activeIndex.current
      if (previousIndex.current !== selectedIndex) {
        const old = previousIndex.current
        previousIndex.current = selectedIndex
        from = old
        to = selectedIndex
        progress = 0
        startedAt = performance.now()
        const forward = loop
          ? ((to - from + items.length) % items.length) * 2 <= items.length
          : to > from
        direction = forward ? 1 : -1
      }

      if (progress < 1) {
        const settings = tuning.current
        const span = settings.reduced ? 0 : Math.max(settings.duration, 1)
        progress = span === 0
          ? 1
          : easeInOutQuint(Math.min((performance.now() - startedAt) / span, 1))
      }

      const fromTexture = textures[from]
      const toTexture = textures[to]
      if (!fromTexture || !toTexture) return

      gl.useProgram(program)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, fromTexture)
      gl.uniform1i(gl.getUniformLocation(program, 'u_from'), 0)
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, toTexture)
      gl.uniform1i(gl.getUniformLocation(program, 'u_to'), 1)
      gl.uniform1f(gl.getUniformLocation(program, 'u_progress'), progress)
      gl.uniform2f(gl.getUniformLocation(program, 'u_resolution'), canvas.width, canvas.height)
      gl.uniform1f(gl.getUniformLocation(program, 'u_fromAspect'), aspects[from])
      gl.uniform1f(gl.getUniformLocation(program, 'u_toAspect'), aspects[to])
      gl.uniform1f(gl.getUniformLocation(program, 'u_scale'), tuning.current.noiseScale)
      gl.uniform1f(gl.getUniformLocation(program, 'u_direction'), direction)
      gl.uniform1f(gl.getUniformLocation(program, 'u_edge'), Math.max(tuning.current.edge, 0.001))
      gl.uniform1f(gl.getUniformLocation(program, 'u_drift'), tuning.current.drift)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)

      if (progress < 1) {
        renderFrame.current = requestAnimationFrame(() => {
          renderFrame.current = 0
          draw()
        })
      }
    }
    drawFrame = draw
    renderGallery.current = draw

    const onContextLost = (event) => {
      event.preventDefault()
      cancelAnimationFrame(renderFrame.current)
      renderFrame.current = 0
      failToFallback()
    }

    const start = async () => {
      try {
        gl = canvas.getContext('webgl', { alpha: false, antialias: false })
          ?? canvas.getContext('experimental-webgl')
        if (!gl) throw new Error('WebGL is not available')
        program = createProgram(gl)
        gl.useProgram(program)
        buffer = gl.createBuffer()
        if (!buffer) throw new Error('Unable to create gallery buffer')
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
        gl.bufferData(
          gl.ARRAY_BUFFER,
          new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
          gl.STATIC_DRAW,
        )
        const position = gl.getAttribLocation(program, 'a_position')
        gl.enableVertexAttribArray(position)
        gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0)
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)

        const images = await Promise.all(items.map((item) => loadImage(item.src)))
        if (disposed) return

        images.forEach((image) => {
          const texture = gl.createTexture()
          if (!texture) throw new Error('Unable to create gallery image texture')
          gl.bindTexture(gl.TEXTURE_2D, texture)
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
          textures.push(texture)
          aspects.push(image.naturalWidth / Math.max(image.naturalHeight, 1))
        })

        previousIndex.current = activeIndex.current
        from = activeIndex.current
        to = activeIndex.current
        resize()
        setReady(true)
        renderFrame.current = requestAnimationFrame(draw)
      } catch {
        failToFallback()
      }
    }

    canvas.addEventListener('webglcontextlost', onContextLost)
    void start()

    return () => {
      disposed = true
      cancelAnimationFrame(renderFrame.current)
      renderFrame.current = 0
      renderGallery.current = null
      observer.disconnect()
      canvas.removeEventListener('webglcontextlost', onContextLost)
      if (gl) {
        textures.forEach((texture) => gl.deleteTexture(texture))
        if (buffer) gl.deleteBuffer(buffer)
        if (program) gl.deleteProgram(program)
      }
    }
  }, [activeIndex, items, items.length, loop, sources])

  useEffect(() => {
    if (failed || !renderGallery.current) return
    cancelAnimationFrame(renderFrame.current)
    renderFrame.current = requestAnimationFrame(() => {
      renderFrame.current = 0
      renderGallery.current?.()
    })
  }, [active, failed])

  useEffect(() => {
    if (!autoplay || reducedMotion || paused || items.length < 2) return undefined
    const timer = window.setInterval(() => go(active + 1), Math.max(autoplay, 600))
    return () => window.clearInterval(timer)
  }, [active, autoplay, go, items.length, paused, reducedMotion])

  useEffect(() => {
    const sync = () => setPaused(document.hidden)
    document.addEventListener('visibilitychange', sync)
    return () => document.removeEventListener('visibilitychange', sync)
  }, [])

  const handleKeyDown = (event) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      go(active - 1)
    } else if (event.key === 'ArrowRight') {
      event.preventDefault()
      go(active + 1)
    }
  }

  if (!items.length) return null

  return (
    <section
      className={`morph-gallery${className ? ` ${className}` : ''}`}
      style={{ height }}
      role="region"
      aria-roledescription="carousel"
      aria-label={label}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onPointerDown={(event) => { event.currentTarget.dataset.startX = String(event.clientX) }}
      onPointerUp={(event) => {
        const startX = Number(event.currentTarget.dataset.startX)
        delete event.currentTarget.dataset.startX
        const distance = event.clientX - startX
        if (startX && Math.abs(distance) > 48) go(active + (distance < 0 ? 1 : -1))
      }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false)
      }}
    >
      <div className="morph-gallery-fallback" aria-hidden="true">
        {items.map((item, index) => (
          <img
            key={item.src}
            src={item.src}
            alt=""
            className="morph-gallery-image"
            style={{ opacity: index === active ? 1 : 0 }}
          />
        ))}
      </div>
      <canvas
        ref={canvasRef}
        className="morph-gallery-canvas"
        style={{ opacity: ready && !failed ? 1 : 0 }}
        aria-hidden="true"
      />
      <div className="morph-gallery-shade" aria-hidden="true" />

      <div className="morph-gallery-copy" aria-live="polite">
        <span>{current?.eyebrow}</span>
        <h3>{current?.title}</h3>
        <p>{current?.description}</p>
      </div>

      {arrows && items.length > 1 && (
        <>
          <button className="morph-gallery-arrow is-previous" type="button" onClick={() => go(active - 1)} aria-label="Previous image">
            <ArrowLeft size={19} />
          </button>
          <button className="morph-gallery-arrow is-next" type="button" onClick={() => go(active + 1)} aria-label="Next image">
            <ArrowRight size={19} />
          </button>
        </>
      )}

      {thumbnails && items.length > 1 && (
        <div className="morph-gallery-thumbnails" aria-label="Choose a collection image">
          {items.map((item, index) => (
            <button
              key={item.src}
              type="button"
              className={index === active ? 'is-active' : ''}
              onClick={() => go(index)}
              aria-label={`Show ${item.alt || item.title || `image ${index + 1}`}`}
              aria-current={index === active ? 'true' : undefined}
            >
              <img src={item.thumb || item.src} alt="" loading="lazy" decoding="async" />
            </button>
          ))}
        </div>
      )}

      <span className="morph-gallery-count" aria-hidden="true">
        {String(active + 1).padStart(2, '0')} <span>/</span> {String(items.length).padStart(2, '0')}
      </span>
    </section>
  )
}
