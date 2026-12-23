/* Kombinando: interações sem dependências. */
(function () {
  'use strict';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const supportsObserver = 'IntersectionObserver' in window;
  const tasks = [];
  let frame = 0;
  function schedule() {
    if (frame) return;
    frame = requestAnimationFrame(() => { frame = 0; tasks.forEach(fn => fn()); });
  }
  addEventListener('scroll', schedule, { passive:true });
  addEventListener('resize', schedule, { passive:true });
  if (supportsObserver && !reduced.matches) {
    const pending = new Map();
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting || entry.boundingClientRect.top < 0) reveal(entry.target);
      });
    }, { threshold:.05, rootMargin:'0px 0px -6% 0px' });
    function reveal(el) {
      const show = pending.get(el);
      if (!show) return;
      pending.delete(el); observer.unobserve(el); show();
    }
    function register(el, show) { pending.set(el,show); observer.observe(el); }
    const targets = [...document.querySelectorAll('section .cabeca,.cartao,.passo,.passos-produto,.kit,.apresenta-texto,.linha-tempo div,.cidades,details,.final .wrap,.valor,.valores-intro')];
    const deferred = targets.map((el,i)=>({el,i})).filter(({el})=>el.getBoundingClientRect().top>innerHeight*.92);
    deferred.forEach(({el,i})=>{
      el.classList.add('revelar');
      if(el.parentElement?.classList.contains('duas'))el.classList.add(el.tagName==='IMG'?'rev-dir':'rev-esq');
      el.style.transitionDelay=((i%4)*110)+'ms';
      register(el,()=>{el.classList.add('visivel');setTimeout(()=>{el.style.transitionDelay='0ms'},1100)});
    });
    if(deferred.length)document.documentElement.classList.add('js-anim');
    const history=[...document.querySelectorAll('#story .capitulo,#final-hist')].filter(el=>el.getBoundingClientRect().top>innerHeight*.88);
    history.forEach(el=>{el.classList.add('aguardando');register(el,()=>el.classList.remove('aguardando'))});
    if(history.length)document.documentElement.classList.add('js-story');
    const kombo=document.getElementById('kombo-foto');
    if(kombo&&kombo.getBoundingClientRect().top>innerHeight*.85){kombo.classList.add('esperando');register(kombo,()=>kombo.classList.remove('esperando'))}
    let settle;
    function onSettle(){
      if(!pending.size)return;
      clearTimeout(settle);
      settle=setTimeout(()=>{
        const limit=innerHeight*.92;
        [...pending.keys()].filter(el=>el.getBoundingClientRect().top<limit).forEach(reveal);
      },120);
    }
    ['scroll','resize','hashchange','pageshow'].forEach(ev=>addEventListener(ev,onSettle,{passive:true}));
    reduced.addEventListener?.('change',()=>{if(reduced.matches)[...pending.keys()].forEach(reveal)});
  }
  // Linha do tempo: cache das dimensões e atualização em lote.
  const story=document.getElementById('story');
  if(story){
    const bar=document.getElementById('story-progresso'), year=document.getElementById('story-ano');
    const chapters=[...story.querySelectorAll('.capitulo')];
    let points=[],height=0,dirty=true,lastFraction=-1,lastYear='';
    function invalidate(){dirty=true;schedule()}
    function measure(){
      const rect=story.getBoundingClientRect();
      height=rect.height;
      points=chapters.map(el=>{const r=el.getBoundingClientRect();return {el,offset:r.top-rect.top+r.height*.35,year:Number(el.dataset.ano)||2019}});
      dirty=false;lastFraction=-1;
    }
    function update(){
      if(dirty)measure();
      if(!height)return;
      const distance=Math.min(height,Math.max(0,innerHeight*.62-story.getBoundingClientRect().top));
      const frac=distance/height;
      if(frac===lastFraction)return;
      lastFraction=frac;
      bar.style.transform='scaleY('+frac+')';
      if(year){
        year.style.transform='translate(-50%,-50%) translateY('+distance+'px)';
        let current=points[0]?.year??2019;
        for(let i=0;i<points.length;i++){
          if(distance>=points[i].offset)current=points[i].year;
          else{
            if(i>0&&points[i].offset>points[i-1].offset){
              const t=(distance-points[i-1].offset)/(points[i].offset-points[i-1].offset);
              current=Math.round(points[i-1].year+(points[i].year-points[i-1].year)*t);
            }
            break;
          }
        }
        const label=frac>.965?'hoje':String(current);
        if(label!==lastYear){year.textContent=label;lastYear=label}
      }
      points.forEach(point=>{if(point.offset<distance&&!point.el.classList.contains('ativo'))point.el.classList.add('ativo')});
    }
    tasks.push(update);
    addEventListener('resize',invalidate,{passive:true});
    if('ResizeObserver' in window){const ro=new ResizeObserver(invalidate);ro.observe(story);chapters.forEach(el=>ro.observe(el))}
    document.fonts?.ready.then(invalidate);addEventListener('load',invalidate,{once:true});
  }
  // Carrossel: próximo produto sob demanda, suspensão fora da tela.
  const stage=document.querySelector('.produto-palco');
  if(stage){
    const slides=[...stage.querySelectorAll('img')];
    let current=0,visible=false,timer=0,busy=false;
    stage.classList.add('fora-da-tela');
    function getImage(index){
      const img=slides[index];if(!img)return Promise.resolve(false);
      if(img.dataset.src){img.loading='eager';img.src=img.dataset.src;delete img.dataset.src}
      if(img.complete)return Promise.resolve(img.naturalWidth>0);
      return new Promise(resolve=>{
        img.addEventListener('load',()=>resolve(true),{once:true});
        img.addEventListener('error',()=>resolve(false),{once:true});
      });
    }
    function stop(){if(timer)clearInterval(timer);timer=0;stage.classList.add('fora-da-tela')}
    async function next(){
      if(busy||!visible||document.hidden||reduced.matches||slides.length<2)return;
      busy=true;
      const index=(current+1)%slides.length;
      const ready=await getImage(index);
      if(ready&&visible&&!document.hidden&&!reduced.matches){
        slides[current].classList.remove('ativo');slides[index].classList.add('ativo');
        current=index;getImage((current+1)%slides.length);
      }
      busy=false;
    }
    function sync(){
      if(!visible||document.hidden||reduced.matches||slides.length<2){stop();return}
      stage.classList.remove('fora-da-tela');
      if(timer)return;
      getImage((current+1)%slides.length);timer=setInterval(next,2900);
    }
    if(supportsObserver){new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;sync()},{threshold:.15}).observe(stage)}
    else{visible=true;sync()}
    document.addEventListener('visibilitychange',sync);reduced.addEventListener?.('change',sync);
  }
  const top=document.getElementById('topo');
  if(top){
    const footer=document.querySelector('.kd-footer');
    tasks.push(()=>{
      top.classList.toggle('mostrar',scrollY>600);
      // Mantém o botão acima do rodapé, sem cobrir os atalhos ou créditos.
      const offset=footer?Math.max(0,innerHeight-footer.getBoundingClientRect().top):0;
      top.style.setProperty('--kd-footer-offset',offset+'px');
    });
    top.addEventListener('click',()=>scrollTo({top:0,behavior:reduced.matches?'auto':'smooth'}));
  }
  const menuBtn=document.getElementById('menu-btn'),menuNav=document.getElementById('menu-nav');
  if(menuBtn&&menuNav){
    function close(){menuNav.classList.remove('aberto');menuBtn.classList.remove('aberto');menuBtn.setAttribute('aria-expanded','false');menuBtn.setAttribute('aria-label','Abrir menu')}
    menuBtn.addEventListener('click',()=>{
      const open=menuNav.classList.toggle('aberto');menuBtn.classList.toggle('aberto',open);
      menuBtn.setAttribute('aria-expanded',String(open));menuBtn.setAttribute('aria-label',open?'Fechar menu':'Abrir menu');
    });
    menuNav.querySelectorAll('a').forEach(a=>a.addEventListener('click',close));
    addEventListener('keydown',e=>{if(e.key==='Escape')close()});
    document.addEventListener('click',e=>{if(menuNav.classList.contains('aberto')&&!e.target.closest('header'))close()});
  }
  schedule();
})();
