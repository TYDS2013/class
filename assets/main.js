/* ============================================================
   班级管理看板 · 官网主页交互
   原生 JS，无外部依赖：滚动显现、视差、进度条、计数、主题实时切换。
   ============================================================ */
(function () {
  'use strict';

  var reduceMotion = false;
  try { reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) {}

  /* ---------- 移动导航 ---------- */
  function initNav() {
    var toggle = document.getElementById('navToggle');
    var nav = document.getElementById('siteNav');
    if (!toggle || !nav) return;
    function closeNav() { toggle.setAttribute('aria-expanded', 'false'); }
    toggle.addEventListener('click', function () {
      var open = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', open ? 'false' : 'true');
    });
    nav.querySelectorAll('a').forEach(function (a) { a.addEventListener('click', closeNav); });
    document.addEventListener('click', function (e) {
      if (!nav.contains(e.target) && !toggle.contains(e.target)) closeNav();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeNav(); });
  }

  /* ---------- 顶部阅读进度 ---------- */
  function initScrollProgress() {
    var bar = document.getElementById('scrollProgress');
    if (!bar) return;
    var ticking = false;
    function update() {
      ticking = false;
      var doc = document.documentElement;
      var max = doc.scrollHeight - window.innerHeight;
      var ratio = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      bar.style.transform = 'scaleX(' + ratio.toFixed(4) + ')';
    }
    window.addEventListener('scroll', function () {
      if (!ticking) { ticking = true; window.requestAnimationFrame(update); }
    }, { passive: true });
    window.addEventListener('resize', update, { passive: true });
    update();
  }

  /* ---------- 滚动显现 ---------- */
  function initReveal() {
    var items = Array.prototype.slice.call(document.querySelectorAll('[data-reveal]'));
    if (!items.length) return;
    if (reduceMotion || !('IntersectionObserver' in window)) {
      items.forEach(function (el) { el.classList.add('is-visible'); });
      return;
    }
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -6% 0px' });
    items.forEach(function (el) { observer.observe(el); });
  }

  /* ---------- 首屏轻微视差 ---------- */
  function initParallax() {
    if (reduceMotion) return;
    var items = Array.prototype.slice.call(document.querySelectorAll('[data-parallax]'));
    if (!items.length) return;
    var ticking = false;
    function update() {
      ticking = false;
      var y = window.scrollY;
      items.forEach(function (el) {
        if (y > window.innerHeight * 1.25) return;
        var speed = parseFloat(el.getAttribute('data-parallax')) || 0.03;
        el.style.transform = 'translate3d(0,' + (y * speed).toFixed(2) + 'px,0)';
      });
    }
    window.addEventListener('scroll', function () {
      if (!ticking) { ticking = true; window.requestAnimationFrame(update); }
    }, { passive: true });
    update();
  }

  /* ---------- 数字计数 ---------- */
  function initCounters() {
    var counters = Array.prototype.slice.call(document.querySelectorAll('[data-count]'));
    if (!counters.length) return;
    if (reduceMotion || !('IntersectionObserver' in window)) return;
    function animate(el) {
      var target = parseInt(el.getAttribute('data-count'), 10);
      if (isNaN(target) || target === 0) { el.textContent = String(target || 0); return; }
      var start = null;
      var duration = 1150;
      function step(now) {
        if (start === null) start = now;
        var p = Math.min(1, (now - start) / duration);
        var eased = 1 - Math.pow(1 - p, 3);
        el.textContent = String(Math.round(target * eased));
        if (p < 1) window.requestAnimationFrame(step);
        else el.textContent = String(target);
      }
      el.textContent = '0';
      window.requestAnimationFrame(step);
    }
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        animate(entry.target);
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.45 });
    counters.forEach(function (el) { observer.observe(el); });
  }

  /* ---------- 原创界面模拟数据（全部为虚构示例） ---------- */
  var DEMO_NAMES = [
    '小禾', '小满', '小川', '小舟', '小鹿', '小云',
    '小树', '小安', '小宁', '小乐', '小星', '小言',
    '小风', '小清', '小和', '小夏', '小初', '小远',
    '小知', '小行', '小愿', '小晨', '小暖', '小光'
  ];

  function initHeroBoard() {
    var grid = document.getElementById('heroSeatGrid');
    if (!grid) return;
    var absent = { 4: true, 10: true, 17: true };
    var empty = { 7: true };
    grid.innerHTML = DEMO_NAMES.map(function (name, i) {
      var cls = 'mini-seat';
      var mark = '到班';
      if (empty[i]) { cls += ' empty'; mark = '+ 空位'; }
      else if (absent[i]) { cls += ' absent'; mark = '请假'; }
      else cls += ' present';
      return '<div class="' + cls + '" data-index="' + i + '"><b>' + (empty[i] ? '' : name) + '</b><i>' + mark + '</i></div>';
    }).join('');
    if (reduceMotion) return;
    var pulseIndex = 2;
    var seats = grid.querySelectorAll('.mini-seat');
    window.setInterval(function () {
      if (document.hidden) return;
      seats.forEach(function (s) { s.classList.remove('pop'); });
      pulseIndex = (pulseIndex + 5) % seats.length;
      var seat = seats[pulseIndex];
      if (seat && !seat.classList.contains('empty')) {
        seat.classList.add('pop');
        window.setTimeout(function () { seat.classList.remove('pop'); }, 420);
      }
    }, 2800);
  }

  function initStaticDemos() {
    var att = document.getElementById('attendanceDemo');
    if (att) {
      var off = { 5: true, 16: true };
      att.innerHTML = DEMO_NAMES.slice(0, 18).map(function (name, i) {
        return '<div class="demo-seat ' + (off[i] ? 'off' : 'on') + '">' + name + '</div>';
      }).join('');
    }
    var rows = document.getElementById('transferDemoRows');
    if (rows) {
      var data = [
        ['小禾', '女', '1 排 1 列', '+6'],
        ['小满', '男', '1 排 2 列', '+4'],
        ['小川', '男', '2 排 1 列', '+3'],
        ['小舟', '女', '2 排 2 列', '+2']
      ];
      rows.innerHTML = '<div class="result-row head"><span>姓名</span><span>性别</span><span>座位</span><span>积分</span></div>' +
        data.map(function (r) { return '<div class="result-row"><span>' + r[0] + '</span><span>' + r[1] + '</span><span>' + r[2] + '</span><b>' + r[3] + '</b></div>'; }).join('');
    }
    var themeSeats = document.getElementById('themeSeatGrid');
    if (themeSeats) {
      var active = { 0: true, 8: true, 14: true };
      var good = { 3: true, 10: true, 20: true };
      themeSeats.innerHTML = DEMO_NAMES.slice(0, 24).map(function (name, i) {
        var cls = 'tp-seat';
        if (active[i]) cls += ' active';
        else if (good[i]) cls += ' good';
        return '<div class="' + cls + '">' + name + '</div>';
      }).join('');
    }
  }

  /* ---------- 主题实时切换 ---------- */
  var PREVIEW_VAR_KEYS = [
    '--p-bg', '--p-surface', '--p-soft', '--p-text', '--p-muted', '--p-border', '--p-accent',
    '--p-accent-soft', '--p-on-accent', '--p-green', '--p-green-soft', '--p-gold', '--p-seal',
    '--p-radius', '--p-shadow', '--p-edge', '--p-top', '--p-blur'
  ];
  var THEME_INFO = {
    original: {
      name: '原版样式',
      desc: '保留熟悉的蓝白节奏，把讲台的紫色渐变换成更克制的靛蓝与藏青，像一间收拾得刚刚好的教室。'
    },
    ink: {
      name: '水墨样式',
      desc: '宣纸米白、淡墨灰与朱砂印章。楷体标题和暖色阴影，让看板像一页刚刚落笔的课堂手记。'
    },
    liquid: {
      name: '液态玻璃',
      desc: '浅色通透的卡片、圆角胶囊与柔和景深。光线在表面轻轻流动，低配与触摸设备会自动退化为无模糊的磨砂质感。'
    }
  };
  var COLOR_INFO = {
    '#3D5FC4': '靛青', '#267C5D': '竹青', '#B5473A': '朱砂', '#7A4E79': '紫檀'
  };
  var appliedColorKeys = [];

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function hexToRgb(hex) {
    var n = parseInt(hex.replace('#', ''), 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  function rgbToHex(r, g, b) {
    function part(v) { return clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0'); }
    return '#' + part(r) + part(g) + part(b);
  }
  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b), h = 0, s = 0;
    var l = (max + min) / 2;
    if (max !== min) {
      var d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return { h: h, s: s, l: l };
  }
  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360 / 360;
    if (s === 0) { var v = l * 255; return { r: v, g: v, b: v }; }
    function hue2rgb(p, q, t) {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    }
    var q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    var p = 2 * l - q;
    return { r: hue2rgb(p, q, h + 1 / 3) * 255, g: hue2rgb(p, q, h) * 255, b: hue2rgb(p, q, h - 1 / 3) * 255 };
  }
  function hslHex(h, s, l) {
    var rgb = hslToRgb(h, clamp(s, 0, 1), clamp(l / 100, 0, 1));
    return rgbToHex(rgb.r, rgb.g, rgb.b);
  }
  function luminance(hex) {
    var rgb = hexToRgb(hex);
    function f(v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
    return 0.2126 * f(rgb.r) + 0.7152 * f(rgb.g) + 0.0722 * f(rgb.b);
  }
  function buildMonoVars(hex) {
    var rgb = hexToRgb(hex), hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
    var H = hsl.h, S = hsl.s, L = hsl.l * 100;
    var sem = Math.max(S, 0.18);
    var mk = function (sf, lp) { return hslHex(H, sf, lp); };
    var sat = function (min, f) { return clamp(Math.max(min, S * f), 0, 1); };
    var white = 1.05 / (luminance(hex) + 0.05);
    var dark = (luminance(hex) + 0.05) / (luminance('#10233F') + 0.05);
    return {
      '--p-bg': mk(sat(0.08, 0.25), 95.5),
      '--p-surface': mk(sat(0.08, 0.16), 99),
      '--p-soft': mk(sat(0.10, 0.22), 96.2),
      '--p-text': mk(sat(0.14, 0.28), 14),
      '--p-muted': mk(sat(0.10, 0.18), 45),
      '--p-border': mk(sat(0.14, 0.24), 87.5),
      '--p-accent': hex,
      '--p-accent-soft': mk(sat(0.20, 0.55), 93.5),
      '--p-on-accent': dark > white ? '#10233F' : '#FFFFFF',
      '--p-green': mk(sem * 0.82, 32),
      '--p-green-soft': mk(sat(0.20, 0.42), 93),
      '--p-gold': mk(sem * 0.72, 46),
      '--p-seal': mk(sem * 0.86, 28),
      '--p-radius': '14px',
      '--p-shadow': '0 0 0 1px rgba(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ',.12), 0 16px 42px rgba(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ',.16)',
      '--p-edge': mk(sat(0.14, 0.24), 84),
      '--p-top': mk(sat(0.08, 0.16), 99),
      '--p-blur': '0px'
    };
  }

  function initThemeLab() {
    var preview = document.getElementById('themePreview');
    if (!preview) return;
    var styleButtons = Array.prototype.slice.call(document.querySelectorAll('[data-demo-theme]'));
    var colorButtons = Array.prototype.slice.call(document.querySelectorAll('[data-demo-color]'));
    var nameEl = document.getElementById('themeDemoName');
    var descEl = document.getElementById('themeDemoDesc');

    function clearColorVars() {
      appliedColorKeys.forEach(function (key) { preview.style.removeProperty(key); });
      appliedColorKeys = [];
    }
    function setText(name, desc) {
      if (nameEl) nameEl.textContent = name;
      if (descEl) descEl.textContent = desc;
    }
    function applyStyle(style) {
      clearColorVars();
      preview.setAttribute('data-preview-theme', style);
      styleButtons.forEach(function (btn) {
        var active = btn.getAttribute('data-demo-theme') === style;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      colorButtons.forEach(function (btn) {
        btn.classList.remove('is-active');
        btn.setAttribute('aria-pressed', 'false');
      });
      var info = THEME_INFO[style] || THEME_INFO.original;
      setText(info.name, info.desc);
      var bar = preview.querySelector('.tp-bar i');
      if (bar) bar.style.width = style === 'ink' ? '76%' : (style === 'liquid' ? '61%' : '68%');
    }
    function applyColor(hex) {
      var vars = buildMonoVars(hex);
      clearColorVars();
      preview.setAttribute('data-preview-theme', 'color');
      Object.keys(vars).forEach(function (key) {
        preview.style.setProperty(key, vars[key]);
        if (PREVIEW_VAR_KEYS.indexOf(key) !== -1) appliedColorKeys.push(key);
      });
      styleButtons.forEach(function (btn) {
        btn.classList.remove('is-active');
        btn.setAttribute('aria-pressed', 'false');
      });
      colorButtons.forEach(function (btn) {
        var active = btn.getAttribute('data-demo-color').toUpperCase() === hex.toUpperCase();
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      var label = COLOR_INFO[hex.toUpperCase()] || '自定义';
      setText('单色主题 · ' + label, '整站由这一种颜色派生：背景、卡片、文字灰阶与按钮都染上同一种气质。只选一个颜色，也能拥有完整的视觉秩序。');
      var bar = preview.querySelector('.tp-bar i');
      if (bar) bar.style.width = '58%';
    }
    styleButtons.forEach(function (btn) {
      btn.addEventListener('click', function () { applyStyle(btn.getAttribute('data-demo-theme')); });
    });
    colorButtons.forEach(function (btn) {
      btn.addEventListener('click', function () { applyColor(btn.getAttribute('data-demo-color')); });
    });
    applyStyle('original');
  }

  function init() {
    initNav();
    initScrollProgress();
    initReveal();
    initParallax();
    initCounters();
    initHeroBoard();
    initStaticDemos();
    initThemeLab();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
