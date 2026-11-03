import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatPrice } from '../data/products.js'

const CARD_H = 0.56
const CARD_MAX_W = 0.46
const CARD_RATIO = 0.78
const STEP = 40
const DRUM = 2.22
const LENS = 2.7
const RING_R = 1.14
const BOW = 1.35
const TITLE = 0.105
const INDEX = 0.04
const CULL = 1.6
const WHEEL_UNITS = 900
const DRAG_UNITS = 420
const SETTLE = 140
const EASE = 0.12

const clamp = (value, min, max) => Math.min(max, Math.max(min, value))
const lerp = (start, end, amount) => start + (end - start) * amount
const radians = (degrees) => (degrees * Math.PI) / 180
const bowAt = (degrees, bow) => -bow * (1 - Math.cos(radians(degrees)))

function placeCard(ringDegrees, drumDegrees, ringRadius, drumRadius, bow, blend) {
  return `translateX(${blend * bowAt(drumDegrees, bow)}px) rotateZ(${(1 - blend) * ringDegrees}deg) translateY(${-(1 - blend) * ringRadius}px) rotateX(${blend * drumDegrees}deg) translateZ(${blend * drumRadius}px)`
}

export function WorksWheel({ items, label = 'A considered rotation' }) {
  const stageRef = useRef(null)
  const wheelRef = useRef(null)
  const cardRefs = useRef([])
  const centerLabelRef = useRef(null)
  const currentItemRef = useRef(null)
  const settleTimer = useRef(0)
  const dragY = useRef(null)
  const turn = useRef(0)
  const target = useRef(0)
  const [active, setActive] = useState(0)
  const [stage, setStage] = useState({ width: 0, height: 0 })
  const [reducedMotion, setReducedMotion] = useState(false)
  const count = items.length
  const last = Math.max(count - 1, 0)

  const to = useCallback((next) => {
    target.current = clamp(next, 0, last + 1)
  }, [last])

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const read = () => setReducedMotion(query.matches)
    read()
    query.addEventListener('change', read)
    return () => query.removeEventListener('change', read)
  }, [])

  useEffect(() => {
    const element = stageRef.current
    if (!element) return undefined

    const read = () => {
      setStage((current) => {
        const next = { width: element.clientWidth, height: element.clientHeight }
        return current.width === next.width && current.height === next.height ? current : next
      })
    }
    read()
    const observer = new ResizeObserver(read)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const metrics = useMemo(() => {
    const { width, height } = stage
    const cardWidth = Math.min(height * CARD_H * CARD_RATIO, width * CARD_MAX_W)
    const cardHeight = cardWidth / CARD_RATIO
    const drumRadius = cardHeight * DRUM
    const ringRadius = cardHeight * RING_R
    const ringScale = count
      ? clamp((((2 * Math.PI * ringRadius) / count) * 0.82) / (cardWidth || 1), 0.16, 1)
      : 1

    return {
      cardWidth,
      cardHeight,
      drumRadius,
      ringRadius,
      ringScale,
      bow: cardHeight * BOW,
      depth: cardHeight * LENS,
      title: Math.max(cardHeight * TITLE, 14),
      index: Math.max(cardHeight * INDEX, 10),
    }
  }, [stage, count])

  useEffect(() => {
    if (!stage.height || !count) return undefined

    let frame = 0
    const { ringRadius, ringScale, drumRadius, bow } = metrics
    const draw = () => {
      frame = requestAnimationFrame(draw)
      const gap = target.current - turn.current
      if (Math.abs(gap) < 0.0005) turn.current = target.current
      else turn.current += gap * (reducedMotion ? 1 : EASE)

      const position = turn.current
      const blend = clamp(position, 0, 1)
      const itemPosition = Math.max(0, position - 1)

      if (wheelRef.current) {
        wheelRef.current.style.transform = `translateZ(${-blend * drumRadius}px)`
      }
      if (centerLabelRef.current) centerLabelRef.current.style.opacity = String(1 - blend)
      if (currentItemRef.current) currentItemRef.current.style.opacity = String(blend)

      for (let index = 0; index < count; index += 1) {
        const distance = index - itemPosition
        const card = cardRefs.current[index]
        if (!card) continue

        card.style.transform = placeCard(
          distance * (360 / count),
          distance * STEP,
          ringRadius,
          drumRadius,
          bow,
          blend,
        )
        card.style.opacity = blend > 0.5 && Math.abs(distance) > CULL ? '0' : '1'
        card.style.zIndex = String(Math.round(100 - Math.abs(distance) * 2))

        const face = card.firstElementChild
        if (face) face.style.transform = `scale(${lerp(ringScale, 1, blend)})`
      }

      const near = clamp(Math.round(itemPosition), 0, last)
      setActive((current) => current === near ? current : near)
    }

    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [count, last, metrics, reducedMotion, stage.height])

  useEffect(() => {
    const element = stageRef.current
    if (!element) return undefined

    const onWheel = (event) => {
      const next = target.current + event.deltaY / WHEEL_UNITS
      if (next > 0 && next < last + 1) event.preventDefault()
      to(next)
      window.clearTimeout(settleTimer.current)
      settleTimer.current = window.setTimeout(() => to(Math.round(target.current)), SETTLE)
    }

    element.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      element.removeEventListener('wheel', onWheel)
      window.clearTimeout(settleTimer.current)
    }
  }, [last, to])

  return (
    <section className="works-wheel" aria-label={label}>
      <div
        ref={stageRef}
        className="works-wheel-stage"
        tabIndex={0}
        role="listbox"
        aria-label={`${label}. Scroll, drag, or use the arrow keys to browse.`}
        aria-activedescendant={`works-wheel-${active}`}
        style={{ perspective: `${metrics.depth}px` }}
        onPointerDown={(event) => {
          if (event.button !== 0) return
          dragY.current = event.clientY
          event.currentTarget.setPointerCapture(event.pointerId)
        }}
        onPointerMove={(event) => {
          if (dragY.current === null) return
          to(target.current + (dragY.current - event.clientY) / DRAG_UNITS)
          dragY.current = event.clientY
        }}
        onPointerUp={() => {
          dragY.current = null
          if (target.current > 1) to(Math.round(target.current))
        }}
        onPointerCancel={() => { dragY.current = null }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') to(Math.round(target.current) + 1)
          else if (event.key === 'ArrowUp') to(Math.round(target.current) - 1)
          else return
          event.preventDefault()
        }}
      >
        <div ref={wheelRef} className="works-wheel-cards">
          {items.map((item, index) => (
            <Link
              key={item.id}
              id={`works-wheel-${index}`}
              ref={(element) => { cardRefs.current[index] = element }}
              className="works-wheel-card"
              role="option"
              aria-selected={index === active}
              to={`/products/${item.routeSlug ?? item.id}`}
              style={{
                width: metrics.cardWidth,
                height: metrics.cardHeight,
                marginLeft: -metrics.cardWidth / 2,
                marginTop: -metrics.cardHeight / 2,
              }}
              tabIndex={index === active ? 0 : -1}
            >
              <span className="works-wheel-card-image">
                <img src={item.image} alt={item.name} draggable="false" loading="lazy" decoding="async" />
                <span className="works-wheel-card-action">Discover <ArrowUpRight size={13} /></span>
              </span>
            </Link>
          ))}
        </div>
      </div>

      <div ref={centerLabelRef} className="works-wheel-center" style={{ fontSize: metrics.title }}>{label}</div>
      <div ref={currentItemRef} className="works-wheel-current" style={{ fontSize: metrics.title }}>
        <span>{items[active]?.category} / {formatPrice(items[active]?.price ?? 0)}</span>
        <strong>{items[active]?.name}</strong>
      </div>

      <ol className="works-wheel-index" style={{ fontSize: metrics.index }} aria-label="Choose a piece">
        {items.map((item, index) => (
          <li key={item.id}>
            <button
              type="button"
              aria-current={index === active ? 'true' : undefined}
              onClick={() => to(index + 1)}
            >
              <span>{String(index + 1).padStart(2, '0')}</span>
              {item.name}
            </button>
          </li>
        ))}
      </ol>

      <span className="works-wheel-hint" aria-hidden="true">Scroll to explore <span>↓</span></span>
    </section>
  )
}
