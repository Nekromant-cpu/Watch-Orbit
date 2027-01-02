import { picture } from './catalog.js'
import { t as tr, locale } from './i18n.js'
import { matchesYear } from './year-range.js'

const tau = Math.PI * 2
const gold = Math.PI * (3 - Math.sqrt(5))
const colors = [
  '#6bf4cf',
  '#91baff',
  '#f7be86',
  '#b099ff',
  '#64dafa',
  '#fa92b8',
  '#b5e793',
  '#d2a4ff',
  '#ff998b',
  '#a6dbfb',
  '#f1d58a',
  '#76cdb5',
  '#fc9fe1',
  '#a0a2ed',
  '#f9b779',
  '#95e3ee',
]
const clamp = (x, min, max) => Math.max(min, Math.min(max, x))
const home = { yaw: 0, pitch: 0, zoom: 1, dx: 0, dy: 0 }

function noise(n) {
  const x = Math.sin(n * 285.75 + 31.18) * 43758.5453
  return x - Math.floor(x)
}

// Inverted lists avoid all-pairs comparisons. For very common features inspect
// a bounded neighbourhood in the list, sorted by group and prominence.
function connect(points, byId) {
  const index = new Map()
  const edges = []
  for (const p of points) {
    const t = p.item
    const keys = new Map()
    for (const k of t.genres || []) keys.set(k, t.broad?.includes(k) ? 0.3 : k === 'Drama' ? 0.55 : 0.9)
    for (const k of t.tags || []) keys.set(k, 1.15)
    for (const k of t.directors || []) keys.set('#' + k, 1.55)
    for (const k of t.cast || []) keys.set('@' + k, 0.85)
    p.keys = keys
    p.norm = Math.sqrt([...keys.values()].reduce((s, v) => s + v * v, 0)) || 1
    for (const k of keys.keys()) {
      if (!index.has(k)) index.set(k, [])
      index.get(k).push(p)
    }
  }
  const linked = new Set()
  const cursors = new Map()
  for (const p of points) {
    const candidates = new Map()
    for (const [k, w] of p.keys) {
      const bucket = index.get(k)
      const i = cursors.get(k) || 0
      cursors.set(k, i + 1)
      for (let j = Math.max(0, i - 6); j < Math.min(bucket.length, i + 7); j++) {
        const q = bucket[j]
        if (p !== q) candidates.set(q, (candidates.get(q) || 0) + w * q.keys.get(k))
      }
    }
    const source = byId.get(p.item.sourceId)
    if (source && p !== source) candidates.set(source, p.norm * source.norm)
    const ranked = Array.from(candidates, ([q, dot]) => ({
      q,
      score: dot / (p.norm * q.norm),
    })).sort((a, b) => b.score - a.score)
    let local = 0,
      far = 0
    for (const { q, score } of ranked) {
      if (p.group === q.group ? ++local > 2 : score < 0.2 || ++far > 1) continue
      const key = Math.min(p.index, q.index) * points.length + Math.max(p.index, q.index)
      if (linked.has(key)) continue
      linked.add(key)
      const edge = { a: p, b: q, score, overview: true }
      edges.push(edge)
      p.edges.push(edge)
      q.edges.push(edge)
    }
  }
  for (const p of points) {
    p.keys = null
    p.edges.sort((a, b) => b.score - a.score)
    if (p.edges.length > 10) {
      for (let i = 8; i < p.edges.length; i++) p.edges[i].overview = false
    }
  }
  return edges
}

function weightOf(item) {
  const value =
    item.rating != null ? item.rating / 10 : item.match != null ? item.match / 100 : (item.score || 5) / 10
  return clamp(value, 0, 1)
}

