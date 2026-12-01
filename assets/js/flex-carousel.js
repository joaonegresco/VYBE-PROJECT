/* Flex Carousel geometry and inline focus behavior adapted for the VYBE site. */
const VYBECarouselMath = Object.freeze({
  wrap(value, size) {
    return ((value + size / 2) % size + size) % size - size / 2;
  },
  index(position, stride, count) {
    return ((Math.round(position / stride) % count) + count) % count;
  },
  metrics(aspects, height, gap = 12) {
    const cardH = Math.max(24, height * .5);
    const widths = aspects.map(aspect => Math.max(.1, aspect) * cardH);
    const centers = [];
    let cursor = 0;
    widths.forEach(width => { centers.push(cursor + width / 2); cursor += width + gap; });
    return { cardH, widths, centers, gap, loop: Math.max(cursor, 1) };
  },
  nearest(metrics, position) {
    let index = 0;
    let distance = Infinity;
    metrics.centers.forEach((center, i) => {
      const next = Math.abs(this.wrap(center - position, metrics.loop));
      if (next < distance) { index = i; distance = next; }
    });
    return index;
  },
  snap(metrics, position) {
    return position + this.wrap(metrics.centers[this.nearest(metrics, position)] - position, metrics.loop);
  },
  step(metrics, position, direction) {
    const current = this.nearest(metrics, position);
    const count = metrics.widths.length;
    const next = (current + (direction > 0 ? 1 : count - 1)) % count;
    const distance = (metrics.widths[current] / 2 + metrics.gap + metrics.widths[next] / 2) * Math.sign(direction);
    return this.snap(metrics, position) + distance;
  },
  remap(from, to, position) {
    const index = this.nearest(from, position);
    const offset = this.wrap(position - from.centers[index], from.loop);
    const cycles = Math.round((position - offset - from.centers[index]) / from.loop);
    return cycles * to.loop + to.centers[index] + offset * to.widths[index] / from.widths[index];
  }
});

