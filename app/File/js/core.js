/* ============================================================
 *  File/js/core.js —— 应用核心（状态 / 撤销恢复 / 启动 / 主标签 / 通用工具）
 *  来源：原 File/app.js 第 1-254、2345-2404 行
 *  依赖：data.js 必须先加载；DOMContentLoaded 在所有脚本加载后触发
 *  ⚠ 本文件按 index.html 中的顺序加载，顺序不可随意调整
 * ============================================================ */
// ============================================================
//  app.js —— 应用层
// ============================================================

let activeMainTab = 'home';
let studentSearchKeyword = '';
let selectedStudentIds = [];
let startupBlocksTimer = null;

// 结构性 SVG 图标（img/icons/*.svg，通过 CSS mask + currentColor 适配全部主题）
function uiIcon(name, extraClass) {
    const safe = String(name || '').replace(/[^a-z0-9-]/g, '');
    if (!safe) return '';
    return `<span class="ui-icon icon-${safe}${extraClass ? ' ' + extraClass : ''}" aria-hidden="true"></span>`;
}

/* ============================================================
 *  撤销 / 恢复
 * ============================================================ */
const MAX_HISTORY = 30;
let undoStack = [];
let redoStack = [];
let isUndoing = false;

function pushHistory() {
    if (isUndoing) return;
    try {
        undoStack.push(JSON.stringify(data));
        if (undoStack.length > MAX_HISTORY) undoStack.shift();
        redoStack = [];
    } catch (e) {}
}
function undo() {
    if (undoStack.length === 0) { showToast('没有可撤销的操作', 'info'); return; }
    redoStack.push(JSON.stringify(data));
    if (redoStack.length > MAX_HISTORY) redoStack.shift();
    const prev = undoStack.pop();
    isUndoing = true;
    try { data = JSON.parse(prev); saveData(); updateUI(); showToast('已撤销', 'success'); }
    catch (e) { showToast('撤销失败', 'error'); }
    finally { isUndoing = false; }
}
function redo() {
    if (redoStack.length === 0) { showToast('没有可恢复的操作', 'info'); return; }
    undoStack.push(JSON.stringify(data));
    if (undoStack.length > MAX_HISTORY) undoStack.shift();
    const next = redoStack.pop();
    isUndoing = true;
    try { data = JSON.parse(next); saveData(); updateUI(); showToast('已恢复', 'success'); }
    catch (e) { showToast('恢复失败', 'error'); }
    finally { isUndoing = false; }
}

/* ============================================================
 *  座位点击防抖
 * ============================================================ */
const CLICK_DEBOUNCE_MS = 500;
const seatLastClickMap = new Map();
function isDebounced(studentId) {
    const t = Date.now();
    const last = seatLastClickMap.get(studentId) || 0;
    if (t - last < CLICK_DEBOUNCE_MS) return true;
    seatLastClickMap.set(studentId, t);
    return false;
}

/* ============================================================
 *  ⭐ 座位状态快照：只让「刚变化」的座位播放动画
 * ============================================================ */
let lastSeatStateMap = new Map();

function computeSeatState(studentId) {
    if (activeMainTab === 'attendance') {
        return getStudentStatus(studentId) === 'in' ? 'in' : '';
    }
    if (activeMainTab === 'points') {
        return selectedStudentIds.includes(studentId) ? 'sel' : '';
    }
    if (activeMainTab === 'morning') {
        const tagId = morningState.marks[studentId];
        if (!tagId) return '';
        const tag = getMorningTags().find(t => t.id === tagId);
        return tag ? tag.type : '';
    }
    return '';
}

/** 在 renderClassroomInto 完成后调用：给状态变化的座位加 .seat-anim */
function applySeatAnimClasses(container) {
    if (!container) return;
    const seats = container.querySelectorAll('.seat-item[data-student-id]');
    seats.forEach(seat => {
        const sid = parseInt(seat.dataset.studentId, 10);
        if (isNaN(sid)) return;
        const now = computeSeatState(sid);
        const prev = lastSeatStateMap.get(sid);
        if (now && now !== prev) {
            seat.classList.add('seat-anim');
            // 动画结束后移除，避免影响后续 transform
            seat.addEventListener('animationend', () => {
                seat.classList.remove('seat-anim');
            }, { once: true });
        }
    });
    // 更新快照
    container.querySelectorAll('.seat-item[data-student-id]').forEach(seat => {
        const sid = parseInt(seat.dataset.studentId, 10);
        if (!isNaN(sid)) lastSeatStateMap.set(sid, computeSeatState(sid));
    });
}

/* ============================================================
 *  启动
 * ============================================================ */
