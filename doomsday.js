(() => {
  const root = document.documentElement;
  const scene = document.querySelector("#doomsday");
  const track = scene.querySelector("audio");
  const trigger = document.querySelector("[data-doomsday]");
  const back = document.querySelector("#return-home");
  const content = document.querySelectorAll(".page-shell, .footer");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let frame, session = 0, previousFocus;
  const sky = scene.querySelector(".atmosphere").getContext("2d");
  const bars = scene.querySelector(".spectrum").getContext("2d");
  let context, analyser, bins, animation, lastTime = -1;
  const fires = [[.09,.82], [.32,.91], [.52,.83], [.72,.87], [.93,.79]];
  const sparks = Array.from({ length: 94 }, (_, i) => {
    const [x, y] = fires[i % fires.length];
    return {
      x: x * 1493 + Math.random() * 200 - 100, y: y * 640 + Math.random() * 75,
      life: 3 + Math.random() * 6, phase: Math.random(),
      rise: 80 + Math.random() * 260, size: .6 + Math.random() ** 3 * 2
    };
  });

  function prepareAudio() {
    if (reduced.matches || !window.AudioContext) return;
    try {
      if (!context) {
        context = new AudioContext();
        analyser = context.createAnalyser();
        analyser.fftSize = 4096;
        analyser.smoothingTimeConstant = .78;
        analyser.minDecibels = -90;
        analyser.maxDecibels = -15;
        bins = new Uint8Array(analyser.frequencyBinCount);
        // Keep the audible path independent of the visual analyser.
        const source = context.createMediaElementSource(track);
        source.connect(context.destination);
        source.connect(analyser);
      }
      context.resume().catch(() => { track.hidden = false; });
    } catch (error) {
      console.warn("Audio visualizer unavailable", error);
      analyser = null;
    }
  }

  function sizeSpectrum() {
    const scale = Math.min(devicePixelRatio, 2);
    bars.canvas.width = Math.round(bars.canvas.clientWidth * scale);
    bars.canvas.height = Math.round(bars.canvas.clientHeight * scale);
  }

  function drawSpectrum() {
    if (!analyser) return;
    analyser.getByteFrequencyData(bins);
    const { width, height } = bars.canvas;
    bars.clearRect(0, 0, width, height);
    const count = Math.min(100, Math.max(32, Math.floor(bars.canvas.clientWidth / 6)));
    const step = width / count;
    const hz = context.sampleRate / analyser.fftSize;
    const edge = i => Math.floor(45 * Math.pow(300, i / count) / hz);
    bars.fillStyle = "#ffe6cb";
    for (let i = 0; i < count; i++) {
      const start = edge(i), end = Math.max(start + 1, edge(i + 1));
      let peak = 0;
      for (let j = start; j < end && j < bins.length; j++) peak = Math.max(peak, bins[j]);
      const level = peak / 255;
      const h = Math.max(1.5, height * level ** 2);
      bars.globalAlpha = (.25 + .7 * level) * Math.sin(Math.PI * (i + .5) / count) ** .35;
      bars.fillRect((i + .32) * step, height - h, step * .36, h);
    }
  }

  function glow(x, y, radius, color, strength) {
    const light = sky.createRadialGradient(x, y, 0, x, y, radius);
    light.addColorStop(0, color);
    light.addColorStop(1, "transparent");
    sky.globalAlpha = strength;
    sky.fillStyle = light;
    sky.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  function animate(now) {
    if (back.hidden || reduced.matches || track.ended) return;
    animation = requestAnimationFrame(animate);
    if (now - lastTime < 1000 / 30 || track.paused) return;
    lastTime = now;
    drawSpectrum();
    const t = track.currentTime;
    sky.clearRect(0, 0, 1493, 640);
    if (t < 1.65) return;
    glow(880, 92, 320, "#b0d9ff", .21 * Math.max(0, Math.cos((t - 5.8) * .79)) ** 18);
    fires.forEach(([x, y], i) => {
      glow(x * 1493, y * 640, 150, "#ff5b16", .15 + .05 * Math.sin(4*t+i) + .03 * Math.sin(8*t+3*i));
    });
    sky.fillStyle = "#ffba65";
    for (const spark of sparks) {
      const p = (t / spark.life + spark.phase) % 1;
      const x = spark.x + p * 85 + 13 * Math.sin(9*p + spark.phase*25);
      const y = spark.y - p * spark.rise;
      sky.globalAlpha = Math.sin(p * Math.PI) * (.65 + .3 * Math.sin(6*t + spark.x));
      sky.fillRect(x, y, spark.size, spark.size * 1.7);
    }
  }

  function smooth(t) {
    const x = Math.max(0, Math.min(1, t));
    return x * x * (3 - 2 * x);
  }

  function render() {
    // The first swell peaks around 2s and the next phrase lands around 6s.
    const t = reduced.matches || !track.hidden ? 6 : track.currentTime;
    const darkness = smooth(t / 2.2);
    root.style.setProperty("--page-light", 1 - darkness);
    scene.style.setProperty("--night", darkness);
    scene.style.setProperty("--art", smooth((t - 1.65) / 4.35));
    if (t < 6) frame = requestAnimationFrame(render);
  }

  function leave() {
    if (back.hidden) return;
    session++;
    cancelAnimationFrame(frame);
    cancelAnimationFrame(animation);
    sky.clearRect(0, 0, 1493, 640);
    bars.clearRect(0, 0, bars.canvas.width, bars.canvas.height);
    window.removeEventListener("resize", sizeSpectrum);
    track.pause();
    track.currentTime = 0;
    track.hidden = true;
    root.classList.remove("in-doomsday");
    root.style.removeProperty("--page-light");
    scene.setAttribute("aria-hidden", "true");
    back.hidden = true;
    content.forEach(el => el.inert = false);
    previousFocus.focus({ preventScroll: true });
  }

  trigger.addEventListener("click", event => {
    event.preventDefault();
    if (!back.hidden) return;
    const id = ++session;
    previousFocus = document.querySelector(".topline.is-nav-open .nav-toggle") || trigger;
    if (previousFocus !== trigger) previousFocus.click();
    prepareAudio();
    const playback = track.play();
    back.hidden = false;
    back.focus({ preventScroll: true });
    content.forEach(el => el.inert = true);
    scene.setAttribute("aria-hidden", "false");
    root.classList.add("in-doomsday");
    sizeSpectrum();
    window.addEventListener("resize", sizeSpectrum);
    animation = requestAnimationFrame(animate);
    render();
    playback.catch(() => {
      if (id !== session) return;
      track.hidden = false;
      cancelAnimationFrame(frame);
      render();
    });
  });

  back.addEventListener("click", leave);
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") leave();
  });
  window.addEventListener("pagehide", leave);
})();
