// The pixel-art bridge. Everything is drawn on a tiny canvas and scaled up.
{
  const box = document.getElementById("scene");
  const art = document.getElementById("art");
  const g = art.getContext("2d");
  const meet = document.getElementById("meet");
  const calm = matchMedia("(prefers-reduced-motion: reduce)");

  const INK = { K: "#1b1520", H: "#4a2415", S: "#e3a878", W: "#dbe8f5", B: "#24406e", J: "#3a3148", P: "#8a55dc", Z: "#5f36a8", U: "#3f86ee", V: "#285bb0", L: "#ff8fc0", Y: "#ffce6b", G: "#59606e", N: "#2c2f3c", T: "#c98a4b", R: "#ff5a72", Q: "#ff9aa9", C: "#f0923c", D: "#c4601f", M: "#fff3e2", A: "#f6f8fc", E: "#bcc6da" };
  const NIN = ["....UU....", "...UUUU...", "..UUUUUU..", "..VVYYVV..", "UUUUUUUUUU", ".LLLSSSLL.", ".LKKSKKLL.", ".LLSSSSLL.", ".LLSRRSLL.", ".LLUSSULL.", "ULLKKKKLLU", "UVKKKKKKVU", "UVSKKKKSVU", "UVKKKKKKVU", "UVJJJJJJVU"];
  const EMMA = ["....PP....", "...PYPP...", "..PPPPYP..", "..PYPPPP..", ".PPPPYPPP.", "PPPPPPPPPP", ".AAASSAAA.", ".ASKSSKSA.", ".ASSSSSSA.", ".AAEKKEAA.", "PAAAAAAAAP", "PZAEAAEAZP", "PZGAAEAGZP", "PZSAEAASZP", "PZGGAAGGZP", "PZNNNNNNZP"];
  const OTTO = ["K......K.K", "K......KKK", ".K....KKTK", ".KKKKKKKT.", ".KKKKKKT..", ".TKKKKTT.."];
  const CAT = ["C......C.C", "C......CCC", ".C....CCKC", ".CDCDCDCCM", ".CCCCCCCC.", "..CCCCCMM."];
  const HEART = [".RR.RR.", "RQRRRRR", "RRRRRRR", ".RRRRR.", "..RRR..", "...R..."];

  const TINY = ["R.R", "RRR", ".R."];

  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((n) => (n + 0.5) / 16);
  const SKY = [
    ["#6fbfd6", "#8dcfd6", "#b0dfcf", "#d3ecc6"], // day
    ["#b77fb0", "#d98fa6", "#f0a893", "#f9cb9c"], // dusk
    ["#171f3d", "#222c52", "#333f6b", "#4e5b86"], // night
  ];
  const WATER = [["#4fb0a5", "#3a968f"], ["#a9718f", "#7f5d85"], ["#2b3c66", "#223055"]];

  let W, H, S, still, ground, water, left, right, arch, stars;
  const nin = { x: null, go: 0, goal: null, left: false, moving: false };
  const emma = { x: null, go: 0, goal: null, left: true, moving: false };
  const otto = { x: 0, left: true, moving: false };
  const cat = { x: 0, left: false, moving: false };
  // While the other one is here too, each of us walks our own character
  let mine = null, far = null, meets = 0;
  const homes = () => [Math.min(left - 11, Math.max(13, left - 15)), Math.max(right + 1, Math.min(W - 23, right + 5))];
  const speed = () => Math.max(34, W / 6); // little pixels a second
  let touching = false, near = false, pops = [];
  let hearts = [], tick = 0, last = 0, seen = true;

  const clamp = (n) => Math.max(0, Math.min(1, n));
  const dither = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];
  // 0 = day, 1 = dusk, 2 = night, blended with a dither pattern
  const time = (x, y) => {
    const t = clamp((x / W - 0.2) / 0.6) * 2;
    return Math.min(2, Math.floor(t + dither(x, y) * 0.999));
  };
  const deck = (x) => {
    const u = (x - left) / (right - left);
    return u <= 0 || u >= 1 ? ground : Math.round(ground - arch * (1 - (2 * u - 1) ** 2));
  };
  const px = (c, color, x, y, w = 1, h = 1) => { c.fillStyle = color; c.fillRect(Math.round(x), Math.round(y), w, h); };

  function sprite(c, rows, x, y, flip) {
    rows.forEach((row, j) => [...row].forEach((k, i) => {
      if (k !== ".") px(c, INK[k], x + (flip ? row.length - 1 - i : i), y + j);
    }));
  }

  function build() {
    const h = box.clientHeight, w = box.clientWidth, was = W;
    if (!h || !w) return;
    S = Math.max(3, Math.floor(h / 150));
    W = Math.ceil(w / S); H = Math.ceil(h / S);
    art.width = W; art.height = H;
    art.style.width = W * S + "px"; art.style.height = H * S + "px";
    ground = Math.round(H * 0.7); water = ground + 9;
    left = Math.round(W * 0.2); right = Math.round(W * 0.8);
    arch = Math.round(Math.min(H * 0.14, (right - left) * 0.17));
    still = new OffscreenCanvas(W, H);
    const c = still.getContext("2d");

    // Sky and river
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const k = time(x, y);
      if (y < water) {
        const band = (y / ground) * 3.4;
        px(c, SKY[k][Math.min(3, Math.floor(band + dither(x, y) * 0.9))], x, y);
      } else {
        const deep = (y - (H - 14)) / 14;
        px(c, deep > dither(x, y) ? "#1b3b45" : WATER[k][(y - water) / (H - water) > dither(x + 1, y) ? 1 : 0], x, y);
      }
    }

    // Sun and moon
    const disc = (cx, cy, r, color, bite) => {
      for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++)
        if (x * x + y * y < r * r + r * 0.6 && !(bite && (x + 4) ** 2 + (y + 2) ** 2 < r * r)) px(c, color, cx + x, cy + y);
    };
    disc(Math.round(W * 0.13), Math.round(H * 0.3), 9, "#fff3b8");
    disc(Math.round(W * 0.87), Math.round(H * 0.3), 8, "#eef1ff", true);

    // Hills far away
    for (let x = 0; x < W; x++) {
      const top = ground - 12 - Math.round(7 * Math.sin(x / 19) + 5 * Math.sin(x / 8 + 2) + 10 * Math.abs(x / W - 0.5));
      for (let y = top; y < water; y++) px(c, ["#7dbb84", "#a87398", "#2c3761"][time(x, y)], x, y);
    }

    // The two banks
    const bank = (from, to, grass, light, earth) => {
      for (let x = from; x < to; x++) {
        const edge = Math.min(Math.abs(x - left), Math.abs(x - right));
        px(c, earth, x, ground, 1, H - ground - 8 + (edge < 6 ? edge - 8 : (x % 5)));
        px(c, grass, x, ground, 1, 5 + (x * 7 % 4));
        px(c, light, x, ground, 1, 2);
      }
    };
    bank(0, left + 3, "#2e7d32", "#5cb35a", "#6b4a30");
    bank(right - 3, W, "#3a4766", "#5e6d92", "#292f47");

    // Garden: round trees and flowers
    const tree = (x, r) => {
      px(c, "#6b4a30", x - 1, ground - 13, 3, 13);
      disc2(x, ground - 13 - r, r, "#2b7434"); disc2(x - 2, ground - 15 - r, r - 3, "#4a9c4b");
    };
    const disc2 = (cx, cy, r, col) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r) px(c, col, cx + x, cy + y); };
    tree(Math.round(left * 0.18), 9);
    if (left > 45) tree(Math.round(left * 0.52), 7);
    for (let x = 2; x < left - 4; x += 5) {
      const col = ["#ff7a95", "#ffe066", "#ffffff", "#c79bff"][(x / 5 | 0) % 4];
      px(c, "#1f5c26", x + 1, ground - 2, 1, 3); px(c, col, x, ground - 4, 3, 1); px(c, col, x + 1, ground - 5, 1, 3); px(c, "#e08a2e", x + 1, ground - 4);
    }

    // Night: a wizard's tower and pines
    const pine = (x, h) => { for (let y = 0; y < h; y++) { const w = 1 + ((y % 6) + y / 4 | 0); px(c, "#1b2440", x - w, ground - h + y, w * 2 + 1, 1); } };
    const tx = Math.round(W - (W - right) * 0.42);
    if (W - right > 45) pine(right + 22, 20);
    pine(W - 3, 26);
    px(c, "#39415f", tx - 6, ground - 34, 13, 34); px(c, "#4b5578", tx - 6, ground - 34, 4, 34);
    for (let y = 0; y < 15; y++) px(c, "#5a4a9c", tx - (y * 9 / 15 | 0), ground - 48 + y, (y * 9 / 15 | 0) * 2 + 1, 1);
    px(c, "#ffce6b", tx - 1, ground - 27, 4, 5); px(c, "#ffce6b", tx - 1, ground - 13, 4, 5);

    // The bridge
    for (let x = left - 3; x <= right + 3; x++) {
      const y = deck(x), night = x / W > 0.55;
      px(c, night ? "#4a3040" : "#6b4329", x, y + 3, 1, 4);
      px(c, (x % 4) ? (night ? "#8a5f56" : "#b87d4b") : (night ? "#5f3f45" : "#835431"), x, y, 1, 4);
      px(c, night ? "#a5766a" : "#d99c62", x, y, 1, 1);
      // shadow in the river
      if (y < ground) for (let r = 0; r < 4; r++) if ((x + r) % 2) px(c, "#1b3b4588", x, water + 6 + (ground - y) * 0.6 + r * 2, 1, 1);
    }
    for (const u of [0.02, 0.98]) { const x = Math.round(left + (right - left) * u); px(c, "#4a2f20", x - 1, ground, 4, H - ground - 12); }

    // Stars
    stars = [];
    for (let i = 0; i < W / 3; i++) {
      const x = Math.floor(W * (0.62 + 0.38 * ((i * 0.618) % 1))), y = Math.floor(ground * 0.72 * ((i * 0.377) % 1));
      if (time(x, y) === 2 && !(Math.abs(x - tx) < 11 && y > ground - 50)) stars.push([x, y, i]);
    }
    // Everyone keeps their place when the window changes size
    if (nin.x === null) { [nin.x, emma.x] = homes(); otto.x = Math.min(W - 10, emma.x + 12); cat.x = Math.max(0, nin.x - 12); }
    else for (const who of [nin, emma, otto, cat]) { who.x = Math.min(W - 10, who.x * W / was); if (who.goal != null) who.goal *= W / was; }
    draw();
  }

  function rails(front) {
    // Lantern posts, evenly spaced
    const n = Math.max(4, Math.round((right - left) / 26));
    for (let x = left; x <= right; x++) px(g, front ? "#8a5a3a" : "#5b3a26", x, deck(x) - (front ? 6 : 9), 1, 1);
    for (let i = 0; i <= n; i++) {
      const x = Math.round(left + ((right - left) * i) / n), y = deck(x);
      if (front) { px(g, "#8a5a3a", x, y - 7, 2, 8); continue; }
      px(g, "#5b3a26", x, y - 18, 2, 18);
      const lit = x / W > 0.45;
      if (lit) { g.fillStyle = "#ffce6b33"; g.fillRect(x - 4, y - 22, 10, 10); }
      px(g, "#3a2a2a", x - 1, y - 20, 4, 1); px(g, lit ? "#ffd987" : "#f3f0d8", x - 1, y - 19, 4, 4);
    }
  }

  function person(rows, x, flip, step) {
    const y = deck(x + 5) - rows.length - 3;
    const bob = step ? tick & 1 : 0;
    sprite(g, rows, x, y - bob, flip);
    // The cape swings out behind while walking
    if (step) px(g, rows === NIN ? INK.U : INK.P, flip ? x + 10 : x - 1, y + rows.length - 4 + bob, 1, 4);
    const leg = rows === NIN ? INK.J : INK.N, foot = y + rows.length;
    const lift = step ? (tick >> 1) & 1 : -1;
    [[2, 0], [6, 1]].forEach(([dx, i]) => {
      const up = lift === i ? 1 : 0;
      px(g, leg, x + dx, foot - bob, 2, 2 - up + bob); px(g, INK.K, x + dx, foot + 2 - up, 2, 1);
    });
  }

  function pet(rows, who, leg, tail) {
    const x = Math.round(who.x), y = deck(x + 5) - 8;
    sprite(g, rows, x, y, who.left);
    for (let i = 0; i < 4; i++) px(g, leg, x + 1 + i * 2 + (who.left ? 1 : 0), y + 6, 1, who.moving && (tick + i) & 1 ? 1 : 2);
    if (tick & 2) px(g, tail, who.left ? x + 10 : x - 1, y - 1);
  }

  function draw() {
    if (!still) return;
    g.drawImage(still, 0, 0);
    stars.forEach(([x, y, i]) => px(g, (i + (tick >> 3)) % 5 ? "#dfe6ff" : "#8b98c9", x, y));
    // glints on the river
    for (let i = 0; i < W / 6; i++) {
      const x = (i * 37 + (tick >> 2) * (i % 2 ? 1 : -1) + W * 9) % W, y = water + 3 + (i * 13) % Math.max(1, H - water - 20);
      if (x > left + 5 && x < right - 8) px(g, ["#a9e3d4", "#f7c1a5", "#6f84bd"][time(x, y)], x, y, 3 + (i % 3), 1);
    }
    rails(false);
    pet(OTTO, otto, INK.T, INK.K);
    pet(CAT, cat, INK.C, INK.C);
    person(EMMA, Math.round(emma.x), emma.left, emma.moving);
    person(NIN, Math.round(nin.x), nin.left, nin.moving);
    rails(true);
    if (touching) {
      const x = Math.round((nin.x + emma.x) / 2) + 5;
      sprite(g, HEART, x - 3, deck(x) - 29 - (calm.matches ? 0 : (tick >> 2) & 1));
    }
    pops = pops.filter((p) => p.t < 1);
    pops.forEach((p) => {
      if (p.t > 0.7 && tick & 1) return; // flicker out
      sprite(g, p.big ? HEART : TINY, p.x + p.vx * p.t, p.y + p.vy * p.t + 26 * p.t * p.t);
    });
    hearts = hearts.filter((h) => h.t < 1);
    hearts.forEach((h) => {
      const u = h.from === "nin" ? h.t : 1 - h.t;
      sprite(g, HEART, Math.round(left - 12 + (right - left + 20) * u), Math.round(ground - 20 - (arch + 26) * Math.sin(Math.PI * u)));
    });
  }

  // Screens differ in size, so places are shared as 0-1 on the left bank, 1-2 on the bridge, 2-3 on the right bank
  const shore = () => Math.max(1, W - 10 - right);
  const toPlace = (x) => (x < left ? x / left : x <= right ? 1 + (x - left) / (right - left) : 2 + (x - right) / shore());
  const toX = (p) => (p < 1 ? p * left : p <= 2 ? left + (p - 1) * (right - left) : right + (p - 2) * shore());

  // The other one's character glides to where they last said they are
  function stepFar(who, dt) {
    const ahead = Math.min(1.2, (performance.now() - far.heard) / 1000) * far.way * far.pace;
    let spot = toX(Math.max(0, Math.min(3, far.place + ahead)));
    // Side by side, not on top of each other, when their screen is a different size
    const side = far.place < toPlace(mine.x) ? -1 : 1;
    if (near && !far.way && Math.abs(spot - mine.x) < 10) spot = mine.x + side * 10;
    const gap = spot - who.x;
    const reach = speed() * 1.5 * dt / 1000;
    who.moving = Math.abs(gap) > 0.6;
    who.x += Math.sign(gap) * Math.min(reach, Math.abs(gap));
    who.left = who.moving && Math.abs(gap) > 4 ? gap < 0 : far.left;
  }

  function step(who, dt) {
    if (mine && far && who !== mine) return stepFar(who, dt);
    const before = who.x, reach = speed() * dt / 1000;
    if (who.go) { who.x += who.go * reach; who.goal = null; } else if (who.goal !== null) {
      const gap = who.goal - who.x;
      who.x = Math.abs(gap) <= reach ? who.goal : who.x + Math.sign(gap) * reach;
      if (who.x === who.goal) who.goal = null;
    }
    who.x = Math.max(0, Math.min(W - 10, who.x));
    who.moving = who.x !== before;
    if (who.moving) who.left = who.x < before;
  }

  // Each pet keeps to the side its person came from
  function follow(who, person, dt) {
    const spot = Math.max(0, Math.min(W - 10, person.x + (person.left ? 12 : -12)));
    const gap = spot - who.x, reach = speed() * 1.15 * dt / 1000;
    who.moving = Math.abs(gap) > 1.5;
    if (who.moving) { who.left = gap < 0; who.x += Math.sign(gap) * Math.min(reach, Math.abs(gap)); } else who.left = person.left;
  }

  function pop() {
    const x = Math.round((nin.x + emma.x) / 2) + 2, y = deck(x) - 18;
    for (let i = 0; i < (calm.matches ? 0 : 14); i++) {
      const a = Math.PI * (1 + (i + 0.5) / 14), far = 24 + (i * 7) % 18;
      pops.push({ x, y, vx: Math.cos(a) * far, vy: Math.sin(a) * far * 1.5, t: -(i % 3) * 0.05, big: i % 3 === 0 });
    }
  }

  function move(dt) {
    step(nin, dt);
    step(emma, dt);
    follow(otto, emma, dt);
    follow(cat, nin, dt);
    const apart = Math.abs(nin.x - emma.x);
    near = apart <= (near ? 14 : 10.5);
    const together = near || Boolean(mine && far?.near);
    if (together && !touching) pop();
    touching = together;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (!seen || nin.x === null || now - last < 55) return;
    const dt = Math.min(120, now - last);
    last = now;
    const idle = !nin.go && !emma.go && nin.goal === null && emma.goal === null && !otto.moving && !cat.moving && !(mine && far && (far.way || nin.moving || emma.moving));
    if (calm.matches && idle && !pops.length && !hearts.length) return;
    tick++;
    move(dt);
    pops.forEach((p) => { p.t += dt / 1300; });
    hearts.forEach((h) => { h.t += dt / 1500; });
    draw();
  }

  // The button walks both of them to the top of the bridge, or home again
  let together = false;
  const label = () => { meet.textContent = together ? "Walk back home" : "Meet in the middle"; };
  const gather = (on) => {
    together = on;
    const mid = Math.round((left + right) / 2);
    if (mine !== emma) nin.goal = together ? mid - 10 : homes()[0];
    if (mine !== nin) emma.goal = together ? mid : homes()[1];
    label();
  };
  meet.addEventListener("click", () => { meets++; gather(!together); });

  // Holding a key or an on-screen arrow walks one of them
  const held = new Map();
  const steer = () => {
    nin.go = emma.go = 0;
    held.forEach(([who, dir]) => { (mine ?? who).go = dir; });
    if (held.size) { together = false; label(); }
  };
  const hold = (id, who, dir) => { held.set(id, [who, dir]); steer(); };
  const drop = (id) => { if (held.delete(id)) steer(); };

  const KEYS = { KeyA: [nin, -1], KeyD: [nin, 1], ArrowLeft: [emma, -1], ArrowRight: [emma, 1] };
  addEventListener("keydown", (e) => {
    const k = KEYS[e.code];
    if (!k || !seen || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest?.("input, textarea, dialog")) return;
    e.preventDefault();
    if (!e.repeat) hold(e.code, ...k);
  });
  addEventListener("keyup", (e) => drop(e.code));
  addEventListener("blur", () => { held.clear(); steer(); });

  document.querySelectorAll("[data-walk]").forEach((b) => {
    const [name, way] = b.dataset.walk.split(" ");
    const go = [name === "nin" ? nin : emma, way === "left" ? -1 : 1];
    b.addEventListener("pointerdown", (e) => { if (e.button) return; b.setPointerCapture(e.pointerId); hold(b, ...go); });
    for (const end of ["pointerup", "pointercancel", "lostpointercapture", "blur"]) b.addEventListener(end, () => drop(b));
    b.addEventListener("keydown", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); hold(b, ...go); } });
    b.addEventListener("keyup", () => drop(b));
    b.addEventListener("contextmenu", (e) => e.preventDefault());
  });

  window.bridgeScene = {
    hug(from) { hearts.push({ from, t: calm.matches ? 0.5 : 0 }); },
    // "nin" or "emma" while the other one is here, null when alone
    walkAs(name) {
      const next = name === "nin" ? nin : name === "emma" ? emma : null;
      if (next === mine) return;
      mine = next; far = null;
      nin.goal = emma.goal = null;
      held.clear(); steer();
      document.querySelectorAll("[data-walk]").forEach((b) => { b.disabled = Boolean(name) && !b.dataset.walk.startsWith(name); });
    },
    // Where a character is right now, to tell the other screen
    tell(name) {
      const who = name === "emma" ? emma : nin;
      if (who.x === null) return null;
      const way = who.go || (who.goal === null ? 0 : Math.sign(who.goal - who.x));
      const pace = Math.abs(toPlace(who.x + speed() * 0.2 * (way || 1)) - toPlace(who.x)) * 5;
      return { place: +toPlace(who.x).toFixed(3), way, pace: +pace.toFixed(3), left: who.left, near, meets, together };
    },
    hear(said) {
      const num = (n, low, high) => (Number.isFinite(n) ? Math.max(low, Math.min(high, n)) : low);
      far = { place: num(said.place, 0, 3), way: Math.sign(num(said.way, -1, 1)), pace: num(said.pace, 0, 2), left: Boolean(said.left), near: Boolean(said.near), heard: performance.now() };
    },
    gather: (on) => { if (Boolean(on) !== together) gather(Boolean(on)); },
  };

  const resized = new ResizeObserver(build);
  resized.observe(box);
  const watched = new IntersectionObserver((all) => { seen = all.at(-1).isIntersecting; });
  watched.observe(box);
  requestAnimationFrame(frame);
}