function initApp() {
    loadData();
    if (typeof initTheme === 'function') initTheme();
    initMorning();
    startClock();

    switchMainTab(getDefaultMainTab());
    applyTopClockVisibility();
    bindPointsBlankClick();
    try { initPodiumLayoutObserver(); } catch (e) {}

    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        // 管理员验证弹窗优先取消，避免只移除遮罩却遗留未完成的验证
        if (document.querySelector('.admin-auth-overlay')) {
            if (typeof cancelAdminAuthPrompt === 'function') cancelAdminAuthPrompt();
            return;
        }
        // ⭐ 先退出座位放大
        const fullscreenCard = document.querySelector('.card.seat-fullscreen');
        if (fullscreenCard) {
            closeSeatFullscreen(fullscreenCard, true);
            return;
        }
        const overlay = document.querySelector('.modal-overlay');
        if (overlay) { overlay.remove(); return; }
        selectedStudentIds = [];
        morningState.popoverId = null;
        updateUI();
    });

    window.addEventListener('resize', () => {
        if (activeMainTab === 'morning' && morningState.popoverId) {
            positionMorningPopover();
        }
        if (activeMainTab === 'home') {
            try { layoutPodiumTies(); } catch (e) {}
        }
    });
    startStartupReveal();
}

// 启动动画：白屏停留更久，随后整页淡入，并把当前页面的板块逐块“放置”到位
function prepareStartupBlocks() {
    const root = document.documentElement;
    if (startupBlocksTimer) { clearTimeout(startupBlocksTimer); startupBlocksTimer = null; }
    document.querySelectorAll('.startup-enter').forEach(el => {
        el.classList.remove('startup-enter');
        el.style.removeProperty('--enter-order');
    });
    root.classList.remove('startup-blocks');
    const blocks = Array.from(document.querySelectorAll('.app-container .card'))
        .filter(el => !el.classList.contains('seat-fullscreen') && el.getClientRects().length > 0)
        .slice(0, 8);
    if (blocks.length === 0) return;
    blocks.forEach((el, i) => {
        el.classList.add('startup-enter');
        el.style.setProperty('--enter-order', String(i));
    });
    root.classList.add('startup-blocks');
    const low = root.classList.contains('perf-low');
    const duration = low ? 720 : 1050;
    const stagger = low ? 125 : 180;
    const fade = low ? 1050 : 1500;
    const total = Math.max(fade, (blocks.length - 1) * stagger + duration);
    startupBlocksTimer = setTimeout(() => {
        root.classList.remove('startup-blocks');
        document.querySelectorAll('.startup-enter').forEach(el => {
            el.classList.remove('startup-enter');
            el.style.removeProperty('--enter-order');
        });
        startupBlocksTimer = null;
    }, total + 120);
}
function startStartupReveal() {
    const root = document.documentElement;
    if (root.classList.contains('app-ready')) return;
    let reduce = false;
    try { reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) {}
    const reveal = () => {
        if (!reduce) prepareStartupBlocks();
        root.classList.remove('app-booting');
        root.classList.add('app-ready');
    };
    if (reduce) { reveal(); return; }
    // 白屏停留：普通设备约 450ms，低配/触摸设备约 300ms；之后白幕缓慢淡出，板块逐个浮现到位
    const hold = root.classList.contains('perf-low') ? 300 : 450;
    setTimeout(reveal, hold);
}

