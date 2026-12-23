'use strict';

const canvas = document.querySelector('#platform-network');

if (canvas) {
  const context = canvas.getContext('2d');
  if (context) {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const nodes = Array.from({ length: 28 }, (_, index) => ({
      x: ((index * 37 + 9) % 97) / 97,
      y: ((index * 53 + 18) % 89) / 89,
    }));
    let width;
    let height;
    let frame;
    let start;

    function draw(progress) {
      context.clearRect(0, 0, width, height);
      const points = nodes.map(({ x, y }, index) => ({
        x: x * width,
        y: y * height + Math.sin(index + progress * 5) * 7 * progress,
      }));
      context.lineWidth = 1;
      context.strokeStyle = '#35779955';
      context.fillStyle = '#61ddf6aa';
      for (const [index, point] of points.entries()) {
        for (const next of points.slice(index + 1)) {
          if (Math.hypot(point.x - next.x, point.y - next.y) > 154) continue;
          context.beginPath();
          context.moveTo(point.x, point.y);
          context.lineTo(next.x, next.y);
          context.stroke();
        }
        context.beginPath();
        context.arc(point.x, point.y, 2, 0, Math.PI * 2);
        context.fill();
      }
    }

    function animate(time) {
      start ??= time;
      const progress = Math.min(1, (time - start) / 2400);
      draw(progress);
      if (progress < 1) frame = requestAnimationFrame(animate);
    }

    function size() {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      draw(0);
    }

    if (typeof ResizeObserver === 'function') new ResizeObserver(size).observe(canvas);
    else window.addEventListener('resize', size);
    size();
    if (!reducedMotion.matches) frame = requestAnimationFrame(animate);
    reducedMotion.addEventListener('change', event => {
      if (event.matches) {
        cancelAnimationFrame(frame);
        draw(0);
      }
    });
  }
}
