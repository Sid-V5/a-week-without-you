// Quiet snow behind everything. It stands still for people who ask for less movement.
export function snow(canvas) {
  const paint = canvas.getContext('2d');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let flakes = [];
  const fit = () => {
    const sharp = Math.min(devicePixelRatio || 1, 2);
    canvas.width = innerWidth * sharp;
    canvas.height = innerHeight * sharp;
    paint.setTransform(sharp, 0, 0, sharp, 0, 0);
    flakes = Array.from({ length: Math.round(innerWidth / 13) }, () => ({ x: Math.random() * innerWidth, y: Math.random() * innerHeight, size: 0.8 + Math.random() * 2.4, sway: Math.random() * 6 }));
    draw(0);
  };
  const draw = (time) => {
    paint.clearRect(0, 0, innerWidth, innerHeight);
    paint.fillStyle = '#fff';
    for (const flake of flakes) {
      paint.globalAlpha = 0.25 + flake.size / 5;
      paint.beginPath();
      paint.arc(flake.x + Math.sin(time / 1900 + flake.sway) * 9, flake.y, flake.size, 0, 7);
      paint.fill();
    }
  };
  let last = 0;
  const fall = (time) => {
    const gone = Math.min(50, time - last);
    last = time;
    for (const flake of flakes) if ((flake.y += (gone * (9 + flake.size * 9)) / 1000) > innerHeight + 4) { flake.y = -4; flake.x = Math.random() * innerWidth; }
    draw(time);
    requestAnimationFrame(fall);
  };
  addEventListener('resize', fit);
  fit();
  if (!calm) requestAnimationFrame(fall);
}