function startClock() {
    const el = document.getElementById('currentTime');
    if (!el) return;
    const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
    function tick() {
        const d = new Date();
        const p = n => String(n).padStart(2, '0');
        el.textContent = `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} 星期${weekdays[d.getDay()]} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
    }
    tick();
    setInterval(tick, 1000);
}

/* ============================================================
 *  统一刷新
 * ============================================================ */
function updateUI() {
    const safe = (fn, label) => { try { fn(); } catch (e) { console.warn('[updateUI]', label, e); } };
    safe(() => { if (typeof applyTheme === 'function') applyTheme(); }, 'theme');
    safe(() => { if (typeof updateThemeSettingsUI === 'function') updateThemeSettingsUI(); }, 'themeSettings');
    safe(() => renderClassroomInto('classroomAttendance'), 'classroomAttendance');
    safe(() => renderClassroomInto('classroomPoints'),     'classroomPoints');
    safe(() => renderClassroomInto('classroomMorning'),    'classroomMorning');
    safe(() => renderAttendanceList(),  'attendanceList');
    safe(() => renderTagList(),         'tagList');
    safe(() => renderStudentDetail(),   'studentDetail');
    safe(() => renderRankList(),        'rankList');
    safe(() => renderStudentTable(),    'studentTable');
    safe(() => renderMorningTags(),     'morningTags');
    safe(() => renderMorningMarkedList(), 'morningMarkedList');
    safe(() => renderDbSessionList(),   'dbSessionList');
    safe(() => updateHint(),            'updateHint');
    safe(() => updateStats(),           'updateStats');
    if (activeMainTab === 'home') safe(() => renderPodium(), 'podium');
}

function updateStats() {
    const badge = document.getElementById('studentCountBadge');
    if (badge) badge.textContent = `${data.students.length} 人`;
}

function goToSetting(section) {
    switchMainTab('settings');
    setTimeout(() => scrollToSetting(section), 50);
}

function switchMainTab(tab) {
    activeMainTab = tab;
    selectedStudentIds = [];
    morningState.popoverId = null;
    // 切换面板时清空快照，避免跨面板误判
    lastSeatStateMap = new Map();

    document.querySelectorAll('.tab-nav-main .tab-btn').forEach(b => {
        b.classList.toggle('active', b.dataset.tab === tab);
    });
    const panels = {
        home:       { el: document.getElementById('homePanel'),       display: 'block' },
        attendance: { el: document.getElementById('attendancePanel'), display: 'block' },
        points:     { el: document.getElementById('pointsPanel'),     display: 'block' },
        morning:    { el: document.getElementById('morningPanel'),    display: 'block' },
        lottery:    { el: document.getElementById('lotteryPanel'),    display: 'block' },
        dbmeter:    { el: document.getElementById('dbmeterPanel'),    display: 'block' },
        students:   { el: document.getElementById('studentsPanel'),   display: 'flex'  },
        settings:   { el: document.getElementById('settingsPanel'),   display: 'block' }
    };
    Object.entries(panels).forEach(([key, { el, display }]) => {
        if (el) el.style.display = (key === tab) ? display : 'none';
    });
    updateSeatZoomLayer(tab);

    // ⭐ 退出任何残留的座位放大
    resetSeatFullscreen();

    if (tab === 'home') { try { renderHomePanel(); } catch (e) {} }
    if (tab === 'morning') {
        try { renderClassroomInto('classroomMorning'); } catch (e) {}
        try { renderMorningTags(); } catch (e) {}
        try { renderMorningMarkedList(); } catch (e) {}
    }
    if (tab === 'lottery') { try { renderLotteryPanel(); } catch (e) {} }
    if (tab === 'dbmeter') { try { initDbMeter(); } catch (e) {} }
    if (tab === 'settings') { try { initSettingsPanel(); } catch (e) {} }

    try { updateUI(); } catch (e) { console.error('updateUI:', e); }
}

/* ============================================================
 *  ⭐ 座位表放大
 * ============================================================ */
function setSeatZoomButtonState(card, isFull) {
    const btn = document.querySelector(`.seat-zoom-btn[data-target="${card.id}"]`);
    if (!btn) return;
    btn.innerHTML = uiIcon(isFull ? 'collapse' : 'expand');
    btn.title = isFull ? '退出放大' : '放大座位表';
    btn.setAttribute('aria-label', btn.title);
    btn.setAttribute('aria-expanded', isFull ? 'true' : 'false');
}
function updateSeatZoomLayer(tab) {
    document.querySelectorAll('.seat-zoom-btn[data-panel]').forEach(btn => {
        btn.classList.toggle('is-visible', btn.dataset.panel === tab);
    });
}
function prefersReducedMotion() {
    try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
}
function resetSeatFullscreen() {
    document.querySelectorAll('.card.seat-fullscreen').forEach(card => {
        if (card._seatZoomAnim) {
            try { card._seatZoomAnim.cancel(); } catch (e) {}
            card._seatZoomAnim = null;
        }
        card.classList.remove('seat-fullscreen');
        card._zoomAnimating = false;
        setSeatZoomButtonState(card, false);
    });
    document.documentElement.classList.remove('seat-fullscreen-open');
}
function closeSeatFullscreen(card, animate) {
    if (!card || !card.classList.contains('seat-fullscreen')) return;
    const root = document.documentElement;
    const finish = () => {
        card.classList.remove('seat-fullscreen');
        card._zoomAnimating = false;
        card._seatZoomAnim = null;
        setSeatZoomButtonState(card, false);
        root.classList.remove('seat-fullscreen-open');
    };
    if (animate === false || card._zoomAnimating || prefersReducedMotion() || typeof card.animate !== 'function') {
        finish();
        return;
    }
    const fullRect = card.getBoundingClientRect();
    card.classList.remove('seat-fullscreen');
    const targetRect = card.getBoundingClientRect();
    card.classList.add('seat-fullscreen');
    if (!fullRect.width || !fullRect.height) { finish(); return; }
    const dx = targetRect.left - fullRect.left;
    const dy = targetRect.top - fullRect.top;
    const sx = targetRect.width / fullRect.width;
    const sy = targetRect.height / fullRect.height;
    const duration = root.classList.contains('perf-low') ? 200 : 320;
    card._zoomAnimating = true;
    let anim;
    try {
        anim = card.animate([
            { transformOrigin: 'top left', transform: 'translate(0px, 0px) scale(1, 1)', opacity: 1 },
            { transformOrigin: 'top left', transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`, opacity: 1 }
        ], { duration, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
    } catch (e) { finish(); return; }
    card._seatZoomAnim = anim;
    anim.onfinish = finish;
    anim.oncancel = () => { card._zoomAnimating = false; card._seatZoomAnim = null; };
}
function toggleSeatFullscreen(cardId) {
    const card = document.getElementById(cardId);
    if (!card || card._zoomAnimating) return;
    const root = document.documentElement;
    if (card.classList.contains('seat-fullscreen')) {
        closeSeatFullscreen(card, true);
    } else {
        setSeatZoomButtonState(card, true);
        if (prefersReducedMotion() || typeof card.animate !== 'function') {
            card.classList.add('seat-fullscreen');
            root.classList.add('seat-fullscreen-open');
        } else {
            const first = card.getBoundingClientRect();
            card.classList.add('seat-fullscreen');
            root.classList.add('seat-fullscreen-open');
            const last = card.getBoundingClientRect();
            if (!first.width || !first.height || !last.width || !last.height) {
                // 无有效尺寸时直接完成状态切换
            } else {
                const dx = first.left - last.left;
                const dy = first.top - last.top;
                const sx = first.width / last.width;
                const sy = first.height / last.height;
                const duration = root.classList.contains('perf-low') ? 200 : 320;
                card._zoomAnimating = true;
                try {
                    const anim = card.animate([
                        { transformOrigin: 'top left', transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`, opacity: 0.86 },
                        { transformOrigin: 'top left', transform: 'translate(0px, 0px) scale(1, 1)', opacity: 1 }
                    ], { duration, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
                    card._seatZoomAnim = anim;
                    anim.onfinish = () => { card._zoomAnimating = false; card._seatZoomAnim = null; };
                    anim.oncancel = () => { card._zoomAnimating = false; card._seatZoomAnim = null; };
                } catch (e) { card._zoomAnimating = false; card._seatZoomAnim = null; }
            }
        }
    }
    // 放大/退出后重定位早读气泡
    if (activeMainTab === 'morning' && morningState.popoverId) {
        requestAnimationFrame(() => positionMorningPopover());
    }
}

/* ============================================================
 *  ⭐ 积分面板空白点击取消选择
 * ============================================================ */
function bindPointsBlankClick() {
    const panel = document.getElementById('pointsPanel');
    if (!panel) return;
    panel.addEventListener('click', (e) => {
        // 点到座位、按钮、输入、卡片标题、放大按钮 → 不处理
        if (e.target.closest('.seat-item, .btn, input, select, textarea, .card-title, .seat-zoom-btn')) return;
        if (selectedStudentIds.length === 0) return;
        selectedStudentIds = [];
        updateUI();
    });
}


/* ============================================================
 *  通用工具
 * ============================================================ */
function openModal(innerHTML, afterRender) {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `<div class="modal-box">${innerHTML}</div>`;
    document.getElementById('modalContainer').appendChild(overlay);
    if (typeof afterRender === 'function') afterRender();
}
function closeModal(btn) {
    const overlay = btn.closest ? btn.closest('.modal-overlay') : null;
    if (overlay) overlay.remove();
}
function bindGenderPicker() {
    const btns = document.querySelectorAll('.gender-picker .gender-btn');
    btns.forEach(btn => {
        btn.onclick = () => { btns.forEach(b => b.classList.remove('active')); btn.classList.add('active'); };
    });
}
function bindTypePicker() {
    const btns = document.querySelectorAll('.type-picker .type-btn');
    btns.forEach(btn => {
        btn.onclick = () => { btns.forEach(b => b.classList.remove('active')); btn.classList.add('active'); };
    });
}
function csvCell(text) {
    const s = String(text == null ? '' : text);
    if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
        return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
}
function downloadBlob(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}
function showToast(message, type = 'info', duration = 2200) {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
        el.style.opacity = '0';
        el.style.transform = 'translateX(40px)';
        el.style.transition = 'all 0.3s';
        setTimeout(() => el.remove(), 300);
    }, duration);
}

/* ============================================================
 *  ⭐ 固定学生编号（看板内部编号）徽标
 *  固定编号 = student.id，不随积分/排名变化；默认关闭不输出
 * ============================================================ */
function renderStudentIdBadge(id) {
    if (!data.settings.showStudentId) return '';
    const n = Number(id);
    if (!Number.isFinite(n)) return '';
    return `<span class="student-id-badge" title="看板内部编号">#${n}</span>`;
}

window.addEventListener('DOMContentLoaded', initApp);
