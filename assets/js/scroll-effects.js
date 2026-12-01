/* VYBE About — scroll-driven adaptations of React Bits Scroll Float / Scroll Reveal. */
function initVybeScroll(motion) {
  const sections = [...document.querySelectorAll('.about, .projects')];
  if (!sections.length) return;
  const clamp01 = value => Math.min(1, Math.max(0, value));
  const floatEase = value => {
    const c = 2 * 1.525;
    return value < .5
      ? (Math.pow(2 * value, 2) * ((c + 1) * 2 * value - c)) / 2
      : (Math.pow(2 * value - 2, 2) * ((c + 1) * (2 * value - 2) + c) + 2) / 2;
  };
  const split = (element, type) => {
    const visual = document.createElement('span');
    visual.className = `scroll-${type}-visual`;
    visual.setAttribute('aria-hidden', 'true');
    const sr = document.createElement('span');
    sr.className = 'sr-only';
    sr.textContent = element.textContent.replace(/\s+/g, ' ').trim();
    const copyText = node => {
      if (node.nodeType === Node.TEXT_NODE) {
        const fragment = document.createDocumentFragment();
        node.textContent.split(/(\s+)/).forEach(word => {
          if (!word.trim()) { fragment.append(document.createTextNode(word)); return; }
          const wrapper = document.createElement('span');
          wrapper.className = `scroll-${type}-word`;
          if (type === 'float') {
            Array.from(word).forEach(char => {
              const span = document.createElement('span'); span.className = 'scroll-float-char'; span.textContent = char; wrapper.append(span);
            });
          } else { wrapper.textContent = word; }
          fragment.append(wrapper);
        });
        return fragment;
      }
      const clone = node.cloneNode(false);
      node.childNodes.forEach(child => clone.append(copyText(child)));
      return clone;
    };
    [...element.childNodes].forEach(child => visual.append(copyText(child)));
    element.replaceChildren(sr, visual);
    const pieces = [...visual.querySelectorAll(type === 'float' ? '.scroll-float-char' : '.scroll-reveal-word')];
    return { element, type, visual, pieces, local: new Float64Array(pieces.length).fill(-1), last: -1 };
  };
  const items = [
    ...[...document.querySelectorAll('[data-scroll-float]')].map(el => split(el, 'float')),
    ...[...document.querySelectorAll('[data-scroll-reveal]')].map(el => split(el, 'reveal'))
  ];
  let frame = 0;
  const rectangles = new Array(items.length);
  const paint = () => {
    frame = 0;
    const view = Math.max(1, innerHeight);
    // Finish all geometry reads before any of the animated style writes.
    for (let i = 0; i < items.length; i++) rectangles[i] = items[i].element.getBoundingClientRect();
    items.forEach((item, itemIndex) => {
      const rect = rectangles[itemIndex];
      let progress;
      if (motion.matches) progress = 1;
      else if (item.type === 'float') {
        progress = clamp01((view * .95 - rect.top) / (view * .48 + Math.min(rect.height, view) * .25));
      } else {
        const height = Math.min(rect.height, view);
        progress = clamp01((view - .2 * height - rect.top) / Math.max(height * .8, 120));
      }
      if (progress === item.last || (progress > 0 && progress < 1 && Math.abs(progress - item.last) < .0004)) return;
      item.last = progress;
      const gap = item.type === 'float' ? .03 : .05;
      const duration = item.type === 'float' ? 1 : .5;
      const at = progress * (duration + Math.max(0, item.pieces.length - 1) * gap);
      item.pieces.forEach((piece, index) => {
        const local = clamp01((at - index * gap) / duration);
        if (progress === 1) {
          piece.style.opacity = ''; piece.style.transform = ''; piece.style.filter = '';
          item.local[index] = -1;
          return;
        }
        if (local === item.local[index]) return;
        item.local[index] = local;
        if (item.type === 'float') {
          const eased = clamp01(floatEase(local));
          const remaining = 1 - eased;
          piece.style.opacity = eased.toFixed(3);
          piece.style.transform = `translateY(${(120 * remaining).toFixed(2)}%) scale(${(1 - .3 * remaining).toFixed(4)}, ${(1 + 1.3 * remaining).toFixed(4)})`;
        } else {
          piece.style.opacity = (.1 + .9 * local).toFixed(3);
          piece.style.filter = `blur(${(4 * (1 - local)).toFixed(2)}px)`;
        }
      });
      if (item.type === 'reveal') item.visual.style.transform = progress === 1 ? '' : `rotate(${(3 * (1 - progress)).toFixed(3)}deg)`;
    });
  };
  const schedule = () => { if (!frame) frame = requestAnimationFrame(paint); };
  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', schedule, { passive: true });
  addEventListener('pageshow', schedule);
  motion.addEventListener('change', () => { items.forEach(item => { item.last = -1; item.local.fill(-1); }); schedule(); });
  if (document.fonts) document.fonts.ready.then(schedule);
  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(schedule);
    sections.forEach(section => observer.observe(section));
  }
  paint();
}
