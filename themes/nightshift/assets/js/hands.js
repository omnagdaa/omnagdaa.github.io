// Hero art: a human hand and a robot hand reaching for each other, printed as live ASCII.
// The hands are drawn once per layout as soft vector shapes (human in the red channel, robot in
// green, surface detail such as knuckles, tendons, joints and rivets in blue), blurred into a
// height field, and lit per frame by a slowly moving light, so the characters carry real shading.
// Human: a long pencil ramp. Robot: cool-grey plates with seams and hex bytes that keep
// rewriting themselves. A spark jumps the gap and lights the fingertips. The pointer is a
// flashlight: it lights the hands from where it is, and the robot's plates rewrite under it.
// Decorative only (aria-hidden); a still frame under reduced motion.
(function () {
  var cvs = document.querySelector("[data-hands]");
  if (!cvs || !cvs.getContext) return;
  var root = document.documentElement;
  var still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var ctx = cvs.getContext("2d");
  var shape = document.createElement("canvas"), sg = shape.getContext("2d", { willReadFrequently: true });

  if (!ctx || !sg) return;
  var MONO = 'ui-monospace, "SFMono-Regular", "Cascadia Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace';
  // Six inks per hand, dim to bright on the page, then the spark. Robot inks lean cool.
  var THEMES = {
    dark: {
      human: ["#29292c", "#3c3c40", "#56565b", "#7a797e", "#a6a5a8", "#d8d6cf"],
      robot: ["#262a30", "#363e48", "#4c5865", "#6b7988", "#93a2b2", "#c6d1dc"],
      spark: "#d4ff3f"
    },
    light: {
      human: ["#d6d2c7", "#bdb8ac", "#9d998f", "#78756d", "#53514c", "#262523"],
      robot: ["#ccd1d7", "#aeb6c0", "#8d98a5", "#6a7684", "#475260", "#232a33"],
      spark: "#4a6a00"
    }
  };
  var C = function (s) { return s.charCodeAt(0); };
  var toCodes = function (s) { return s.split("").map(C); };
  var HUMAN_RAMP = toCodes(" .,-~:;=!*#$@");   // sparse to dense, soft like shading
  var ROBOT_RAMP = toCodes(" .:-=+*#%@");
  var HEX = toCodes("0123456789ABCDEF");
  var SPARK = toCodes("*+x.");

  /* ---------- Shapes, in design units; the gap between fingertips is at GAP ---------- */
  var GAP = [800, 300];   // centre of the composition, placed at the middle of the canvas
  // Seen from the back of the hand: the four fingers lie side by side and droop in a stagger,
  // the index reaching furthest, the thumb tucked underneath. A finger or limb is a chain of
  // [x, y, radius] joints (knuckle, two finger joints, tip), stamped as a tapered tube.
  var HUMAN = {
    arm: [[120, 480, 44], [330, 372, 35], [470, 314, 27]],
    palm: [[470, 292], [530, 274], [580, 266], [612, 272], [620, 290], [618, 320], [608, 344], [596, 360], [560, 360], [520, 350], [470, 334]],
    fingers: [
      [[604, 280, 11.5], [664, 280, 10.5], [712, 286, 9.5], [752, 294, 8.5]],   // index, reaching
      [[610, 302, 12], [668, 306, 11], [708, 322, 10], [722, 346, 9]],          // middle, curling
      [[604, 324, 11.5], [656, 332, 10.5], [688, 350, 9.5], [694, 372, 8.5]],   // ring
      [[592, 344, 10], [634, 352, 9], [656, 368, 8], [656, 386, 7.5]],          // little
      [[500, 336, 15], [548, 354, 13], [594, 362, 11], [628, 356, 9.5]]         // thumb, underneath
    ]
  };
  // The robot mirrors the hand, sits a little higher, keeps its index dead straight, and its arm
  // comes down from the upper right
  var mirror = function (pts) { return pts.map(function (p) { return [1600 - p[0], p[1] - 34].concat(p.slice(2)); }); };
  var ROBOT = {
    arm: [[1480, 120, 44], [1270, 214, 35], [1130, 278, 27]],
    palm: mirror(HUMAN.palm),
    fingers: [[[996, 246, 11.5], [936, 246, 10.5], [888, 247, 9.5], [848, 248, 8.5]]].concat(HUMAN.fingers.slice(1).map(mirror))
  };
  var TIPS = [[762, 295], [838, 248]];

  function tube(chain, gap) {
    // Clear a thin margin first so each finger keeps its own outline where it overlaps the hand
    if (gap) {
      sg.globalCompositeOperation = "destination-out";
      tube(chain.map(function (p) { return [p[0], p[1], p[2] + gap]; }));
      sg.globalCompositeOperation = "source-over";
    }
    for (var i = 0; i < chain.length - 1; i++) {
      var a = chain[i], b = chain[i + 1];
      var n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3));
      for (var j = 0; j <= n; j++) {
        var f = j / n;
        sg.beginPath();
        sg.arc(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, 0, Math.PI * 2);
        sg.fill();
      }
    }
  }
  function blob(pts) {
    // A closed curve through the midpoints of the outline, so the palm has no corners
    sg.beginPath();
    var m = function (i) { var p = pts[i % pts.length], q = pts[(i + 1) % pts.length]; return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; };
    var s = m(0); sg.moveTo(s[0], s[1]);
    for (var i = 1; i <= pts.length; i++) { var c = pts[i % pts.length], e = m(i); sg.quadraticCurveTo(c[0], c[1], e[0], e[1]); }
    sg.fill();
  }
  function cut(w, pts) {
    sg.lineWidth = w;
    sg.beginPath(); sg.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) sg.lineTo(pts[i][0], pts[i][1]);
    sg.stroke();
  }
  function seamAcross(a, b, r, w) {
    // A gap across a limb at joint a, perpendicular to the bone a->b
    var ang = Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.PI / 2, ext = r * 1.3;
    cut(w || 3.2, [[a[0] - Math.cos(ang) * ext, a[1] - Math.sin(ang) * ext], [a[0] + Math.cos(ang) * ext, a[1] + Math.sin(ang) * ext]]);
  }

  function dot(x, y, r) { sg.beginPath(); sg.arc(x, y, r, 0, Math.PI * 2); sg.fill(); }

  function drawHands() {
    var order = [4, 3, 2, 1, 0];   // back to front: thumb, little, ring, middle, index
    sg.fillStyle = "rgb(255,0,0)";
    tube(HUMAN.arm); blob(HUMAN.palm);
    order.forEach(function (i) { tube(HUMAN.fingers[i], 4); });
    // Skin creases at the finger joints: half-strength cuts, so they read as soft grooves
    sg.globalCompositeOperation = "destination-out";
    sg.globalAlpha = 0.5;
    HUMAN.fingers.forEach(function (f) { for (var i = 1; i < f.length - 1; i++) seamAcross(f[i], f[i + 1], f[i][2], 2.4); });
    sg.globalAlpha = 1;
    sg.globalCompositeOperation = "source-over";

    sg.fillStyle = "rgb(0,255,0)";
    tube(ROBOT.arm); blob(ROBOT.palm);
    order.forEach(function (i) { tube(ROBOT.fingers[i], 4); });
    // Robot plating: seams at every finger joint, round the wrist, across the hand and along the arm
    sg.globalCompositeOperation = "destination-out";
    sg.strokeStyle = "#000";
    ROBOT.fingers.forEach(function (f) { for (var i = 0; i < f.length - 1; i++) seamAcross(f[i], f[i + 1], f[i][2]); });
    seamAcross([1136, 276], [1090, 272], 34);
    cut(3, [[1060, 250], [1040, 290], [1010, 320]]);
    var A = ROBOT.arm[0], B = ROBOT.arm[2], len = Math.hypot(B[0] - A[0], B[1] - A[1]);
    var along = function (f, off) { return [A[0] + (B[0] - A[0]) * f - (B[1] - A[1]) / len * off, A[1] + (B[1] - A[1]) * f + (B[0] - A[0]) / len * off]; };
    [-16, 16].forEach(function (off) { cut(3, [along(0, off), along(0.86, off)]); });

    // Surface detail in blue, added on top so it raises whatever hand it sits on
    sg.globalCompositeOperation = "lighter";
    sg.fillStyle = sg.strokeStyle = "rgb(0,0,255)";
    sg.lineCap = "round";
    HUMAN.fingers.slice(0, 4).forEach(function (f) {
      dot(f[0][0] - 2, f[0][1], f[0][2] * 0.8);                     // knuckle
      dot(f[1][0], f[1][1], f[1][2] * 0.55);                         // middle joint
      cut(3.5, [[488, 300 + (f[0][1] - 280) * 0.45], [f[0][0] - 14, f[0][1]]]);   // tendon to the knuckle
    });
    cut(3, [[452, 296], [448, 334]]);                                 // wrist crease
    ROBOT.fingers.forEach(function (f) { for (var i = 0; i < f.length - 1; i++) dot(f[i][0], f[i][1], f[i][2] * 0.62); });  // joint discs
    [0.1, 0.3, 0.5, 0.7].forEach(function (f) { var a = along(f, -24), b = along(f, 24); dot(a[0], a[1], 3); dot(b[0], b[1], 3); });  // rivets
    sg.lineWidth = 9; sg.beginPath(); var p0 = along(0.05, 0), p1 = along(0.72, 0); sg.moveTo(p0[0], p0[1]); sg.lineTo(p1[0], p1[1]); sg.stroke();  // piston
    [[1040, 262], [1060, 300], [1030, 312]].forEach(function (p) { dot(p[0], p[1], 3); });
    sg.globalCompositeOperation = "source-over";
  }

  /* ---------- Layout: cell grid, then the static fields the lighting reads ---------- */
  var cols, rows, cw, lh, k, cx, cy, sw, sh, size;
  var hum, rob, nx, ny, nz, dep, edge, tips;
  var frame, previous, fade, cellW, cellH;
  var atlas = document.createElement("canvas");
  var inks = atlas.getContext("2d");
  if (!inks) return;

  // Each code packs an ink row and a 7-bit ASCII column. Paint the font only
  // when the pixel grid or theme changes. Integer device pixels keep cells crisp.
  function prepareGlyphs() {
    var palette = root.getAttribute("data-theme") === "light" ? THEMES.light : THEMES.dark;
    atlas.width = 128 * cellW;
    atlas.height = 13 * cellH;
    inks.font = (cellH - Math.max(1, Math.round(cellH / 9))) + "px " + MONO;
    inks.textBaseline = "middle";
    inks.textAlign = "center";
    var glyphs = new Set(HUMAN_RAMP.concat(ROBOT_RAMP, HEX, SPARK, [45, 47, 61, 92, 93, 124]));
    palette.human.concat(palette.robot, palette.spark).forEach(function (color, row) {
      inks.fillStyle = color;
      glyphs.forEach(function (code) {
        inks.fillText(String.fromCharCode(code), (code + 0.5) * cellW, (row + 0.5) * cellH);
      });
    });
    previous.fill(0);
    ctx.clearRect(0, 0, cvs.width, cvs.height);
  }

  function paintChanges() {
    for (var i = 0; i < size; i++) {
      var code = frame[i];
      if (previous[i] === code || !fade[i]) continue;
      var x = (i % cols) * cellW, y = Math.floor(i / cols) * cellH;
      if (previous[i]) ctx.clearRect(x, y, cellW, cellH);
      if (!code) continue;
      ctx.globalAlpha = fade[i];
      ctx.drawImage(atlas, (code & 127) * cellW, (code >> 7) * cellH,
        cellW, cellH, x, y, cellW, cellH);
    }
    var swap = previous;
    previous = frame;
    frame = swap;
  }

  function layout() {
    var W = cvs.clientWidth, H = cvs.clientHeight;
    if (!W || !H) return false;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var small = W < 700;
    var fs = small ? 7 : 8;
    cellW = Math.round(fs * 0.60 * dpr);
    cellH = Math.round((fs + 1) * dpr);
    cw = cellW / dpr; lh = cellH / dpr;
    cvs.width = Math.round(W * dpr); cvs.height = Math.round(H * dpr);
    cols = Math.ceil(W / cw); rows = Math.ceil(H / lh); size = cols * rows;
    k = small ? W / 400 : Math.min(W / 700, H / 210);    // CSS px per design unit: the hands fill the band
    cx = W * 0.5; cy = H * 0.5;

    // Shape buffer with square pixels, one pixel per character width
    sw = cols; sh = Math.ceil(H / cw);
    shape.width = sw; shape.height = sh;
    var s = k / cw;
    sg.setTransform(s, 0, 0, s, (cx - GAP[0] * k) / cw, (cy - GAP[1] * k) / cw);
    sg.clearRect(-1e4, -1e4, 2e4, 2e4);
    drawHands();
    var m = sg.getImageData(0, 0, sw, sh).data;
    // Height fields: each silhouette blurred by about a finger's radius, so thick parts stand proud.
    // A box blur in JS, because canvas filter blur is missing in some browsers.
    var channel = function (c, r) {
      var f = new Float32Array(sw * sh);
      for (var j = 0; j < f.length; j++) f[j] = m[j * 4 + c] / 255;
      return blur(f, sw, sh, Math.max(1, Math.round(r * s)));
    };
    var bump = channel(2, 2.5);
    var fields = [0, 1].map(function (c) {
      var f = channel(c, 9), fine = channel(c, 2);
      for (var j = 0; j < f.length; j++) if (m[j * 4 + c] > 90) f[j] += 0.45 * bump[j] + 0.4 * (fine[j] - 1);
      return f;
    });

    hum = new Float32Array(size); rob = new Float32Array(size);
    nx = new Float32Array(size); ny = new Float32Array(size); nz = new Float32Array(size); dep = new Float32Array(size);
    var at = function (x, y, c) { x = Math.max(0, Math.min(sw - 1, x)); y = Math.max(0, Math.min(sh - 1, y)); return fields[c][y * sw + x]; };
    for (var y = 0; y < rows; y++) {
      var by = Math.min(sh - 1, Math.round((y + 0.5) * lh / cw));
      for (var x = 0; x < cols; x++) {
        var i = y * cols + x, o = (by * sw + x) * 4;
        hum[i] = m[o] / 255; rob[i] = m[o + 1] / 255;
        var c = hum[i] > rob[i] ? 0 : 1;
        if (hum[i] + rob[i] < 0.35) continue;
        var gx = at(x + 1, by, c) - at(x - 1, by, c), gy = at(x, by + 1, c) - at(x, by - 1, c);
        var str = 14, len = Math.hypot(gx * str, gy * str, 1);
        nx[i] = -gx * str / len; ny[i] = -gy * str / len; nz[i] = 1 / len;
        dep[i] = at(x, by, c);
      }
    }
    // Contours: cells on a silhouette edge (outside, or between fingers) get a line character
    // that runs along the edge, so the fingers stay readable where the shading is dark.
    edge = new Uint8Array(size);
    var aspect = lh / cw;
    for (y = 1; y < rows - 1; y++) for (x = 1; x < cols - 1; x++) {
      i = y * cols + x;
      var own = Math.max(hum[i], rob[i]);
      if (own < 0.35) continue;
      var g = hum[i] >= rob[i] ? hum : rob;
      var ex = g[i + 1] - g[i - 1], ey = g[i + cols] - g[i - cols];
      if (Math.abs(ex) + Math.abs(ey) < 0.45 && own > 0.8) continue;
      var tang = (Math.atan2(ey * aspect, ex) + Math.PI * 1.5) % Math.PI;
      edge[i] = tang < 0.39 || tang > 2.75 ? 1 : tang < 1.18 ? 2 : tang < 1.96 ? 3 : 4;
    }
    // Bake the edge fade into the grid once instead of compositing a full-screen
    // gradient mask over every animation frame.
    fade = new Float32Array(size);
    for (i = 0; i < size; i++) {
      var dx = ((i % cols + 0.5) * cw / W - 0.5) / 0.58;
      var dy = ((Math.floor(i / cols) + 0.5) * lh / H - 0.5) / 0.62;
      fade[i] = Math.max(0, Math.min(1, (1 - Math.hypot(dx, dy)) / 0.48));
    }
    frame = new Uint16Array(size);
    previous = new Uint16Array(size);
    prepareGlyphs();
    tips = TIPS.map(function (p) { return [(cx + (p[0] - GAP[0]) * k) / cw, (cy + (p[1] - GAP[1]) * k) / lh]; });
    return true;
  }

  // Three box-blur passes in each direction approximate a Gaussian
  function blur(f, w, h, r) {
    var tmp = new Float32Array(f.length);
    for (var pass = 0; pass < 3; pass++) {
      for (var y = 0; y < h; y++) {
        var acc = 0, o = y * w;
        for (var x = -r; x <= r; x++) acc += f[o + Math.min(w - 1, Math.max(0, x))];
        for (x = 0; x < w; x++) {
          tmp[o + x] = acc / (2 * r + 1);
          acc += f[o + Math.min(w - 1, x + r + 1)] - f[o + Math.max(0, x - r)];
        }
      }
      for (x = 0; x < w; x++) {
        acc = 0;
        for (y = -r; y <= r; y++) acc += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
        for (y = 0; y < h; y++) {
          f[y * w + x] = acc / (2 * r + 1);
          acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
        }
      }
    }
    return f;
  }

  function hash(x, y, s) {
    var v = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
    v = Math.imul(v ^ (v >>> 13), 1274126177);
    return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
  }

  var start = performance.now();
  var pointer = null, aim = null;   // aim follows the pointer; pointer eases towards it

  function render(now) {
    var t = (now - start) / 1000;
    // The light drifts over the hands from upper left towards upper right and back
    var a = still ? -2.2 : -2.2 + 0.75 * Math.sin(t * 0.3);
    var lx = Math.cos(a) * 0.85, ly = Math.sin(a) * 0.85, lz = 0.52;
    var reveal = still ? 1 : Math.min(1, 0.6 + t);
    var step = Math.floor(t * 9);
    var aspect = lh / cw;
    // Spark: jumps every 4 s; the fingertips glow while it does
    var phase = still ? 0.5 : (t % 4) / 0.8;
    var glow = phase <= 1 ? Math.sin(phase * Math.PI) : 0;

    frame.fill(0);
    if (aim) {
      if (!pointer) pointer = aim.slice();
      pointer[0] += (aim[0] - pointer[0]) * 0.35;
      pointer[1] += (aim[1] - pointer[1]) * 0.35;
    }

    for (var y = 0; y < rows; y++) {
      for (var x = 0; x < cols; x++) {
        var i = y * cols + x;
        if (!fade[i]) continue;
        var hm = hum[i], rm = rob[i];
        if (hm + rm < 0.35) {
          if (pointer) {
            var ex0 = pointer[0] - x, ey0 = (pointer[1] - y) * aspect, ed = Math.exp(-(ex0 * ex0 + ey0 * ey0) / 120);
            if (ed > 0.15 && hash(x, y, step >> 1) < ed * 0.35) frame[i] = ed > 0.6 ? (2 << 7) | 58 : (1 << 7) | 46;
          }
          continue;
        }
        var h0 = hash(x, y, 0);
        if (h0 > reveal * reveal * 1.02) continue;
        var isRobot = rm > hm;
        var lam = Math.max(0, nx[i] * lx + ny[i] * ly + nz[i] * lz);
        // Key light from the side plus a soft fill from the front, so surfaces facing away keep their form
        var v = (0.1 + 0.72 * lam * lam + 0.26 * nz[i]) * (0.45 + 0.65 * dep[i]);
        var near = 0;
        if (pointer) {
          // Flashlight: light from the pointer, a little above the page, fading with distance
          var qx = pointer[0] - x, qy = (pointer[1] - y) * aspect, qd = qx * qx + qy * qy;
          near = Math.exp(-qd / 260);
          if (near > 0.02) {
            var ql = Math.sqrt(qd + 144);
            var pl = Math.max(0, (nx[i] * qx + ny[i] * qy + nz[i] * 12) / ql);
            v = v * (1 - near) + near * Math.min(1, 0.25 + 1.2 * pl * pl) * (0.6 + 0.6 * dep[i]) + 0.15 * near;
          }
        }
        if (glow) {
          var d = Infinity;
          for (var q = 0; q < 2; q++) { var dx = x - tips[q][0], dy = (y - tips[q][1]) * aspect; d = Math.min(d, dx * dx + dy * dy); }
          v += glow * 0.7 * Math.exp(-d / 90);
        }
        v = Math.min(1, v);
        var ch, ink;
        if (edge[i] && v < 0.5) {
          // Contour: human in pencil strokes, robot in hard machined edges
          ch = isRobot ? [0, 61, 92, 93, 47][edge[i]] : [0, 45, 92, 124, 47][edge[i]];
          ink = (isRobot ? 6 : 0) + Math.max(4, Math.min(5, Math.round(v * 5) + 2));
        } else if (isRobot) {
          var vq = Math.round(v * 5) / 5;                 // flat-shaded plates
          ch = ROBOT_RAMP[Math.min(ROBOT_RAMP.length - 1, Math.round(vq * (ROBOT_RAMP.length - 1)))];
          if (vq > 0.25 && vq < 0.85 && hash(x, y, 7) < 0.3) ch = HEX[Math.floor((still ? h0 : hash(x, y, step + Math.floor(h0 * 9))) * 16)]; // hex bytes
          ink = 6 + Math.min(5, Math.round(vq * 5));
          if (near > 0.55 && hash(x, y, step) < 0.6) { ch = HEX[Math.floor(hash(x, y, step + 3) * 16)]; ink = 12; }
        } else {
          ch = HUMAN_RAMP[Math.min(HUMAN_RAMP.length - 1, Math.round(v * (HUMAN_RAMP.length - 1)))];
          ink = Math.min(5, Math.round(v * 5));
        }
        if (ch === 32) ch = 46;
        frame[i] = (ink << 7) | ch;
      }
    }

    if (reveal >= 1) {
      var g0 = tips[0], g1 = tips[1];
      var n = Math.max(3, Math.round(g1[0] - g0[0]));
      for (var s = 0; s <= n; s++) {
        var f = s / n, on = phase <= 1 ? Math.abs(f - phase) < 0.3 : hash(s, 0, step) < 0.1;
        if (!on) continue;
        var sx = Math.round(g0[0] + (g1[0] - g0[0]) * f);
        var sy = Math.round(g0[1] + (g1[1] - g0[1]) * f - Math.sin(f * Math.PI) * 0.8);
        if (sx >= 0 && sx < cols && sy >= 0 && sy < rows && hum[sy * cols + sx] + rob[sy * cols + sx] < 0.35) {
          frame[sy * cols + sx] = (12 << 7) | SPARK[Math.floor(hash(s, sy, step) * SPARK.length)];
        }
      }
    }

    paintChanges();
  }

  /* ---------- Keep scrolling independent of the lighting animation ---------- */
  var band = cvs.parentElement;
  var visible = true, last = 0, raf = 0;
  function loop(now) {
    raf = 0;
    if (!visible || document.hidden || still) return;
    // Follow the pointer at display speed. Idle lighting only needs 24 updates/s.
    var moving = aim && (!pointer || Math.abs(aim[0] - pointer[0]) + Math.abs(aim[1] - pointer[1]) > 0.05);
    if (moving || now - start < 450 || now - last >= 40) { last = now; render(now); }
    kick();
  }
  function kick() {
    if (!raf && !still && visible && !document.hidden) raf = requestAnimationFrame(loop);
  }

  function scrollArt() {
    var end = Math.max(1, innerHeight * 0.55);
    var y = Math.min(end, Math.max(0, scrollY));
    if (!visible && y === end) return;
    visible = y < end;
    if (!visible) aim = pointer = null;
    band.style.transform = "translate3d(0," + y * 0.2 + "px,0)";
    band.style.opacity = 1 - y / end;
    kick();
  }

  if (!layout()) return;
  start = performance.now();
  render(start);
  new MutationObserver(function () {
    prepareGlyphs();
    render(performance.now());
  }).observe(root, { attributes: true, attributeFilter: ["data-theme"] });

  var resizeTimer;
  addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      if (layout()) render(performance.now());
      if (!still) scrollArt();
    }, 100);
  });
  if (still) return;

  var hero = cvs.closest(".hero") || document.body;
  hero.addEventListener("pointermove", function (e) {
    if (!visible || e.pointerType === "touch") return;
    var r = cvs.getBoundingClientRect();
    if (e.clientY < r.top || e.clientY > r.bottom) { aim = pointer = null; return; }
    aim = [(e.clientX - r.left) / cw, (e.clientY - r.top) / lh];
  });
  hero.addEventListener("pointerleave", function () { aim = pointer = null; });
  document.addEventListener("visibilitychange", kick);
  addEventListener("scroll", scrollArt, { passive: true });
  addEventListener("pageshow", scrollArt);
  scrollArt();
})();
