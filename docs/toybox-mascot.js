// Glossy 3D-lit vinyl blind-box space-cat mascot ("Harzva") for Context Wrapped.
// Pure zero-dependency Canvas2D module. Zero external images or network calls.
(() => {
  'use strict';

  const TAU = Math.PI * 2;
  const KAPPA = 0.5522847498;
  const POSES = Object.freeze([
    'pillar', 'watering', 'cloud', 'rooftop', 'peek', 'cheer',
    'magnify', 'artist', 'sleepy', 'reading', 'megaphone', 'toolbox'
  ]);
  const POSE_SET = new Set(POSES);

  // Pearl-lavender vinyl space-suit palette (zero dark/army/olive green anywhere).
  const PAL = Object.freeze({
    pearlTop: '#ffffff',
    pearlHi: '#f8f4ff',
    pearlMid: '#dfd6f0',
    pearlShade: '#b9aad8',
    pearlDeep: '#9483bc',
    rimWarm: 'rgba(255, 224, 206, 0.62)',
    rimCool: 'rgba(182, 226, 255, 0.46)',
    outline: 'rgba(88, 74, 130, 0.34)',
    outlineSoft: 'rgba(88, 74, 130, 0.20)',
    ao: 'rgba(54, 41, 96, 0.24)',
    aoDeep: 'rgba(42, 31, 82, 0.36)',
    visorDark: '#171636',
    visorMid: '#242154',
    visorGlow: '#363078',
    visorRimBot: 'rgba(154, 212, 255, 0.34)',
    earPinkHi: '#ffc2d6',
    earPinkMid: '#ff8bb2',
    earPinkDeep: '#dc5a88',
    blush: 'rgba(255, 118, 162, 0.72)',
    blushEdge: 'rgba(255, 118, 162, 0)',
    nose: '#ff89b2',
    mouth: '#fff2f8',
    soleTop: '#675c9c',
    soleBot: '#433a72',
    badgeBg: '#fffdf9',
    badgeBorder: '#cfc3e6',
    coral: '#ff6f9c',
    sky: '#56b4ff',
    skyLight: '#d8f4ff',
    goldLight: '#fff7cc',
    goldMid: '#ffd859',
    goldDeep: '#f09c2b',
    lavender: '#b58cff',
    cloudTop: '#ffffff',
    cloudMid: '#eef4ff',
    cloudShade: '#cfdcf8',
    cloudEdge: 'rgba(146, 168, 220, 0.44)'
  });

  function num(v, fallback) {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }

  function addStop(grad, offset, color) {
    if (grad && typeof grad.addColorStop === 'function') {
      grad.addColorStop(offset, color);
    }
    return grad;
  }

  function radial(ctx, x0, y0, r0, x1, y1, r1, stops) {
    const g = ctx.createRadialGradient(x0, y0, Math.max(0, r0), x1, y1, Math.max(0.001, r1));
    for (let i = 0; i < stops.length; i++) {
      addStop(g, stops[i][0], stops[i][1]);
    }
    return g;
  }

  function linear(ctx, x0, y0, x1, y1, stops) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    for (let i = 0; i < stops.length; i++) {
      addStop(g, stops[i][0], stops[i][1]);
    }
    return g;
  }

  // Mock-safe ellipse path (uses ctx.ellipse when present, else 4-bezier fallback).
  function ellipsePath(ctx, cx, cy, rx, ry, rot = 0) {
    if (typeof ctx.ellipse === 'function') {
      ctx.ellipse(cx, cy, Math.max(0.01, rx), Math.max(0.01, ry), rot, 0, TAU);
      return;
    }
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    const ox = rx * KAPPA;
    const oy = ry * KAPPA;
    const tx = (x, y) => cx + x * cos - y * sin;
    const ty = (x, y) => cy + x * sin + y * cos;
    ctx.moveTo(tx(0, -ry), ty(0, -ry));
    ctx.bezierCurveTo(tx(ox, -ry), ty(ox, -ry), tx(rx, -oy), ty(rx, -oy), tx(rx, 0), ty(rx, 0));
    ctx.bezierCurveTo(tx(rx, oy), ty(rx, oy), tx(ox, ry), ty(ox, ry), tx(0, ry), ty(0, ry));
    ctx.bezierCurveTo(tx(-ox, ry), ty(-ox, ry), tx(-rx, oy), ty(-rx, oy), tx(-rx, 0), ty(-rx, 0));
    ctx.bezierCurveTo(tx(-rx, -oy), ty(-rx, -oy), tx(-ox, -ry), ty(-ox, -ry), tx(0, -ry), ty(0, -ry));
    ctx.closePath();
  }

  // Mock-safe rounded rectangle path.
  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(Math.max(0, r), w / 2, h / 2);
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  function star4Path(ctx, cx, cy, rOuter, rInner) {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 - Math.PI / 2;
      const r = i % 2 === 0 ? rOuter : rInner;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function drawSparkle(ctx, x, y, r, color, glowColor) {
    ctx.save();
    if (glowColor) {
      ctx.fillStyle = radial(ctx, x, y, 0, x, y, r * 2.1, [
        [0, glowColor],
        [1, 'rgba(255, 216, 89, 0)']
      ]);
      ctx.beginPath();
      ctx.arc(x, y, r * 2.1, 0, TAU);
      ctx.fill();
    }
    star4Path(ctx, x, y, r, r * 0.34);
    ctx.fillStyle = color;
    ctx.fill();
    star4Path(ctx, x, y, r * 0.48, r * 0.18);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();
  }

  function drawGroundShadow(ctx, x, y, rx, ry, alpha = 0.28) {
    ctx.save();
    ctx.fillStyle = radial(ctx, x, y, 0, x, y, rx, [
      [0, `rgba(38, 28, 78, ${alpha.toFixed(3)})`],
      [0.55, `rgba(48, 36, 94, ${(alpha * 0.45).toFixed(3)})`],
      [1, 'rgba(48, 36, 94, 0)']
    ]);
    ctx.beginPath();
    ellipsePath(ctx, x, y, rx, ry, 0);
    ctx.fill();
    ctx.restore();
  }

  // Glossy vinyl limb (arm/paw) drawn from shoulder (0,0) downwards to (0, len).
  function drawVinylArm(ctx, x, y, angle, len, radius, accent, showPad) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    // Shoulder cuff ring
    ctx.beginPath();
    ellipsePath(ctx, 0, 2, radius * 1.1, radius * 0.54, 0);
    ctx.fillStyle = linear(ctx, -radius, 0, radius, 0, [
      [0, '#f4eeff'],
      [0.55, '#dacdf1'],
      [1, '#b1a0d6']
    ]);
    ctx.fill();

    // Plump tapered capsule arm
    const rTop = radius * 0.88;
    const rTip = radius * 1.06;
    ctx.beginPath();
    ctx.moveTo(-rTop, 2);
    ctx.bezierCurveTo(-rTop * 1.08, len * 0.45, -rTip * 1.08, len * 0.88, 0, len + rTip * 0.55);
    ctx.bezierCurveTo(rTip * 1.08, len * 0.88, rTop * 1.08, len * 0.45, rTop, 2);
    ctx.closePath();

    ctx.fillStyle = radial(ctx, -rTop * 0.55, len * 0.25, 1, 2, len * 0.55, len + rTip, [
      [0, PAL.pearlTop],
      [0.42, PAL.pearlHi],
      [0.78, PAL.pearlMid],
      [1, PAL.pearlShade]
    ]);
    ctx.fill();
    ctx.strokeStyle = PAL.outline;
    ctx.lineWidth = 1.25;
    ctx.stroke();

    // Wrist accent band
    ctx.beginPath();
    ctx.moveTo(-rTip * 0.78, len * 0.65);
    ctx.quadraticCurveTo(0, len * 0.75, rTip * 0.78, len * 0.65);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Glossy specular pill highlight on outer arm
    ctx.beginPath();
    ellipsePath(ctx, -rTop * 0.42, len * 0.42, rTop * 0.25, len * 0.24, -0.1);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.fill();

    // Optional cute pink paw pad hint when paw faces viewer
    if (showPad) {
      ctx.beginPath();
      ellipsePath(ctx, 0, len + 0.4, rTip * 0.44, rTip * 0.35, 0);
      ctx.fillStyle = 'rgba(255, 142, 180, 0.74)';
      ctx.fill();
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.arc(i * rTip * 0.33, len - rTip * 0.30 + Math.abs(i) * 1.15, rTip * 0.145, 0, TAU);
        ctx.fillStyle = 'rgba(255, 142, 180, 0.72)';
        ctx.fill();
      }
    }

    ctx.restore();
  }

  // Glossy vinyl rounded boot with pastel-indigo sole & specular shine.
  function drawVinylBoot(ctx, x, y, rot, accent, scaleX = 1, scaleY = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(scaleX, scaleY);

    // Boot shadow crease under ankle
    ctx.beginPath();
    ellipsePath(ctx, 0, -10, 12.5, 4.5, 0);
    ctx.fillStyle = PAL.ao;
    ctx.fill();

    // Plump rounded boot body
    ctx.beginPath();
    ctx.moveTo(-11.5, -11);
    ctx.bezierCurveTo(-13, -2, -16, 4, -14.5, 10.5);
    ctx.bezierCurveTo(-12.5, 15.5, 12.5, 15.5, 14.5, 10.5);
    ctx.bezierCurveTo(16, 4, 13, -2, 11.5, -11);
    ctx.closePath();

    ctx.fillStyle = radial(ctx, -5, -4, 1, 2, 4, 22, [
      [0, PAL.pearlTop],
      [0.45, PAL.pearlHi],
      [0.8, PAL.pearlMid],
      [1, PAL.pearlShade]
    ]);
    ctx.fill();
    ctx.strokeStyle = PAL.outline;
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // Boot sole
    ctx.beginPath();
    ctx.moveTo(-14.2, 8.2);
    ctx.quadraticCurveTo(0, 11.4, 14.2, 8.2);
    ctx.bezierCurveTo(14.5, 13.8, 9, 15.6, 0, 15.6);
    ctx.bezierCurveTo(-9, 15.6, -14.5, 13.8, -14.2, 8.2);
    ctx.closePath();
    ctx.fillStyle = linear(ctx, 0, 8, 0, 16, [
      [0, PAL.soleTop],
      [1, PAL.soleBot]
    ]);
    ctx.fill();

    // Accent trim line above sole
    ctx.beginPath();
    ctx.moveTo(-13.2, 7.2);
    ctx.quadraticCurveTo(0, 10.2, 13.2, 7.2);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.1;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Glossy toe highlight
    ctx.beginPath();
    ellipsePath(ctx, -5.2, 0.5, 4.6, 2.5, -0.35);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fill();

    ctx.restore();
  }

  // Forward-facing seated vinyl leg + upturned sole with cute paw-tread for 'rooftop' pose!
  function drawSeatedBoot(ctx, x, y, side, kick, accent) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(side * 0.24 + kick * 0.35);

    // Chubby seated thigh/leg tube extending forward
    ctx.beginPath();
    ellipsePath(ctx, -side * 4, -7, 13.5, 11.5, side * 0.25);
    ctx.fillStyle = radial(ctx, -side * 7, -11, 1, -side * 2, -6, 16, [
      [0, PAL.pearlTop],
      [0.45, PAL.pearlHi],
      [0.82, PAL.pearlMid],
      [1, PAL.pearlShade]
    ]);
    ctx.fill();
    ctx.strokeStyle = PAL.outline;
    ctx.lineWidth = 1.25;
    ctx.stroke();

    // Accent ankle cuff ring
    ctx.beginPath();
    ellipsePath(ctx, 0, 3, 13.8, 11.6, 0);
    ctx.fillStyle = radial(ctx, -3, -2, 1, 0, 3, 15, [
      [0, PAL.pearlTop],
      [0.55, PAL.pearlMid],
      [1, PAL.pearlShade]
    ]);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Upturned rounded indigo boot sole facing viewer!
    ctx.beginPath();
    ellipsePath(ctx, 0, 4.2, 11.6, 9.6, 0);
    ctx.fillStyle = linear(ctx, 0, -6, 0, 14, [
      [0, PAL.soleTop],
      [1, PAL.soleBot]
    ]);
    ctx.fill();

    // Adorable pastel pink paw-pad tread embossed on boot sole
    ctx.beginPath();
    ellipsePath(ctx, 0, 6.2, 4.6, 3.4, 0);
    ctx.fillStyle = '#ff9ec0';
    ctx.fill();
    for (const [tx, ty] of [[-4.4, 1.5], [0, 0.1], [4.4, 1.5]]) {
      ctx.beginPath();
      ctx.arc(tx, ty, 1.75, 0, TAU);
      ctx.fillStyle = '#ffb5d0';
      ctx.fill();
    }

    // Specular rim dot on boot cuff
    ctx.beginPath();
    ellipsePath(ctx, -6.5, -5.2, 3.6, 1.8, -0.4);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fill();

    ctx.restore();
  }

  // Cute curled pearl-white space-cat tail peeking behind torso.
  function drawCatTail(ctx, baseX, baseY, wag, accent) {
    ctx.save();
    ctx.translate(baseX, baseY);
    ctx.rotate(wag);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Outer subtle contour stroke
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(18, 4, 30, -8, 27, -23);
    ctx.bezierCurveTo(25, -31, 17, -33, 15, -26);
    ctx.strokeStyle = PAL.outline;
    ctx.lineWidth = 13.4;
    ctx.stroke();

    // Shadow under-stroke
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(18, 4, 30, -8, 27, -23);
    ctx.bezierCurveTo(25, -31, 17, -33, 15, -26);
    ctx.strokeStyle = PAL.pearlShade;
    ctx.lineWidth = 11.4;
    ctx.stroke();

    // Main pearl fill stroke
    ctx.beginPath();
    ctx.moveTo(0, -0.8);
    ctx.bezierCurveTo(17.5, 3, 29, -8.5, 26.2, -23);
    ctx.bezierCurveTo(24.5, -30.5, 17.5, -32.2, 15.2, -26);
    ctx.strokeStyle = linear(ctx, 0, 0, 28, -30, [
      [0, PAL.pearlMid],
      [0.55, PAL.pearlHi],
      [1, PAL.pearlTop]
    ]);
    ctx.lineWidth = 9.0;
    ctx.stroke();

    // Cute dipped accent tip orb
    ctx.beginPath();
    ctx.arc(15.2, -26.2, 5.4, 0, TAU);
    ctx.fillStyle = radial(ctx, 13.6, -28, 0.6, 15.2, -26.2, 5.8, [
      [0, '#fff9db'],
      [0.55, accent],
      [1, '#e58e2b']
    ]);
    ctx.fill();

    // Glossy specular stripe along curve
    ctx.beginPath();
    ctx.moveTo(8, -1.5);
    ctx.bezierCurveTo(19, -2, 24.5, -10, 23.5, -19.5);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    ctx.restore();
  }

  // Mini backpack peeking cleanly behind torso shoulders.
  function drawBackpack(ctx, yOffset) {
    ctx.save();
    ctx.beginPath();
    roundRectPath(ctx, -31, yOffset - 2, 62, 34, 14);
    ctx.fillStyle = linear(ctx, -31, yOffset, 31, yOffset + 32, [
      [0, '#e3daf5'],
      [0.5, '#c8bae4'],
      [1, '#a796cc']
    ]);
    ctx.fill();
    ctx.strokeStyle = PAL.outlineSoft;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  }

  // Plump chibi space-suit torso + collar ring + chest badge sticker patch.
  function drawTorso(ctx, yTop, accent, options = {}) {
    const { tilt = 0, showBelt = true } = options;
    ctx.save();
    ctx.translate(0, yTop);
    ctx.rotate(tilt);

    // Chubby pear-shaped vinyl torso
    ctx.beginPath();
    ctx.moveTo(-21, 0);
    ctx.bezierCurveTo(-29, 12, -31, 34, -24, 46);
    ctx.bezierCurveTo(-18, 53, 18, 53, 24, 46);
    ctx.bezierCurveTo(31, 34, 29, 12, 21, 0);
    ctx.closePath();

    ctx.fillStyle = radial(ctx, -10, 12, 2, 3, 24, 42, [
      [0, PAL.pearlTop],
      [0.42, PAL.pearlHi],
      [0.78, PAL.pearlMid],
      [1, PAL.pearlShade]
    ]);
    ctx.fill();

    // Warm rim bounce highlight + chin AO inside torso clip
    ctx.save();
    ctx.clip();
    ctx.beginPath();
    ctx.arc(17, 36, 26, 0, TAU);
    ctx.strokeStyle = PAL.rimWarm;
    ctx.lineWidth = 5;
    ctx.stroke();

    ctx.beginPath();
    ellipsePath(ctx, 0, 5, 25, 11.5, 0);
    ctx.fillStyle = radial(ctx, 0, 4, 2, 0, 5, 25, [
      [0, PAL.aoDeep],
      [0.65, PAL.ao],
      [1, 'rgba(54, 41, 96, 0)']
    ]);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = PAL.outline;
    ctx.lineWidth = 1.35;
    ctx.stroke();

    // Subtle specular highlight on left shoulder chest
    ctx.beginPath();
    ellipsePath(ctx, -15.5, 18, 4.8, 9.5, 0.25);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
    ctx.fill();

    // Waist seam & cute center buckle
    if (showBelt) {
      ctx.beginPath();
      ctx.moveTo(-24.8, 36.2);
      ctx.quadraticCurveTo(0, 41.2, 24.8, 36.2);
      ctx.strokeStyle = '#c5b7e2';
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.stroke();

      ctx.beginPath();
      roundRectPath(ctx, -6.8, 35.0, 13.6, 6.8, 3.2);
      ctx.fillStyle = linear(ctx, -6, 35, 6, 42, [
        [0, PAL.goldLight],
        [0.5, accent],
        [1, PAL.goldDeep]
      ]);
      ctx.fill();
      ctx.strokeStyle = 'rgba(130, 82, 24, 0.28)';
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }

    // Crisp chest badge sticker patch with colorful geometric marks
    ctx.save();
    ctx.translate(1.2, 16.5);
    ctx.rotate(-0.035);
    ctx.beginPath();
    roundRectPath(ctx, -13.2, -7.5, 26.4, 15.8, 5.2);
    ctx.fillStyle = PAL.badgeBg;
    ctx.fill();
    ctx.strokeStyle = PAL.badgeBorder;
    ctx.lineWidth = 1.25;
    ctx.stroke();

    // Geometric mark 1: coral circle
    ctx.beginPath();
    ctx.arc(-7.4, 0.4, 2.8, 0, TAU);
    ctx.fillStyle = PAL.coral;
    ctx.fill();

    // Geometric mark 2: sunny yellow 4-point star
    star4Path(ctx, -0.2, 0.3, 4.3, 1.75);
    ctx.fillStyle = accent;
    ctx.fill();

    // Geometric mark 3: cobalt-sky mini pill bar
    ctx.beginPath();
    roundRectPath(ctx, 5.0, -3.0, 5.4, 6.6, 2.5);
    ctx.fillStyle = PAL.sky;
    ctx.fill();
    ctx.restore();

    // Metallic-gold + pearl collar ring
    ctx.beginPath();
    ellipsePath(ctx, 0, 1.8, 22.8, 7.6, 0);
    ctx.fillStyle = linear(ctx, -23, 0, 23, 4, [
      [0, '#f4edff'],
      [0.25, '#ffffff'],
      [0.65, '#d5c7ee'],
      [1, '#ad9cd2']
    ]);
    ctx.fill();
    ctx.strokeStyle = PAL.outline;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Golden accent collar strip
    ctx.beginPath();
    ctx.moveTo(-18.5, 4.2);
    ctx.quadraticCurveTo(0, 9.6, 18.5, 4.2);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Tiny twin rivets on collar
    for (const rx of [-12.5, 12.5]) {
      ctx.beginPath();
      ctx.arc(rx, 5.2, 1.65, 0, TAU);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }

    ctx.restore();
  }

  // Expressive glowing eyes inside the dark indigo visor screen.
  function drawVisorEyes(ctx, eyeMode, accent, t, reduced) {
    const blink = reduced ? 1 : (Math.sin(t * 0.9) > 0.985 ? 0.16 : 1);
    const twinkle = reduced ? 1 : 0.92 + Math.sin(t * 4.2) * 0.1;

    for (const side of [-1, 1]) {
      const ex = side * 17.5;
      const ey = -1.5;
      ctx.save();
      ctx.translate(ex, ey);

      if (eyeMode === 'happy') {
        // Warm luminous soft aura behind happy arc
        ctx.fillStyle = radial(ctx, 0, 0, 0, 0, 0, 13.5, [
          [0, 'rgba(255, 232, 148, 0.45)'],
          [1, 'rgba(255, 232, 148, 0)']
        ]);
        ctx.beginPath();
        ctx.arc(0, 0, 13.5, 0, TAU);
        ctx.fill();

        // Crisp glowing smiling ^ arc
        ctx.beginPath();
        ctx.moveTo(-7.8, 3.2);
        ctx.quadraticCurveTo(0, -7.8, 7.8, 3.2);
        ctx.strokeStyle = accent;
        ctx.lineWidth = 5.4;
        ctx.lineCap = 'round';
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(-7.2, 2.8);
        ctx.quadraticCurveTo(0, -7.0, 7.2, 2.8);
        ctx.strokeStyle = '#fffcf0';
        ctx.lineWidth = 2.7;
        ctx.lineCap = 'round';
        ctx.stroke();

        // Tiny joyous sparkle near outer eye corner
        star4Path(ctx, side * 9.5, -5.8, 2.9 * twinkle, 1.05 * twinkle);
        ctx.fillStyle = '#fff7d6';
        ctx.fill();
      } else if (eyeMode === 'sleepy') {
        // Calm drowsy gentle downward-curved sleeping arc eyes
        ctx.fillStyle = radial(ctx, 0, 1, 0, 0, 1, 13, [
          [0, 'rgba(255, 224, 152, 0.36)'],
          [1, 'rgba(255, 224, 152, 0)']
        ]);
        ctx.beginPath();
        ctx.arc(0, 1, 13, 0, TAU);
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(-7.6, -1.2);
        ctx.quadraticCurveTo(0, 6.8, 7.6, -1.2);
        ctx.strokeStyle = accent;
        ctx.lineWidth = 4.6;
        ctx.lineCap = 'round';
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(-7.0, -0.9);
        ctx.quadraticCurveTo(0, 5.9, 7.0, -0.9);
        ctx.strokeStyle = '#fff9e8';
        ctx.lineWidth = 2.3;
        ctx.lineCap = 'round';
        ctx.stroke();

        // Tiny soft outer eyelash tick
        ctx.beginPath();
        ctx.moveTo(side * 6.8, -0.8);
        ctx.lineTo(side * 9.4, -2.2);
        ctx.strokeStyle = '#ffdf9e';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      } else if (eyeMode === 'focus') {
        ctx.scale(1, blink);
        // Glossy cosmic-kawaii doll eyes with luminous pastel lower crescent & star catchlight
        ctx.fillStyle = radial(ctx, 0, 0, 1, 0, 0, 14.5, [
          [0, 'rgba(138, 212, 255, 0.50)'],
          [1, 'rgba(138, 212, 255, 0)']
        ]);
        ctx.beginPath();
        ctx.arc(0, 0, 14.5, 0, TAU);
        ctx.fill();

        // Bright outer iris ring
        ctx.beginPath();
        ellipsePath(ctx, 0, 0.4, 7.6, 8.8, 0);
        ctx.fillStyle = linear(ctx, 0, -8, 0, 9, [
          [0, '#493c96'],
          [0.52, '#5e88ff'],
          [1, '#a9ebff']
        ]);
        ctx.fill();

        // Deep cosmic pupil
        ctx.beginPath();
        ellipsePath(ctx, 0, -0.4, 5.1, 5.8, 0);
        ctx.fillStyle = '#1b1947';
        ctx.fill();

        // Luminous lower sky crescent bounce
        ctx.beginPath();
        ctx.arc(0, 2.4, 5.2, 0.25, Math.PI - 0.25);
        ctx.strokeStyle = '#c8f5ff';
        ctx.lineWidth = 2.0;
        ctx.lineCap = 'round';
        ctx.stroke();

        // Big sparkling upper-left star catchlight
        star4Path(ctx, -2.5, -3.2, 3.6, 1.6);
        ctx.fillStyle = '#ffffff';
        ctx.fill();

        // Secondary mini catchlight dot
        ctx.beginPath();
        ctx.arc(2.8, 2.6, 1.4, 0, TAU);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
      } else {
        // Default 'star': radiant blind-box glowing golden star eyes!
        ctx.scale(1, blink);

        // Soft golden halo bloom
        ctx.fillStyle = radial(ctx, 0, 0, 1, 0, 0, 15.8, [
          [0, 'rgba(255, 226, 118, 0.60)'],
          [0.55, 'rgba(255, 190, 92, 0.24)'],
          [1, 'rgba(255, 190, 92, 0)']
        ]);
        ctx.beginPath();
        ctx.arc(0, 0, 15.8, 0, TAU);
        ctx.fill();

        // Outer golden 4-point star
        star4Path(ctx, 0, 0, 10.8 * twinkle, 4.4 * twinkle);
        ctx.fillStyle = accent;
        ctx.fill();

        // Inner cream-white glowing star core
        star4Path(ctx, 0, 0, 6.9 * twinkle, 2.75 * twinkle);
        ctx.fillStyle = '#fffdf2';
        ctx.fill();

        // Tiny sparkling companion dot
        ctx.beginPath();
        ctx.arc(-5.6, -5.6, 1.65, 0, TAU);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
      }

      ctx.restore();
    }
  }

  // Glossy 3D-lit space-cat helmet head with unmistakably perky cat ears, side antenna,
  // dark indigo visor, expressive face & translucent glass dome rim reflections.
  function drawHelmetHead(ctx, x, y, tilt, accent, eyeMode, t, reduced) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);

    const antSway = reduced ? 0 : Math.sin(t * 2.6) * 0.08;

    // 1. Side ear-com antenna (right side)
    ctx.save();
    ctx.translate(44, -2);
    ctx.rotate(0.18 + antSway);
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.quadraticCurveTo(5, -22, 10, -30);
    ctx.strokeStyle = '#c5b8e3';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Glowing antenna star-bead tip
    ctx.fillStyle = radial(ctx, 10, -31, 0, 10, -31, 10.8, [
      [0, 'rgba(255, 216, 89, 0.68)'],
      [1, 'rgba(255, 216, 89, 0)']
    ]);
    ctx.beginPath();
    ctx.arc(10, -31, 10.8, 0, TAU);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(10, -31, 4.6, 0, TAU);
    ctx.fillStyle = radial(ctx, 8.6, -32.4, 0.5, 10, -31, 5, [
      [0, '#fffce0'],
      [0.55, accent],
      [1, '#ee962a']
    ]);
    ctx.fill();
    ctx.restore();

    // Side earpod caps (left & right)
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * 44.5, 3);
      ctx.beginPath();
      ellipsePath(ctx, 0, 0, 7.2, 11.5, side * -0.06);
      ctx.fillStyle = radial(ctx, -2, -4, 1, 0, 2, 13, [
        [0, PAL.pearlTop],
        [0.55, PAL.pearlMid],
        [1, PAL.pearlShade]
      ]);
      ctx.fill();
      ctx.strokeStyle = PAL.outline;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.beginPath();
      ellipsePath(ctx, side * 1.4, 0, 2.3, 4.6, 0);
      ctx.fillStyle = side === 1 ? accent : PAL.coral;
      ctx.fill();
      ctx.restore();
    }

    // 2. Sculpted Perky Cat Ears (wide base, crisp rounded-triangular cat-ear apex!)
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);

      // Soft AO at ear root
      ctx.beginPath();
      ellipsePath(ctx, 25, -33, 17, 6.2, 0.42);
      ctx.fillStyle = PAL.ao;
      ctx.fill();

      // Wide-base pointed-yet-soft vinyl cat ear silhouette
      ctx.beginPath();
      ctx.moveTo(8, -39);
      ctx.bezierCurveTo(17, -51, 31, -60, 41, -59);
      ctx.bezierCurveTo(46, -58, 47, -50, 45, -39);
      ctx.bezierCurveTo(43, -30, 40, -24, 36, -18);
      ctx.closePath();

      ctx.fillStyle = radial(ctx, 26, -50, 2, 28, -38, 30, [
        [0, PAL.pearlTop],
        [0.46, PAL.pearlHi],
        [0.82, PAL.pearlMid],
        [1, PAL.pearlShade]
      ]);
      ctx.fill();
      ctx.strokeStyle = PAL.outline;
      ctx.lineWidth = 1.35;
      ctx.stroke();

      // Triangular pastel coral-pink inner cat ear cushion
      ctx.beginPath();
      ctx.moveTo(18, -38);
      ctx.bezierCurveTo(24, -46, 33, -52, 38.5, -51.2);
      ctx.bezierCurveTo(41.5, -50.6, 41.5, -42, 38.5, -33);
      ctx.quadraticCurveTo(33, -29, 18, -38);
      ctx.closePath();
      ctx.fillStyle = linear(ctx, 24, -52, 38, -30, [
        [0, PAL.earPinkHi],
        [0.55, PAL.earPinkMid],
        [1, PAL.earPinkDeep]
      ]);
      ctx.fill();

      // Jelly-gloss specular highlight on outer ear ridge
      ctx.beginPath();
      ellipsePath(ctx, 27, -51.5, 5.4, 2.1, -0.48);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.fill();

      ctx.restore();
    }

    // 3. Main Big Chibi Helmet Shell (rounded squircle-dome)
    ctx.beginPath();
    ctx.moveTo(0, -44);
    ctx.bezierCurveTo(30, -44, 47, -28, 47, -2);
    ctx.bezierCurveTo(47, 25, 31, 38, 0, 38);
    ctx.bezierCurveTo(-31, 38, -47, 25, -47, -2);
    ctx.bezierCurveTo(-47, -28, -30, -44, 0, -44);
    ctx.closePath();

    ctx.fillStyle = radial(ctx, -18, -24, 4, 4, -2, 66, [
      [0, PAL.pearlTop],
      [0.34, PAL.pearlHi],
      [0.72, PAL.pearlMid],
      [0.93, PAL.pearlShade],
      [1, PAL.pearlDeep]
    ]);
    ctx.fill();

    // Inner vinyl bounce light + top crest sheen
    ctx.save();
    ctx.clip();
    ctx.beginPath();
    ctx.arc(28, 22, 34, 0, TAU);
    ctx.strokeStyle = PAL.rimWarm;
    ctx.lineWidth = 7.5;
    ctx.stroke();

    ctx.beginPath();
    ellipsePath(ctx, -17, -32, 16.5, 6.5, -0.32);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = PAL.outline;
    ctx.lineWidth = 1.45;
    ctx.stroke();

    // 4. Recessed Visor Bevel Frame
    ctx.beginPath();
    roundRectPath(ctx, -37.5, -24.5, 75, 51, 24);
    ctx.fillStyle = linear(ctx, -30, -25, 30, 27, [
      [0, '#b3a3d8'],
      [0.45, '#e8e0f7'],
      [1, '#ffffff']
    ]);
    ctx.fill();

    // 5. Dark Indigo Glossy Visor Screen
    ctx.save();
    ctx.beginPath();
    roundRectPath(ctx, -35, -22, 70, 46, 22);
    ctx.fillStyle = radial(ctx, -10, -14, 3, 2, 4, 52, [
      [0, '#332e72'],
      [0.42, PAL.visorMid],
      [0.85, PAL.visorDark],
      [1, '#100f29']
    ]);
    ctx.fill();
    ctx.clip();

    // Subtle starry nebula depth glow inside lower visor
    ctx.fillStyle = radial(ctx, 14, 18, 2, 14, 18, 34, [
      [0, 'rgba(130, 96, 232, 0.40)'],
      [0.6, 'rgba(84, 128, 240, 0.16)'],
      [1, 'rgba(40, 40, 120, 0)']
    ]);
    ctx.fillRect(-36, -24, 72, 50);

    // Subtle micro-stars floating inside the visor glass
    const visorStars = [[-26, -13, 1.0], [26, -12, 1.1], [23, 14, 0.85], [-25, 13, 0.9]];
    for (let i = 0; i < visorStars.length; i++) {
      const s = visorStars[i];
      ctx.beginPath();
      ctx.arc(s[0], s[1], s[2], 0, TAU);
      ctx.fillStyle = 'rgba(255, 250, 232, 0.48)';
      ctx.fill();
    }

    // Warm blushing cheeks inside visor
    for (const side of [-1, 1]) {
      const bx = side * 22.5;
      const by = 8.8;
      ctx.fillStyle = radial(ctx, bx, by, 0, bx, by, 9.5, [
        [0, PAL.blush],
        [0.65, 'rgba(255, 118, 162, 0.24)'],
        [1, PAL.blushEdge]
      ]);
      ctx.beginPath();
      ellipsePath(ctx, bx, by, 9.5, 6.2, 0);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 206, 224, 0.58)';
      ctx.lineWidth = 1.25;
      ctx.lineCap = 'round';
      for (const dx of [-2.2, 1.4]) {
        ctx.beginPath();
        ctx.moveTo(bx + dx - 1.2, by + 1.8);
        ctx.lineTo(bx + dx + 1.2, by - 1.6);
        ctx.stroke();
      }
    }

    // Glowing Expressive Eyes
    drawVisorEyes(ctx, eyeMode, accent, t, reduced);

    // Cute tiny coral-pink cat nose & smiling :3 mouth
    ctx.beginPath();
    ctx.moveTo(-2.6, 5.2);
    ctx.lineTo(2.6, 5.2);
    ctx.quadraticCurveTo(0, 8.6, -2.6, 5.2);
    ctx.fillStyle = PAL.nose;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(-6.8, 9.4);
    ctx.quadraticCurveTo(-3.4, 13.4, 0, 9.6);
    ctx.quadraticCurveTo(3.4, 13.4, 6.8, 9.4);
    ctx.strokeStyle = PAL.mouth;
    ctx.lineWidth = 2.1;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();

    // 6. Translucent Glossy Glass Dome Reflections (over the face!)
    ctx.beginPath();
    ctx.moveTo(-30.5, -3.5);
    ctx.bezierCurveTo(-31.5, -17.5, -18, -21.5, -1, -20.8);
    ctx.bezierCurveTo(-13.5, -15, -22, -8.5, -25.5, 1);
    ctx.closePath();
    ctx.fillStyle = linear(ctx, -31, -21, -4, -3, [
      [0, 'rgba(255, 255, 255, 0.52)'],
      [0.62, 'rgba(255, 255, 255, 0.16)'],
      [1, 'rgba(255, 255, 255, 0)']
    ]);
    ctx.fill();

    // Crisp pill specular glint upper-left
    ctx.beginPath();
    ellipsePath(ctx, -20.5, -14.2, 7.0, 2.8, -0.44);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.fill();

    // Secondary mini glint upper-right
    ctx.beginPath();
    ellipsePath(ctx, 21.5, -15.5, 3.4, 1.65, 0.35);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
    ctx.fill();

    // Soft iridescent sky/pink bottom glass rim bounce
    ctx.beginPath();
    ctx.moveTo(-22, 21.6);
    ctx.quadraticCurveTo(0, 24.6, 24, 21.2);
    ctx.strokeStyle = PAL.visorRimBot;
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.restore(); // end visor clip

    // Thin outer glass specular rim highlight
    ctx.beginPath();
    roundRectPath(ctx, -35, -22, 70, 46, 22);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.50)';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    ctx.restore();
  }

  // Sunny-yellow glossy watering can + sparkling water droplets for 'watering' pose.
  function drawWateringCan(ctx, x, y, tilt, t, reduced) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);

    // Back curved handle
    ctx.beginPath();
    ctx.arc(-11.5, -2.5, 11.5, Math.PI * 0.55, Math.PI * 1.68);
    ctx.strokeStyle = '#e8a822';
    ctx.lineWidth = 4.8;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-11.5, -2.5, 11.5, Math.PI * 0.65, Math.PI * 1.52);
    ctx.strokeStyle = '#fff3ad';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Long glossy pouring spout
    ctx.beginPath();
    ctx.moveTo(11, 2);
    ctx.lineTo(31, -10);
    ctx.lineTo(34, -4.5);
    ctx.lineTo(13, 10);
    ctx.closePath();
    ctx.fillStyle = linear(ctx, 12, 2, 34, -8, [
      [0, '#ffd84d'],
      [0.55, '#ffbe2e'],
      [1, '#f29c1f']
    ]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 88, 18, 0.28)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Rose sprinkler nozzle head
    ctx.beginPath();
    ellipsePath(ctx, 33.5, -7.8, 4.2, 6.8, -0.52);
    ctx.fillStyle = linear(ctx, 30, -14, 37, -2, [
      [0, '#ff9ec0'],
      [1, '#eb6091']
    ]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(130, 42, 74, 0.28)';
    ctx.lineWidth = 1.0;
    ctx.stroke();

    // Main plump sunny-yellow watering can body
    ctx.beginPath();
    ctx.moveTo(-12, -13);
    ctx.lineTo(12, -13);
    ctx.bezierCurveTo(16, -2, 17, 10, 13, 15);
    ctx.quadraticCurveTo(0, 18.5, -13, 15);
    ctx.bezierCurveTo(-17, 10, -16, -2, -12, -13);
    ctx.closePath();

    ctx.fillStyle = radial(ctx, -6, -6, 1, 2, 3, 24, [
      [0, '#fff7ba'],
      [0.4, '#ffe15c'],
      [0.82, '#ffb82e'],
      [1, '#e88d1a']
    ]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 88, 18, 0.28)';
    ctx.lineWidth = 1.25;
    ctx.stroke();

    // Top rim opening
    ctx.beginPath();
    ellipsePath(ctx, 0, -13, 12.2, 3.8, 0);
    ctx.fillStyle = '#e5921d';
    ctx.fill();
    ctx.beginPath();
    ellipsePath(ctx, -1, -13.3, 10.5, 2.7, 0);
    ctx.fillStyle = '#fff5b8';
    ctx.fill();

    // Glossy white highlight on can front
    ctx.beginPath();
    ellipsePath(ctx, -7.5, -1, 3.1, 8.2, 0.14);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.76)';
    ctx.fill();

    // Tiny cute coral blossom sticker on can side
    ctx.beginPath();
    ctx.arc(3.2, 3.2, 3.1, 0, TAU);
    ctx.fillStyle = PAL.coral;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(3.2, 3.2, 1.3, 0, TAU);
    ctx.fillStyle = '#fff9d6';
    ctx.fill();

    // Sparkling animated water droplets arcing from spout
    const drops = [
      { phase: 0.08, spread: -0.18, r: 3.1 },
      { phase: 0.34, spread: 0.04, r: 3.6 },
      { phase: 0.58, spread: 0.22, r: 3.2 },
      { phase: 0.80, spread: -0.05, r: 2.7 },
      { phase: 0.22, spread: 0.14, r: 2.3 },
      { phase: 0.68, spread: -0.22, r: 2.5 }
    ];
    for (let i = 0; i < drops.length; i++) {
      const d = drops[i];
      const p = reduced ? d.phase : (d.phase + t * 0.75) % 1;
      const dx = 38 + p * 30;
      const dy = -9 + p * 8 + p * p * 34 + d.spread * p * 18;
      const alpha = p < 0.12 ? p / 0.12 : (p > 0.82 ? (1 - p) / 0.18 : 1);
      const sz = d.r * (0.78 + 0.35 * Math.sin(p * Math.PI));

      ctx.save();
      ctx.translate(dx, dy);
      ctx.rotate(0.45 + p * 0.7);
      ctx.globalAlpha = alpha * 0.95;
      ctx.beginPath();
      ctx.moveTo(0, -sz * 1.45);
      ctx.bezierCurveTo(sz * 1.15, 0, sz * 1.1, sz * 1.15, 0, sz * 1.15);
      ctx.bezierCurveTo(-sz * 1.1, sz * 1.15, -sz * 1.15, 0, 0, -sz * 1.45);
      ctx.closePath();
      ctx.fillStyle = linear(ctx, -sz, -sz, sz, sz, [
        [0, '#ffffff'],
        [0.45, '#9ee8ff'],
        [1, '#4ea9ff']
      ]);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(-sz * 0.28, 0, sz * 0.28, 0, TAU);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  // Fluffy glowing pearl-white cloud held overhead for 'cloud' pose.
  function drawFluffyCloud(ctx, x, y, floatY, accent, t, reduced) {
    ctx.save();
    ctx.translate(x, y + floatY);

    // Soft sky-pearl halo behind cloud
    ctx.fillStyle = radial(ctx, 0, 0, 8, 0, 0, 64, [
      [0, 'rgba(255, 255, 255, 0.56)'],
      [0.52, 'rgba(176, 212, 255, 0.28)'],
      [1, 'rgba(176, 212, 255, 0)']
    ]);
    ctx.beginPath();
    ellipsePath(ctx, 0, 2, 64, 34, 0);
    ctx.fill();

    // Hanging tiny pastel star charms beneath cloud
    const sway = reduced ? 0 : Math.sin(t * 2.4) * 2.2;
    for (const [cx, cy, col] of [[-32, 24, accent], [33, 22, PAL.coral]]) {
      ctx.beginPath();
      ctx.moveTo(cx, 12);
      ctx.lineTo(cx + sway * 0.5, cy - 4);
      ctx.strokeStyle = 'rgba(176, 194, 236, 0.72)';
      ctx.lineWidth = 1.25;
      ctx.stroke();
      drawSparkle(ctx, cx + sway * 0.5, cy, 4.4, col, 'rgba(255, 232, 160, 0.35)');
    }

    const puffs = [
      [-29, 3, 18],
      [29, 4, 17.5],
      [-14, -8, 21],
      [14, -6, 19.5],
      [0, -11, 23]
    ];

    // Delicate lavender-sky outer rim so cloud stays sculpted & legible on cream light backgrounds!
    ctx.beginPath();
    for (let i = 0; i < puffs.length; i++) {
      const p = puffs[i];
      ctx.moveTo(p[0] + p[2] + 1.3, p[1] + 1);
      ctx.arc(p[0], p[1] + 1, p[2] + 1.3, 0, TAU);
    }
    ctx.fillStyle = PAL.cloudEdge;
    ctx.fill();

    // Base cool shadow silhouette
    ctx.beginPath();
    for (let i = 0; i < puffs.length; i++) {
      const p = puffs[i];
      ctx.moveTo(p[0] + p[2], p[1] + 2.2);
      ctx.arc(p[0], p[1] + 2.2, p[2], 0, TAU);
    }
    ctx.fillStyle = PAL.cloudShade;
    ctx.fill();

    // Main luminous pearl puffs
    ctx.beginPath();
    for (let i = 0; i < puffs.length; i++) {
      const p = puffs[i];
      ctx.moveTo(p[0] + p[2], p[1]);
      ctx.arc(p[0], p[1], p[2], 0, TAU);
    }
    ctx.fillStyle = linear(ctx, 0, -34, 0, 20, [
      [0, PAL.cloudTop],
      [0.62, PAL.cloudMid],
      [1, PAL.cloudShade]
    ]);
    ctx.fill();

    // Soft glossy top puff specular arcs
    for (const [hx, hy, hr] of [[-14, -18, 8], [1, -24, 10], [16, -15, 7]]) {
      ctx.beginPath();
      ellipsePath(ctx, hx, hy, hr, hr * 0.45, -0.2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.90)';
      ctx.fill();
    }

    // Warm subtle rim tint along bottom
    ctx.beginPath();
    ellipsePath(ctx, 0, 12, 34, 6.5, 0);
    ctx.fillStyle = 'rgba(255, 224, 196, 0.30)';
    ctx.fill();

    ctx.restore();
  }

  // Pose 1: 'pillar' — proud hero stance, one paw on hip, warm golden aura spark.
  function drawPosePillar(ctx, accent, eyeMode, t, reduced, shadow) {
    const bob = reduced ? 0 : Math.sin(t * 2.5) * 3.2;
    const wag = reduced ? 0.08 : Math.sin(t * 3.1) * 0.14;
    const wave = reduced ? -2.08 : -2.08 + Math.sin(t * 3.4) * 0.12;
    const pulse = reduced ? 1 : 0.9 + Math.sin(t * 2.8) * 0.12;

    // Warm golden aura glow behind mascot
    ctx.save();
    ctx.fillStyle = radial(ctx, 0, -4 + bob * 0.5, 6, 0, -4 + bob * 0.5, 84, [
      [0, 'rgba(255, 226, 120, 0.36)'],
      [0.52, 'rgba(255, 196, 130, 0.14)'],
      [1, 'rgba(255, 216, 89, 0)']
    ]);
    ctx.beginPath();
    ctx.arc(0, -4 + bob * 0.5, 84, 0, TAU);
    ctx.fill();
    ctx.restore();

    if (shadow) {
      drawGroundShadow(ctx, 0, 86, 42 - bob * 0.7, 10.5 - bob * 0.18, 0.30);
    }

    ctx.save();
    ctx.translate(0, bob);

    drawCatTail(ctx, 18, 52, wag, accent);
    drawBackpack(ctx, 22);

    // Standing plump boots
    drawVinylBoot(ctx, -16, 70, -0.06, accent);
    drawVinylBoot(ctx, 16, 70, 0.06, accent);

    drawTorso(ctx, 17, accent);

    // Left paw proudly resting on hip (smooth vinyl elbow-to-hip curve + wrist accent stripe)
    ctx.save();
    ctx.translate(-22, 26);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-19, 8, -19, 25, -4, 30);
    ctx.strokeStyle = PAL.outline;
    ctx.lineWidth = 16.2;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-18.5, 8, -18.5, 24.5, -4, 29.8);
    ctx.strokeStyle = PAL.pearlShade;
    ctx.lineWidth = 14.0;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, -0.6);
    ctx.bezierCurveTo(-17.5, 7, -17.5, 23.2, -4, 28.8);
    ctx.strokeStyle = linear(ctx, -18, 4, 0, 28, [
      [0, PAL.pearlTop],
      [0.58, PAL.pearlHi],
      [1, PAL.pearlMid]
    ]);
    ctx.lineWidth = 11.4;
    ctx.stroke();

    // Accent cuff band neatly near wrist
    ctx.beginPath();
    ctx.moveTo(-12.5, 24.0);
    ctx.quadraticCurveTo(-9.5, 27.6, -7.8, 30.8);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Glossy elbow specular glint
    ctx.beginPath();
    ellipsePath(ctx, -14.2, 14.5, 2.2, 4.8, 0.25);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.fill();
    ctx.restore();

    // Right paw raised outward in proud friendly wave (clear of helmet cheek!)
    drawVinylArm(ctx, 25, 28, wave, 27, 7.6, accent, true);

    drawHelmetHead(ctx, 0, -24, reduced ? -0.03 : Math.sin(t * 1.6) * 0.04, accent, eyeMode, t, reduced);

    // Golden hero aura sparkles
    drawSparkle(ctx, 58, -46, 7.8 * pulse, accent, 'rgba(255, 216, 89, 0.48)');
    drawSparkle(ctx, -56, -24, 5.2 * (2 - pulse), '#ff92b8', 'rgba(255, 146, 184, 0.34)');
    drawSparkle(ctx, 50, 28, 4.4, '#8ee4ff', 'rgba(142, 228, 255, 0.32)');

    ctx.restore();
  }

  // Pose 2: 'watering' — leaning slightly holding sunny-yellow watering can pouring droplets.
  function drawPoseWatering(ctx, accent, eyeMode, t, reduced, shadow) {
    const bob = reduced ? 0 : Math.sin(t * 2.2) * 2.4;
    const tilt = reduced ? 0.11 : 0.11 + Math.sin(t * 2.2) * 0.025;
    const wag = reduced ? -0.15 : -0.15 + Math.sin(t * 3.0) * 0.12;

    if (shadow) {
      drawGroundShadow(ctx, -4, 86, 44, 10.5, 0.28);
    }

    ctx.save();
    ctx.translate(-12, bob);

    // Curled tail balancing on left
    ctx.save();
    ctx.scale(-1, 1);
    drawCatTail(ctx, 18, 52, wag, accent);
    ctx.restore();

    drawBackpack(ctx, 22);

    // Boots planted firmly with slight lean
    drawVinylBoot(ctx, -16, 70, -0.08, accent);
    drawVinylBoot(ctx, 15, 70, 0.12, accent);

    drawTorso(ctx, 17, accent, { tilt });

    // Back right arm holding upper side of watering can
    drawVinylArm(ctx, 21, 28, -1.18 + tilt, 25, 7.4, accent, false);

    // Glossy sunny-yellow watering can + sparkling water droplets
    drawWateringCan(ctx, 41, 35, 0.34 + (reduced ? 0 : Math.sin(t * 2.2) * 0.05), t, reduced);

    // Front left arm reaching naturally across to grip watering can's rear yellow handle!
    drawVinylArm(ctx, -17, 30, -1.36 + tilt, 34, 7.4, accent, false);

    drawHelmetHead(ctx, 5, -24, tilt * 0.85, accent, eyeMode, t, reduced);

    // Tiny mist sparkles near droplets
    const sp = reduced ? 1 : 0.85 + Math.sin(t * 4) * 0.18;
    drawSparkle(ctx, 84, 52, 4.6 * sp, '#9beeff', 'rgba(155, 238, 255, 0.42)');
    drawSparkle(ctx, -48, -42, 4.8, accent, 'rgba(255, 216, 89, 0.34)');

    ctx.restore();
  }

  // Pose 3: 'cloud' — holding a fluffy glowing pearl-white cloud above its head with both paws.
  function drawPoseCloud(ctx, accent, eyeMode, t, reduced, shadow) {
    const bob = reduced ? 0 : Math.sin(t * 2.1) * 3.2;
    const cloudFloat = reduced ? 0 : Math.sin(t * 2.1 - 0.5) * 2.6;
    const wag = reduced ? 0.12 : Math.sin(t * 2.8) * 0.15;

    if (shadow) {
      drawGroundShadow(ctx, 0, 91, 39 - bob * 0.6, 9.5, 0.27);
    }

    ctx.save();
    ctx.translate(0, 17 + bob);

    drawCatTail(ctx, 18, 42, wag, accent);
    drawBackpack(ctx, 14);

    // Slight happy tiptoe stance
    drawVinylBoot(ctx, -15, 61, -0.14, accent);
    drawVinylBoot(ctx, 15, 61, 0.14, accent);

    drawTorso(ctx, 10, accent);

    // Both curved arms reaching smoothly up around helmet sides to hold the cloud overhead!
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.lineCap = 'round';
      // Soft outer contour
      ctx.beginPath();
      ctx.moveTo(side * 24, 16);
      ctx.bezierCurveTo(side * 56, 4, side * 60, -34, side * 34, -66 + cloudFloat * 0.85);
      ctx.strokeStyle = PAL.outline;
      ctx.lineWidth = 15.2;
      ctx.stroke();

      // Pearl shadow under-stroke
      ctx.beginPath();
      ctx.moveTo(side * 24, 16);
      ctx.bezierCurveTo(side * 55.5, 4, side * 59.5, -34, side * 34, -66 + cloudFloat * 0.85);
      ctx.strokeStyle = PAL.pearlShade;
      ctx.lineWidth = 13.0;
      ctx.stroke();

      // Lit pearl vinyl arm fill
      ctx.beginPath();
      ctx.moveTo(side * 24, 15.2);
      ctx.bezierCurveTo(side * 54.5, 3.5, side * 58.5, -34.5, side * 34, -66.2 + cloudFloat * 0.85);
      ctx.strokeStyle = linear(ctx, side * 24, 16, side * 50, -66, [
        [0, PAL.pearlMid],
        [0.45, PAL.pearlHi],
        [1, PAL.pearlTop]
      ]);
      ctx.lineWidth = 10.6;
      ctx.stroke();

      // Accent wrist cuff near upper paw
      ctx.beginPath();
      ctx.moveTo(side * 44, -50 + cloudFloat * 0.65);
      ctx.lineTo(side * 37, -57 + cloudFloat * 0.72);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3.2;
      ctx.stroke();
      ctx.restore();
    }

    drawHelmetHead(ctx, 0, -28, 0, accent, eyeMode, t, reduced);

    // Glowing fluffy cloud lifted right above ears & supported by both paws
    drawFluffyCloud(ctx, 0, -82, cloudFloat, accent, t, reduced);

    // Plump cradling paws gripping the bottom edge of the fluffy cloud!
    for (const side of [-1, 1]) {
      const px = side * 32;
      const py = -67 + cloudFloat;
      ctx.save();
      ctx.beginPath();
      ellipsePath(ctx, px, py, 9.8, 7.6, side * -0.25);
      ctx.fillStyle = radial(ctx, px - 2, py - 3, 1, px, py, 11, [
        [0, PAL.pearlTop],
        [0.55, PAL.pearlHi],
        [0.88, PAL.pearlMid],
        [1, PAL.pearlShade]
      ]);
      ctx.fill();
      ctx.strokeStyle = PAL.outline;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.beginPath();
      ellipsePath(ctx, px - 2.6, py - 2.6, 3.0, 1.5, -0.3);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
      ctx.fill();
      ctx.restore();
    }

    // Soft light reflection sparkles around cloud
    const tw = reduced ? 1 : 0.88 + Math.sin(t * 3.5) * 0.15;
    drawSparkle(ctx, -58, -80 + cloudFloat, 5.2 * tw, '#ffffff', 'rgba(255, 255, 255, 0.45)');
    drawSparkle(ctx, 58, -76 + cloudFloat, 5.8 * (2 - tw), accent, 'rgba(255, 216, 89, 0.42)');

    ctx.restore();
  }

  // Pose 4: 'rooftop' — sitting relaxed atop a peak tower, tiny kicking boots with pink paw soles, starry eyes.
  function drawPoseRooftop(ctx, accent, eyeMode, t, reduced, shadow) {
    const kickL = reduced ? 0.20 : 0.20 + Math.sin(t * 3.2) * 0.22;
    const kickR = reduced ? -0.18 : -0.18 - Math.sin(t * 3.2) * 0.22;
    const breathe = reduced ? 0 : Math.sin(t * 1.9) * 1.5;
    const wag = reduced ? 0.22 : 0.22 + Math.sin(t * 2.4) * 0.14;

    if (shadow) {
      drawGroundShadow(ctx, 0, 74, 48, 11.5, 0.30);
    }

    ctx.save();
    ctx.translate(0, 8);

    // Curled tail draped comfortably beside hip
    drawCatTail(ctx, 22, 46, wag, accent);
    drawBackpack(ctx, 18 + breathe * 0.5);

    // Torso seated slightly back
    drawTorso(ctx, 14 + breathe * 0.5, accent, { tilt: -0.04 });

    // Left arm propped casually beside hip for seated balance
    drawVinylArm(ctx, -23, 24 + breathe * 0.5, 0.48, 28, 7.5, accent, false);

    // Right arm gently raised outward holding a glowing golden star
    drawVinylArm(ctx, 24, 24 + breathe * 0.5, -1.96, 26, 7.5, accent, true);
    drawSparkle(ctx, 54, 4 + breathe, 8.2, accent, 'rgba(255, 216, 89, 0.58)');

    // Seated forward-dangling boots showing upturned pink paw-pad soles & playful kicks!
    drawSeatedBoot(ctx, -20, 58 + kickL * 7, -1, kickL, accent);
    drawSeatedBoot(ctx, 20, 58 + kickR * 7, 1, kickR, accent);

    // Dreamy tilted head
    drawHelmetHead(ctx, -1, -26 + breathe, -0.075, accent, eyeMode, t, reduced);

    // Starry rooftop ambience sparkles
    drawSparkle(ctx, -56, -46, 5.8, accent, 'rgba(255, 216, 89, 0.40)');
    drawSparkle(ctx, 56, -38, 4.4, '#b8a8ff', 'rgba(184, 168, 255, 0.36)');
    drawSparkle(ctx, -48, 16, 3.8, '#ff98be', 'rgba(255, 152, 190, 0.30)');

    ctx.restore();
  }

  // Pose 5: 'peek' — half-body playfully peeking over a bottom edge with paws resting on the ledge.
  function drawPosePeek(ctx, accent, eyeMode, t, reduced, shadow) {
    const peekY = reduced ? 0 : Math.sin(t * 2.2) * 3.0;
    const ledgeY = 46;

    ctx.save();
    ctx.beginPath();
    ctx.rect(-120, -120, 240, ledgeY + 120);
    ctx.clip();

    // Subtle upper shoulders & collar peeking up
    drawTorso(ctx, 24 + peekY * 0.55, accent, { showBelt: false });

    // Big curious glossy helmet head peeking over the ledge
    drawHelmetHead(ctx, 0, -14 + peekY, reduced ? 0.04 : 0.04 + Math.sin(t * 1.5) * 0.035, accent, eyeMode, t, reduced);

    ctx.restore();

    // Subtle frosted pastel ledge bar right under the paws
    if (shadow) {
      drawGroundShadow(ctx, 0, ledgeY + 5, 58, 7.5, 0.22);
    }
    ctx.save();
    ctx.beginPath();
    roundRectPath(ctx, -64, ledgeY - 2.5, 128, 7.5, 3.8);
    ctx.fillStyle = linear(ctx, -64, ledgeY - 2, 64, ledgeY + 5, [
      [0, 'rgba(224, 214, 242, 0.25)'],
      [0.2, 'rgba(244, 239, 255, 0.94)'],
      [0.8, 'rgba(244, 239, 255, 0.94)'],
      [1, 'rgba(224, 214, 242, 0.25)']
    ]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(130, 114, 172, 0.26)';
    ctx.lineWidth = 1.0;
    ctx.stroke();

    // Two plump vinyl paws resting directly over the ledge edge!
    for (const side of [-1, 1]) {
      const px = side * 31;
      const py = ledgeY - 1.5;

      // Cast AO shadow of paw onto ledge
      ctx.beginPath();
      ellipsePath(ctx, px, py + 5.5, 12.5, 4.2, 0);
      ctx.fillStyle = PAL.aoDeep;
      ctx.fill();

      // Plump rounded paw pillow
      ctx.beginPath();
      ellipsePath(ctx, px, py, 12.2, 9.0, side * 0.1);
      ctx.fillStyle = radial(ctx, px - 3, py - 4, 1, px, py, 14, [
        [0, PAL.pearlTop],
        [0.5, PAL.pearlHi],
        [0.85, PAL.pearlMid],
        [1, PAL.pearlShade]
      ]);
      ctx.fill();
      ctx.strokeStyle = PAL.outline;
      ctx.lineWidth = 1.25;
      ctx.stroke();

      // Tiny toe division dimples
      ctx.strokeStyle = 'rgba(128, 114, 168, 0.36)';
      ctx.lineWidth = 1.1;
      ctx.lineCap = 'round';
      for (const dx of [-3.4, 3.4]) {
        ctx.beginPath();
        ctx.moveTo(px + dx, py + 2.5);
        ctx.lineTo(px + dx, py + 7.2);
        ctx.stroke();
      }

      // Glossy top specular dot on paw
      ctx.beginPath();
      ellipsePath(ctx, px - 3.6, py - 3.6, 3.8, 1.9, -0.25);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.fill();
    }

    // Playful sparkles near ears
    drawSparkle(ctx, 58, -46 + peekY, 6.4, accent, 'rgba(255, 216, 89, 0.45)');
    drawSparkle(ctx, -58, -32 + peekY, 4.4, PAL.coral, 'rgba(255, 111, 156, 0.34)');

    ctx.restore();
  }

  // Pose 6: 'cheer' — both arms raised triumphantly with sparkling confetti stars & bright star eyes.
  function drawPoseCheer(ctx, accent, eyeMode, t, reduced, shadow) {
    const hop = reduced ? -6 : -6 - Math.abs(Math.sin(t * 3.8)) * 7.5;
    const armWave = reduced ? 0 : Math.sin(t * 5.2) * 0.1;
    const wag = reduced ? 0.25 : Math.sin(t * 5.6) * 0.24;

    // Celebratory radial aura burst
    ctx.save();
    ctx.fillStyle = radial(ctx, 0, -10 + hop * 0.4, 8, 0, -10 + hop * 0.4, 92, [
      [0, 'rgba(255, 224, 112, 0.40)'],
      [0.48, 'rgba(255, 146, 198, 0.16)'],
      [1, 'rgba(255, 146, 198, 0)']
    ]);
    ctx.beginPath();
    ctx.arc(0, -10 + hop * 0.4, 92, 0, TAU);
    ctx.fill();
    ctx.restore();

    if (shadow) {
      const sScale = Math.max(0.68, 1 + hop * 0.018);
      drawGroundShadow(ctx, 0, 88, 36 * sScale, 8.8 * sScale, 0.24 * sScale);
    }

    ctx.save();
    ctx.translate(0, hop);

    drawCatTail(ctx, 18, 50, wag, accent);
    drawBackpack(ctx, 20);

    // Airborne joyful boots kicked outward
    drawVinylBoot(ctx, -18, 68, 0.22, accent);
    drawVinylBoot(ctx, 18, 68, -0.22, accent);

    drawTorso(ctx, 16, accent);

    drawHelmetHead(ctx, 0, -25, reduced ? 0 : Math.sin(t * 2.6) * 0.05, accent, eyeMode, t, reduced);

    // Both arms raised wide & high in triumphant joyful V-shape (clearly visible outside cheeks!)
    drawVinylArm(ctx, -26, 22, 2.18 + armWave, 34, 7.6, accent, true);
    drawVinylArm(ctx, 26, 22, -2.18 - armWave, 34, 7.6, accent, true);

    // Sparkling confetti stars, pastel streamers & geometric celebration bits
    const burst = reduced ? 1 : 0.92 + Math.sin(t * 4.6) * 0.12;
    drawSparkle(ctx, -66, -54, 8.4 * burst, accent, 'rgba(255, 216, 89, 0.54)');
    drawSparkle(ctx, 66, -52, 7.8 * (2 - burst), '#ff86b2', 'rgba(255, 134, 178, 0.46)');
    drawSparkle(ctx, -72, 10, 5.6, '#7be0ff', 'rgba(123, 224, 255, 0.40)');
    drawSparkle(ctx, 72, 12, 6.2 * burst, accent, 'rgba(255, 216, 89, 0.44)');
    drawSparkle(ctx, 0, -84, 6.8 * burst, '#fff7cf', 'rgba(255, 240, 176, 0.50)');

    // Confetti pills & tiny festive ribbons
    const confetti = [
      [-52, -74, 0.5, 9, 4.2, PAL.coral],
      [50, -76, -0.6, 9, 4.2, PAL.sky],
      [-78, -24, -0.4, 8, 3.8, PAL.lavender],
      [78, -22, 0.45, 8, 3.8, accent],
      [-56, 40, 0.7, 7.5, 3.6, accent],
      [56, 42, -0.5, 7.5, 3.6, PAL.coral]
    ];
    for (let i = 0; i < confetti.length; i++) {
      const c = confetti[i];
      const drift = reduced ? 0 : Math.sin(t * 3.4 + i * 1.1) * 3.2;
      ctx.save();
      ctx.translate(c[0], c[1] + drift);
      ctx.rotate(c[2] + (reduced ? 0 : Math.cos(t * 2.5 + i) * 0.22));
      ctx.beginPath();
      roundRectPath(ctx, -c[3] / 2, -c[4] / 2, c[3], c[4], c[4] / 2);
      ctx.fillStyle = c[5];
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  // Cute rose-gold magnifying glass with translucent icy glass glint for 'magnify' pose.
  function drawMagnifyingGlass(ctx, x, y, tilt, accent, t, reduced) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);

    // Handle (rose-gold & blush lacquer)
    ctx.beginPath();
    roundRectPath(ctx, -4.5, 19, 9, 24, 4.5);
    ctx.fillStyle = linear(ctx, -4.5, 20, 4.5, 42, [
      [0, '#ffd4e2'],
      [0.45, '#f08db0'],
      [1, '#be5980']
    ]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(128, 52, 82, 0.30)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Gold ferrule ring connecting handle & lens frame
    ctx.beginPath();
    roundRectPath(ctx, -5.4, 17, 10.8, 5.2, 2.2);
    ctx.fillStyle = linear(ctx, -5.4, 17, 5.4, 22, [
      [0, PAL.goldLight],
      [0.5, accent],
      [1, PAL.goldDeep]
    ]);
    ctx.fill();

    // Handle specular strip
    ctx.beginPath();
    roundRectPath(ctx, -2.5, 24, 2.2, 14, 1.1);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.fill();

    // Translucent glossy glass lens fill
    ctx.beginPath();
    ctx.arc(0, 0, 17.2, 0, TAU);
    ctx.fillStyle = radial(ctx, -6, -6, 1, 0, 0, 18, [
      [0, 'rgba(255, 255, 255, 0.72)'],
      [0.48, 'rgba(182, 232, 255, 0.36)'],
      [0.85, 'rgba(138, 196, 255, 0.24)'],
      [1, 'rgba(255, 196, 226, 0.34)']
    ]);
    ctx.fill();

    // Diagonal glass reflection streaks clipped inside lens
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, 16.5, 0, TAU);
    ctx.clip();

    ctx.beginPath();
    ctx.moveTo(-14, -4);
    ctx.lineTo(-2, -16);
    ctx.lineTo(5, -16);
    ctx.lineTo(-14, 3);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(-10, 10);
    ctx.lineTo(10, -10);
    ctx.lineTo(13, -7);
    ctx.lineTo(-7, 13);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
    ctx.fill();

    // Curved specular pill on upper-left glass
    ctx.beginPath();
    ellipsePath(ctx, -7.2, -7.8, 4.4, 2.0, -0.75);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.90)';
    ctx.fill();
    ctx.restore();

    // Rose-gold sculpted outer rim ring
    ctx.beginPath();
    ctx.arc(0, 0, 19.2, 0, TAU);
    ctx.strokeStyle = linear(ctx, -18, -18, 18, 18, [
      [0, '#fff0f5'],
      [0.35, '#f6a3c0'],
      [0.72, '#e2779d'],
      [1, '#b85077']
    ]);
    ctx.lineWidth = 4.8;
    ctx.stroke();

    // Outer subtle rim contour + inner bright bevel highlight
    ctx.beginPath();
    ctx.arc(0, 0, 21.5, 0, TAU);
    ctx.strokeStyle = 'rgba(130, 56, 86, 0.30)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, 16.8, 0, TAU);
    ctx.strokeStyle = 'rgba(255, 246, 250, 0.72)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Tiny discovery glint dancing on the rim
    const tw = reduced ? 1 : 0.88 + Math.sin(t * 4.0) * 0.16;
    drawSparkle(ctx, 14, -14, 5.2 * tw, '#ffffff', 'rgba(182, 232, 255, 0.50)');

    ctx.restore();
  }

  // Pose 7: 'magnify' — inquisitive pose holding a glossy rose-gold magnifying glass.
  function drawPoseMagnify(ctx, accent, eyeMode, t, reduced, shadow) {
    const bob = reduced ? 0 : Math.sin(t * 2.3) * 2.6;
    const tilt = reduced ? 0.06 : 0.06 + Math.sin(t * 1.8) * 0.03;
    const wag = reduced ? 0.1 : Math.sin(t * 2.9) * 0.14;

    if (shadow) {
      drawGroundShadow(ctx, 0, 86, 42 - bob * 0.5, 10.5, 0.29);
    }

    ctx.save();
    ctx.translate(-6, bob);

    drawCatTail(ctx, 18, 52, wag, accent);
    drawBackpack(ctx, 22);

    drawVinylBoot(ctx, -16, 70, -0.07, accent);
    drawVinylBoot(ctx, 16, 70, 0.08, accent);

    drawTorso(ctx, 17, accent, { tilt: tilt * 0.5 });

    // Left arm gently tucked at side for curious balance
    drawVinylArm(ctx, -22, 26, 0.38, 26, 7.5, accent, false);

    // Right arm raised holding the rose-gold magnifying glass
    drawVinylArm(ctx, 23, 27, -2.02, 27, 7.6, accent, false);

    drawHelmetHead(ctx, 2, -24, tilt, accent, eyeMode, t, reduced);

    // Glossy rose-gold magnifying glass held up cleanly right of the visor
    drawMagnifyingGlass(ctx, 56, -6 + (reduced ? 0 : Math.sin(t * 2.3 - 0.4) * 2.0), -0.26, accent, t, reduced);

    // Plump paw cuff gripping the lower handle cleanly
    ctx.save();
    ctx.beginPath();
    ellipsePath(ctx, 48, 17, 7.6, 6.2, -0.3);
    ctx.fillStyle = radial(ctx, 46, 15, 1, 48, 17, 8, [
      [0, PAL.pearlTop],
      [0.6, PAL.pearlHi],
      [1, PAL.pearlMid]
    ]);
    ctx.fill();
    ctx.strokeStyle = PAL.outline;
    ctx.lineWidth = 1.15;
    ctx.stroke();
    ctx.restore();

    drawSparkle(ctx, -54, -36, 5.2, accent, 'rgba(255, 216, 89, 0.40)');
    drawSparkle(ctx, 74, -32, 4.6, PAL.sky, 'rgba(86, 180, 255, 0.38)');

    ctx.restore();
  }

  // Cute pastel artist palette + glossy paintbrush for 'artist' pose.
  function drawArtistPalette(ctx, x, y, tilt) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);

    // Plump rounded porcelain palette silhouette
    ctx.beginPath();
    ctx.moveTo(0, -17);
    ctx.bezierCurveTo(18, -18, 26, -6, 22, 8);
    ctx.bezierCurveTo(19, 18, 8, 19, 2, 13);
    ctx.bezierCurveTo(-2, 9, -6, 14, -12, 16);
    ctx.bezierCurveTo(-22, 18, -26, 4, -22, -7);
    ctx.bezierCurveTo(-18, -16, -9, -17, 0, -17);
    ctx.closePath();

    ctx.fillStyle = radial(ctx, -6, -8, 2, 2, 2, 28, [
      [0, '#fffdf9'],
      [0.55, '#f9efe3'],
      [1, '#dfcebf']
    ]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(138, 114, 102, 0.34)';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // Cute thumb hole
    ctx.beginPath();
    ellipsePath(ctx, 10.5, 6.5, 4.2, 3.3, -0.3);
    ctx.fillStyle = 'rgba(104, 88, 138, 0.24)';
    ctx.fill();

    // 4 vivid glossy pastel paint dabs (zero green!)
    const dabs = [
      [-12, -4, 4.5, PAL.coral],
      [-4, -10.5, 4.3, PAL.goldMid],
      [7, -10, 4.3, PAL.sky],
      [14, -2.5, 4.1, PAL.lavender]
    ];
    for (let i = 0; i < dabs.length; i++) {
      const d = dabs[i];
      ctx.beginPath();
      ctx.arc(d[0], d[1], d[2], 0, TAU);
      ctx.fillStyle = d[3];
      ctx.fill();
      ctx.beginPath();
      ctx.arc(d[0] - d[2] * 0.3, d[1] - d[2] * 0.32, d[2] * 0.3, 0, TAU);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.fill();
    }

    ctx.restore();
  }

  function drawPaintbrush(ctx, x, y, tilt, accent) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);

    // Tapered pastel periwinkle handle
    ctx.beginPath();
    ctx.moveTo(-2.4, 24);
    ctx.lineTo(-3.6, -4);
    ctx.lineTo(3.6, -4);
    ctx.lineTo(2.4, 24);
    ctx.quadraticCurveTo(0, 27, -2.4, 24);
    ctx.closePath();
    ctx.fillStyle = linear(ctx, -3.5, 0, 3.5, 22, [
      [0, '#c6baff'],
      [0.5, '#9582e8'],
      [1, '#6f5cc2']
    ]);
    ctx.fill();
    ctx.strokeStyle = PAL.outline;
    ctx.lineWidth = 1.0;
    ctx.stroke();

    // Golden metallic ferrule
    ctx.beginPath();
    roundRectPath(ctx, -4.1, -11, 8.2, 7.6, 1.8);
    ctx.fillStyle = linear(ctx, -4, -11, 4, -4, [
      [0, PAL.goldLight],
      [0.5, accent],
      [1, PAL.goldDeep]
    ]);
    ctx.fill();

    // Soft teardrop bristle tip dipped in bright coral paint!
    ctx.beginPath();
    ctx.moveTo(-4.2, -11);
    ctx.bezierCurveTo(-6.2, -17, -3.5, -24, 0, -28);
    ctx.bezierCurveTo(3.5, -24, 6.2, -17, 4.2, -11);
    ctx.closePath();
    ctx.fillStyle = linear(ctx, 0, -28, 0, -11, [
      [0, '#ff9ec2'],
      [0.48, PAL.coral],
      [1, '#d4457b']
    ]);
    ctx.fill();

    // Bristle gloss dot
    ctx.beginPath();
    ellipsePath(ctx, -1.5, -18.5, 1.3, 3.2, -0.2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.80)';
    ctx.fill();

    ctx.restore();
  }

  // Pose 8: 'artist' — holding a pastel palette & paintbrush with creative sparkles.
  function drawPoseArtist(ctx, accent, eyeMode, t, reduced, shadow) {
    const bob = reduced ? 0 : Math.sin(t * 2.4) * 2.8;
    const swish = reduced ? 0 : Math.sin(t * 3.6) * 0.14;
    const wag = reduced ? 0.12 : Math.sin(t * 3.2) * 0.16;

    if (shadow) {
      drawGroundShadow(ctx, 0, 86, 43 - bob * 0.5, 10.5, 0.29);
    }

    ctx.save();
    ctx.translate(0, bob);

    drawCatTail(ctx, 18, 52, wag, accent);
    drawBackpack(ctx, 22);

    drawVinylBoot(ctx, -16, 70, -0.08, accent);
    drawVinylBoot(ctx, 16, 70, 0.08, accent);

    drawTorso(ctx, 17, accent);

    // Left arm extended slightly out holding the pastel palette
    drawVinylArm(ctx, -22, 27, 0.72, 26, 7.5, accent, false);
    drawArtistPalette(ctx, -47, 41, -0.18 + (reduced ? 0 : Math.sin(t * 2.0) * 0.05));

    // Right arm raised joyfully holding paintbrush
    drawVinylArm(ctx, 24, 27, -2.08 + swish * 0.5, 28, 7.6, accent, false);
    drawPaintbrush(ctx, 54, -2, 0.34 + swish, accent);

    // Paw cleanly wrapping brush handle
    ctx.save();
    ctx.beginPath();
    ellipsePath(ctx, 49, 10, 7.4, 6.0, -0.35);
    ctx.fillStyle = radial(ctx, 47, 8, 1, 49, 10, 8, [
      [0, PAL.pearlTop],
      [0.6, PAL.pearlHi],
      [1, PAL.pearlMid]
    ]);
    ctx.fill();
    ctx.strokeStyle = PAL.outline;
    ctx.lineWidth = 1.15;
    ctx.stroke();
    ctx.restore();

    drawHelmetHead(ctx, 0, -24, reduced ? -0.04 : -0.04 + Math.sin(t * 1.8) * 0.04, accent, eyeMode, t, reduced);

    // Floating playful paint-sparkle arc from the brush tip!
    const pulse = reduced ? 1 : 0.9 + Math.sin(t * 4.0) * 0.14;
    drawSparkle(ctx, 64, -36, 7.2 * pulse, PAL.coral, 'rgba(255, 111, 156, 0.45)');
    drawSparkle(ctx, 50, -54, 5.2, accent, 'rgba(255, 216, 89, 0.42)');
    drawSparkle(ctx, -56, -34, 5.0 * (2 - pulse), PAL.sky, 'rgba(86, 180, 255, 0.38)');
    drawSparkle(ctx, 74, -14, 4.2, PAL.lavender, 'rgba(181, 140, 255, 0.36)');

    ctx.restore();
  }

  // Fluffy glowing crescent moon pillow for 'sleepy' pose.
  function drawMoonPillow(ctx, x, y, tilt, accent) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);

    // Soft dreamy golden moonlight aura
    ctx.fillStyle = radial(ctx, 0, 0, 8, 0, 0, 48, [
      [0, 'rgba(255, 232, 134, 0.46)'],
      [0.58, 'rgba(255, 206, 118, 0.18)'],
      [1, 'rgba(255, 206, 118, 0)']
    ]);
    ctx.beginPath();
    ctx.arc(0, 0, 48, 0, TAU);
    ctx.fill();

    // Chubby plump crescent moon silhouette
    ctx.beginPath();
    ctx.moveTo(14, -27);
    ctx.bezierCurveTo(-18, -32, -36, -6, -26, 20);
    ctx.bezierCurveTo(-17, 38, 14, 38, 25, 20);
    ctx.bezierCurveTo(28, 14, 24, 9, 17, 11);
    ctx.bezierCurveTo(4, 15, -6, 6, -4, -7);
    ctx.bezierCurveTo(-2, -16, 8, -19, 16, -18);
    ctx.bezierCurveTo(22, -17, 23, -25, 14, -27);
    ctx.closePath();

    ctx.fillStyle = radial(ctx, -10, -10, 3, 0, 4, 38, [
      [0, '#fffce0'],
      [0.42, '#ffe885'],
      [0.80, accent],
      [1, '#eda134']
    ]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(168, 112, 34, 0.32)';
    ctx.lineWidth = 1.35;
    ctx.stroke();

    // Soft inner plush crescent specular highlight
    ctx.beginPath();
    ellipsePath(ctx, -14, -6, 4.5, 12.5, 0.28);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.fill();

    // Cute tiny quilted stitch star dimples on pillow
    for (const [sx, sy] of [[-13, 14], [4, 24]]) {
      ctx.beginPath();
      ctx.arc(sx, sy, 1.6, 0, TAU);
      ctx.fillStyle = 'rgba(204, 130, 34, 0.38)';
      ctx.fill();
    }

    // Little dangling pearl-coral charm hanging from top crescent horn
    ctx.beginPath();
    ctx.moveTo(18, -22);
    ctx.lineTo(18, -11);
    ctx.strokeStyle = 'rgba(255, 244, 198, 0.85)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    drawSparkle(ctx, 18, -9, 3.8, '#ff98be', 'rgba(255, 152, 190, 0.38)');

    ctx.restore();
  }

  // Vector-stroked sleepy 'z' mark (ZERO ctx.fillText so chapters.js text baselines stay 100% static!).
  function drawVectorZ(ctx, x, y, s, color, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // Subtle lavender-indigo halo under-stroke so Zzz reads crisply on BOTH cream paper & cobalt night
    ctx.beginPath();
    ctx.moveTo(-s, -s);
    ctx.lineTo(s, -s);
    ctx.lineTo(-s, s);
    ctx.lineTo(s, s);
    ctx.strokeStyle = 'rgba(84, 68, 146, 0.42)';
    ctx.lineWidth = Math.max(2.6, s * 0.72);
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.5, s * 0.42);
    ctx.stroke();
    ctx.restore();
  }

  // Pose 9: 'sleepy' — hugging a fluffy glowing crescent moon pillow with calm drowsy arc eyes.
  function drawPoseSleepy(ctx, accent, eyeMode, t, reduced, shadow) {
    const breathe = reduced ? 0 : Math.sin(t * 1.5) * 2.2;
    const sway = reduced ? 0 : Math.sin(t * 1.2) * 0.03;
    const wag = reduced ? 0.05 : Math.sin(t * 1.6) * 0.08;

    if (shadow) {
      drawGroundShadow(ctx, 0, 86, 42, 10.5, 0.28);
    }

    ctx.save();
    ctx.translate(0, breathe);

    drawCatTail(ctx, 18, 52, wag, accent);
    drawBackpack(ctx, 22);

    // Cozy inward-turned standing boots
    drawVinylBoot(ctx, -15, 70, 0.08, accent);
    drawVinylBoot(ctx, 15, 70, -0.08, accent);

    drawTorso(ctx, 17, accent);

    // Big fluffy glowing crescent moon pillow hugged against chest
    drawMoonPillow(ctx, 2, 39, -0.14 + sway, accent);

    // Both plump vinyl arms wrapping affectionately around the moon pillow!
    drawVinylArm(ctx, -23, 27, -0.68, 25, 7.6, accent, false);
    drawVinylArm(ctx, 23, 27, 0.62, 24, 7.6, accent, false);

    // Head tilted gently onto upper moon pillow tip
    drawHelmetHead(ctx, -2, -23, -0.11 + sway, accent, eyeMode, t, reduced);

    // Soft floating vector Zzz clear on the open left side + dreamy stars!
    const zFloat = reduced ? 0 : Math.sin(t * 2.0) * 3.0;
    drawVectorZ(ctx, -56, -54 + zFloat * 0.6, 4.4, '#ffd966', 0.94);
    drawVectorZ(ctx, -68, -70 + zFloat, 5.8, '#ffea99', 0.88);
    drawSparkle(ctx, -58, -26 - zFloat * 0.4, 4.8, '#b8a8ff', 'rgba(184, 168, 255, 0.40)');
    drawSparkle(ctx, 64, -34 + zFloat * 0.5, 4.6, accent, 'rgba(255, 216, 89, 0.38)');

    ctx.restore();
  }

  // Open pastel hardcover notebook with fluttering coral bookmark ribbon for 'reading' pose.
  function drawOpenBook(ctx, x, y, t, reduced) {
    ctx.save();
    ctx.translate(x, y);

    const ribbonSway = reduced ? 0 : Math.sin(t * 2.6) * 2.6;

    // Soft warm reading light halo
    ctx.fillStyle = radial(ctx, 0, -4, 4, 0, -4, 42, [
      [0, 'rgba(255, 246, 206, 0.42)'],
      [1, 'rgba(255, 246, 206, 0)']
    ]);
    ctx.beginPath();
    ellipsePath(ctx, 0, -4, 42, 24, 0);
    ctx.fill();

    // Fluttering coral bookmark ribbon hanging below spine
    ctx.beginPath();
    ctx.moveTo(-2.8, 12);
    ctx.quadraticCurveTo(-2 + ribbonSway * 0.5, 22, -3.2 + ribbonSway, 30);
    ctx.lineTo(0.2 + ribbonSway, 26.2);
    ctx.lineTo(3.4 + ribbonSway, 30);
    ctx.quadraticCurveTo(2.4 + ribbonSway * 0.5, 22, 2.8, 12);
    ctx.closePath();
    ctx.fillStyle = linear(ctx, 0, 12, 0, 30, [
      [0, '#ff8eb6'],
      [1, '#e84c82']
    ]);
    ctx.fill();

    // Soft AO shadow cast behind book onto spacesuit chest for 3D depth
    ctx.beginPath();
    ellipsePath(ctx, 0, 7, 34, 14, 0);
    ctx.fillStyle = PAL.ao;
    ctx.fill();

    // Pastel lavender-periwinkle hardcover backing
    ctx.beginPath();
    ctx.moveTo(-33, -12);
    ctx.quadraticCurveTo(-16, -17.5, 0, -11);
    ctx.quadraticCurveTo(16, -17.5, 33, -12);
    ctx.lineTo(35, 15.5);
    ctx.quadraticCurveTo(16, 11.2, 0, 17.5);
    ctx.quadraticCurveTo(-16, 11.2, -35, 15.5);
    ctx.closePath();
    ctx.fillStyle = linear(ctx, -32, -12, 32, 16, [
      [0, '#aba0f0'],
      [0.5, '#8a7ad6'],
      [1, '#6d5db8']
    ]);
    ctx.fill();
    ctx.strokeStyle = PAL.outline;
    ctx.lineWidth = 1.25;
    ctx.stroke();

    // Open cream left & right pages
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, -11);
      ctx.quadraticCurveTo(side * 14, -17.5, side * 28, -12.5);
      ctx.lineTo(side * 29.5, 10.5);
      ctx.quadraticCurveTo(side * 14, 6.2, 0, 12.2);
      ctx.closePath();
      ctx.fillStyle = linear(ctx, 0, -14, side * 29, 10, [
        [0, '#ebe3f2'],
        [0.2, '#fffdf9'],
        [1, '#f8f2e8']
      ]);
      ctx.fill();
      ctx.strokeStyle = 'rgba(138, 124, 174, 0.25)';
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }

    // Crisp mini printed lines on left page
    ctx.strokeStyle = '#c5badb';
    ctx.lineWidth = 1.45;
    ctx.lineCap = 'round';
    for (const ly of [-7.5, -3.2, 1.1, 5.2]) {
      ctx.beginPath();
      ctx.moveTo(-23, ly);
      ctx.lineTo(ly === 5.2 ? -10 : -6, ly + 1.2);
      ctx.stroke();
    }

    // Cute mini illustration box + lines on right page
    ctx.beginPath();
    roundRectPath(ctx, 7, -8.5, 15, 7.5, 2.2);
    ctx.fillStyle = '#ffe9a8';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(11.5, -4.8, 2.0, 0, TAU);
    ctx.fillStyle = PAL.coral;
    ctx.fill();
    for (const ly of [2.5, 6.2]) {
      ctx.beginPath();
      ctx.moveTo(6.5, ly);
      ctx.lineTo(22, ly - 1.0);
      ctx.strokeStyle = '#c5badb';
      ctx.stroke();
    }

    // Center spine crease
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(0, 12.5);
    ctx.strokeStyle = 'rgba(116, 100, 158, 0.36)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.restore();
  }

  // Pose 10: 'reading' — holding an open tiny pastel notebook with a coral bookmark ribbon.
  function drawPoseReading(ctx, accent, eyeMode, t, reduced, shadow) {
    const bob = reduced ? 0 : Math.sin(t * 1.9) * 2.0;
    const wag = reduced ? 0.14 : Math.sin(t * 2.5) * 0.12;

    if (shadow) {
      drawGroundShadow(ctx, 0, 86, 42, 10.5, 0.29);
    }

    ctx.save();
    ctx.translate(0, bob);

    drawCatTail(ctx, 18, 52, wag, accent);
    drawBackpack(ctx, 22);

    drawVinylBoot(ctx, -16, 70, -0.05, accent);
    drawVinylBoot(ctx, 16, 70, 0.05, accent);

    drawTorso(ctx, 17, accent);

    // Arms curving inward to hold open notebook
    drawVinylArm(ctx, -23, 27, -0.42, 23, 7.4, accent, false);
    drawVinylArm(ctx, 23, 27, 0.42, 23, 7.4, accent, false);

    // Open pastel book held right in front of chest
    drawOpenBook(ctx, 0, 44, t, reduced);

    // Cute plump paws clasping the left & right edges of the book
    for (const side of [-1, 1]) {
      const px = side * 28.5;
      const py = 46;
      ctx.save();
      ctx.beginPath();
      ellipsePath(ctx, px, py, 7.2, 6.2, side * 0.2);
      ctx.fillStyle = radial(ctx, px - 2, py - 2, 1, px, py, 8, [
        [0, PAL.pearlTop],
        [0.6, PAL.pearlHi],
        [1, PAL.pearlMid]
      ]);
      ctx.fill();
      ctx.strokeStyle = PAL.outline;
      ctx.lineWidth = 1.15;
      ctx.stroke();
      ctx.restore();
    }

    // Affectionate gentle reading nod
    drawHelmetHead(ctx, 0, -22, reduced ? 0.03 : 0.03 + Math.sin(t * 1.4) * 0.025, accent, eyeMode, t, reduced);

    drawSparkle(ctx, -52, -38, 5.2, accent, 'rgba(255, 216, 89, 0.38)');
    drawSparkle(ctx, 54, -40, 4.6, PAL.coral, 'rgba(255, 111, 156, 0.34)');

    ctx.restore();
  }

  // Cute retro coral-and-gold megaphone shouting happy sparks for 'megaphone' pose.
  function drawMegaphone(ctx, x, y, tilt, accent, t, reduced) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);

    // Golden handle underneath
    ctx.beginPath();
    roundRectPath(ctx, -8, 6, 7.5, 16, 3.6);
    ctx.fillStyle = linear(ctx, -8, 6, 0, 22, [
      [0, PAL.goldLight],
      [0.5, accent],
      [1, PAL.goldDeep]
    ]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 88, 18, 0.28)';
    ctx.lineWidth = 1.0;
    ctx.stroke();

    // Pearl-white mouthpiece cap
    ctx.beginPath();
    roundRectPath(ctx, -18, -6.5, 9, 13, 4.2);
    ctx.fillStyle = linear(ctx, -18, -6, -9, 6, [
      [0, PAL.pearlTop],
      [0.6, PAL.pearlMid],
      [1, PAL.pearlShade]
    ]);
    ctx.fill();
    ctx.strokeStyle = PAL.outline;
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Glossy coral tapered horn cone
    ctx.beginPath();
    ctx.moveTo(-11, -7.2);
    ctx.lineTo(18, -17.5);
    ctx.lineTo(18, 17.5);
    ctx.lineTo(-11, 7.2);
    ctx.closePath();
    ctx.fillStyle = linear(ctx, 0, -17, 0, 17, [
      [0, '#ffa4c6'],
      [0.36, '#ff689d'],
      [0.82, '#e64680'],
      [1, '#b82f62']
    ]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(130, 38, 74, 0.30)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Crisp white gloss highlight stripe on cone
    ctx.beginPath();
    ctx.moveTo(-7, -5.2);
    ctx.lineTo(13, -12.6);
    ctx.lineTo(13, -8.5);
    ctx.lineTo(-7, -2.2);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.56)';
    ctx.fill();

    // Flared golden bell rim
    ctx.beginPath();
    ellipsePath(ctx, 19, 0, 7.2, 18.8, 0);
    ctx.fillStyle = linear(ctx, 13, -18, 25, 18, [
      [0, PAL.goldLight],
      [0.45, accent],
      [1, PAL.goldDeep]
    ]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 88, 18, 0.32)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Deep cosmic inner megaphone bell
    ctx.beginPath();
    ellipsePath(ctx, 19.6, 0, 4.4, 13.6, 0);
    ctx.fillStyle = linear(ctx, 15, 0, 24, 0, [
      [0, '#2a1d54'],
      [1, '#583e96']
    ]);
    ctx.fill();

    // Animated joyful sound-wave arcs & sparks bursting out!
    const pulse = reduced ? 0.5 : (t * 1.4) % 1;
    for (let i = 0; i < 2; i++) {
      const p = (pulse + i * 0.5) % 1;
      const rr = 14 + p * 18;
      const alpha = reduced ? (i === 0 ? 0.85 : 0.52) : (1 - p) * 0.9;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(22, 0, rr, -0.58, 0.58);
      ctx.strokeStyle = i === 0 ? accent : PAL.sky;
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.restore();
    }

    const sp = reduced ? 1 : 0.88 + Math.sin(t * 4.8) * 0.16;
    drawSparkle(ctx, 38, -14, 5.6 * sp, accent, 'rgba(255, 216, 89, 0.48)');
    drawSparkle(ctx, 43, 8, 4.6 * (2 - sp), '#ff92b8', 'rgba(255, 146, 184, 0.42)');

    ctx.restore();
  }

  // Pose 11: 'megaphone' — energetic cheer stance shouting happy sparks through a retro megaphone.
  function drawPoseMegaphone(ctx, accent, eyeMode, t, reduced, shadow) {
    const bob = reduced ? 0 : Math.sin(t * 3.4) * 3.2;
    const tilt = reduced ? 0.06 : 0.06 + Math.sin(t * 3.4) * 0.03;
    const wag = reduced ? 0.18 : Math.sin(t * 4.5) * 0.22;

    if (shadow) {
      drawGroundShadow(ctx, -2, 86, 42 - bob * 0.5, 10.2, 0.28);
    }

    ctx.save();
    ctx.translate(-10, bob);

    // Tail wagging happily behind left hip
    ctx.save();
    ctx.scale(-1, 1);
    drawCatTail(ctx, 18, 52, wag, accent);
    ctx.restore();

    drawBackpack(ctx, 22);

    drawVinylBoot(ctx, -16, 70, -0.10, accent);
    drawVinylBoot(ctx, 16, 70, 0.12, accent);

    drawTorso(ctx, 17, accent, { tilt });

    // Left arm pumped high in joyful encouragement
    drawVinylArm(ctx, -23, 25, 2.22 + (reduced ? 0 : Math.sin(t * 4.2) * 0.08), 30, 7.6, accent, true);

    // Right arm holding megaphone handle up beside cheek
    drawVinylArm(ctx, 23, 27, -2.02, 26, 7.5, accent, false);

    drawHelmetHead(ctx, 2, -24, tilt * 0.85, accent, eyeMode, t, reduced);

    // Retro coral-and-gold megaphone shouting happy sparks (clear of right earpod!)
    drawMegaphone(ctx, 57, -6, -0.28 + (reduced ? 0 : Math.sin(t * 4.2) * 0.06), accent, t, reduced);

    // Paw wrapping megaphone grip
    ctx.save();
    ctx.beginPath();
    ellipsePath(ctx, 51, 9, 7.4, 6.0, -0.25);
    ctx.fillStyle = radial(ctx, 49, 7, 1, 51, 9, 8, [
      [0, PAL.pearlTop],
      [0.6, PAL.pearlHi],
      [1, PAL.pearlMid]
    ]);
    ctx.fill();
    ctx.strokeStyle = PAL.outline;
    ctx.lineWidth = 1.15;
    ctx.stroke();
    ctx.restore();

    drawSparkle(ctx, -56, -46, 5.4, accent, 'rgba(255, 216, 89, 0.42)');

    ctx.restore();
  }

  // Cute rounded sky-blue & gold mini toolbox for 'toolbox' pose.
  function drawMiniToolbox(ctx, x, y, tilt, accent) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);

    // Arched golden carry handle
    ctx.beginPath();
    ctx.moveTo(-10, -13);
    ctx.bezierCurveTo(-10, -26, 10, -26, 10, -13);
    ctx.strokeStyle = '#d9881c';
    ctx.lineWidth = 6.2;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-10, -13);
    ctx.bezierCurveTo(-10, -25.5, 10, -25.5, 10, -13);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3.8;
    ctx.stroke();

    // Plump rounded sky-blue toolbox body
    ctx.beginPath();
    roundRectPath(ctx, -22, -13, 44, 30, 9.5);
    ctx.fillStyle = radial(ctx, -9, -8, 2, 2, 4, 32, [
      [0, '#a8e6ff'],
      [0.42, '#5db9ff'],
      [0.85, '#3b8ce8'],
      [1, '#296bc4']
    ]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(32, 74, 146, 0.34)';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // Glossy lid seam & upper bevel highlight
    ctx.beginPath();
    ctx.moveTo(-21, -2);
    ctx.lineTo(21, -2);
    ctx.strokeStyle = 'rgba(28, 66, 134, 0.32)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.beginPath();
    roundRectPath(ctx, -17, -10.5, 34, 4.2, 2.1);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.fill();

    // Twin golden clasp latches
    for (const lx of [-11.5, 11.5]) {
      ctx.beginPath();
      roundRectPath(ctx, lx - 3.2, -5.8, 6.4, 8.2, 2.2);
      ctx.fillStyle = linear(ctx, lx, -6, lx, 3, [
        [0, PAL.goldLight],
        [0.5, accent],
        [1, PAL.goldDeep]
      ]);
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 88, 18, 0.34)';
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }

    // Crisp white-and-gold star emblem embossed on toolbox front
    star4Path(ctx, 0, 7.2, 5.4, 2.2);
    ctx.fillStyle = '#fffdf2';
    ctx.fill();

    ctx.restore();
  }

  // Pose 12: 'toolbox' — cheerful handy stance carrying a rounded sky-blue & gold mini toolbox.
  function drawPoseToolbox(ctx, accent, eyeMode, t, reduced, shadow) {
    const bob = reduced ? 0 : Math.sin(t * 2.4) * 2.6;
    const boxSwing = reduced ? 0.08 : 0.08 + Math.sin(t * 2.4 - 0.5) * 0.06;
    const wag = reduced ? 0.12 : Math.sin(t * 3.1) * 0.15;

    if (shadow) {
      drawGroundShadow(ctx, 4, 86, 48 - bob * 0.4, 10.5, 0.28);
    }

    ctx.save();
    ctx.translate(-8, bob);

    // Tail curving gently behind left hip
    ctx.save();
    ctx.scale(-1, 1);
    drawCatTail(ctx, 18, 52, wag, accent);
    ctx.restore();

    drawBackpack(ctx, 22);

    drawVinylBoot(ctx, -16, 70, -0.06, accent);
    drawVinylBoot(ctx, 16, 70, 0.08, accent);

    drawTorso(ctx, 17, accent);

    // Left paw raised cheerfully in a handy wave
    drawVinylArm(ctx, -24, 27, 2.12 + (reduced ? 0 : Math.sin(t * 3.4) * 0.08), 28, 7.6, accent, true);

    // Right arm carrying the sky-blue & gold mini toolbox
    drawVinylArm(ctx, 23, 27, -0.76, 28, 7.5, accent, false);

    // Rounded sky-blue & gold mini toolbox dangling cleanly from right paw
    drawMiniToolbox(ctx, 50, 62, boxSwing, accent);

    // Plump paw gripping the golden handle cleanly
    ctx.save();
    ctx.beginPath();
    ellipsePath(ctx, 47, 42, 7.6, 6.2, 0.2);
    ctx.fillStyle = radial(ctx, 45, 40, 1, 47, 42, 8, [
      [0, PAL.pearlTop],
      [0.6, PAL.pearlHi],
      [1, PAL.pearlMid]
    ]);
    ctx.fill();
    ctx.strokeStyle = PAL.outline;
    ctx.lineWidth = 1.15;
    ctx.stroke();
    ctx.restore();

    drawHelmetHead(ctx, 0, -24, reduced ? -0.03 : -0.03 + Math.sin(t * 1.6) * 0.035, accent, eyeMode, t, reduced);

    drawSparkle(ctx, 68, 28, 5.4, accent, 'rgba(255, 216, 89, 0.44)');
    drawSparkle(ctx, -56, -42, 5.2, PAL.sky, 'rgba(86, 180, 255, 0.40)');
    drawSparkle(ctx, 52, -40, 4.4, PAL.coral, 'rgba(255, 111, 156, 0.34)');

    ctx.restore();
  }

  function defaultEyeForPose(pose) {
    if (pose === 'sleepy') return 'sleepy';
    if (pose === 'magnify' || pose === 'reading') return 'focus';
    if (pose === 'watering' || pose === 'cloud' || pose === 'peek' || pose === 'megaphone' || pose === 'toolbox') return 'happy';
    return 'star';
  }

  function draw(ctx, pose, cx, cy, size, options = {}) {
    if (!ctx || typeof ctx.save !== 'function' || typeof ctx.restore !== 'function') return;
    const s = num(size, 0);
    if (s <= 0) return;

    const opts = options && typeof options === 'object' ? options : {};
    const safePose = POSE_SET.has(pose) ? pose : 'pillar';
    const reduced = Boolean(opts.reduced);
    const t = reduced ? 0 : num(opts.t, 0);
    const accent = typeof opts.accent === 'string' && opts.accent.trim() ? opts.accent.trim() : PAL.goldMid;
    const eyeMode = opts.eyeMode === 'star' || opts.eyeMode === 'happy' || opts.eyeMode === 'focus'
      ? opts.eyeMode
      : defaultEyeForPose(safePose);
    const shadow = opts.shadow !== false;

    const x = num(cx, 0);
    const y = num(cy, 0);
    const unit = s / 200;

    ctx.save();
    try {
      ctx.translate(x, y);
      ctx.scale(unit, unit);

      if (safePose === 'watering') {
        drawPoseWatering(ctx, accent, eyeMode, t, reduced, shadow);
      } else if (safePose === 'cloud') {
        drawPoseCloud(ctx, accent, eyeMode, t, reduced, shadow);
      } else if (safePose === 'rooftop') {
        drawPoseRooftop(ctx, accent, eyeMode, t, reduced, shadow);
      } else if (safePose === 'peek') {
        drawPosePeek(ctx, accent, eyeMode, t, reduced, shadow);
      } else if (safePose === 'cheer') {
        drawPoseCheer(ctx, accent, eyeMode, t, reduced, shadow);
      } else if (safePose === 'magnify') {
        drawPoseMagnify(ctx, accent, eyeMode, t, reduced, shadow);
      } else if (safePose === 'artist') {
        drawPoseArtist(ctx, accent, eyeMode, t, reduced, shadow);
      } else if (safePose === 'sleepy') {
        drawPoseSleepy(ctx, accent, eyeMode, t, reduced, shadow);
      } else if (safePose === 'reading') {
        drawPoseReading(ctx, accent, eyeMode, t, reduced, shadow);
      } else if (safePose === 'megaphone') {
        drawPoseMegaphone(ctx, accent, eyeMode, t, reduced, shadow);
      } else if (safePose === 'toolbox') {
        drawPoseToolbox(ctx, accent, eyeMode, t, reduced, shadow);
      } else {
        drawPosePillar(ctx, accent, eyeMode, t, reduced, shadow);
      }
    } finally {
      ctx.restore();
    }
  }

  globalThis.WrappedToyboxMascot = Object.freeze({ POSES, draw });
})();
