/* Shared preload gate. Every hero entrance waits for this promise. */
(() => {
  const html = document.documentElement;
  html.classList.add('js', 'is-preloading');
  let complete = false;
  let resolveReady;
  window.VYBEReady = new Promise(resolve => { resolveReady = resolve; });
  window.finishVybePreload = () => {
    if (complete) return;
    complete = true;
    html.classList.remove('is-preloading');
    html.classList.add('is-entering');
    const page = document.querySelector('.page');
    if (page) { page.inert = false; page.removeAttribute('aria-hidden'); }
    if (!window.VYBEAppInitialized) html.classList.remove('js');
    resolveReady();
    window.dispatchEvent(new Event('vybe:ready'));
    setTimeout(() => html.classList.remove('is-entering'), 1800);
    setTimeout(() => {
      if (!document.querySelector('.page.is-loaded')) html.classList.remove('js');
    }, 1800);
  };
  // A missing or failed effect must never leave the site behind a black screen.
  setTimeout(() => {
    if (complete) return;
    document.querySelector('.preloader')?.remove();
    window.finishVybePreload();
  }, 8000);
})();