// Group centres occupy concentric shells. Each cloud uses a golden-angle
// arrangement with real depth, so dense clusters separate as the camera turns.
export function buildGraph(nodes, focusId) {
  const clusters = new Map()
  for (const item of nodes) {
    const name = item.cluster || tr('Other')
    if (!clusters.has(name)) clusters.set(name, { name, members: [] })
    const group = clusters.get(name)
    group.members.push({ item, group, weight: weightOf(item), edges: [] })
    if (item.id === focusId) group.first = true
  }
  const groups = [...clusters.values()].sort(
    (a, b) => Number(!!b.first) - Number(!!a.first) || b.members.length - a.members.length,
  )
  const n = groups.length
  const rings = Math.max(1, Math.round((Math.sqrt(1 + (4 * Math.max(0, n - 1)) / 3) - 1) / 2))
  const radius = n === 1 ? 0.91 : n <= 3 ? 0.47 : Math.min(1 / (2 * rings + 0.8), 0.84 / Math.sqrt(n))
  const points = []
  const byId = new Map()
  for (const [i, g] of groups.entries()) {
    const ring = Math.ceil((Math.sqrt(1 + (4 * i * rings * (rings + 1)) / Math.max(1, n - 1)) - 1) / 2)
    const countThrough = (r) => Math.floor(((n - 1) * r * (r + 1)) / (rings * (rings + 1)))
    const count = countThrough(ring) - countThrough(ring - 1)
    const angle = n < 4 ? (i * tau) / n - (n === 3 ? Math.PI / 2 : 0) : (i * tau) / (count || 1) + ring * 0.43
    const distance = n === 1 ? 0 : n < 4 ? 0.56 : (ring / rings) * (1 - radius)
    g.x = Math.cos(angle) * distance
    g.y = Math.sin(angle) * distance
    g.z = i ? (noise(i) - 0.5) * 0.75 : 0
    g.color = colors[i % colors.length]
    g.radius = radius * clamp(((g.members.length * n) / nodes.length) ** 0.24, 0.55, n > 3 ? 1.16 : 1)
    g.members.sort((a, b) => Number(b.item.id === focusId) - Number(a.item.id === focusId) || b.weight - a.weight)
    for (const [rank, p] of g.members.entries()) {
      const j = points.length
      const theta = rank * gold + i * 2.37
      const r = rank ? g.radius * Math.sqrt((rank + 0.4) / g.members.length) * (0.86 + 0.16 * noise(j)) : 0
      Object.assign(p, {
        index: j,
        rank,
        x: g.x + Math.cos(theta) * r,
        y: g.y + Math.sin(theta) * r,
        z: g.z + (rank ? g.radius * (noise(j + 193) - 0.5) * 1.6 : 0),
      })
      points.push(p)
      byId.set(p.item.id, p)
    }
  }
  const edges = connect(points, byId)
  const priority = [...points].sort((a, b) => a.rank - b.rank || b.weight - a.weight)
  return { points, priority, byId, groups, edges }
}

// An overview may need titles beyond its original sample. Keep its geometry
// intact and anchor each extra representative by its public catalog number.
export function withRepresentatives(base, extras) {
  if (!extras.length) return base
  const points = [],
    byId = new Map()
  const groups = base.groups.map((g) => ({ ...g, members: [] }))
  const byName = new Map(groups.map((g) => [g.name, g]))
  function add(p) {
    p.index = points.length
    p.edges = []
    p.group.members.push(p)
    points.push(p)
    byId.set(p.item.id, p)
  }
  for (const p of base.points) add({ ...p, group: byName.get(p.group.name) })
  for (const item of extras) {
    const group = byName.get(item.cluster)
    const key = Number(item.id.slice(2))
    const angle = tau * noise(key)
    const radius = group.radius * Math.sqrt(noise(key + 1))
    add({
      item,
      group,
      weight: weightOf(item),
      rank: group.members.length,
      x: group.x + Math.cos(angle) * radius,
      y: group.y + Math.sin(angle) * radius,
      z: group.z + group.radius * (noise(key + 2) - 0.5) * 1.6,
    })
  }
  const priority = [...points].sort((a, b) => a.rank - b.rank || b.weight - a.weight)
  return { points, priority, byId, groups, edges: connect(points, byId), baseCount: base.points.length }
}

export function zoomAt(view, factor, x = 0, y = 0) {
  const zoom = clamp(view.zoom * factor, 0.48, 24)
  const dx = x - ((x - view.dx) * zoom) / view.zoom
  const dy = y - ((y - view.dy) * zoom) / view.zoom
  Object.assign(view, { zoom, dx, dy })
}

