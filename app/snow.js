// Prepaint each focal plane once. The large, soft flakes sit nearest the lens.
function flakeTexture(type) {
  const sprite = document.createElement('canvas')
  sprite.width = sprite.height = 112
  const g = sprite.getContext('2d')
  g.translate(56, 56)
  const ramp = g.createRadialGradient(0, 0, 0, 0, 0, 55)
  const shades = [
    [[0, 1], [.24, .98], [.48, .69], [.7, .18], [1, 0]],
    [[0, 1], [.29, .95], [.47, .76], [.65, .25], [1, 0]],
    [[0, .87], [.22, .68], [.51, .29], [.81, .07], [1, 0]],
    [[0, .52], [.22, .21], [.63, .08], [1, 0]]
  ][type]
  for (const [p, a] of shades) ramp.addColorStop(p, 'rgba(245,250,255,' + a + ')')
  g.fillStyle = ramp
  g.fillRect(-56, -56, 112, 112)
  if (type === 3) {
    g.strokeStyle = '#f7fcff'
    g.lineCap = g.lineJoin = 'round'
    g.lineWidth = 4
    g.shadowColor = '#ccdcff'
    g.shadowBlur = 4
    g.beginPath()
    for (let i=0; i<6; ++i) {
      g.moveTo(0, 0)
      g.lineTo(0, -49)
      g.moveTo(0, -15)
      g.lineTo(13, -7.5)
      for (const dir of [-1, 1]) {
        g.moveTo(0, -23)
        g.lineTo(dir*12, -34)
        g.moveTo(0, -35)
        g.lineTo(dir*8, -42)
      }
      g.rotate(Math.PI/3)
    }
    g.stroke()
  }
  return sprite
}

export function createSnow(canvas) {
  const ctx = canvas.getContext('2d')
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const sprites = [0,1,2,3].map(flakeTexture)
  const rand = Math.random
  let width=0, height=0, dpr=1, flakes=[]
  let enabled=false, disposed=false, frame=0, last=0, time=0
  let from=0, start=0, level=0

  function resize() {
    width = Math.max(1, canvas.clientWidth)
    height = Math.max(1, canvas.clientHeight)
    const area = width*height
    dpr = Math.min(devicePixelRatio || 1, 1.8, Math.sqrt(2500000/area))
    canvas.width = Math.round(width*dpr)
    canvas.height = Math.round(height*dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    const small = width < 680
    const total = Math.min(590, Math.max(130, Math.round(area/2450 + 48)))
    const scale = small ? .85 : 1
    flakes = Array.from({length:total}, (_,i) => {
      const k = i%37 === 4 ? 3 : i%9 === 0 ? 2 : i%2 === 0 ? 1 : 0
      const depth = [.19,.53,1,.69][k] * (.83 + .27*rand())
      return {
        k, depth, x:rand()*width, y:rand()*(height+64)-32,
        size:scale*[2+rand()*2.5, 4+rand()*4.5, 10+rand()*15, 13+rand()*12][k],
        speed:(22+depth*(95+rand()*66))*scale,
        opacity:[.48,.84,.46,.79][k]*(.72+.28*rand()),
        phase:rand()*Math.PI*2, rate:.44+rand()*.8, spin:(rand()-.5)*1.08
      }
    })
  }

  function draw(now) {
    frame = 0
    if (disposed) return
    const interval = motion.matches ? 62 : 1000/32
    if (now-last < interval) {
      frame = requestAnimationFrame(draw)
      return
    }
    const dt = Math.max(0, Math.min(.08, (now-last)*.001)) * (motion.matches ? .18 : 1)
    last = now
    time += dt
    const p = Math.max(0, Math.min(1, (now-start)/(enabled ? 510 : 1470)))
    level = from + ((enabled ? 1 : 0)-from)*p*p*(3-2*p)
    ctx.clearRect(0,0,width,height)
    if (!enabled && p >= 1) return

    const wind = 8 + 24*Math.sin(time*.47) + 11*Math.sin(time*1.13)
    for (const f of flakes) {
      const sway = Math.sin(time*f.rate + f.phase)
      f.y += dt*f.speed*(1+.075*sway)
      f.x += dt*(wind + 20*sway)*f.depth
      if (f.y > height+32) f.y -= height+64
      if (f.x > width+32) f.x -= width+64
      if (f.x < -32) f.x += width+64
      const x = f.x, y = f.y
      // Retain contrast over the expanded photo and the center of the tree.
      const edge = Math.min(1, ((x/width-.5)*3.7)**2 + ((y/height-.47)*3.2)**2)
      ctx.globalAlpha = level*f.opacity*(.92+.08*sway)*(.35+.65*edge)
      const d = f.size
      if (f.k === 3) {
        ctx.save()
        ctx.translate(x,y)
        ctx.rotate(f.phase + time*f.spin + .28*sway)
        ctx.drawImage(sprites[3],-d/2,-d/2,d,d)
        ctx.restore()
      } else {
        ctx.drawImage(sprites[f.k], x-d/2, y-d/2, d, d)
      }
    }
    ctx.globalAlpha = 1
    frame = requestAnimationFrame(draw)
  }

  const observer = new ResizeObserver(() => { if (enabled || frame) resize() })
  observer.observe(canvas)
  return {
    setEnabled(value) {
      if (disposed || !!value === enabled) return
      enabled = !!value
      start = performance.now()
      from = level
      if (!frame) {
        if (width !== canvas.clientWidth || height !== canvas.clientHeight) resize()
        last = start-32
        frame = requestAnimationFrame(draw)
      }
    },
    destroy() {
      disposed = true
      observer.disconnect()
      cancelAnimationFrame(frame)
      ctx.clearRect(0,0,width,height)
      flakes = []
    }
  }
}