function initFlexCarousels(motion) {
  document.querySelectorAll('.project-carousel').forEach(root => {
    const stage = root.querySelector('.project-carousel__stage');
    const canvas = root.querySelector('canvas');
    const track = root.querySelector('.project-carousel__track');
    const cards = [...root.querySelectorAll('.project-card')];
    if (!cards.length) return;
    const items = cards.map(card => ({ card, image: card.querySelector('img'), title: card.dataset.title || card.querySelector('img').alt }));
    const title = root.querySelector('.project-carousel__title');
    const counter = root.querySelector('.project-carousel__counter');
    const status = root.querySelector('[data-carousel-status]');
    const stageLabel = stage.getAttribute('aria-label');
    const scene = document.createElement('canvas');
    const ctx = scene.getContext('2d');
    const clamp = value => Math.max(0, Math.min(1, value));
    const ease = value => { const t = clamp(value); return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
    const focus = { index: -1, pending: -1, value: 0, target: 0, velocity: 0 };
    let layout = null;
    let lens = null;
    let enhanced = false;
    let active = -1;
    let position = 0;
    let goal = 0;
    let width = 1;
    let height = 1;
    let dpr = 1;
    let raf = 0;
    let last = 0;
    let lastPosition = 0;
    let energy = 0;
    let visible = !('IntersectionObserver' in window);
    let intro = motion.matches ? 1 : 0;
    let drag = null;
    let instances = [];
    const draws = [];
    const drawPool = [];
    let wheelTimer = 0;

    const announce = index => { status.textContent = `${index + 1} de ${items.length}: ${items[index].title}`; };
    const updateCaption = index => {
      if (active === index) return;
      active = index;
      title.textContent = items[index].title;
      if (!motion.matches && title.animate) title.animate([
        { opacity: 0, transform: 'translateY(8px)' },
        { opacity: 1, transform: 'translateY(0)' }
      ], { duration: 520, easing: 'cubic-bezier(.22,1,.36,1)' });
      counter.textContent = `${String(index + 1).padStart(2, '0')} / ${String(items.length).padStart(2, '0')}`;
    };
    const updateFocusUI = open => {
      root.classList.toggle('is-focused', open);
      stage.setAttribute('aria-label', open ? 'Imagem ampliada. Clique novamente ou pressione Escape para voltar.' : stageLabel);
      cards.forEach((card, index) => {
        card.setAttribute('aria-expanded', String(open && index === focus.index));
        card.classList.toggle('is-focused-card', index === focus.index);
      });
    };
    const focusScale = index => Math.max(1, Math.min(1.3, height * .84 / layout.cardH, width * .92 / layout.widths[index]));

    const closeFocus = () => {
      focus.pending = -1;
      if (!focus.target && !root.classList.contains('is-focused')) return;
      focus.target = 0;
      updateFocusUI(false);
      if (motion.matches || !enhanced || !visible) { focus.value = 0; focus.velocity = 0; }
      wake();
    };
    const openFocus = index => {
      focus.index = index;
      focus.pending = -1;
      focus.target = 1;
      updateCaption(index);
      updateFocusUI(true);
      announce(index);
      if (motion.matches) focus.value = 1;
      if (!enhanced) {
        const left = cards[index].offsetLeft - track.offsetLeft - (track.clientWidth - cards[index].clientWidth) / 2;
        track.scrollTo({ left, behavior: 'instant' });
        root.style.setProperty('--project-focus-scale', focusScale(index).toFixed(4));
        cards.forEach((card, i) => card.style.setProperty('--project-focus-shift', `${Math.sign(i - index) * width * .7}px`));
      }
      wake();
    };
    const select = (index, zoom = false) => {
      index = ((index % items.length) + items.length) % items.length;
      if (focus.target) closeFocus();
      if (enhanced) {
        goal += VYBECarouselMath.wrap(layout.centers[index] - goal, layout.loop);
        focus.pending = zoom ? index : -1;
        if (motion.matches) position = goal;
        if (zoom && Math.abs(goal - position) < .8) openFocus(index);
        wake();
      } else if (zoom) openFocus(index);
      else {
        const left = cards[index].offsetLeft - track.offsetLeft - (track.clientWidth - cards[index].clientWidth) / 2;
        track.scrollTo({ left, behavior: motion.matches ? 'instant' : 'smooth' });
        updateCaption(index);
      }
      announce(index);
    };

    const fallback = () => {
      enhanced = false;
      root.classList.remove('is-enhanced');
      track.hidden = false;
      cancelAnimationFrame(raf);
      raf = 0;
      closeFocus();
      lens?.dispose();
      lens = null;
    };

    const draw = () => {
      if (!enhanced || !ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      const focusAmount = clamp(focus.value);
      const focusEase = ease(focusAmount);
      const zoom = focus.index >= 0 ? focusScale(focus.index) : 1;
      const repeats = Math.ceil(width / layout.loop) + 1;
      draws.length = 0;
      let drawCount = 0;
      items.forEach((item, index) => {
        const cardW = layout.widths[index];
        const base = VYBECarouselMath.wrap(layout.centers[index] - position, layout.loop);
        for (let repeat = -repeats; repeat <= repeats; repeat++) {
          const rel = base + repeat * layout.loop;
          if (Math.abs(rel) - cardW / 2 > width + 40) continue;
          const delay = Math.min(Math.abs(rel) / (width * .6), 1) * .34;
          const local = motion.matches ? 1 : clamp((intro - delay) / .6);
          const rise = 1 - Math.pow(1 - local, 5);
          let x = width / 2 + rel;
          let scale = (1 - .2 * energy) * (.5 + .5 * ease((local - .18) / .82));
          let alpha = clamp(local * 4);
          if (focusAmount > 0) {
            if (index === focus.index && Math.abs(rel) < cardW) scale *= 1 + (zoom - 1) * focusEase;
            else {
              const order = Math.min(Math.abs(rel) / width, 1) * .25;
              const part = ease(focusAmount * 1.25 - order);
              x += Math.sign(rel) * part * width * .7;
              alpha *= 1 - part;
            }
          }
          const cw = cardW * scale;
          const ch = layout.cardH * scale;
          if (alpha < .001 || x + cw / 2 < -40 || x - cw / 2 > width + 40) continue;
          const draw = drawPool[drawCount] || (drawPool[drawCount] = {});
          drawCount++;
          draw.index = index; draw.rel = rel; draw.x = x;
          draw.y = height / 2 + (1 - rise) * height * .62;
          draw.cw = cw; draw.ch = ch; draw.alpha = alpha;
          draws.push(draw);
        }
      });
      draws.sort((a, b) => Math.abs(b.rel) - Math.abs(a.rel));
      instances.length = 0;
      draws.forEach(draw => {
        const image = items[draw.index].image;
        if (!image.naturalWidth) return;
        const ratio = Math.max(draw.cw / image.naturalWidth, draw.ch / image.naturalHeight) * 1.08;
        const sw = draw.cw / ratio, sh = draw.ch / ratio;
        const shift = motion.matches ? 0 : Math.max(-1, Math.min(1, draw.rel / (width * .75)));
        const sx = (image.naturalWidth - sw) / 2 + shift * (image.naturalWidth - sw) * .5;
        ctx.globalAlpha = draw.alpha;
        ctx.drawImage(image, sx, (image.naturalHeight - sh) / 2, sw, sh, draw.x - draw.cw / 2, draw.y - draw.ch / 2, draw.cw, draw.ch);
        draw.left = draw.x - draw.cw / 2; draw.right = draw.x + draw.cw / 2;
        draw.top = draw.y - draw.ch / 2; draw.bottom = draw.y + draw.ch / 2;
        instances.push(draw);
      });
      ctx.globalAlpha = 1;
      try {
        lens.draw(scene, { width, height, dpr, strength: motion.matches ? 0 : ease((intro - .3) / .65) * (1 - focusEase) });
      } catch (error) { console.info('VYBE: native carousel fallback is active.', error); fallback(); }
    };

    const tick = now => {
      raf = 0;
      if (!visible || document.hidden || !enhanced) { last = 0; return; }
      const dt = last ? Math.min((now - last) / 1000, .05) : 1 / 60;
      last = now;
      if (motion.matches) { intro = 1; position = goal; focus.value = focus.target; energy = 0; }
      else {
        intro = Math.min(1, intro + dt / 2.1);
        if (!drag) position += (goal - position) * (1 - Math.exp(-dt * 12));
        if (!drag && Math.abs(goal - position) < .03) position = goal;
        const speed = Math.abs(position - lastPosition) / Math.max(dt, .001);
        energy += (Math.min(1, speed / 1400) - energy) * Math.min(1, dt * 8);
        if (energy < .0005) energy = 0;
        focus.velocity += (64 * (focus.target - focus.value) - 16 * focus.velocity) * dt;
        focus.value += focus.velocity * dt;
        if (Math.abs(focus.target - focus.value) < .0005 && Math.abs(focus.velocity) < .001) { focus.value = focus.target; focus.velocity = 0; }
      }
      lastPosition = position;
      updateCaption(VYBECarouselMath.nearest(layout, position));
      if (focus.pending >= 0 && Math.abs(goal - position) < .8) openFocus(focus.pending);
      draw();
      if (enhanced && (intro < 1 || Math.abs(goal - position) > .03 || focus.value !== focus.target || energy > 0)) raf = requestAnimationFrame(tick);
      else last = 0;
    };
    function wake() { if (!raf && enhanced && visible && !document.hidden) raf = requestAnimationFrame(tick); }

    const resize = () => {
      const previous = layout;
      width = Math.max(1, stage.clientWidth);
      height = Math.max(1, stage.clientHeight);
      const aspects = items.map(item => item.image.naturalWidth / item.image.naturalHeight || 4 / 3);
      layout = VYBECarouselMath.metrics(aspects, height, 12);
      if (previous) {
        position = VYBECarouselMath.remap(previous, layout, position);
        goal = VYBECarouselMath.remap(previous, layout, goal);
      } else position = goal = layout.centers[0];
      lastPosition = position;
      stage.style.setProperty('--project-card-half', `${layout.cardH / 2}px`);
      track.style.paddingLeft = `${Math.max(16, (width - layout.widths[0]) / 2)}px`;
      track.style.paddingRight = `${Math.max(16, (width - layout.widths.at(-1)) / 2)}px`;
      dpr = Math.min(devicePixelRatio || 1, 1.75);
      if (width * height * dpr * dpr > 2500000) dpr *= Math.sqrt(2500000 / (width * height * dpr * dpr));
      const sceneWidth = Math.max(1, Math.round(width * dpr));
      const sceneHeight = Math.max(1, Math.round(height * dpr));
      if (scene.width !== sceneWidth) scene.width = sceneWidth;
      if (scene.height !== sceneHeight) scene.height = sceneHeight;
      if (!enhanced && focus.target && focus.index >= 0) root.style.setProperty('--project-focus-scale', focusScale(focus.index).toFixed(4));
      wake();
    };

    cards.forEach((card, index) => card.addEventListener('click', () => {
      if (root.classList.contains('is-focused')) closeFocus();
      else select(index, true);
    }));
    stage.addEventListener('keydown', event => {
      if (event.key === 'Escape') { closeFocus(); return; }
      if (event.target !== stage) return;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault(); closeFocus();
        const direction = event.key === 'ArrowRight' ? 1 : -1;
        if (enhanced) {
          goal = VYBECarouselMath.step(layout, goal, direction);
          if (motion.matches) position = goal;
          announce(VYBECarouselMath.nearest(layout, goal)); wake();
        } else select(active + direction);
      }
      if (event.key === 'Home' || event.key === 'End') { event.preventDefault(); select(event.key === 'Home' ? 0 : items.length - 1); }
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        if (focus.target) closeFocus(); else select(Math.max(0, active), true);
      }
    });

    stage.addEventListener('pointerdown', event => {
      if (!enhanced || event.button !== 0) return;
      stage.focus({ preventScroll: true });
      drag = { id: event.pointerId, startX: event.clientX, startPosition: position, lastX: event.clientX, lastTime: performance.now(), velocity: 0, moved: false, focused: focus.target > 0 };
      if (!drag.focused) { focus.pending = -1; goal = position; }
      stage.setPointerCapture(event.pointerId);
      if (!drag.focused) stage.classList.add('is-dragging');
    });
    stage.addEventListener('pointermove', event => {
      if (!drag) {
        const box = stage.getBoundingClientRect();
        const px = event.clientX - box.left, py = event.clientY - box.top;
        stage.classList.toggle('is-over-image', enhanced && instances.some(item => px >= item.left && px <= item.right && py >= item.top && py <= item.bottom));
        return;
      }
      if (event.pointerId !== drag.id) return;
      const dx = event.clientX - drag.startX;
      drag.moved ||= Math.abs(dx) > 6;
      if (drag.focused) return;
      const now = performance.now();
      drag.velocity = Math.max(-1.8, Math.min(1.8, (event.clientX - drag.lastX) / Math.max(now - drag.lastTime, 1)));
      drag.lastX = event.clientX; drag.lastTime = now;
      position = goal = drag.startPosition - dx;
      updateCaption(VYBECarouselMath.nearest(layout, position)); wake();
    });
    stage.addEventListener('pointerleave', () => stage.classList.remove('is-over-image'));
    const release = event => {
      if (!drag || event.pointerId !== drag.id) return;
      const state = drag; drag = null;
      stage.classList.remove('is-dragging');
      if (stage.hasPointerCapture(state.id)) stage.releasePointerCapture(state.id);
      if (state.focused) { if (!state.moved && event.type === 'pointerup') closeFocus(); return; }
      const velocity = performance.now() - state.lastTime < 90 ? state.velocity : 0;
      goal = VYBECarouselMath.snap(layout, position - velocity * 110);
      if (!state.moved && event.type === 'pointerup') {
        const box = stage.getBoundingClientRect();
        const px = event.clientX - box.left, py = event.clientY - box.top;
        const hit = [...instances].reverse().find(item => px >= item.left && px <= item.right && py >= item.top && py <= item.bottom);
        if (hit) select(hit.index, true);
      }
      if (motion.matches) position = goal;
      wake();
    };
    stage.addEventListener('pointerup', release);
    stage.addEventListener('pointercancel', release);
    stage.addEventListener('lostpointercapture', release);
    stage.addEventListener('wheel', event => {
      if (!enhanced || focus.target || (!event.shiftKey && Math.abs(event.deltaX) <= Math.abs(event.deltaY))) return;
      event.preventDefault(); focus.pending = -1;
      const delta = event.shiftKey ? event.deltaY || event.deltaX : event.deltaX;
      goal += delta * (event.deltaMode === 1 ? 16 : 1);
      clearTimeout(wheelTimer);
      wheelTimer = setTimeout(() => { goal = VYBECarouselMath.snap(layout, goal); announce(VYBECarouselMath.nearest(layout, goal)); wake(); }, 140);
      wake();
    }, { passive: false });

    let fallbackFrame = 0;
    track.addEventListener('scroll', () => {
      if (enhanced || focus.target || fallbackFrame) return;
      fallbackFrame = requestAnimationFrame(() => {
        fallbackFrame = 0;
        const center = track.scrollLeft + track.clientWidth / 2 + track.offsetLeft;
        let index = 0, distance = Infinity;
        cards.forEach((card, i) => {
          const delta = Math.abs(card.offsetLeft + card.clientWidth / 2 - center);
          if (delta < distance) { distance = delta; index = i; }
        });
        updateCaption(index);
      });
    }, { passive: true });

    if ('ResizeObserver' in window) new ResizeObserver(resize).observe(stage);
    else addEventListener('resize', resize);
    if ('IntersectionObserver' in window) new IntersectionObserver(entries => {
      visible = entries.some(entry => entry.isIntersecting);
      if (!visible) { cancelAnimationFrame(raf); raf = 0; last = 0; closeFocus(); }
      else wake();
    }).observe(stage);
    document.addEventListener('visibilitychange', () => {
      last = 0;
      if (document.hidden) { cancelAnimationFrame(raf); raf = 0; }
      else wake();
    });
    motion.addEventListener('change', () => {
      if (motion.matches) { intro = 1; position = goal; focus.value = focus.target; energy = 0; }
      wake();
    });
    canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); fallback(); });
    canvas.addEventListener('webglcontextrestored', () => enhance());

    const loaded = image => image.complete
      ? Promise.resolve(image.naturalWidth > 0)
      : new Promise(resolve => {
        image.addEventListener('load', () => resolve(true), { once: true });
        image.addEventListener('error', () => resolve(false), { once: true });
      });
    async function enhance() {
      await Promise.all(items.map(item => loaded(item.image)));
      resize();
      if (!ctx || location.protocol === 'file:') return;
      try {
        lens = createProjectLens(canvas);
        if (!lens) return;
        enhanced = true;
        root.classList.add('is-enhanced'); track.hidden = true;
        wake();
      } catch (error) { console.info('VYBE: native carousel fallback is active.', error); fallback(); }
    }
    resize(); updateCaption(0); enhance();
  });
}