export function project(graph, view, width, height) {
  const cy = Math.cos(view.yaw),
    sy = Math.sin(view.yaw)
  const cx = Math.cos(view.pitch),
    sx = Math.sin(view.pitch)
  const x0 = (0.5 + view.dx) * width,
    y0 = (0.5 + view.dy) * height
  const scale =
    Math.sqrt(view.zoom) *
    clamp(Math.sqrt((width * height) / Math.max(1, graph.baseCount ?? graph.points.length)) / 33, 0.43, 1.2)
  function position(p) {
    const u = p.x * cy + p.z * sy
    const v = p.z * cy - p.x * sy
    const depth = p.y * sx + v * cx
    const lens = 4 / (4 - depth)
    p.left = x0 + u * lens * width * 0.45 * view.zoom
    p.top = y0 + (p.y * cx - v * sx) * lens * height * 0.43 * view.zoom
    p.lens = lens
    p.visible = p.left > -12 && p.left < width + 12 && p.top > -12 && p.top < height + 12
  }
  for (const group of graph.groups) position(group)
  for (const p of graph.points) {
    position(p)
    p.size = clamp((1.45 + p.weight ** 2 * 3.35) * p.lens * scale, 0.85, 13)
  }
}

function closest(points, x, y, limit, dx = 0, dy = 0) {
  let nearest
  for (const p of points) {
    if (p.excluded) continue
    if (!p.visible && !dx && !dy) continue
    const a = p.left - x,
      b = p.top - y
    const distance = Math.sqrt(a * a + b * b)
    const dot = dx * a + dy * b
    if ((dx || dy) && dot <= 0) continue
    const cost = dx || dy ? distance * (1 + 3 * (1 - dot / distance)) : distance - p.size * 0.5
    if (cost < limit) {
      nearest = p
      limit = cost
    }
  }
  return nearest
}

function paint(ctx, graph, view, width, height, active) {
  ctx.clearRect(0, 0, width, height)
  const starCount = Math.min(1200, (width * height) / 1100)
  for (let i = 0; i < starCount; i++) {
    const s = 0.55 + noise(i) * 1.15
    ctx.fillStyle = i % 4 ? '#b5cfff48' : '#f1f7ff96'
    const x = noise(i + 3500) * width + (view.yaw + view.dx) * s * 12
    const y = noise(i + 745) * height - (view.pitch - view.dy) * s * 12
    ctx.fillRect(((x % width) + width) % width, ((y % height) + height) % height, s, s)
  }
  for (const g of graph.groups) {
    if (!g.visible || (g.excluded && graph.hide)) continue
    ctx.globalAlpha = g.excluded ? 0.2 : 1
    const glow = Math.min(width, height) * g.radius * g.lens * Math.min(view.zoom, 2)
    const light = ctx.createRadialGradient(g.left, g.top, 0, g.left, g.top, glow)
    light.addColorStop(0, g.color + '21')
    light.addColorStop(0.5, g.color + '0c')
    light.addColorStop(1, g.color + '00')
    ctx.fillStyle = light
    ctx.fillRect(g.left - glow, g.top - glow, glow * 2, glow * 2)
  }

  function line({ a, b }) {
    ctx.moveTo(a.left, a.top)
    ctx.lineTo(b.left, b.top)
  }
  const density = Math.min(1, Math.sqrt(900 / (graph.points.length || 1)) * view.zoom)
  const stride = Math.max(1, Math.round(1 / density))
  // Limit long chords in the overview, especially where many recommendations
  // have the same source. The highlighted edges are independent of this limit.
  const highlighted = active?.edges.filter((e) => !e.a.excluded && !e.b.excluded).slice(0, 12)
  for (const excluded of graph.dimmed ? [true, false] : [false]) {
    ctx.globalAlpha = excluded ? 0.18 : 1
    for (const local of [false, true]) {
      ctx.beginPath()
      for (const e of graph.edges) {
        if ((e.a.group === e.b.group) !== local || (!e.a.visible && !e.b.visible)) continue
        if (!!(e.a.excluded || e.b.excluded) !== excluded) continue
        if (!e.overview) continue
        if (!local && (e.score < 0.29 || e.a.index % 3)) continue
        if (e.a.index % stride) continue
        line(e)
      }
      ctx.lineWidth = local ? 0.85 : 0.75
      ctx.strokeStyle = local ? '#b5d3f54f' : '#a9bdff29'
      ctx.stroke()
    }
    for (const g of graph.groups) {
      for (const halo of [true, false]) {
        ctx.beginPath()
        for (const p of g.members) {
          if (!p.visible || !!p.excluded !== excluded) continue
          const r = p.size * (halo ? 2.35 : 1)
          ctx.moveTo(p.left + r, p.top)
          ctx.arc(p.left, p.top, r, 0, tau)
        }
        ctx.fillStyle = g.color + (halo ? '1e' : 'e8')
        ctx.fill()
      }
    }
  }
  if (active) {
    ctx.beginPath()
    for (const e of highlighted) line(e)
    ctx.lineWidth = 1.45
    ctx.strokeStyle = active.group.color + 'ca'
    ctx.stroke()
    ctx.beginPath()
    for (const { a, b } of highlighted) {
      const p = a === active ? b : a
      const r = p.size + 3.5
      ctx.moveTo(p.left + r, p.top)
      ctx.arc(p.left, p.top, r, 0, tau)
    }
    ctx.lineWidth = 1.35
    ctx.strokeStyle = active.group.color
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(active.left, active.top, active.size + 6, 0, tau)
    ctx.strokeStyle = '#fff'
    ctx.stroke()
  }
}

