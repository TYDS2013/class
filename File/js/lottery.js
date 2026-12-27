/* ============================================================
 *  File/js/lottery.js —— 抽奖
 *  来源：原 File/app.js 第 2961-3186 行
 *  依赖：data.js、core.js
 *  ⚠ 本文件按 index.html 中的顺序加载，顺序不可随意调整
 * ============================================================ */

/* ============================================================
 *  抽奖
 * ============================================================ */

const lotteryState = {
    rolling: false,
    intervalId: null
};

function onLotteryCountChange(value) {
    const n = parseInt(value, 10);
    if (isNaN(n) || n < 1 || n > 20) {
        showToast('抽奖人数需为 1-20', 'error');
        const inp = document.getElementById('lotteryCount');
        if (inp) inp.value = data.settings.lotteryCount || 1;
        return;
    }
    data.settings.lotteryCount = n;
    saveData();
    const setInp = document.getElementById('setLotteryCount');
    if (setInp) setInp.value = n;
    showToast(`抽奖人数已设为 ${n}`, 'success', 1500);
}

function renderLotteryPanel() {
    const inp = document.getElementById('lotteryCount');
    if (inp) inp.value = data.settings.lotteryCount || 1;
    renderLotteryResult();
}

function saveLotterySettings() {
    const count = parseInt(document.getElementById('lotteryCount').value, 10);
    if (isNaN(count) || count < 1 || count > 20) {
        showToast('抽奖人数需为 1-20', 'error'); return;
    }
    data.settings.lotteryCount = count;
    saveData();
}

function startLottery() {
    if (lotteryState.rolling) return;
    if (data.students.length === 0) {
        showToast('学生列表为空，请先添加学生', 'warning'); return;
    }

    const count = data.settings.lotteryCount || 1;
    const pool = [...data.students];

    lotteryState.rolling = true;
    const displayEl = document.getElementById('lotteryName');
    const statusBadge = document.getElementById('lotteryStatusBadge');
    const startBtn = document.getElementById('lotteryStartBtn');

    if (statusBadge) statusBadge.textContent = '滚动中...';
    if (startBtn) startBtn.disabled = true;

    const rollNames = pool.map(s => s.name);
    let elapsed = 0;
    const rollInterval = 60;
    const totalDuration = 2000;

    lotteryState.intervalId = setInterval(() => {
        const name = rollNames[Math.floor(Math.random() * rollNames.length)];
        if (displayEl) displayEl.textContent = name;
        elapsed += rollInterval;
        if (elapsed >= totalDuration) {
            clearInterval(lotteryState.intervalId);
            const shuffled = [...pool].sort(() => Math.random() - 0.5);
            const winners = shuffled.slice(0, Math.min(count, shuffled.length));
            finishLottery(winners);
        }
    }, rollInterval);
}

function finishLottery(winners) {
    lotteryState.rolling = false;
    lotteryState.intervalId = null;

    const displayEl = document.getElementById('lotteryName');
    const statusBadge = document.getElementById('lotteryStatusBadge');
    const startBtn = document.getElementById('lotteryStartBtn');

    const n = winners.length;
    let fontSize = 48;
    if (n <= 1) fontSize = 56;
    else if (n === 2) fontSize = 42;
    else if (n <= 4) fontSize = 32;
    else if (n <= 6) fontSize = 26;
    else if (n <= 9) fontSize = 22;
    else if (n <= 12) fontSize = 18;
    else fontSize = 15;

    if (displayEl) {
        displayEl.style.fontSize = fontSize + 'px';
        displayEl.innerHTML = winners
            .map(w => `<span class="lottery-winner">${escapeHtml(w.name)}</span>`)
            .join('');
    }
    if (statusBadge) statusBadge.innerHTML = `${uiIcon('sparkles')} 抽中 ${winners.length} 人`;
    if (startBtn) startBtn.disabled = false;

    data.lastLotteryResult = winners.map(w => ({ id: w.id, name: w.name, time: now() }));
    archiveLotteryResult(winners);
    saveData();

    renderLotteryResult();
    showToast(`🎉 恭喜：${winners.map(w => w.name).join('、')}`, 'success', 4000);
}
function renderLotteryResult() {
    const container = document.getElementById('lotteryResultList');
    if (!container) return;
    const result = data.lastLotteryResult || [];
    if (result.length === 0) {
        container.innerHTML = '<div class="empty-hint">尚未抽奖</div>';
        return;
    }
    let html = '';
    result.forEach((r, i) => {
        html += `
            <div class="lottery-result-row">
                <span class="lottery-result-num">${i + 1}</span>
                <span class="lottery-result-name">${escapeHtml(r.name)}${renderStudentIdBadge(r.id)}</span>
                <span class="lottery-result-time">${r.time}</span>
            </div>
        `;
    });
    container.innerHTML = html;
}

