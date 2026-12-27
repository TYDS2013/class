/* 官网 / Wiki 共用开屏动画：浅色薄幕 + 圆润品牌标识 + 内容渐显 */
(function () {
  'use strict';
  var root = document.documentElement;
  var reduce = false;
  try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
  function finish() {
    root.classList.remove('site-booting');
    root.classList.add('site-ready');
  }
  if (reduce) { finish(); return; }
  var hold = typeof window.__SITE_HOLD__ === 'number' ? window.__SITE_HOLD__ : 480;
  function start() {
    window.setTimeout(function () {
      finish();
      var veil = document.getElementById('startupVeil');
      if (veil) window.setTimeout(function () { veil.setAttribute('aria-hidden', 'true'); }, 900);
    }, hold);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