function caption(t) {
  return t.title + (t.year ? ' · ' + t.year : '') + (t.rating ? ' · ★ ' + t.rating + '/10' : '')
}

function posterButton(p) {
  const b = document.createElement('button')
  b.type = 'button'
  b.className = 'cosmos-poster'
  const t = p.item
  b.dataset.node = t.id
  b.title = caption(t)
  b.style.setProperty('--tint', p.group.color)
  b.setAttribute('aria-label', caption(t))
  const poster = document.createElement('span')
  poster.className = 'poster'
  const fallback = document.createElement('span')
  fallback.className = 'fallback'
  fallback.textContent = t.title
  const img = document.createElement('img')
  img.draggable = false
  img.alt = ''
  img.referrerPolicy = 'no-referrer'
  if (t.poster) img.dataset.fallback = picture(t.id, 'poster')
  img.src = t.poster || picture(t.id, 'poster')
  poster.append(fallback, img)
  if (t.rating) {
    const rating = document.createElement('span')
    rating.className = 'cosmos-rating'
    rating.textContent = '★ ' + t.rating
    poster.append(rating)
  }
  const title = document.createElement('strong')
  title.textContent = t.title
  b.append(poster, title)
  return b
}

function groupButton(group, count) {
  const b = document.createElement('button')
  b.type = 'button'
  b.className = 'cosmos-group'
  b.dataset.cosmosGroup = group.name
  b.dataset.count = count
  b.title = tr('Open {group}', { group: group.name })
  b.style.setProperty('--tint', group.color)
  const name = document.createElement('span')
  name.textContent = group.name
  const label = count.toLocaleString(locale)
  b.append(name, ' · ' + label)
  const values = { group: group.name, count: label }
  b.setAttribute(
    'aria-label',
    count === 1 ? tr('Open {group}, {count} title', values) : tr('Open {group}, {count} titles', values),
  )
  return b
}

