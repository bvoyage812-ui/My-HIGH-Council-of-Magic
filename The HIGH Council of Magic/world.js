// The little block world on Nin's side of the home page and behind Nin's profile.
// Blocks are 8x8 pixels, drawn on a small canvas and scaled up.
{
  const art = document.getElementById("world");
  const sign = document.getElementById("sign");
  const g = art.getContext("2d");
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const B = 8;

  const SHADES = {
    grass: ["#4f9e3c", "#5fb346", "#458f36", "#6cc24f"],
    dirt: ["#80593a", "#8f6542", "#6f4c31", "#9b7350"],
    stone: ["#7c7f84", "#8a8d92", "#6e7176", "#7c7f84"],
    deep: ["#4b4d55", "#565861", "#414349", "#4b4d55"],
    log: ["#5e4227", "#6f5030", "#503821", "#5e4227"],
    leaf: ["#2f7a2e", "#3b8f37", "#266626", "#47a340"],
    pink: ["#f0a0bf", "#f7bcd2", "#e286aa", "#fbd3e1"],
    plank: ["#b98a53", "#c4965f", "#ab7d48", "#b98a53"],
    roof: ["#8a3f35", "#9b4a3e", "#77342c", "#8a3f35"],
    water: ["#3f7fd6", "#4b8ce0", "#3f7fd6", "#5a9aea"],
  };
  const PIG = [".PPPPPPPP..", "PPPPPPPPPPP", "PPPPPPPPKPP", "PPPPPPPPPDD", ".PPPPPPPPPP"];
  const CAT = ["O.......O.O", "O.......OOO", ".O.OOOOOOKO", "..OOWOOOOWW", "..OOOOOOOO."];
  const SHEEP = ["..WWWWWW...", ".WWWWWWWWTT", ".WWWWWWWWKT", ".WWWWWWWWTT", "..WWWWWWW.."];
  const INK = { P: "#f2a3a8", D: "#d67b84", K: "#1b1520", O: "#e08a3a", W: "#fff6ea", T: "#d9b99a" };
  const HEART = [".RR.RR..", "RWRRRRR.", "RRRRRRR.", ".RRRRR..", "..RRR...", "...R...."];

  let W, H, S, still, top, animals, tick = 0, last = 0;

  const noise = (x, y) => { let n = (x * 374761393 + y * 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const px = (c, color, x, y, w = 1, h = 1) => { c.fillStyle = color; c.fillRect(Math.round(x), Math.round(y), w, h); };
  // One block, given in block positions
  function block(c, kind, bx, by) {
    const s = SHADES[kind];
    for (let y = 0; y < B; y++) for (let x = 0; x < B; x++) px(c, s[Math.floor(noise(bx * B + x, by * B + y) * 4)], bx * B + x, by * B + y);
  }
  // Ground height for a column of blocks. Repeats a little valley with a pond.
  const surface = (bx) => top + Math.round(1.3 * Math.sin(bx / 4.2 + 0.6) + 0.8 * Math.sin(bx / 2.1));
  const pond = (bx) => (bx + 200) % 23 >= 11 && (bx + 200) % 23 <= 13;

  function ore(c, bx, by, color, light) {
    [[1, 2], [4, 1], [5, 5], [2, 5]].forEach(([x, y]) => { px(c, color, bx * B + x, by * B + y, 2, 2); px(c, light, bx * B + x, by * B + y); });
  }

  function tree(c, bx, tall, leaves) {
    const base = surface(bx);
    for (let y = 1; y <= tall; y++) block(c, "log", bx, base - y);
    for (let y = 0; y < 4; y++) {
      const wide = y < 2 ? 1 : 2;
      for (let x = -wide; x <= wide; x++) if (y > 0 || x === 0 || noise(bx + x, 9) > 0.3) block(c, leaves, bx + x, base - tall - 3 + y);
    }
  }

  function house(c, bx) {
    const base = surface(bx + 2);
    // level ground under the house
    for (let x = 0; x < 5; x++) {
      for (let y = base; y < surface(bx + x); y++) block(c, y === base ? "grass" : "dirt", bx + x, y);
      for (let y = 1; y <= 3; y++) block(c, x === 0 || x === 4 ? "log" : "plank", bx + x, base - y);
    }
    for (let y = 0; y < 3; y++) for (let x = -1 + y; x <= 5 - y; x++) block(c, "roof", bx + x, base - 4 - y);
    const X = bx * B, Y = base * B;
    px(c, "#3d2814", X + 9, Y - 16, 8, 16); px(c, "#7a5230", X + 10, Y - 15, 6, 15); px(c, "#ffe9a8", X + 11, Y - 14, 4, 4); px(c, "#ffe066", X + 14, Y - 7);
    px(c, "#3d2814", X + 21, Y - 18, 10, 9); px(c, "#ffe9a8", X + 22, Y - 17, 8, 7); px(c, "#3d2814", X + 25, Y - 17, 1, 7); px(c, "#3d2814", X + 22, Y - 14, 8, 1);
    px(c, "#ff7a95", X + 21, Y - 9, 3, 2); px(c, "#ffe066", X + 25, Y - 9, 2, 2); px(c, "#ff7a95", X + 28, Y - 9, 3, 2);
  }

  function build() {
    const w = innerWidth, h = innerHeight;
    S = w < 700 ? 3 : 4;
    W = Math.ceil(w / S); H = Math.ceil(h / S);
    art.width = W; art.height = H;
    art.style.width = W * S + "px"; art.style.height = H * S + "px";
    top = Math.round((H * 0.74) / B);
    still = document.createElement("canvas");
    still.width = W; still.height = H;
    const c = still.getContext("2d");
    const cols = Math.ceil(W / B) + 1, rows = Math.ceil(H / B) + 1;

    // Sky in flat steps, with a square sun
    ["#79c3e6", "#8fd0e8", "#a9dde6", "#c4e9df", "#dcf2d6"].forEach((color, i) => px(c, color, 0, (i * top * B) / 5, W, H));
    px(c, "#fff0a8", 12, 12, 22, 22); px(c, "#fffbe0", 15, 15, 16, 16);

    // Far hills, in half-size steps
    for (let x = 0; x < W; x += 4) {
      const y1 = top * B - 34 - Math.round(4 * Math.sin(x / 23) + 3 * Math.sin(x / 9)) * 4;
      px(c, "#9fd6a6", x, y1, 4, H);
      const y2 = top * B - 14 - Math.round(3 * Math.sin(x / 17 + 2) + 1.5 * Math.sin(x / 7)) * 4;
      px(c, "#77bf78", x, y2, 4, H);
    }

    // The ground
    for (let bx = 0; bx < cols; bx++) {
      const s = surface(bx);
      for (let by = s; by < rows; by++) {
        const deep = by - s;
        block(c, deep < 3 ? "dirt" : deep < 7 ? "stone" : "deep", bx, by);
        const luck = noise(bx + 50, by + 90);
        if (deep >= 3) {
          if (luck < 0.06) ore(c, bx, by, "#25262b", "#4a4c55");
          else if (luck < 0.1) ore(c, bx, by, "#e8b63a", "#fff0a8");
          else if (luck < 0.13 && deep > 4) ore(c, bx, by, "#4fd6d6", "#d6ffff");
          else if (luck > 0.955) HEART.forEach((row, y) => [...row].forEach((k, x) => k !== "." && px(c, k === "W" ? "#ffd0d8" : "#e5486a", bx * B + x, by * B + y + 1)));
        }
      }
      if (pond(bx)) {
        // Water sits level, one block below the lowest bank
        const line = pondLine(bx);
        px(c, "#77bf78", bx * B, s * B, B, Math.max(0, line - s) * B);
        for (let y = line; y < line + 2; y++) block(c, "water", bx, y);
        px(c, "#a9d2ff", bx * B, line * B, B, 1);
        continue;
      }
      for (let x = 0; x < B; x++) {
        const X = bx * B + x, drip = 3 + Math.floor(noise(X, 4) * 3);
        for (let y = 0; y < drip; y++) px(c, SHADES.grass[Math.floor(noise(X, y + 700) * 4)], X, s * B + y);
        px(c, "#7fd25d", X, s * B);
      }
    }

    // What grows and stands on it, over and over across the window
    for (let r = 0; r * 23 < cols; r++) {
      const o = r * 23;
      house(c, o + 2);
      tree(c, o + 9, 3, "leaf");
      tree(c, o + 16, 4, "pink");
      tree(c, o + 20, 3, "leaf");
    }
    for (let bx = 0; bx < cols; bx++) {
      const k = (bx + 230) % 23;
      if (pond(bx) || (k >= 1 && k <= 7)) continue;
      const X = bx * B, Y = surface(bx) * B, luck = noise(bx, 33);
      if (luck < 0.55) {
        const col = ["#ff5a72", "#ffe066", "#ffffff", "#b58cff"][Math.floor(luck * 7.2)];
        px(c, "#2f7a2e", X + 4, Y - 4, 1, 4); px(c, col, X + 3, Y - 6, 3, 2); px(c, col, X + 4, Y - 7, 1, 4); px(c, "#e08a2e", X + 4, Y - 6);
      } else [1, 3, 4, 6].forEach((x) => px(c, "#4f9e3c", X + x, Y - 2 - (x & 1) * 2, 1, 4));
    }

    // Posts that hold up the sign
    const box = sign?.getBoundingClientRect();
    if (box?.width) for (const x of [box.left + box.width * 0.2, box.right - box.width * 0.2]) {
      const X = Math.round(x / S), end = surface(Math.floor(X / B)) * B + 3;
      for (let y = Math.floor(box.bottom / S) - 1; y < end; y++) { px(c, "#5e4227", X - 2, y, 5); px(c, "#7f5830", X - 2, y, 2); }
    }

    animals = [
      { rows: PIG, x: W * 0.06, from: 0, to: W * 0.24, dir: 1, legs: "#d67b84" },
      { rows: CAT, x: W * 0.4, from: W * 0.33, to: W * 0.47, dir: -1, legs: "#e08a3a" },
      { rows: SHEEP, x: W * 0.72, from: W * 0.6, to: W * 0.9, dir: 1, legs: "#d9b99a" },
    ];
    draw();
  }

  const pondLine = (bx) => {
    const start = bx - ((bx + 200) % 23 - 11);
    return Math.max(surface(start - 1), surface(start), surface(start + 1), surface(start + 2), surface(start + 3)) + 1;
  };

  function draw() {
    g.drawImage(still, 0, 0);
    // Clouds
    for (let i = 0; i < W / 70 + 1; i++) {
      const span = W + 60, x = ((i * 83 + tick * 0.12) % span) - 50, y = 10 + (i * 17) % 34;
      px(g, "#ffffffd9", x, y, 36, 6); px(g, "#ffffffd9", x + 8, y - 5, 18, 5);
    }
    // Glints on the pond
    for (let bx = 0; bx * B < W; bx++) if (pond(bx)) px(g, "#cfe6ff", bx * B + ((tick >> 3) + bx * 3) % 6, pondLine(bx) * B + 4 + (bx % 2) * 5, 3, 1);
    animals.forEach((a) => {
      const mid = Math.floor((a.x + 5) / B), y = surface(mid) * B - 7;
      a.rows.forEach((row, j) => [...row].forEach((k, i) => {
        if (k !== ".") px(g, INK[k], Math.round(a.x) + (a.dir < 0 ? row.length - 1 - i : i), y + j);
      }));
      [2, 4, 7, 9].forEach((x, i) => px(g, a.legs, Math.round(a.x) + (a.dir < 0 ? 10 - x : x), y + 5, 1, a.walking && (tick >> 1) + i & 1 ? 1 : 2));
    });
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (calm.matches || now - last < 90) return;
    last = now;
    tick++;
    animals.forEach((a, i) => {
      // Wander for a while, then stand and look around
      a.walking = noise(i * 7, tick / 45 | 0) > 0.4;
      if (!a.walking) return;
      const next = Math.floor((a.x + 5 + a.dir * 7) / B);
      if (a.x < a.from || a.x > a.to || pond(next)) a.dir = a.x < a.from ? 1 : a.x > a.to ? -1 : -a.dir;
      a.x += a.dir * 0.6;
    });
    draw();
  }

  let wait;
  addEventListener("resize", () => { clearTimeout(wait); wait = setTimeout(build, 80); });
  build();
  document.fonts?.ready.then(build);
  requestAnimationFrame(frame);
}
