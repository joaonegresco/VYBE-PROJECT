/* VYBE — buildless adaptations of the six React Bits references.
 * Edit these settings to tune the effects without changing page structure.
 * No external animation runtime or build step is required.
 */
(() => {
  'use strict';
  const settings = {
    tech: { sweepInterval: 280, strokeWidth: 1.5 },
    swarm: { count: 110, radius: 34, color: '#486fff' },
    metal: { speed: 1, density: 2, softness: .1, dispersion: .3, distortion: .07, edgeBend: .6, angle: 70, scale: .94, mouseTilt: .5 }
  };
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
  const page = document.getElementById('top');
  const svgNS = 'http://www.w3.org/2000/svg';
  const svgNode = (name, attrs = {}) => {
    const el = document.createElementNS(svgNS, name);
    Object.entries(attrs).forEach(([key, value]) => el.setAttribute(key, value));
    return el;
  };
  const safeInit = (name, fn) => {
    try { fn(); } catch (error) { console.warn(`VYBE ${name}:`, error); }
  };
  const fontReady = document.fonts ? document.fonts.ready : Promise.resolve();
  const introReady = window.VYBEReady || Promise.resolve();
  const entranceReady = Promise.all([introReady, Promise.race([
    fontReady, new Promise(resolve => setTimeout(resolve, 1200))
  ])]);
  const revealPage = () => requestAnimationFrame(() => page.classList.add('is-loaded'));
  entranceReady.then(revealPage);

  // 1. Stroke Text — the original top navigation wordmark.
  safeInit('Stroke Text', () => {
    const brand = document.querySelector('.nav__brand');
    const svg = brand.querySelector('.stroke-text');
    const playOnce = () => {
      if (motion.matches) return;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => svg.classList.add('is-drawing'));
      });
    };
    // No hover, focus, or navigation handlers: only a full document load plays it.
    entranceReady.then(playOnce);
  });

  // 2. Blur Text — preserve the paragraph, its spaces, and its strong element.
  safeInit('Blur Text', () => {
    const intro = document.querySelector('.hero__intro');
    const walker = document.createTreeWalker(intro, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    let index = 0;
    nodes.forEach(node => {
      const fragment = document.createDocumentFragment();
      node.textContent.split(/(\s+)/).forEach(word => {
        if (!word) return;
        if (/^\s+$/.test(word)) { fragment.append(document.createTextNode(word)); return; }
        const span = document.createElement('span');
        span.className = 'blur-word';
        span.style.setProperty('--word', index++);
        span.textContent = word;
        fragment.append(span);
      });
      node.replaceWith(fragment);
    });
    intro.classList.add('blur-ready');
    if (!('IntersectionObserver' in window)) {
      entranceReady.then(() => intro.classList.add('is-visible'));
      return;
    }
    let inView = false;
    let introFinished = false;
    const showIntro = () => {
      if (inView && introFinished) {
        intro.classList.add('is-visible');
        observer.disconnect();
      }
    };
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        inView = true;
        showIntro();
      }
    }, { threshold: .15 });
    observer.observe(intro);
    entranceReady.then(() => { introFinished = true; showIntro(); });
  });

  // Wait for font metrics before building the letter SVGs and the seamless loops.
  fontReady.then(() => {
    safeInit('Tech Text', initTechText);
    safeInit('Logo Loop', initLoops);
    safeInit('Metallic Paint', initMetal);
  });

  function initLoops() {
    document.querySelectorAll('.marquee, .logo-loop__track').forEach(track => {
      const group = track.firstElementChild;
      const original = [...group.children].map(child => child.cloneNode(true));
      let copies = 0;
      while (group.getBoundingClientRect().width < innerWidth && copies++ < 12) {
        original.forEach(child => {
          const copy = child.cloneNode(true);
          copy.setAttribute('aria-hidden', 'true');
          group.append(copy);
        });
      }
      const clone = group.cloneNode(true);
      clone.setAttribute('aria-hidden', 'true');
      track.append(clone);
    });
    // A logo group is already wider than a phone; this also covers wide monitors.
    const loop = document.querySelector('.logo-loop');
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver(entries => entries.forEach(entry => {
        entry.target.querySelector('.logo-loop__track').style.animationPlayState = entry.isIntersecting ? '' : 'paused';
      }));
      observer.observe(loop);
    }
  }

  function initTechText() {
    const heading = document.querySelector('.hero__title');
    const measure = document.createElement('canvas').getContext('2d');
    if (!measure) return;
    const words = [...heading.querySelectorAll('[data-tech-text]')];
    const renderWord = word => {
      const text = (word.dataset.techText || word.textContent).toUpperCase();
      word.dataset.techText = text;
      const style = getComputedStyle(heading);
      const size = parseFloat(style.fontSize);
      const spacing = parseFloat(style.letterSpacing) || 0;
      measure.font = `800 ${size}px ${style.fontFamily}`;
      const fragment = document.createDocumentFragment();
      let prefix = '';
      [...text].forEach(char => {
        const advance = measure.measureText(prefix + char).width - measure.measureText(prefix).width + spacing;
        prefix += char;
        const letter = document.createElement('span');
        letter.className = 'tech-letter';
        letter.dataset.letter = char;
        letter.setAttribute('aria-hidden', 'true');
        const width = Math.max(size * .14, advance);
        const svg = svgNode('svg', { width, height: size * .98, viewBox: `0 0 ${width} ${size * .98}`, 'aria-hidden': 'true' });
        const attrs = { x: 0, y: size * .79, 'font-size': size };
        const solid = svgNode('text', { ...attrs, class: 'tech-solid' });
        const dashed = svgNode('text', { ...attrs, class: 'tech-dashes' });
        solid.textContent = dashed.textContent = char;
        svg.append(solid, dashed);
        letter.append(svg);
        if (char.trim()) {
          const frame = document.createElement('span');
          frame.className = 'tech-frame';
          frame.dataset.label = `${char} / ${Math.round(width)} PX`;
          letter.append(frame);
        }
        fragment.append(letter);
      });
      word.replaceChildren(fragment);
    };
    words.forEach(renderWord);
    let letters = [];
    let active = null;
    let pointer = { x: -1, y: -1, inside: false };
    let raf = 0;
    let lastSweep = 0;
    let sweep = 0;
    let visible = true;
    let drag = null;
    const setActive = letter => {
      if (active === letter) return;
      active?.classList.remove('is-active');
      active = letter;
      active?.classList.add('is-active');
    };
    const tick = now => {
      raf = 0;
      if (motion.matches || document.hidden || !visible) { setActive(null); return; }
      if (drag) { setActive(drag.letter); }
      else if (pointer.inside && finePointer.matches) {
        const hit = document.elementFromPoint(pointer.x, pointer.y)?.closest('.tech-letter');
        setActive(hit && heading.contains(hit) ? hit : null);
      } else if (now - lastSweep > settings.tech.sweepInterval) {
        lastSweep = now;
        const visibleLetters = letters.filter(letter => {
          if (!letter.dataset.letter.trim()) return false;
          const r = letter.getBoundingClientRect();
          return r.right > 0 && r.left < innerWidth;
        });
        setActive(visibleLetters[sweep++ % Math.max(visibleLetters.length, 1)] || null);
      }
      raf = requestAnimationFrame(tick);
    };
    const wake = () => { if (!raf && !motion.matches && visible && !document.hidden) raf = requestAnimationFrame(tick); };
    heading.addEventListener('pointermove', event => {
      pointer = { x: event.clientX, y: event.clientY, inside: true };
      if (drag && event.pointerId === drag.id) {
        drag.dx = event.clientX - drag.x;
        drag.dy = event.clientY - drag.y;
        drag.letter.style.transform = `translate(${drag.dx}px, ${drag.dy}px)`;
      }
      wake();
    });
    heading.addEventListener('pointerleave', () => { pointer.inside = false; });
    heading.addEventListener('pointerdown', event => {
      if (motion.matches || event.pointerType === 'touch' || event.button !== 0) return;
      const letter = event.target.closest('.tech-letter');
      if (!letter) return;
      const track = letter.closest('.marquee');
      drag = { letter, track, id: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, dy: 0 };
      letter.classList.add('is-dragging');
      track.classList.add('is-dragging');
      heading.setPointerCapture(event.pointerId);
    });
    const release = () => {
      if (!drag) return;
      const { letter, track, id, dx, dy } = drag;
      drag = null;
      if (heading.hasPointerCapture(id)) heading.releasePointerCapture(id);
      letter.classList.remove('is-dragging');
      track.classList.remove('is-dragging');
      letter.style.transform = '';
      const kick = Math.abs(dx) + Math.abs(dy) < 4;
      letter.animate([
        { transform: `translate(${dx}px, ${dy}px)` },
        { transform: `translate(${-dx * .12}px, ${kick ? -22 : -dy * .12}px)`, offset: .5 },
        { transform: 'translate(0, 0)' }
      ], { duration: 650, easing: 'cubic-bezier(.2,.7,.3,1)' });
    };
    heading.addEventListener('pointerup', release);
    heading.addEventListener('pointercancel', release);
    heading.addEventListener('lostpointercapture', release);
    // Loop groups are cloned immediately after this initializer returns.
    queueMicrotask(() => { letters = [...heading.querySelectorAll('.tech-letter')]; wake(); });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(entries => {
        visible = entries.some(entry => entry.isIntersecting);
        if (visible) wake();
      }).observe(heading);
    }
    document.addEventListener('visibilitychange', wake);
    motion.addEventListener('change', wake);
    // SVG viewboxes preserve the glyph aspect ratio across responsive font sizes.
    let resizeFrame = 0;
    addEventListener('resize', () => {
      cancelAnimationFrame(resizeFrame);
      resizeFrame = requestAnimationFrame(() => {
        const size = parseFloat(getComputedStyle(heading).fontSize);
        heading.querySelectorAll('.tech-letter > svg').forEach(svg => {
          const box = svg.viewBox.baseVal;
          const ratio = size * .98 / box.height;
          svg.setAttribute('width', box.width * ratio);
          svg.setAttribute('height', size * .98);
        });
      });
    });
  }

  // 3. Swarm Cursor — a small flock follows the pointer and flows around links.
  safeInit('Swarm Cursor', () => {
    const canvas = document.querySelector('.swarm-canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let width = 0, height = 0, ratio = 1, raf = 0, last = 0, lastMove = -10000;
    let enabled = finePointer.matches && !motion.matches;
    let initialized = false, obstacle = null;
    let dirty = null;
    const clearInk = () => {
      if (dirty) ctx.clearRect(dirty.x, dirty.y, dirty.width, dirty.height);
      dirty = null;
    };
    const pointer = { x: 0, y: 0, vx: 0, vy: 0 };
    const dots = Array.from({ length: settings.swarm.count }, (_, i) => ({
      x: 0, y: 0, vx: 0, vy: 0, phase: i * 2.39996, radius: 10 + (i % 19) * 1.7, size: .7 + (i % 7) * .19
    }));
    const resize = () => {
      width = innerWidth; height = innerHeight; ratio = Math.min(devicePixelRatio || 1, 1.5);
      canvas.width = enabled ? Math.round(width * ratio) : 1;
      canvas.height = enabled ? Math.round(height * ratio) : 1;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      dirty = null;
    };
    const frame = now => {
      raf = 0;
      if (!enabled || document.hidden) { clearInk(); return; }
      const idle = now - lastMove;
      const opacity = Math.max(0, Math.min(1, (2200 - idle) / 700));
      clearInk();
      if (opacity === 0) { last = 0; return; }
      const dt = Math.min(2, (now - (last || now - 16.67)) / 16.67);
      last = now;
      ctx.fillStyle = ctx.strokeStyle = settings.swarm.color;
      ctx.lineWidth = .65;
      ctx.globalAlpha = opacity * .65;
      const damping = Math.pow(.87, dt);
      let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
      for (let i = 0; i < dots.length; i++) {
        const dot = dots[i];
        const angle = dot.phase + now * .0011;
        const targetX = pointer.x + Math.cos(angle) * dot.radius - pointer.vx * (i % 8) * .7;
        const targetY = pointer.y + Math.sin(angle) * dot.radius * .72 - pointer.vy * (i % 8) * .7;
        dot.vx += (targetX - dot.x) * .016 * dt;
        dot.vy += (targetY - dot.y) * .016 * dt;
        // Pair separation keeps a fluid flock instead of one solid blob.
        for (let j = i + 1; j < dots.length; j++) {
          const other = dots[j], dx = dot.x - other.x, dy = dot.y - other.y;
          const d2 = dx * dx + dy * dy;
          if (d2 > .01 && d2 < 85) {
            const force = .1 * dt / Math.sqrt(d2);
            dot.vx += dx * force; dot.vy += dy * force;
            other.vx -= dx * force; other.vy -= dy * force;
          }
        }
        if (obstacle) {
          const cx = Math.max(obstacle.left - 5, Math.min(dot.x, obstacle.right + 5));
          const cy = Math.max(obstacle.top - 5, Math.min(dot.y, obstacle.bottom + 5));
          let dx = dot.x - cx, dy = dot.y - cy;
          if (dx === 0 && dy === 0) {
            const centerX = (obstacle.left + obstacle.right) / 2;
            const centerY = (obstacle.top + obstacle.bottom) / 2;
            dx = (dot.x - centerX) / Math.max(obstacle.width, 1);
            dy = (dot.y - centerY) / Math.max(obstacle.height, 1);
            const length = Math.hypot(dx, dy) || 1;
            dot.vx += dx / length * 2.4 * dt;
            dot.vy += dy / length * 2.4 * dt;
          } else if (dx * dx + dy * dy < 400) {
            const length = Math.hypot(dx, dy) || 1;
            dot.vx += dx / length * 1.1 * dt;
            dot.vy += dy / length * 1.1 * dt;
          }
        }
        dot.vx *= damping; dot.vy *= damping;
        const oldX = dot.x, oldY = dot.y;
        dot.x += dot.vx * dt; dot.y += dot.vy * dt;
        ctx.beginPath(); ctx.moveTo(oldX, oldY); ctx.lineTo(dot.x, dot.y); ctx.stroke();
        ctx.beginPath(); ctx.arc(dot.x, dot.y, dot.size, 0, Math.PI * 2); ctx.fill();
        left = Math.min(left, oldX - dot.size, dot.x - dot.size);
        right = Math.max(right, oldX + dot.size, dot.x + dot.size);
        top = Math.min(top, oldY - dot.size, dot.y - dot.size);
        bottom = Math.max(bottom, oldY + dot.size, dot.y + dot.size);
      }
      // Clear only the ink from this frame next time, including antialias margins.
      const x = Math.max(0, Math.floor(left - 4)), y = Math.max(0, Math.floor(top - 4));
      const x1 = Math.min(width, Math.ceil(right + 4)), y1 = Math.min(height, Math.ceil(bottom + 4));
      if (x1 > x && y1 > y) dirty = { x, y, width: x1 - x, height: y1 - y };
      pointer.vx *= .85; pointer.vy *= .85;
      raf = requestAnimationFrame(frame);
    };
    const wake = () => { if (!raf && enabled && !document.hidden) raf = requestAnimationFrame(frame); };
    addEventListener('pointermove', event => {
      if (!enabled || event.pointerType === 'touch') return;
      pointer.vx = Math.max(-30, Math.min(30, event.clientX - pointer.x));
      pointer.vy = Math.max(-30, Math.min(30, event.clientY - pointer.y));
      pointer.x = event.clientX; pointer.y = event.clientY;
      lastMove = performance.now();
      if (!initialized) {
        dots.forEach(dot => { dot.x = pointer.x + Math.cos(dot.phase) * dot.radius; dot.y = pointer.y + Math.sin(dot.phase) * dot.radius; });
        initialized = true;
      }
      const control = event.target.closest?.('a, button, input, [role="button"]');
      obstacle = control ? control.getBoundingClientRect() : null;
      wake();
    }, { passive: true });
    addEventListener('scroll', () => { obstacle = null; }, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => { lastMove = performance.now() - 1650; });
    const update = () => { enabled = finePointer.matches && !motion.matches; initialized = false; resize(); wake(); };
    finePointer.addEventListener('change', update);
    motion.addEventListener('change', update);
    document.addEventListener('visibilitychange', () => { last = 0; wake(); });
    addEventListener('resize', resize);
    resize();
  });

  // 4. Metallic Paint — reference shader adapted to the VYBE wordmark.
  function initMetal() {
    createVybeMetal(document.querySelector('.metal-wordmark'), settings.metal, motion)
      .catch(error => console.warn('VYBE Metallic Paint:', error));
  }

  safeInit('Scroll effects', () => initVybeScroll(motion));
  safeInit('Projects carousel', () => initFlexCarousels(motion));

  // Preserve the base page's floating navigation and light scroll parallax.
  safeInit('navigation', () => {
    const floatNav = document.querySelector('.float');
    const toggle = () => {
      const visible = scrollY > 120;
      floatNav.classList.toggle('is-on', visible);
      floatNav.inert = !visible;
      floatNav.setAttribute('aria-hidden', String(!visible));
    };
    addEventListener('scroll', toggle, { passive: true }); toggle();
    const bg = document.querySelector('.hero__bg');
    const items = [...document.querySelectorAll('[data-parallax]')];
    let scheduled = false;
    const update = () => {
      scheduled = false;
      if (motion.matches) return;
      const y = scrollY;
      if (y < innerHeight * 1.2) {
        bg.style.transform = `translate3d(0,${y * .25}px,0)`;
        items.forEach(el => { el.style.translate = `0 ${y * parseFloat(el.dataset.parallax)}px`; });
      }
    };
    addEventListener('scroll', () => { if (!scheduled) { scheduled = true; requestAnimationFrame(update); } }, { passive: true });
    motion.addEventListener('change', () => {
      if (motion.matches) { bg.style.transform = ''; items.forEach(el => { el.style.translate = ''; }); }
    });
  });
  window.VYBEAppInitialized = true;
})();
