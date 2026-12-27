/* Wiki 教程：移动导航、本页目录自动生成、滚动高亮 */
(function () {
  'use strict';
  function initHeaderNav() {
    var toggle = document.getElementById('navToggle');
    var nav = document.getElementById('siteNav');
    if (!toggle || !nav) return;
    function close() { toggle.setAttribute('aria-expanded', 'false'); }
    toggle.addEventListener('click', function () {
      toggle.setAttribute('aria-expanded', toggle.getAttribute('aria-expanded') === 'true' ? 'false' : 'true');
    });
    nav.querySelectorAll('a').forEach(function (a) { a.addEventListener('click', close); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    document.addEventListener('click', function (e) { if (!nav.contains(e.target) && !toggle.contains(e.target)) close(); });
  }
  function initProgress() {
    var bar = document.getElementById('scrollProgress');
    if (!bar) return;
    var ticking = false;
    function update() {
      ticking = false;
      var max = document.documentElement.scrollHeight - window.innerHeight;
      var r = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      bar.style.transform = 'scaleX(' + r.toFixed(4) + ')';
    }
    window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
    window.addEventListener('resize', update, { passive: true });
    update();
  }
  function initSidebar() {
    var btn = document.getElementById('wikiSideToggle');
    var side = document.getElementById('wikiSidebar');
    if (!btn || !side) return;
    btn.addEventListener('click', function () {
      var open = side.classList.toggle('is-open');
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      var hint = btn.querySelector('span');
      if (hint) hint.textContent = open ? '收起分类 ▴' : '展开分类 ▾';
    });
  }
  function initToc() {
    var article = document.getElementById('wikiContent');
    var nav = document.getElementById('tocNav');
    if (!article) return;
    var headings = Array.prototype.slice.call(article.querySelectorAll('h2, h3'));
    var items = [];
    headings.forEach(function (h, i) {
      h.id = 'sec-' + (i + 1);
      items.push({ id: h.id, text: h.textContent.trim(), level: h.tagName === 'H3' ? 3 : 2 });
    });
    function linksHtml() {
      return items.map(function (it) {
        return '<a href="#' + it.id + '" class="level-' + it.level + '">' + it.text.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</a>';
      }).join('');
    }
    if (nav) {
      nav.innerHTML = items.length ? linksHtml() : '<a href="#wikiContent">文章开头</a>';
      nav.classList.add('toc-nav');
    }
    /* 移动端折叠目录，插在文章标题区之后 */
    if (items.length) {
      var details = document.createElement('details');
      details.className = 'wiki-toc-mobile';
      details.innerHTML = '<summary>本页目录 · ' + items.length + ' 个章节</summary><div class="toc-mobile-body"><div class="toc-nav">' + linksHtml() + '</div></div>';
      var meta = article.querySelector('.wiki-meta');
      if (meta && meta.nextSibling) article.insertBefore(details, meta.nextSibling);
      else article.insertBefore(details, article.firstChild);
      details.addEventListener('click', function (e) {
        if (e.target.tagName === 'A') details.removeAttribute('open');
      });
    }
    if (!items.length || !('IntersectionObserver' in window)) return;
    var allLinks = Array.prototype.slice.call(document.querySelectorAll('#tocNav a, .toc-mobile-body a'));
    function setActive(id) {
      allLinks.forEach(function (a) { a.classList.toggle('is-active', a.getAttribute('href') === '#' + id); });
    }
    var visible = {};
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { visible[en.target.id] = en.isIntersecting; });
      for (var i = 0; i < items.length; i++) {
        if (visible[items[i].id]) { setActive(items[i].id); return; }
      }
    }, { rootMargin: '-96px 0px -72% 0px', threshold: 0 });
    headings.forEach(function (h) { observer.observe(h); });
    setActive(items[0].id);
  }
  function init() {
    initHeaderNav();
    initProgress();
    initSidebar();
    initToc();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