// Greedy screen-space collision detection limits the DOM to a few readable
// posters and cluster names. All other points remain pickable on the canvas.
function placeLabels(layer, buttons, graph, selected, groups, width, height, zoom, obstacles, moving) {
  const used = obstacles.slice(),
    visible = new Set()
  const compact = width < 550
  const size = clamp(Math.min(width, height) * 0.078 * zoom ** 0.27, compact ? 27 : 36, 76)
  const budget = clamp(Math.round(((width * height) / 52000) * Math.sqrt(zoom)), 2, 34)
  function reserve(x, y, w, h) {
    const left = x - w / 2,
      right = x + w / 2,
      top = y - h / 2,
      bottom = y + h / 2
    if (left < 5 || right > width - 5 || top < 5 || bottom > height - 5) return false
    if (used.some((r) => r.left < right + 5 && r.right + 5 > left && r.top < bottom + 6 && r.bottom + 6 > top))
      return false
    used.push({ left, right, top, bottom })
    return true
  }
  function show(key, x, y, width, create) {
    let b = buttons.get(key)
    if (!b) {
      b = create()
      buttons.set(key, b)
      layer.append(b)
    }
    b.style.width = width + 'px'
    b.disabled = !!key.excluded
    b.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px) translate(-50%,-50%)'
    visible.add(key)
    return b
  }
  let shown = 0
  function poster(p, primary) {
    if (!p?.visible || (p.excluded && graph.hide)) return
    const w = Math.round(size * (primary ? 1.34 : (0.74 + p.weight * 0.34) * p.lens))
    if (moving && !primary && !buttons.has(p)) return
    const labelWidth = Math.min(
      width - 10,
      Math.max(w, Math.min(primary ? 164 : 122, 18 + p.item.title.length * 7)),
    )
    if (!reserve(p.left, p.top + 13, labelWidth, w * 1.5 + 26)) return
    const b = show(p, p.left, p.top, w, () => posterButton(p))
    b.setAttribute('aria-pressed', String(primary))
    b.style.setProperty('--caption', labelWidth + 'px')
    shown++
  }
  poster(selected, true)
  if (groups) {
    for (const g of graph.groups) {
      if (!g.visible || (g.excluded && graph.hide)) continue
      if (buttons.has(g) && Number(buttons.get(g).dataset.count) !== groups.get(g)) {
        buttons.get(g).remove()
        buttons.delete(g)
      }
      const w = Math.min(compact ? 136 : 178, 45 + g.name.length * 6.8 + String(groups.get(g)).length * 7)
      const x = clamp(g.left, w / 2 + 6, width - w / 2 - 6)
      const offset = Math.max(size * 0.98 + 17, Math.min(g.radius * height * 0.38, 95))
      for (const dy of [-offset, offset + 26, 0, -offset - 36]) {
        if (!reserve(x, g.top + dy, w, 28)) continue
        show(g, x, g.top + dy, w, () => groupButton(g, groups.get(g)))
        break
      }
    }
  }
  if (zoom >= 0.73) {
    for (const p of graph.labels ?? graph.priority) {
      if (shown >= budget) break
      if (p !== selected) poster(p, false)
    }
  }
  for (const [key, b] of buttons) {
    if (visible.has(key)) continue
    b.remove()
    buttons.delete(key)
  }
}

