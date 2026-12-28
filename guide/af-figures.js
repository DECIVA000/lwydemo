(() => {
  const figure = document.querySelector('.af-flow');
  if (!figure) return;

  const route = figure.querySelector('#af-route');
  const stasis = figure.querySelector('.af-stasis');
  const clot = figure.querySelector('.af-clot');
  const halo = figure.querySelector('.af-halo');
  const vessel = figure.querySelector('.af-distal');
  const button = figure.querySelector('.af-play');
  const label = button.querySelector('span');
  const icon = button.querySelector('path');
  const progress = figure.querySelector('.af-progress span');
  const timer = figure.querySelector('.af-time');
  const steps = figure.querySelectorAll('li');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const length = route.getTotalLength();
  const duration = 12000;
  const formation = 2500;
  const release = 5000;
  const arrival = 9700;
  let elapsed = 0;
  let start = 0;
  let frame;
  let playing = false;
  let current = -1;
  let autoStart = !reduced.matches;

  function render() {
    const step = elapsed < formation ? 0 : elapsed < release ? 1 : elapsed < arrival ? 2 : 3;
    if (step !== current) {
      if (current >= 0) steps[current].removeAttribute('aria-current');
      steps[step].setAttribute('aria-current', 'step');
      current = step;
    }
    const fraction = Math.max(0, Math.min((elapsed - release) / (arrival - release), 1));
    const { x, y } = route.getPointAtLength(length * fraction);
    const size = Math.max(0, Math.min(1, (elapsed - formation) / 1800));
    stasis.setAttribute('opacity', 1 - size);
    if (size < 1) {
      stasis.setAttribute('transform', 'translate(274 208) rotate(' + elapsed / 14 + ') scale(' + (1 - size) + ')');
    }
    clot.setAttribute('transform', 'translate(' + x + ' ' + y + ') scale(' + size + ')');
    halo.setAttribute('cx', x);
    halo.setAttribute('cy', y);
    halo.setAttribute('r', step === 2 ? 12 : 19);
    vessel.setAttribute('opacity', step === 3 ? '.3' : '1');
    progress.style.transform = 'scaleX(' + elapsed / duration + ')';
    const text = Math.floor(elapsed / 1000) + ' / 12 秒';
    if (timer.textContent !== text) timer.textContent = text;
  }

  function tick() {
    elapsed = Math.min(duration, performance.now() - start);
    render();
    if (elapsed === duration) pause();
    else frame = requestAnimationFrame(tick);
  }

  function play() {
    autoStart = false;
    if (elapsed === duration) elapsed = 0;
    playing = true;
    start = performance.now() - elapsed;
    label.textContent = '暫停動畫';
    icon.setAttribute('d', 'M4 2H8V18H4ZM12 2H16V18H12Z');
    tick();
  }

  function pause() {
    playing = false;
    cancelAnimationFrame(frame);
    label.textContent = elapsed === duration ? '重新播放' : elapsed > 0 ? '繼續播放' : '播放動畫';
    icon.setAttribute('d', 'M4 2L18 10L4 18Z');
  }

  function stopAuto() {
    autoStart = false;
    if (playing) pause();
  }

  button.addEventListener('click', () => playing ? pause() : play());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && playing) pause();
  });
  if (reduced.addEventListener) reduced.addEventListener('change', stopAuto);
  else reduced.addListener(stopAuto);
  figure.querySelector('.af-controls').hidden = false;
  render();

  // Play once when visible. With reduced motion, leave the path and all four steps
  // readable until the user explicitly initiates playback.
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.intersectionRatio >= .5 && autoStart && !document.hidden) play();
      if (!entry.isIntersecting && playing) pause();
    }, { threshold: [0, .5] });
    observer.observe(figure);
  }
})();
