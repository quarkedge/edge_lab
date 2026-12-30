(function(){
  const nav=document.getElementById('siteNav');
  if(nav && nav.parentElement!==document.body) document.body.insertBefore(nav,document.body.firstChild);
})();
;
(()=>{
  const nav=document.querySelector('.qnav');
  if(!nav||nav.dataset.glassSliderReady==='1')return;
  nav.dataset.glassSliderReady='1';
  const lens=document.createElement('span');
  lens.className='qn-glass-lens';lens.setAttribute('aria-hidden','true');nav.prepend(lens);
  const items=()=>Array.from(nav.querySelectorAll(':scope > .qn-item, :scope > .qn-group > .qn-item'));
  let hovered=null,raf=0;
  const moveTo=node=>{
    if(!node||!nav.contains(node))return;
    cancelAnimationFrame(raf);
    raf=requestAnimationFrame(()=>{
      const nr=nav.getBoundingClientRect(),r=node.getBoundingClientRect();
      lens.style.height=Math.max(40,r.height)+'px';
      lens.style.transform=`translate3d(0,${Math.round(r.top-nr.top-nav.clientTop-8+nav.scrollTop)}px,0)`;
      lens.classList.add('visible');
    });
  };
  const active=()=>items().find(n=>n.classList.contains('active'))||null;
  const restore=()=>{hovered=null;moveTo(active());if(!active())lens.classList.remove('visible')};
  nav.addEventListener('pointerover',e=>{const n=e.target.closest('.qn-item');if(n&&nav.contains(n)){hovered=n;moveTo(n)}});
  nav.addEventListener('pointerleave',restore);
  nav.addEventListener('focusin',e=>{const n=e.target.closest('.qn-item');if(n){hovered=n;moveTo(n)}});
  nav.addEventListener('focusout',e=>{if(!nav.contains(e.relatedTarget))restore()});
  const observer=new MutationObserver(()=>{if(!hovered)moveTo(active())});
  observer.observe(nav,{subtree:true,attributes:true,attributeFilter:['class']});
  window.addEventListener('resize',()=>moveTo(hovered||active()),{passive:true});
  requestAnimationFrame(()=>{if(active())moveTo(active())});
})();
