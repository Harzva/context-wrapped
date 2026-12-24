// One art direction for the cover, illustrated chapters and local prints.
// k, l, m, n retain the four original yearbook backgrounds and identifiers.
(() => {
  'use strict';
  const list = [
    {
      id:'aurora', name:'极光年轮', bg:'#21152f', ink:'#fcf6ff', muted:'#d1c4e2', quiet:'#b4a5c9',
      violet:'#9e7cee', orchid:'#ed89e1', aqua:'#8fe5ee', pale:'#eee7f5', line:'#604d74', dim:'#564069', dim2:'#413052',
      ring:['#fa9fe4','#e779dd','#ba85ff','#a796ff','#90caff','#92eff2','#b7f6fb'],
      swatch:['#331954','#ac77ef','#7de7e9'], page:['#7641bd','#43899d','#ae419d']
    },
    {
      id:'dusk', alias:'k', name:'暮色云海', bg:'#211e42', ink:'#fff9f3', muted:'#ffe9e0', quiet:'#f0d9de',
      violet:'#c6b6ff', orchid:'#ffb6ca', aqua:'#ffdb9f', pale:'#fff5e3', line:'#8c7898', dim:'#66537f', dim2:'#62517b',
      ring:['#fea5bd','#ffafd0','#ebbcff','#d3c1ff','#ffb99c','#ffd191','#fff2c9'],
      swatch:['#292853','#d17894','#ffca85'], page:['#8b4276','#7552a0','#ae4e2d'], draw:drawBgK
    },
    {
      id:'swiss', alias:'l', name:'瑞士撞色', bg:'#f7f3eb', ink:'#171921', muted:'#373949', quiet:'#545567',
      violet:'#704620', orchid:'#ae341a', aqua:'#163cc2', pale:'#242838', line:'#c6bfb3', dim:'#dbccba', dim2:'#ded9d1',
      ring:['#e84a27','#ca331c','#bf6c17','#dd940e','#3b61f3','#1b4dff','#132e8a'],
      swatch:['#1b4dff','#ed522e','#f4c848'], page:['#163cc2','#9d5d18','#c73818'], draw:drawBgL
    },
    {
      id:'celadon', alias:'m', name:'东方青绿', bg:'#eff5f2', ink:'#182b39', muted:'#364a56', quiet:'#515f65',
      violet:'#3b5f91', orchid:'#845316', aqua:'#176475', pale:'#253f53', line:'#a7bfbd', dim:'#c0d5d2', dim2:'#cbdcd7',
      ring:['#b8832a','#c9943b','#67b2ac','#499d9f','#257688','#1d6276','#284768'],
      swatch:['#237b89','#93cdc2','#d9a34d'], page:['#226173','#426196','#8c561d'], draw:drawBgM
    },
    {
      id:'paper', alias:'n', name:'纸艺 Bento', bg:'#f9f5ee', ink:'#33293a', muted:'#514855', quiet:'#655368',
      violet:'#775289', orchid:'#ae4123', aqua:'#3f549a', pale:'#393142', line:'#c8b9ab', dim:'#d9c9bb', dim2:'#e2d8cc',
      ring:['#c35735','#bd603f','#c67f52','#995e80','#7863ad','#566fbc','#334885'],
      swatch:['#d56b43','#5166a2','#f1c8ad'], page:['#9d3d23','#4b5fa6','#775289'], draw:drawBgN
    },
    {
      id:'toybox', alias:'o', name:'漫游手账', bg:'#faf7f0', ink:'#171926', muted:'#42475e', quiet:'#656c85',
      violet:'#6d5ce7', orchid:'#f05e9a', aqua:'#2b95d6', pale:'#242942', line:'#e4ddd0', dim:'#ece5d8', dim2:'#f3eee4',
      ring:['#ffd859','#ffaa4c','#ff6b81','#c56cf0','#6d5ce7','#3d5afe','#1e2b85'],
      swatch:['#2338a8','#ff7aa2','#ffd859'], page:['#2338a8','#e8528a','#6d5ce7'], draw:drawBgO
    }
  ].map(Object.freeze);
  const find = key => list.find(t=>t.id===key || t.name===key || (t.alias && t.alias===key));
  const get = key => find(key) || list[0];

  function paint(ctx,theme,w,h,seconds=0,chapter=0,energy=0) {
    ctx.save();
    if (theme.draw) {
      theme.draw(ctx,w,h,seconds,chapter,null,false,energy);
      if (theme.id==='dusk') {
        // Retain the warm horizon, with enough contrast for captions.
        const veil=ctx.createLinearGradient(0,0,0,h);
        veil.addColorStop(0,'rgba(20,17,49,.04)');
        veil.addColorStop(.54,'rgba(29,23,59,.32)');
        veil.addColorStop(.8,'rgba(29,23,59,.68)');
        veil.addColorStop(1,'rgba(24,18,51,.82)');
        ctx.fillStyle=veil;
        ctx.fillRect(0,0,w,h);
      } else if (theme.id==='swiss') {
        ctx.fillStyle='rgba(247,243,235,.36)';
        ctx.fillRect(0,0,w,h);
      } else if (theme.id==='paper') {
        const d=Math.sin(seconds*.8+chapter)*w*.01;
        // Paper leaves, folded corners and a semicircular cutout.
        ctx.fillStyle='#efbca5';
        ctx.beginPath(); ctx.moveTo(0,h*.44); ctx.lineTo(.06*w+d,h*.53); ctx.lineTo(0,h*.7); ctx.fill();
        ctx.fillStyle='#adb9e0';
        ctx.beginPath(); ctx.arc(w*1.045,h*.74+d,.115*w,0,Math.PI*2); ctx.fill();
        ctx.fillStyle='#dea681';
        ctx.beginPath(); ctx.moveTo(w,0); ctx.lineTo(w*.88,0); ctx.lineTo(w,w*.12); ctx.fill();
      }
    } else {
      ctx.fillStyle=theme.bg;
      ctx.fillRect(0,0,w,h);
    }
    ctx.restore();
  }
  globalThis.WrappedThemes = Object.freeze({list:Object.freeze(list),find,get,paint,paintToyboxNight});

  function seeded(idx) {
    var x = Math.sin(idx * 12.9898 + 78.233) * 43758.5453;
    return x - Math.floor(x);
  }

  function drawBgK(ctx, w, h, t, slideIdx, ptr, reduced, energy) {
    var e = Number(energy) || 0;
    var sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#131630');
    sky.addColorStop(0.45, '#2B2D5C');
    sky.addColorStop(0.78, '#9D5378');
    sky.addColorStop(1, '#F59E72');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    var px = ptr ? (ptr.x - 0.5) * 28 : 0;
    var py = ptr ? (ptr.y - 0.5) * 18 : 0;
    var shift = (slideIdx % 5) * 0.35;

    // Horizon solar glow
    var glow = ctx.createRadialGradient(w * 0.5 + px * 0.5, h * 0.72 + py * 0.4, 20, w * 0.5, h * 0.72, Math.max(w, h) * (0.65 + e * 0.08));
    glow.addColorStop(0, 'rgba(253, 214, 165, ' + (0.48 + e * 0.16).toFixed(2) + ')');
    glow.addColorStop(0.45, 'rgba(232, 121, 155, 0.24)');
    glow.addColorStop(1, 'rgba(19, 22, 48, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // Painterly glowing dusk clouds
    var clouds = [
      { x: 0.16, y: 0.80, rx: 0.30, ry: 0.13, col: 'rgba(245, 158, 114, 0.42)' },
      { x: 0.48, y: 0.86, rx: 0.36, ry: 0.15, col: 'rgba(251, 191, 146, 0.46)' },
      { x: 0.82, y: 0.78, rx: 0.32, ry: 0.14, col: 'rgba(232, 121, 155, 0.38)' },
      { x: 0.28, y: 0.64, rx: 0.24, ry: 0.09, col: 'rgba(155, 92, 140, 0.28)' },
      { x: 0.74, y: 0.60, rx: 0.26, ry: 0.10, col: 'rgba(232, 121, 155, 0.24)' }
    ];
    for (var c = 0; c < clouds.length; c++) {
      var cl = clouds[c];
      var drift = reduced ? 0 : Math.sin(t * 0.22 + c * 1.4 + shift) * (w * 0.025);
      var cx = cl.x * w + drift + px * (0.4 + c * 0.12);
      var cy = cl.y * h + py * 0.25;
      var rad = Math.max(w * cl.rx, h * cl.ry);
      var cg = ctx.createRadialGradient(cx, cy, rad * 0.1, cx, cy, rad);
      cg.addColorStop(0, cl.col);
      cg.addColorStop(1, 'rgba(43, 45, 92, 0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.ellipse(cx, cy, w * cl.rx, h * cl.ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Tilted luminous orbital ellipse
    ctx.save();
    ctx.translate(w * 0.5 + px * 0.3, h * 0.40 + py * 0.3);
    ctx.rotate(-0.28 + (slideIdx * 0.05));
    ctx.strokeStyle = 'rgba(253, 230, 196, 0.24)';
    ctx.lineWidth = Math.max(1.5, w * 0.0016);
    ctx.beginPath();
    ctx.ellipse(0, 0, Math.min(w * 0.42, 480), Math.min(h * 0.16, 150), 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(253, 230, 196, 0.11)';
    ctx.beginPath();
    ctx.ellipse(0, 0, Math.min(w * 0.48, 540), Math.min(h * 0.20, 185), 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Twinkling golden stardust in upper sky
    for (var s = 0; s < 64; s++) {
      var sx = seeded(s + 1) * w;
      var sy = seeded(s + 101) * h * 0.72;
      var sr = (0.7 + seeded(s + 201) * 1.5) * Math.max(1, w / 1200);
      var tw = reduced ? 0.75 : (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 1.8 + s * 0.9)));
      ctx.fillStyle = 'rgba(255, 240, 210, ' + (tw * 0.85).toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawBgL(ctx, w, h, t, slideIdx, ptr, reduced, energy) {
    var e = Number(energy) || 0;
    ctx.fillStyle = '#F7F3EB';
    ctx.fillRect(0, 0, w, h);

    var px = ptr ? (ptr.x - 0.5) * 24 : 0;
    var py = ptr ? (ptr.y - 0.5) * 16 : 0;
    var phase = (reduced ? 0 : t * 0.38) + slideIdx * 0.45;
    var bandW = Math.max(46, Math.min(w, h) * (0.115 + e * 0.015));

    var drawRibbon = function (color, yFrac, ampFrac, freq, phaseOff) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = bandW;
      ctx.lineCap = 'round';
      ctx.beginPath();
      var baseY = h * yFrac + py;
      for (var i = 0; i <= 24; i++) {
        var u = i / 24;
        var x = -bandW + u * (w + bandW * 2) + px * 0.35;
        var y = baseY + Math.sin(u * Math.PI * freq + phase + phaseOff) * (h * ampFrac);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    };

    // Bold sweeping borderless Swiss organic waves
    drawRibbon('rgba(232, 74, 39, 0.24)', 0.28, 0.11, 1.8, 0.2);
    drawRibbon('rgba(244, 211, 94, 0.44)', 0.34, 0.12, 2.0, 1.5);
    drawRibbon('rgba(27, 77, 255, 0.22)', 0.39, 0.10, 1.7, 2.8);

    // Secondary subtle corner wave at bottom right
    ctx.save();
    ctx.fillStyle = 'rgba(27, 77, 255, 0.09)';
    ctx.beginPath();
    ctx.arc(w * 0.92 + px * 0.4, h * 0.88 + py * 0.4, Math.min(w, h) * 0.26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(244, 211, 94, 0.22)';
    ctx.beginPath();
    ctx.arc(w * 0.08 - px * 0.3, h * 0.84 - py * 0.3, Math.min(w, h) * 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBgM(ctx, w, h, t, slideIdx, ptr, reduced, energy) {
    var e = Number(energy) || 0;
    var base = ctx.createLinearGradient(0, 0, w, h);
    base.addColorStop(0, '#F5F7F4');
    base.addColorStop(0.5, '#E8F3EE');
    base.addColorStop(1, '#DCECE4');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);

    var px = ptr ? (ptr.x - 0.5) * 20 : 0;
    var py = ptr ? (ptr.y - 0.5) * 14 : 0;
    var phase = (reduced ? 0 : t * 0.25) + slideIdx * 0.35;

    // Flowing diagonal celadon-emerald silk ribbons
    var drawSilk = function (x0, y0, x1, y1, width, colStart, colEnd, amp) {
      ctx.save();
      var grad = ctx.createLinearGradient(x0, y0, x1, y1);
      grad.addColorStop(0, colStart);
      grad.addColorStop(0.5, colEnd);
      grad.addColorStop(1, 'rgba(110, 195, 178, 0.04)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (var i = 0; i <= 20; i++) {
        var u = i / 20;
        var wave = Math.sin(u * Math.PI * 2 + phase) * amp;
        var sx = x0 + (x1 - x0) * u + wave + px * 0.4;
        var sy = y0 + (y1 - y0) * u - wave * 0.5 + py * 0.3;
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
      ctx.restore();
    };

    drawSilk(w * 1.05, h * -0.05, w * -0.08, h * 1.05, Math.min(w, h) * (0.16 + e * 0.02), 'rgba(42, 123, 118, 0.22)', 'rgba(110, 195, 178, 0.30)', 36);
    drawSilk(w * 1.12, h * 0.12, w * 0.02, h * 1.12, Math.min(w, h) * (0.10 + e * 0.015), 'rgba(42, 123, 118, 0.16)', 'rgba(110, 195, 178, 0.22)', -28);

    // Subtle champagne-gold silk shimmer dust
    for (var i = 0; i < 42; i++) {
      var u = seeded(i + 31);
      var gx = w * (1.0 - u) + (seeded(i + 71) - 0.5) * w * 0.16 + px * 0.25;
      var gy = h * u + (seeded(i + 91) - 0.5) * h * 0.14 + py * 0.25;
      var gr = 1.0 + seeded(i + 131) * 1.8;
      var alpha = reduced ? 0.5 : (0.28 + 0.48 * (0.5 + 0.5 * Math.sin(t * 1.5 + i)));
      ctx.fillStyle = 'rgba(212, 168, 83, ' + alpha.toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(gx, gy, gr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawBgN(ctx, w, h, t, slideIdx, ptr, reduced, energy) {
    var e = Number(energy) || 0;
    ctx.fillStyle = '#F8F5F0';
    ctx.fillRect(0, 0, w, h);

    var px = ptr ? (ptr.x - 0.5) * 20 : 0;
    var py = ptr ? (ptr.y - 0.5) * 16 : 0;
    var drift = reduced ? 0 : Math.sin(t * 0.2 + slideIdx * 0.4) * (18 + e * 12);

    // Soft architectural sunlit warm shadow wash (zero harsh lines)
    var sun1 = ctx.createRadialGradient(w * 0.2 + drift + px, h * 0.15 + py, 10, w * 0.2, h * 0.15, Math.max(w, h) * 0.55);
    sun1.addColorStop(0, 'rgba(230, 164, 139, 0.20)');
    sun1.addColorStop(1, 'rgba(248, 245, 240, 0)');
    ctx.fillStyle = sun1;
    ctx.fillRect(0, 0, w, h);

    var sun2 = ctx.createRadialGradient(w * 0.85 - drift, h * 0.82, 10, w * 0.85, h * 0.82, Math.max(w, h) * 0.52);
    sun2.addColorStop(0, 'rgba(206, 220, 210, 0.34)');
    sun2.addColorStop(1, 'rgba(248, 245, 240, 0)');
    ctx.fillStyle = sun2;
    ctx.fillRect(0, 0, w, h);

    // Subtle tactile art-paper fiber specks
    for (var i = 0; i < 110; i++) {
      var fx = seeded(i + 401) * w;
      var fy = seeded(i + 501) * h;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(23, 43, 36, 0.03)' : 'rgba(180, 130, 100, 0.035)';
      ctx.fillRect(fx, fy, 2, 1.5);
    }
  }

  function drawSparkle(ctx, x, y, r, color, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x + r * 0.14, y - r * 0.14, x + r, y);
    ctx.quadraticCurveTo(x + r * 0.14, y + r * 0.14, x, y + r);
    ctx.quadraticCurveTo(x - r * 0.14, y + r * 0.14, x - r, y);
    ctx.quadraticCurveTo(x - r * 0.14, y - r * 0.14, x, y - r);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawCornerTicks(ctx, w, h, color) {
    var minDim = Math.min(w, h);
    var m = Math.max(14, Math.round(minDim * 0.032));
    var arm = Math.max(9, Math.round(minDim * 0.018));
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.2, minDim * 0.0018);
    ctx.lineCap = 'square';
    ctx.beginPath();
    // Top-left
    ctx.moveTo(m, m + arm); ctx.lineTo(m, m); ctx.lineTo(m + arm, m);
    // Top-right
    ctx.moveTo(w - m - arm, m); ctx.lineTo(w - m, m); ctx.lineTo(w - m, m + arm);
    // Bottom-left
    ctx.moveTo(m, h - m - arm); ctx.lineTo(m, h - m); ctx.lineTo(m + arm, h - m);
    // Bottom-right
    ctx.moveTo(w - m - arm, h - m); ctx.lineTo(w - m, h - m); ctx.lineTo(w - m, h - m - arm);
    ctx.stroke();
    ctx.restore();
  }

  function drawBgO(ctx, w, h, t, slideIdx, ptr, reduced, energy) {
    var sec = Number(t) || 0;
    var ch = Number(slideIdx) || 0;
    var e = Number(energy) || 0;
    var minDim = Math.min(w, h);

    // Crisp cream editorial paper base
    ctx.fillStyle = '#faf7f0';
    ctx.fillRect(0, 0, w, h);

    var px = ptr ? (ptr.x - 0.5) * 14 : 0;
    var py = ptr ? (ptr.y - 0.5) * 10 : 0;

    // Ultra-soft warm editorial corner washes keeping paper center crisp
    var warmWash = ctx.createRadialGradient(w * 0.88 + px, h * 0.12 + py, 10, w * 0.88, h * 0.12, Math.max(w, h) * 0.45);
    warmWash.addColorStop(0, 'rgba(255, 216, 89, 0.09)');
    warmWash.addColorStop(1, 'rgba(250, 247, 240, 0)');
    ctx.fillStyle = warmWash;
    ctx.fillRect(0, 0, w, h);

    var coolWash = ctx.createRadialGradient(w * 0.12 - px, h * 0.88 - py, 10, w * 0.12, h * 0.88, Math.max(w, h) * 0.42);
    coolWash.addColorStop(0, 'rgba(109, 92, 231, 0.055)');
    coolWash.addColorStop(1, 'rgba(250, 247, 240, 0)');
    ctx.fillStyle = coolWash;
    ctx.fillRect(0, 0, w, h);

    // Delicate notebook dot grid (#e0d8c8)
    var step = Math.max(20, Math.min(34, Math.round(minDim / 26)));
    var cols = Math.max(1, Math.floor((w - step) / step));
    var rows = Math.max(1, Math.floor((h - step) / step));
    var ox = (w - cols * step) * 0.5;
    var oy = (h - rows * step) * 0.5;
    var dotR = Math.max(1.05, step * 0.048);

    ctx.fillStyle = '#e0d8c8';
    ctx.beginPath();
    for (var gy = 0; gy <= rows; gy++) {
      var dy = oy + gy * step;
      for (var gx = 0; gx <= cols; gx++) {
        var dx = ox + gx * step;
        ctx.moveTo(dx + dotR, dy);
        ctx.arc(dx, dy, dotR, 0, Math.PI * 2);
      }
    }
    ctx.fill();

    // Subtle cobalt editorial corner registration ticks
    drawCornerTicks(ctx, w, h, 'rgba(35, 56, 168, 0.26)');

    // Tiny pastel sparkle accents tucked near margins (gentle shift when motion enabled)
    var sparkles = [
      { x: 0.075, y: 0.14, r: 0.011, col: '#ffd859', phase: 0.2 },
      { x: 0.925, y: 0.19, r: 0.012, col: '#ff7aa2', phase: 1.5 },
      { x: 0.905, y: 0.82, r: 0.010, col: '#6d5ce7', phase: 2.7 },
      { x: 0.085, y: 0.85, r: 0.011, col: '#2b95d6', phase: 3.9 },
      { x: 0.86, y: 0.075, r: 0.008, col: '#2338a8', phase: 4.8 },
      { x: 0.14, y: 0.08, r: 0.008, col: '#ffaa4c', phase: 5.6 }
    ];
    for (var s = 0; s < sparkles.length; s++) {
      var sp = sparkles[s];
      var driftX = reduced ? 0 : Math.sin(sec * 0.7 + sp.phase + ch * 0.6) * 3.5;
      var driftY = reduced ? 0 : Math.cos(sec * 0.55 + sp.phase) * 3.0;
      var pulse = reduced ? 0.62 : (0.42 + 0.34 * (0.5 + 0.5 * Math.sin(sec * 1.4 + sp.phase)) + e * 0.14);
      var sr = Math.max(4.5, minDim * sp.r) * (1 + (reduced ? 0 : e * 0.12));
      drawSparkle(ctx, w * sp.x + driftX + px * 0.25, h * sp.y + driftY + py * 0.25, sr, sp.col, Math.min(0.88, pulse));
    }
  }

  function paintToyboxNight(ctx, w, h, seconds, chapter, energy, reduced) {
    var sec = Number(seconds) || 0;
    var ch = Number(chapter) || 0;
    var e = Number(energy) || 0;
    var isReduced = Boolean(reduced);
    var minDim = Math.min(w, h);

    ctx.save();
    // Pure cobalt starry night vertical gradient (#18267f -> #2940c4)
    var sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#18267f');
    sky.addColorStop(0.55, '#2133a3');
    sky.addColorStop(1, '#2940c4');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Subtle upper-left violet nebula depth
    var aura = ctx.createRadialGradient(w * 0.22, h * 0.18, 12, w * 0.22, h * 0.18, Math.max(w, h) * 0.52);
    aura.addColorStop(0, 'rgba(109, 92, 231, 0.22)');
    aura.addColorStop(1, 'rgba(24, 38, 127, 0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, w, h);

    // Soft pastel horizon glow preserving high contrast for light typography
    var horizon = ctx.createRadialGradient(w * 0.5, h * 0.86, 16, w * 0.5, h * 0.86, Math.max(w, h) * (0.58 + e * 0.06));
    horizon.addColorStop(0, 'rgba(255, 176, 148, ' + (0.20 + e * 0.06).toFixed(2) + ')');
    horizon.addColorStop(0.45, 'rgba(240, 94, 154, 0.10)');
    horizon.addColorStop(1, 'rgba(41, 64, 196, 0)');
    ctx.fillStyle = horizon;
    ctx.fillRect(0, 0, w, h);

    // Twinkling pastel starfield
    var starColors = ['#fff7d6', '#ffd859', '#ffbad4', '#b8dcff'];
    for (var s = 0; s < 52; s++) {
      var sx = seeded(s + 611) * w;
      var sy = seeded(s + 719) * h * 0.82;
      var sr = (0.75 + seeded(s + 823) * 1.45) * Math.max(0.95, minDim / 720);
      var tw = isReduced ? 0.68 : (0.32 + 0.64 * (0.5 + 0.5 * Math.sin(sec * 1.7 + s * 1.07 + ch * 0.8)));
      ctx.save();
      ctx.globalAlpha = Math.min(0.92, tw);
      ctx.fillStyle = starColors[s % starColors.length];
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Crisp 4-point pastel accent sparkles in upper night sky
    var heroStars = [
      { x: 0.12, y: 0.12, r: 0.011, col: '#ffd859', p: 0.4 },
      { x: 0.88, y: 0.15, r: 0.012, col: '#fff7d6', p: 1.6 },
      { x: 0.80, y: 0.07, r: 0.008, col: '#ffbad4', p: 2.5 },
      { x: 0.20, y: 0.28, r: 0.009, col: '#b8dcff', p: 3.4 },
      { x: 0.91, y: 0.34, r: 0.008, col: '#ffd859', p: 4.3 },
      { x: 0.09, y: 0.42, r: 0.008, col: '#ffbad4', p: 5.2 }
    ];
    for (var k = 0; k < heroStars.length; k++) {
      var hs = heroStars[k];
      var ha = isReduced ? 0.72 : (0.44 + 0.44 * (0.5 + 0.5 * Math.sin(sec * 1.5 + hs.p + ch * 0.5)));
      var hrad = Math.max(4, minDim * hs.r) * (1 + (isReduced ? 0 : e * 0.14));
      drawSparkle(ctx, w * hs.x, h * hs.y, hrad, hs.col, Math.min(0.92, ha));
    }

    // Subtle cream editorial corner registration ticks
    drawCornerTicks(ctx, w, h, 'rgba(250, 247, 240, 0.20)');
    ctx.restore();
  }
})();
