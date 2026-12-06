// slowmorn — home: walk the long morning sideways on wide screens.
// Vertical scroll is mapped 1:1 onto the track's horizontal travel, so
// the page keeps its native scrollbar, keyboard and find-in-page. The
// sky colour, the ground and the sun's height follow whichever stop
// sits at the centre of the screen. Narrow screens and reduced motion
// keep the plain vertical walk from home.css.

(() => {
  const root = document.documentElement;
  const journey = document.querySelector('.journey');
  const frame = journey && journey.querySelector('.frame');
  const track = journey && journey.querySelector('.track');
  if (!journey || !frame || !track) return;

  const stops = [...track.querySelectorAll('.stop')];
  const wide = matchMedia('(min-width: 900px) and (min-height: 560px)');
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const skies = stops.map((s) => hex(s.dataset.sky));
  const inks = stops.map((s) => s.dataset.ink);
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const rgb = (c, k = 1) => `rgb(${c.map((v) => Math.round(v * k)).join(' ')})`;

  let travel = 0;
  let centres = [];
  let ticking = false;

  function measure() {
    const on = wide.matches && !still.matches;
    root.classList.toggle('is-walking', on);
    if (!on) {
      journey.style.height = '';
      track.style.transform = '';
      return;
    }
    travel = Math.max(0, track.scrollWidth - innerWidth);
    journey.style.height = `${travel + innerHeight}px`;
    centres = stops.map((s) => s.offsetLeft + s.offsetWidth / 2);
    paint();
  }

  function paint() {
    ticking = false;
    if (!root.classList.contains('is-walking')) return;

    const top = journey.getBoundingClientRect().top;
    const x = Math.min(travel, Math.max(0, -top));
    track.style.transform = `translate3d(${-x}px, 0, 0)`;

    // which two stops straddle the centre of the screen
    const c = x + innerWidth / 2;
    let i = 0;
    while (i < centres.length - 2 && c > centres[i + 1]) i++;
    const span = centres[i + 1] - centres[i] || 1;
    const t = Math.min(1, Math.max(0, (c - centres[i]) / span));

    const sky = mix(skies[i], skies[i + 1], t);
    const nearest = t < 0.5 ? i : i + 1;
    const light = inks[nearest] === 'light';
    const progress = travel ? x / travel : 0;

    frame.style.setProperty('--sky', rgb(sky));
    frame.style.setProperty('--ground', rgb(sky, light ? 0.72 : 0.9));
    frame.style.setProperty('--line', light ? 'rgba(246, 241, 231, .42)' : 'rgba(43, 41, 37, .3)');
    frame.style.setProperty('--frame-ink', light ? 'var(--ink-light)' : 'var(--ink)');
    // the sun starts just under the horizon and climbs most of the sky
    frame.style.setProperty('--rise', `${Math.round((progress * 0.62 - 0.04) * innerHeight)}px`);
    document.querySelector('.top').style.color = light ? '' : 'var(--ink)';
  }

  function onScroll() {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(paint);
    }
  }

  // keyboard: bring a focused link's stop into view along the path
  track.addEventListener('focusin', (e) => {
    if (!root.classList.contains('is-walking')) return;
    const stop = e.target.closest('.stop');
    if (!stop) return;
    const target = journey.offsetTop + Math.min(travel, stop.offsetLeft);
    scrollTo({ top: target, behavior: 'instant' });
  });

  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', measure);
  wide.addEventListener('change', measure);
  still.addEventListener('change', measure);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
  addEventListener('load', measure);
  measure();
})();