async function clearLotteryResult() {
    if (!data.lastLotteryResult || data.lastLotteryResult.length === 0) return;
    if (!(await requireAdminAuth('清除中奖名单'))) return;
    if (!confirm('确定清除中奖名单吗？')) return;
    pushHistory();
    data.lastLotteryResult = [];
    saveData();
    renderLotteryResult();
    const displayEl = document.getElementById('lotteryName');
    if (displayEl) displayEl.textContent = '点击下方按钮开始抽奖';
    const statusBadge = document.getElementById('lotteryStatusBadge');
    if (statusBadge) statusBadge.textContent = '准备就绪';
}

function applyHomeSettingsFromPanel() {
    const showTopClockEl = document.getElementById('setShowTopClock');
    const courseDaysEl = document.getElementById('setCourseDays');
    const defaultTabEl = document.getElementById('setDefaultTab');
    const showIdEl = document.getElementById('setShowStudentId');
    const showTopClock = showTopClockEl ? showTopClockEl.checked : data.settings.hideTopClock !== true;
    const courseDays = parseInt(courseDaysEl ? courseDaysEl.value : (data.settings.courseDays || 5), 10);
    const defaultTab = defaultTabEl ? defaultTabEl.value : getDefaultMainTab();
    const showStudentId = showIdEl ? showIdEl.checked : (data.settings.showStudentId === true);

    if (isNaN(courseDays) || courseDays < 1 || courseDays > 7) {
        showToast('上课天数需为 1-7 之间', 'error'); return;
    }
    if (!MAIN_TAB_KEYS.includes(defaultTab)) {
        showToast('默认打开页面无效，请重新选择', 'error'); return;
    }
    pushHistory();
    data.settings.hideTopClock = !showTopClock;
    data.settings.courseDays = courseDays;
    data.settings.defaultTab = defaultTab;
    data.settings.showStudentId = showStudentId;
    saveData();
    applyTopClockVisibility();
    renderHomeCourseTable();
    updateUI();
    showToast('✅ 首页设置已保存', 'success');
}

function applyLotterySettingsFromPanel() {
    const count = parseInt(document.getElementById('setLotteryCount').value, 10);
    if (isNaN(count) || count < 1 || count > 20) {
        showToast('抽奖人数需为 1-20', 'error'); return;
    }
    pushHistory();
    data.settings.lotteryCount = count;
    saveData();

    const inp = document.getElementById('lotteryCount');
    if (inp) inp.value = count;

    showToast(`✅ 抽奖人数已保存为 ${count}`, 'success');
}

/* ============================================================
 *  抽奖历史归档
 * ============================================================ */
function showLotteryArchive() {
    const archives = getLotteryArchives();
    let listHtml = '';
    if (archives.length === 0) {
        listHtml = '<div class="empty-hint">暂无归档</div>';
    } else {
        [...archives].reverse().forEach((arc, i) => {
            const realIdx = archives.length - 1 - i;
            const names = arc.winners.map(w => w.name).join('、');
            listHtml += `
                <div class="archive-item">
                    <div class="archive-header">
                        <div>
                            <strong><span class="ui-icon icon-calendar" aria-hidden="true"></span> ${arc.archivedAt}</strong>
                            <span class="archive-reason">（${arc.count} 人）</span>
                        </div>
                        <button class="btn btn-danger btn-xs" onclick="removeLotteryArchive(${realIdx})">删除</button>
                    </div>
                    <div class="archive-summary">${escapeHtml(names)}</div>
                </div>
            `;
        });
    }
    document.querySelectorAll('.modal-overlay').forEach(o => o.remove());
    openModal(`
        <h3><span class="ui-icon icon-dice" aria-hidden="true"></span> 抽奖历史归档</h3>
        <div class="archive-list">${listHtml}</div>
        <div class="modal-actions">
            ${archives.length > 0 ? '<button class="btn btn-danger" onclick="confirmClearLotteryArchives()">清空全部</button>' : ''}
            <button class="btn btn-outline" onclick="closeModal(this)">关闭</button>
        </div>
    `);
}

async function removeLotteryArchive(idx) {
    if (!(await requireAdminAuth('删除抽奖归档'))) return;
    if (!confirm('确定删除该归档吗？')) return;
    pushHistory();
    deleteLotteryArchive(idx);
    saveData();
    showLotteryArchive();
}

async function confirmClearLotteryArchives() {
    if (!(await requireAdminAuth('清空全部抽奖归档'))) return;
    if (!confirm('确定清空所有抽奖归档吗？')) return;
    pushHistory();
    clearLotteryArchives();
    saveData();
    showLotteryArchive();
}
