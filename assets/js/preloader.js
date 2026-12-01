/* Particle Text style gathering, adapted to a single VYBE brand entrance. */
(() => {
  'use strict';
  const overlay = document.querySelector('.preloader');
  if (!overlay) { window.finishVybePreload?.(); return; }
  const page = document.querySelector('.page');
  if (page) { page.inert = true; page.setAttribute('aria-hidden', 'true'); }
  const canvas = overlay.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const palette = [[47, 91, 255], [111, 147, 255], [138, 161, 255], [255, 120, 90]];
  const clamp01 = value => Math.max(0, Math.min(1, value));
  const smooth = value => value * value * (3 - 2 * value);
  let particles = [];
  let width = 0;
  let height = 0;
  let dpr = 1;
  let font = '';
  let textX = 0;
  let baseline = 0;
  let started = 0;
  let elapsed = 0;
  let last = 0;
  let frame = 0;
  let leaving = false;
  const colorCache = new Map();
  const dispose = () => {
    overlay.remove();
    particles = [];
    colorCache.clear();
    canvas.width = canvas.height = 1;
    motion.removeEventListener?.('change', onMotionChange);
  };

  const leave = () => {
    if (leaving) return;
    leaving = true;
    cancelAnimationFrame(frame);
    removeEventListener('resize', resize);
    document.removeEventListener('visibilitychange', visibility);
    overlay.classList.add('is-leaving');
    setTimeout(() => window.finishVybePreload?.(), motion.matches ? 0 : 580);
    setTimeout(dispose, motion.matches ? 80 : 1080);
  };

  function resize() {
    if (!ctx || leaving) return;
    width = innerWidth;
    height = innerHeight;
    dpr = Math.min(devicePixelRatio || 1, 1.75);
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const family = getComputedStyle(overlay).fontFamily;
    const probe = document.createElement('canvas');
    const pc = probe.getContext('2d', { willReadFrequently: true });
    if (!pc) return;
    pc.font = `800 100px ${family}`;
    const fit = Math.min(780, width * .74);
    const size = Math.min(290, fit / pc.measureText('VYBE').width * 100);
    font = `800 ${size}px ${family}`;
    pc.font = font;
    const metrics = pc.measureText('VYBE');
    const ascent = metrics.actualBoundingBoxAscent || size * .75;
    const descent = metrics.actualBoundingBoxDescent || 0;
    probe.width = Math.ceil(metrics.width + 24);
    probe.height = Math.ceil(ascent + descent + 24);
    pc.font = font;
    pc.fillStyle = '#fff';
    pc.fillText('VYBE', 12, 12 + ascent);
    const pixels = pc.getImageData(0, 0, probe.width, probe.height).data;
    textX = (width - metrics.width) / 2;
    baseline = height / 2 + (ascent - descent) / 2;
    const top = baseline - ascent - 12;
    const step = width < 640 ? 2 : 3;
    const points = [];
    for (let y = 0; y < probe.height; y += step) {
      for (let x = 0; x < probe.width; x += step) {
        if (pixels[(y * probe.width + x) * 4 + 3] > 150) points.push({ x: textX + x - 12, y: top + y });
      }
    }
    // Evenly sample the silhouette so the word stays balanced at every size.
    const maximum = width < 640 ? 1300 : 2700;
    const count = Math.min(points.length, maximum);
    particles = Array.from({ length: count }, (_, i) => {
      const point = points[Math.floor(i * points.length / count)];
      const seed = Math.sin((i + 1) * 12.9898) * 43758.5453;
      const random = seed - Math.floor(seed);
      const angle = i * 2.399963;
      const radius = Math.hypot(width, height) * (.2 + random * .43);
      return {
        tx: point.x, ty: point.y,
        x: width / 2 + Math.cos(angle) * radius,
        y: height / 2 + Math.sin(angle) * radius * .7,
        phase: angle, sinPhase: Math.sin(angle), cosPhase: Math.cos(angle), delay: random * 420,
        size: .65 + random * 1.6,
        color: palette[i % palette.length]
      };
    });
    overlay.classList.add('has-particles');
  }

  const draw = now => {
    frame = 0;
    if (leaving || !ctx) return;
    if (!started) started = now;
    elapsed += last ? Math.min(now - last, 60) : 16.67;
    last = now;
    ctx.clearRect(0, 0, width, height);
    const solid = smooth(clamp01((elapsed - 2750) / 450));
    ctx.globalAlpha = clamp01(elapsed / 260) * (1 - solid * .75);
    const sinX = Math.sin(elapsed * .0014), cosX = Math.cos(elapsed * .0014);
    const sinY = Math.sin(elapsed * .0012), cosY = Math.cos(elapsed * .0012);
    for (const particle of particles) {
      const progress = smooth(clamp01((elapsed - 260 - particle.delay) / (2300 - particle.delay)));
      const remaining = 1 - progress;
      const curl = Math.sin(progress * Math.PI) * 48;
      const x = particle.x + (particle.tx - particle.x) * progress + (particle.sinPhase * cosX + particle.cosPhase * sinX) * curl;
      const y = particle.y + (particle.ty - particle.y) * progress + (particle.cosPhase * cosY - particle.sinPhase * sinY) * curl;
      const white = smooth(clamp01((progress - .25) / .75));
      const r = Math.round(particle.color[0] + (255 - particle.color[0]) * white);
      const g = Math.round(particle.color[1] + (255 - particle.color[1]) * white);
      const b = Math.round(particle.color[2] + (255 - particle.color[2]) * white);
      const colorKey = (r << 16) | (g << 8) | b;
      let color = colorCache.get(colorKey);
      if (color === undefined) { color = `rgb(${r} ${g} ${b})`; colorCache.set(colorKey, color); }
      ctx.fillStyle = color;
      const size = particle.size * (.6 + remaining * .4);
      ctx.beginPath(); ctx.arc(x, y, size, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = smooth(clamp01((elapsed - 2750) / 450));
    ctx.fillStyle = '#fff';
    ctx.font = font;
    ctx.fillText('VYBE', textX, baseline);
    ctx.globalAlpha = 1;
    if (elapsed >= 3650) leave();
    else frame = requestAnimationFrame(draw);
  };

  function visibility() {
    if (document.hidden) { cancelAnimationFrame(frame); frame = 0; last = 0; }
    else if (!frame && !leaving) frame = requestAnimationFrame(draw);
  }
  window.addEventListener('vybe:ready', () => {
    if (leaving) return;
    leaving = true;
    cancelAnimationFrame(frame);
    removeEventListener('resize', resize);
    document.removeEventListener('visibilitychange', visibility);
    dispose();
  }, { once: true });
  const onMotionChange = () => { if (motion.matches) leave(); };
  motion.addEventListener('change', onMotionChange);

  const start = async () => {
    if (!ctx || motion.matches) {
      overlay.classList.add('is-static');
      setTimeout(leave, 800);
      return;
    }
    await Promise.race([
      document.fonts?.ready || Promise.resolve(),
      new Promise(resolve => setTimeout(resolve, 1000))
    ]);
    if (leaving) return;
    resize();
    addEventListener('resize', resize);
    document.addEventListener('visibilitychange', visibility);
    if (!document.hidden) frame = requestAnimationFrame(draw);
  };
  start().catch(() => leave());
})();