export function mountGraph(root, { nodes, focusId, groupCounts, onSelect, onOpen, onGroup, view = {} }) {
  const scene = root.querySelector('.space')
  const canvas = scene.querySelector('canvas'),
    ctx = canvas.getContext('2d')
  for (const key of Object.keys(home)) view[key] ??= home[key]
  view.home ??= focusId
  const base = buildGraph(nodes, view.home)
  let graph = base
  let lastExtras
  let selected = graph.byId.get(focusId) || graph.points[0]
  let groups = onGroup ? new Map(graph.groups.map((g) => [g, groupCounts?.get(g.name) ?? g.members.length])) : null
  let selectable = graph.points
  const layer = document.createElement('div')
  layer.className = 'cosmos-layer'
  const hoverLabel = document.createElement('div')
  hoverLabel.className = 'cosmos-tooltip'
  hoverLabel.hidden = true
  const live = document.createElement('span')
  live.className = 'cosmos-live'
  live.setAttribute('role', 'status')
  live.setAttribute('aria-atomic', 'true')
  layer.append(hoverLabel, live)
  scene.append(layer)
  const buttons = new Map(),
    pointers = new Map()
  const controls = [...root.querySelectorAll('[data-view]')]
  const controller = new AbortController()
  const listen = (el, type, fn) => el.addEventListener(type, fn, { signal: controller.signal, passive: false })
  let frame = 0,
    width = 0,
    height = 0,
    drag,
    hover,
    obstacles = []
  function redraw() {
    frame = 0
    width = scene.clientWidth
    height = scene.clientHeight
    if (!width || !height) return
    const ratio = Math.min(window.devicePixelRatio || 1, 2)
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio)
      canvas.height = Math.round(height * ratio)
      const origin = scene.getBoundingClientRect()
      obstacles = controls.map((control) => {
        const bounds = control.getBoundingClientRect()
        return {
          left: bounds.left - origin.left,
          right: bounds.right - origin.left,
          top: bounds.top - origin.top,
          bottom: bounds.bottom - origin.top,
        }
      })
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    project(graph, view, width, height)
    paint(ctx, graph, view, width, height, hover || selected)
    placeLabels(layer, buttons, graph, selected, groups, width, height, view.zoom, obstacles, drag?.moved)
    hoverLabel.hidden = !hover || buttons.has(hover)
    if (!hoverLabel.hidden) {
      hoverLabel.textContent = caption(hover.item)
      const x = clamp(hover.left, Math.min(112, width / 2), Math.max(width - 112, width / 2))
      hoverLabel.style.left = x + 'px'
      hoverLabel.style.top = (hover.top < 56 ? hover.top + 29 : hover.top - 29) + 'px'
    }
    canvas.style.cursor = hover ? 'pointer' : ''
  }
  function update() {
    if (!frame) frame = requestAnimationFrame(redraw)
  }
  function filterYears(range, counts, extras) {
    const active = range.from != null || !range.unknown
    if (active && !view.beforeYears) view.beforeYears = { camera: { ...view }, selected: selected?.item.id }
    let id = selected?.item.id
    if (!active && view.beforeYears) {
      id = view.beforeYears.selected
      Object.assign(view, view.beforeYears.camera)
      delete view.beforeYears
    }
    if (extras !== lastExtras) {
      graph = withRepresentatives(base, extras)
      lastExtras = extras
    }
    graph.hide = range.hide
    for (const p of graph.points) p.excluded = !matchesYear(p.item.year, range)
    selectable = graph.points.filter((p) => !p.excluded)
    graph.dimmed = !range.hide && selectable.length < graph.points.length
    graph.labels = graph.priority.filter((p) => !p.excluded)
    if (graph.dimmed) graph.labels.push(...graph.priority.filter((p) => p.excluded))
    for (const g of graph.groups) g.excluded = g.members.every((p) => p.excluded)
    if (onGroup) groups = new Map(graph.groups.map((g) => [g, counts.get(g.name) ?? 0]))
    selected = graph.byId.get(id)
    if (!selected || selected.excluded) selected = selectable[0]
    hover = null
    update()
    return selected?.item.id || ''
  }
  function camera() {
    hover = null
    view.dx = clamp(view.dx, -0.65 * view.zoom, 0.65 * view.zoom)
    view.dy = clamp(view.dy, -0.65 * view.zoom, 0.65 * view.zoom)
    update()
  }
  function pick(p, open = false) {
    if (!p || p.excluded) return
    if (open && p === selected) return onOpen?.(p.item.id)
    selected = p
    live.textContent = caption(p.item) + ', ' + p.group.name
    if (p.left < 88 || p.left > width - 88 || p.top < 84 || p.top > height - 110) {
      view.dx += 0.5 - p.left / width
      view.dy += 0.5 - p.top / height
    }
    camera()
    onSelect?.(p.item.id)
  }
  function action(key) {
    if (key === 'reset') Object.assign(view, home)
    else {
      const anchored = selected?.visible && key === 'in'
      zoomAt(
        view,
        key === 'in' ? 1.36 : 1 / 1.36,
        anchored ? selected.left / width - 0.5 : 0,
        anchored ? selected.top / height - 0.5 : 0,
      )
    }
    camera()
  }
  function point(e) {
    const rect = scene.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }
  function hit(e, { x, y }) {
    const button = e.target.closest('[data-node]')
    return button
      ? graph.byId.get(button.dataset.node)
      : e.target === canvas || e.target === scene
        ? closest(graph.points, x, y, e.pointerType === 'touch' ? 19 : 10)
        : null
  }
  function gesture() {
    const [a, b] = pointers.values()
    return b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, span: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) } : a
  }
  listen(scene, 'pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest('button:not(.cosmos-poster), a, input, select, [data-view]')) return
    const pos = point(e)
    pointers.set(e.pointerId, pos)
    scene.setPointerCapture(e.pointerId)
    scene.focus({ preventScroll: true })
    drag = { start: gesture(), view: { ...view }, moved: pointers.size > 1, pan: e.shiftKey, target: hit(e, pos) }
  })
  listen(scene, 'pointermove', (e) => {
    if (!drag) {
      if (e.pointerType === 'touch') return
      const next = hit(e, point(e))
      if (next !== hover) {
        hover = next
        update()
      }
      return
    }
    if (!pointers.has(e.pointerId)) return
    pointers.set(e.pointerId, point(e))
    const { start, view: from } = drag
    const now = gesture()
    const dx = now.x - start.x,
      dy = now.y - start.y
    if (!drag.moved && Math.hypot(dx, dy) < 5) return
    drag.moved = true
    if (start.span || drag.pan) {
      Object.assign(view, from)
      if (start.span) zoomAt(view, now.span / start.span, start.x / width - 0.5, start.y / height - 0.5)
      view.dx += dx / width
      view.dy += dy / height
    } else {
      view.yaw = from.yaw + (dx * 0.007) / Math.sqrt(view.zoom)
      view.pitch = from.pitch - (dy * 0.007) / Math.sqrt(view.zoom)
    }
    camera()
  })
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    listen(scene, type, (e) => {
      if (!pointers.delete(e.pointerId)) return
      const click = type === 'pointerup' && !drag.moved && drag.target
      drag = pointers.size ? { start: gesture(), view: { ...view }, moved: true } : null
      if (click) pick(click, true)
      else update()
    })
  }
  listen(scene, 'pointerleave', () => {
    if (hover) {
      hover = null
      update()
    }
  })
  listen(scene, 'wheel', (e) => {
    e.preventDefault()
    const { x, y } = point(e)
    const delta = e.deltaY * (e.deltaMode === 1 ? 14 : e.deltaMode === 2 ? height : 1)
    zoomAt(view, Math.exp(-delta * 0.0016), x / width - 0.5, y / height - 0.5)
    camera()
  })
  listen(layer, 'click', (e) => {
    const group = e.target.closest('[data-cosmos-group]')
    const node = e.target.closest('[data-node]')
    if (group) onGroup?.(group.dataset.cosmosGroup)
    // Pointer activation is handled on release so a drag never opens a title.
    else if (node && !e.detail) pick(graph.byId.get(node.dataset.node), true)
  })
  listen(scene, 'keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.target !== scene) return
    const x = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
    const y = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0
    if (e.key === 'Home' || e.key === '0') action('reset')
    else if (['+', '=', '-'].includes(e.key)) action(e.key === '-' ? 'out' : 'in')
    else if (!selected) return
    else if (e.key === 'Enter' || e.key === ' ') onOpen?.(selected.item.id)
    else if (e.key === 'PageUp' || e.key === 'PageDown') {
      const count = selectable.length
      pick(selectable[(selectable.indexOf(selected) + count + (e.key === 'PageUp' ? -1 : 1)) % count])
    } else if (x || y) {
      if (e.shiftKey) {
        view.yaw += x * 0.18
        view.pitch -= y * 0.18
        camera()
      } else pick(closest(graph.points, selected.left, selected.top, Infinity, x, y))
    } else return
    e.preventDefault()
  })
  for (const b of controls) listen(b, 'click', () => action(b.dataset.view))
  const observer = new ResizeObserver(update)
  observer.observe(scene)
  redraw()
  function destroy() {
    controller.abort()
    observer.disconnect()
    cancelAnimationFrame(frame)
    layer.remove()
    canvas.style.cursor = ''
  }
  return { destroy, filterYears }
}
