// The sky: scroll flies a camera along the gold line, from one hackathon star to the next.
// Each photo hangs from its star in the same 3D space, so it grows as you arrive and passes you as you leave.
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return; // the plain list in the HTML stays

  const $ = s => document.querySelector(s);
  const sky = $('#sky'), stage = $('.stage'), canvas = $('.sky canvas'), g = canvas.getContext('2d');
  const hero = $('.hero'), stops = [...document.querySelectorAll('.stop')];
  const N = stops.length, NEAR = 300, STEP = 1.15; // NEAR: camera distance where a photo is life-size. STEP: screens of scroll per star.
  document.documentElement.classList.add('flight');

  $('#wins').removeAttribute('id'); // #wins now means a place on the flight: the first star
  const mark = Object.assign(document.createElement('div'), { id: 'wins', className: 'mark' });
  sky.append(mark);

  const labels = stops.map((stop, i) => {
    const b = document.createElement('button');
    b.textContent = stop.dataset.label;
    b.onclick = () => goTo(i + 1);
    $('.labels').append(b);
    return b;
  });

  let seed = 7;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const dust = Array.from({ length: 2600 }, () => [(rand() - .5) * 5600, (rand() - .5) * 3600, rand() * 5200, 1.2 + rand() * 2, .3 + rand() * .7]);

  // Where the five stars sit on the first screen, as fractions from its centre.
  const WIDE = [[.05, .3], [.14, .03], [.235, .19], [.325, -.17], [.41, .02]];
  const TALL = [[-.36, .36], [-.19, .22], [0, .34], [.17, .17], [.28, .27]];

  let W, H, F, dpr, stars, cams, goal = 0, p = 0, last = 0, running = false, mouse = [0, 0], tilt = [0, 0];

  function layout() {
    W = stage.clientWidth; H = stage.clientHeight; F = Math.max(W, H) * .8;
    dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = W * dpr; canvas.height = H * dpr;
    const tall = W <= 760, edge = Math.min(88, Math.max(20, W * .05));
    const photo = tall ? Math.min(W - edge * 2, H * .5) : Math.min(W * .45, H * .86, 640);
    stage.style.setProperty('--photo', photo + 'px');
    sky.style.height = H * (1 + STEP * (N + .25)) + 'px';
    mark.style.top = H * STEP + 'px';
    stars = (tall ? TALL : WIDE).map(([u, v], i) => { const z = 1100 + i * 720; return [u * W * z / F, v * H * z / F, z]; });
    const at = tall ? [edge, 60 + H * .05] : [W - edge - photo, Math.max(84, (H - photo * .75) / 2)];
    cams = [[0, 0, 0], ...stars.map(([x, y, z]) => [x - (at[0] - W / 2) * NEAR / F, y - (at[1] - H / 2) * NEAR / F, z - NEAR])];
    const [cx, cy] = project(stars[0], cams[1]);
    console.assert(Math.hypot(cx - at[0], cy - at[1]) < 1, 'a star should land on its photo corner');
  }

  function project([x, y, z], c) { const s = F / (z - c[2]); return [W / 2 + (x - c[0]) * s, H / 2 + (y - c[1]) * s, z - c[2]]; }
  const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

  function camera() {
    const i = Math.min(N - 1, Math.floor(p)), k = smooth(.14, .86, p - i); // the flat ends let you stop and read
    return cams[i].map((v, a) => v + (cams[i + 1][a] - v) * k + (tilt[a] || 0));
  }

  function draw() {
    const c = camera();
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);

    g.fillStyle = '#cfe0d8';
    for (const d of dust) {
      const [x, y, z] = project(d, c);
      if (z < 40 || x < 0 || y < 0 || x > W || y > H) continue;
      const r = Math.max(1, Math.min(3.4, d[3] * 1100 / (z + 500)));
      g.globalAlpha = d[4] * Math.min(1, z / 400);
      g.fillRect(x, y, r, r);
    }
    g.globalAlpha = 1;

    g.lineWidth = 2;
    for (let i = 0; i < N - 1; i++) {
      const a = stars[i], b = stars[i + 1], near = c[2] + 20;
      if (b[2] <= near) continue;
      const t = Math.max(0, (near - a[2]) / (b[2] - a[2])); // cut the part behind the camera
      const [x1, y1] = project(a.map((v, k) => v + (b[k] - v) * t), c), [x2, y2] = project(b, c);
      const ink = g.createLinearGradient(x1, y1, x2, y2); // the near end fades out, so it never crosses the text
      ink.addColorStop(0, t ? '#f5c43300' : '#f5c433'); ink.addColorStop(t ? .985 : 0, t ? '#f5c43300' : '#f5c433'); ink.addColorStop(1, '#f5c433');
      g.strokeStyle = ink;
      g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    }

    stops.forEach((stop, i) => {
      const [x, y, z] = project(stars[i], c), size = NEAR / z;
      const [figure, text] = stop.children;
      const seen = z > 60 ? smooth(.28, .7, size) * (1 - smooth(1.25, 2.3, size)) : 0;
      figure.style.opacity = seen;
      figure.style.visibility = seen ? '' : 'hidden';
      if (seen) figure.style.transform = `translate(${x}px,${y}px) scale(${size})`;
      const read = 1 - smooth(.2, .36, Math.abs(p - i - 1) - (i === N - 1 && p > N ? 1 : 0));
      text.style.opacity = read;
      stop.classList.toggle('on', read > .5);

      if (z > 20) {
        g.fillStyle = '#f5c433';
        g.beginPath(); g.arc(x, y, Math.min(13, 6 + size * 7), 0, 7); g.fill();
      }
      const above = i % 2, w = labels[i].offsetWidth, far = 1 - smooth(.1, .3, p);
      labels[i].style.transform = `translate(${Math.min(W - w - 4, Math.max(4, x - w / 2))}px,${above ? y - 54 : y + 10}px)`;
      labels[i].style.opacity = far;
      labels[i].style.visibility = far ? '' : 'hidden';
    });
    const intro = 1 - smooth(.08, .3, p);
    hero.style.opacity = intro;
    hero.style.transform = `scale(${1 + p * .25})`;
    hero.style.visibility = intro ? '' : 'hidden';
  }

  function tick(now) {
    const dt = Math.min(.05, Math.max(0, now - last) / 1000); // the first frame can be stamped before wake() ran
    last = now;
    const ease = 1 - Math.exp(-dt * 7);
    p += (goal - p) * ease;
    for (const a of [0, 1]) tilt[a] += (mouse[a] - tilt[a]) * ease;
    const still = Math.abs(goal - p) < .0005 && Math.abs(mouse[0] - tilt[0]) + Math.abs(mouse[1] - tilt[1]) < .2;
    if (still) p = goal;
    draw();
    running = !still;
    if (running) requestAnimationFrame(tick);
  }
  function wake() { if (!running) { running = true; last = performance.now(); requestAnimationFrame(tick); } }

  const top = () => sky.getBoundingClientRect().top + scrollY;
  function onScroll() { goal = Math.min(N, Math.max(0, (scrollY - top()) / (H * STEP))); wake(); }
  function goTo(i) { scrollTo({ top: top() + i * H * STEP, behavior: 'smooth' }); }

  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', () => { if (stage.clientWidth !== W || Math.abs(stage.clientHeight - H) > 120) { layout(); onScroll(); draw(); } });
  if (matchMedia('(hover: hover)').matches) stage.addEventListener('pointermove', e => { mouse = [(e.clientX / W - .5) * 26, (e.clientY / H - .5) * 18]; wake(); });
  stops.forEach((s, i) => s.addEventListener('focusin', () => { if (Math.abs(goal - i - 1) > .3) goTo(i + 1); }));

  layout();
  goal = p = Math.min(N, Math.max(0, (scrollY - top()) / (H * STEP)));
  draw();
  document.fonts.ready.then(draw);
  if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView(); // the sky just got taller, so find the section again
})();
