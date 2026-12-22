/* Kombinando — interações e animações. Sem bibliotecas de terceiros. */
(function () {
  'use strict';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const supportsObserver = 'IntersectionObserver' in window;

  // Um único agendamento para o trabalho de rolagem e redimensionamento.
  const frameTasks = [];
  let frame = 0;
  function schedule() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      frameTasks.forEach(task => task());
    });
  }
  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', schedule, { passive: true });

  // Entradas dos cartões e capítulos: observar visibilidade em vez de
  // consultar a posição de todos os elementos a cada evento de scroll.
  const pending = new Map();
  let observer;
  function reveal(el) {
    const show = pending.get(el);
    if (!show) return;
    pending.delete(el);
    observer?.unobserve(el);
    show();
  }
  function register(el, show) {
    pending.set(el, show);
    observer.observe(el);
  }
  function revealPast() {
    if (!pending.size) return;
    const limit = innerHeight * .92;
    const visible = [...pending.keys()].filter(el => el.getBoundingClientRect().top < limit);
    visible.forEach(reveal);
  }
  if (supportsObserver && !reduced.matches) {
    observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting || entry.boundingClientRect.top < 0) reveal(entry.target);
      });
    }, { threshold: .05, rootMargin: '0px 0px -6% 0px' });
    const targets = [...document.querySelectorAll('section .cabeca,.cartao,.passo,.passos-produto,.kit,.apresenta-texto,.linha-tempo div,.cidades,details,.final .wrap,.valor,.valores-intro')];
    const deferred = targets.map((el, i) => ({ el, i })).filter(({el}) => el.getBoundingClientRect().top > innerHeight * .92);
    deferred.forEach(({el,i}) => {
      el.classList.add('revelar');
      if (el.parentElement?.classList.contains('duas')) el.classList.add(el.tagName === 'IMG' ? 'rev-dir' : 'rev-esq');
      el.style.transitionDelay = ((i % 4) * 110) + 'ms';
      register(el, () => {
        el.classList.add('visivel');
        setTimeout(() => { el.style.transitionDelay = '0ms'; }, 1100);
      });
    });
    if (deferred.length) document.documentElement.classList.add('js-anim');

    const historyTargets = [...document.querySelectorAll('#story .capitulo,#final-hist')];
    const historyDeferred = historyTargets.filter(el => el.getBoundingClientRect().top > innerHeight * .88);
    historyDeferred.forEach(el => {
      el.classList.add('aguardando');
      register(el, () => el.classList.remove('aguardando'));
    });
    if (historyDeferred.length) document.documentElement.classList.add('js-story');

    const kombo = document.getElementById('kombo-foto');
    if (kombo && kombo.getBoundingClientRect().top > innerHeight * .85) {
      kombo.classList.add('esperando');
      register(kombo, () => kombo.classList.remove('esperando'));
    }

    // Rede de segurança para saltos de âncora, arraste da barra de rolagem
    // e retorno pelo histórico; só mede elementos pendentes após a rolagem.
    let settle;
    function onSettle() {
      if (!pending.size) return;
      clearTimeout(settle);
      settle = setTimeout(revealPast, 120);
    }
    addEventListener('scroll', onSettle, { passive: true });
    addEventListener('resize', onSettle, { passive: true });
    addEventListener('hashchange', onSettle);
    addEventListener('pageshow', onSettle);
    reduced.addEventListener?.('change', () => {
      if (reduced.matches) [...pending.keys()].forEach(reveal);
    });
  }

  // Linha do tempo: dimensões calculadas somente quando o layout muda.
  const story = document.getElementById('story');
  if (story) {
    const bar = document.getElementById('story-progresso');
    const year = document.getElementById('story-ano');
    const chapters = [...story.querySelectorAll('.capitulo')];
    let points = [], height = 0, dirty = true, lastFraction = -1, lastYear = '';
    function measure() {
      const rect = story.getBoundingClientRect();
      height = rect.height;
      points = chapters.map(el => {
        const r = el.getBoundingClientRect();
        return { el, offset: r.top - rect.top + r.height * .35, year: Number(el.dataset.ano) || 2019 };
      });
      dirty = false;
      lastFraction = -1;
    }
    function invalidate() {
      dirty = true;
      schedule();
    }
    function update() {
      if (dirty) measure();
      if (!height) return;
      const rect = story.getBoundingClientRect();
      const target = innerHeight * .62;
      const distance = Math.max(0, Math.min(height, target - rect.top));
      const fraction = distance / height;
      if (fraction === lastFraction) return;
      lastFraction = fraction;
      bar.style.transform = 'scaleY(' + fraction + ')';
      if (year) {
        year.style.transform = 'translate(-50%,-50%) translateY(' + distance + 'px)';
        let current = points.length ? points[0].year : 2019;
        for (let i = 0; i < points.length; i++) {
          if (distance >= points[i].offset) current = points[i].year;
          else {
            if (i > 0 && points[i].offset > points[i-1].offset) {
              const t = (distance - points[i-1].offset) / (points[i].offset - points[i-1].offset);
              current = Math.round(points[i-1].year + (points[i].year - points[i-1].year) * t);
            }
            break;
          }
        }
        const label = fraction > .965 ? 'hoje' : String(current);
        if (label !== lastYear) { year.textContent = label; lastYear = label; }
      }
      points.forEach(point => {
        if (point.offset < distance && !point.el.classList.contains('ativo')) point.el.classList.add('ativo');
      });
    }
    frameTasks.push(update);
    addEventListener('resize', invalidate, { passive: true });
    if ('ResizeObserver' in window) {
      const resizeObserver = new ResizeObserver(invalidate);
      resizeObserver.observe(story);
      chapters.forEach(chapter => resizeObserver.observe(chapter));
    }
    document.fonts?.ready.then(invalidate);
    addEventListener('load', invalidate, { once: true });
  }

  // Rodízio: carregar a próxima foto sob demanda e só trocar quando estiver
  // disponível, mantendo o produto atual enquanto a rede estiver lenta.
  const stage = document.querySelector('.produto-palco');
  if (stage) {
    const slides = [...stage.querySelectorAll('img')];
    let current = 0, visible = false, timer = 0, busy = false;
    stage.classList.add('fora-da-tela');
    function getImage(index) {
      const img = slides[index];
      if (!img) return Promise.resolve(false);
      if (img.dataset.src) {
        img.loading = 'eager';
        img.src = img.dataset.src;
        delete img.dataset.src;
      }
      if (img.complete) return Promise.resolve(img.naturalWidth > 0);
      return new Promise(resolve => {
        img.addEventListener('load', () => resolve(true), { once:true });
        img.addEventListener('error', () => resolve(false), { once:true });
      });
    }
    function stop() {
      if (timer) clearInterval(timer);
      timer = 0;
      stage.classList.add('fora-da-tela');
    }
    async function next() {
      if (busy || !visible || document.hidden || reduced.matches || slides.length < 2) return;
      busy = true;
      const index = (current + 1) % slides.length;
      const ready = await getImage(index);
      if (ready && visible && !document.hidden && !reduced.matches) {
        slides[current].classList.remove('ativo');
        slides[index].classList.add('ativo');
        current = index;
        getImage((current + 1) % slides.length);
      }
      busy = false;
    }
    function sync() {
      if (!visible || document.hidden || reduced.matches || slides.length < 2) { stop(); return; }
      stage.classList.remove('fora-da-tela');
      if (timer) return;
      getImage((current + 1) % slides.length);
      timer = setInterval(next, 2900);
    }
    if (supportsObserver) {
      new IntersectionObserver(entries => {
        visible = entries[0].isIntersecting;
        sync();
      }, { threshold: .15 }).observe(stage);
    } else {
      visible = true;
      sync();
    }
    document.addEventListener('visibilitychange', sync);
    reduced.addEventListener?.('change', sync);
  }

  const topButton = document.getElementById('topo');
  if (topButton) {
    frameTasks.push(() => topButton.classList.toggle('mostrar', scrollY > 600));
    topButton.addEventListener('click', () => scrollTo({ top: 0, behavior: reduced.matches ? 'auto' : 'smooth' }));
  }
  const menuBtn = document.getElementById('menu-btn');
  const menuNav = document.getElementById('menu-nav');
  if (menuBtn && menuNav) {
    function closeMenu() {
      menuNav.classList.remove('aberto');
      menuBtn.classList.remove('aberto');
      menuBtn.setAttribute('aria-expanded','false');
      menuBtn.setAttribute('aria-label','Abrir menu');
    }
    menuBtn.addEventListener('click', () => {
      const open = menuNav.classList.toggle('aberto');
      menuBtn.classList.toggle('aberto', open);
      menuBtn.setAttribute('aria-expanded', String(open));
      menuBtn.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
    });
    menuNav.querySelectorAll('a').forEach(a => a.addEventListener('click', closeMenu));
    addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });
    document.addEventListener('click', e => {
      if (menuNav.classList.contains('aberto') && !e.target.closest('header')) closeMenu();
    });
  }
  schedule();
})();
