function toggleMobileNav() {
  const nav = document.getElementById('mainNav');
  if (nav) { const open=nav.classList.toggle('open'); document.querySelector('.mobile-toggle')?.setAttribute('aria-expanded',String(open)); }
}
(function initMesh() {
  const canvas = document.getElementById('bgMeshCanvas');
  if (!canvas || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const ctx = canvas.getContext('2d');
  let w, h;
  const pts = [];
  function resize() {
    w = canvas.width = canvas.offsetWidth;
    h = canvas.height = canvas.offsetHeight;
  }
  window.addEventListener('resize', resize);
  resize();
  for (let i = 0; i < 40; i++) {
    pts.push({ x: Math.random() * w, y: Math.random() * h, vx: (Math.random() - 0.5) * 0.3, vy: (Math.random() - 0.5) * 0.3 });
  }
  function tick() {
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      p.x += p.vx; p.y += p.vy;
      if (p.x < 0 || p.x > w) p.vx *= -1;
      if (p.y < 0 || p.y > h) p.vy *= -1;
      ctx.fillStyle = 'rgba(0, 229, 255, 0.5)';
      ctx.beginPath(); ctx.arc(p.x, p.y, 1.7, 0, Math.PI * 2); ctx.fill();
      for (let j = i + 1; j < pts.length; j++) {
        const q = pts[j];
        const d = Math.hypot(p.x - q.x, p.y - q.y);
        if (d < 130) {
          ctx.strokeStyle = `rgba(0, 229, 255, ${(1 - d / 130) * 0.2})`;
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
        }
      }
    }
    requestAnimationFrame(tick);
  }
  tick();
})();
document.querySelector('.mobile-toggle').addEventListener('click',toggleMobileNav);
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&document.querySelector('.main-nav.open'))toggleMobileNav();
});
