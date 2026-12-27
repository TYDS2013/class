/* ============================================================
 *  File/js/home.js —— 首页 / 领奖台 / 时钟 / 日程 / 课程表
 *  来源：原 File/app.js 第 2519-2960 行
 *  依赖：data.js、core.js、data-transfer.js
 *  ⚠ 本文件按 index.html 中的顺序加载，顺序不可随意调整
 * ============================================================ */

/* ============================================================
 *  首页 —— 领奖台 / 时钟 / 日程 / 课程表
 * ============================================================ */

let homeClockInterval = null;

function renderHomePanel() {
    // 领奖台由 updateUI() 在首页激活时统一刷新，避免切换标签时重复渲染
    renderHomeClock();
    renderHomeSchedule();
    renderHomeCourseTable();
    applyTopClockVisibility();
}

function renderPodium() {
    const container = document.getElementById('podiumWrap');
    if (!container) return;
    const ranking = getRanking();
    if (ranking.length === 0) {
        container.innerHTML = '<div class="empty-hint">暂无学生</div>';
        return;
    }

    // 按竞赛名次分组，只保留第 1/2/3 名；同分同组并排，共享一个名次柱子
    const groupByRank = {};
    [1, 2, 3].forEach(rank => {
        const members = ranking.filter(item => item.rank === rank);
        if (members.length > 0) groupByRank[rank] = members;
    });

    const renderPerson = (item, rank) => {
        const medal = rank === 1 ? '<span class="ui-icon icon-medal-1" aria-hidden="true"></span>' : rank === 2 ? '<span class="ui-icon icon-medal-2" aria-hidden="true"></span>' : '<span class="ui-icon icon-medal-3" aria-hidden="true"></span>';
        return `
            <div class="podium-person place-${rank}">
                <div class="podium-medal">${medal}</div>
                <div class="podium-name">${escapeHtml(item.name)}${renderStudentIdBadge(item.id)}</div>
                <div class="podium-points">${item.points} 分</div>
            </div>
        `;
    };

    // 视觉顺序：左=第 2 名，中=第 1 名，右=第 3 名；缺失的名次不渲染空台子
    const visualOrder = [2, 1, 3].filter(rank => groupByRank[rank]);
    let html = '<div class="podium-stage">';
    visualOrder.forEach(rank => {
        const members = groupByRank[rank];
        html += `
            <div class="podium-slot podium-slot-${rank}" data-rank="${rank}" data-count="${members.length}">
                <div class="podium-persons">
                    ${members.map(item => renderPerson(item, rank)).join('')}
                </div>
                <div class="podium-block block-${rank}">${rank}</div>
                <div class="podium-tie-note"></div>
            </div>
        `;
    });
    html += '</div>';
    container.innerHTML = html;

    // 同帧完成宽度测量与省略判断，避免先显示全部再跳变
    layoutPodiumTies();
}

let podiumResizeObserver = null;
let podiumLastLayoutWidth = -1;

/**
 * 领奖台并列组自适应：
 * 先按完整横排测量每组自然宽度；可用宽度不够时，从最宽的并列组开始省略，
 * 只保留内部编号最小的第 1 位，并在柱子下方显示“其余 N 人分数并列”。
 */
function layoutPodiumTies() {
    const wrap = document.getElementById('podiumWrap');
    if (!wrap) return;
    const slots = Array.from(wrap.querySelectorAll('.podium-slot'));
    if (slots.length === 0) return;
    if (wrap.clientWidth <= 0) return;
    podiumLastLayoutWidth = wrap.clientWidth;

    // 先还原完整状态再测量，避免上一次的省略状态影响自然宽度
    slots.forEach(slot => slot.classList.remove('is-compact'));

    const wrapStyle = getComputedStyle(wrap);
    const padLeft = parseFloat(wrapStyle.paddingLeft) || 0;
    const padRight = parseFloat(wrapStyle.paddingRight) || 0;
    const avail = wrap.clientWidth - padLeft - padRight;
    const stage = wrap.querySelector('.podium-stage');
    const stageStyle = stage ? getComputedStyle(stage) : null;
    const gap = stageStyle ? (parseFloat(stageStyle.columnGap) || parseFloat(stageStyle.gap) || 0) : 0;
    const MIN_SLOT_WIDTH = 90;

    const items = slots.map(slot => {
        const row = slot.querySelector('.podium-persons');
        const count = parseInt(slot.dataset.count, 10) || 1;
        const rowWidth = row ? row.scrollWidth : 0;
        const naturalWidth = Math.max(MIN_SLOT_WIDTH, rowWidth);
        return { slot, count, naturalWidth, width: naturalWidth, compact: false };
    });

    const totalWidth = arr => arr.reduce((sum, it) => sum + it.width, 0) + gap * Math.max(0, arr.length - 1);
    while (totalWidth(items) > avail + 0.5) {
        const candidates = items.filter(it => !it.compact && it.count > 1);
        if (candidates.length === 0) break;
        candidates.sort((a, b) => b.naturalWidth - a.naturalWidth || b.count - a.count);
        const target = candidates[0];
        target.compact = true;
        target.width = MIN_SLOT_WIDTH;
    }

    items.forEach(it => {
        if (!it.compact) return;
        it.slot.classList.add('is-compact');
        const note = it.slot.querySelector('.podium-tie-note');
        if (note) note.textContent = `${it.count - 1}人分数并列`;
    });
}

function initPodiumLayoutObserver() {
    if (podiumResizeObserver || typeof ResizeObserver === 'undefined') return;
    const wrap = document.getElementById('podiumWrap');
    if (!wrap) return;
    podiumResizeObserver = new ResizeObserver(() => {
        // 只在首页可见且宽度发生变化时重算；高度变化（如省略提示出现）不必重复计算
        if (activeMainTab === 'home' && wrap.clientWidth > 0 && wrap.clientWidth !== podiumLastLayoutWidth) {
            layoutPodiumTies();
        }
    });
    podiumResizeObserver.observe(wrap);
}

function renderHomeClock() {
    const timeEl = document.getElementById('homeClockTime');
    const dateEl = document.getElementById('homeClockDate');
    if (!timeEl) return;

    const update = () => {
        const d = new Date();
        const p = n => String(n).padStart(2, '0');
        const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
        timeEl.textContent = `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
        dateEl.textContent = `${d.getFullYear()}年${p(d.getMonth()+1)}月${p(d.getDate())}日 星期${weekdays[d.getDay()]}`;
    };
    update();
    if (homeClockInterval) clearInterval(homeClockInterval);
    homeClockInterval = setInterval(update, 1000);

    const show = data.settings.showHomeClock !== false;
    toggleHomeClockDisplay(show);
}

function toggleHomeClock() {
    data.settings.hideTopClock = !data.settings.hideTopClock;
    saveData();
    applyTopClockVisibility();
}

function applyTopClockVisibility() {
    const topClock = document.getElementById('currentTime');
    const btn = document.getElementById('homeClockToggle');
    const hide = !!data.settings.hideTopClock;
    if (topClock) topClock.style.display = hide ? 'none' : '';
    if (btn) btn.textContent = hide ? '显示顶部时钟' : '隐藏顶部时钟';
}
function toggleHomeClockDisplay(show) {
    const display = document.getElementById('homeClockDisplay');
    const btn = document.getElementById('homeClockToggle');
    if (!display) return;
    display.style.display = show ? 'block' : 'none';
    if (btn) btn.textContent = show ? '隐藏时钟' : '显示时钟';
}

function formatScheduleTime(str) {
    if (!str) return '';
    const m = str.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
    if (m) return `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}`;
    return str;
}

function renderHomeSchedule() {
    const container = document.getElementById('homeScheduleList');
    if (!container) return;
    const schedules = (data.homeSchedules || []).slice()
        .sort((a, b) => (a.time || '').localeCompare(b.time || ''));
    if (schedules.length === 0) {
        container.innerHTML = '<div class="empty-hint">暂无日程，点击「新增日程」添加</div>';
        return;
    }
    let html = '';
    schedules.forEach(s => {
        const students = (s.studentIds || []).map(id => getStudent(id)).filter(Boolean);
        const studentTags = students.map(st =>
            `<span class="schedule-student">@${escapeHtml(st.name)}</span>`
        ).join('');
        html += `
            <div class="schedule-item">
                <div class="schedule-time">${escapeHtml(formatScheduleTime(s.time))}</div>
                <div class="schedule-content">
                    <div class="schedule-text">${escapeHtml(s.content || '')}</div>
                    ${studentTags ? `<div class="schedule-students">${studentTags}</div>` : ''}
                </div>
                <button class="btn btn-danger btn-xs" onclick="deleteSchedule(${s.id})">删除</button>
            </div>
        `;
    });
    container.innerHTML = html;
}

let scheduleSelectedIds = new Set();

function showAddScheduleModal() {
    document.querySelectorAll('.modal-overlay').forEach(o => o.remove());
    scheduleSelectedIds = new Set();

    const d = new Date();
    const p = n => String(n).padStart(2, '0');
    const defaultDT = `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;

    openModal(`
        <h3><span class="ui-icon icon-calendar" aria-hidden="true"></span> 新增班级日程</h3>
        <div class="form-group">
            <label>时间（年月日 + 时刻）</label>
            <input type="datetime-local" id="scheduleDateTime" value="${defaultDT}" />
        </div>
        <div class="form-group">
            <label>内容</label>
            <input type="text" id="scheduleContent" placeholder="例如：交作业、值日、班会..." />
        </div>
        <div class="form-group">
            <label>@ 提醒学生（可多选）</label>
            <div class="search-field"><span class="ui-icon icon-search" aria-hidden="true"></span><input type="text" id="scheduleStudentSearch" placeholder="搜索学生姓名..." class="schedule-search-input" oninput="filterScheduleStudents(this.value)" /></div>
            <div class="schedule-student-list" id="scheduleStudentList"></div>
        </div>
        <div class="modal-actions">
            <button class="btn btn-outline" onclick="closeModal(this)">取消</button>
            <button class="btn btn-primary" onclick="confirmAddSchedule(this)">确定</button>
        </div>
    `, () => {
        renderScheduleStudentList('');
        setTimeout(() => document.getElementById('scheduleContent')?.focus(), 60);
    });
}

function renderScheduleStudentList(keyword) {
    const container = document.getElementById('scheduleStudentList');
    if (!container) return;

    container.querySelectorAll('input[type="checkbox"]').forEach(cb => {
        const id = parseInt(cb.value, 10);
        if (cb.checked) scheduleSelectedIds.add(id);
        else scheduleSelectedIds.delete(id);
    });

    const kw = (keyword || '').trim().toLowerCase();
    const filtered = kw
        ? data.students.filter(s => s.name.toLowerCase().includes(kw))
        : data.students;

    if (filtered.length === 0) {
        container.innerHTML = '<div class="empty-hint">未找到匹配的学生</div>';
        return;
    }

    let html = '';
    filtered.forEach(s => {
        const checked = scheduleSelectedIds.has(s.id) ? 'checked' : '';
        html += `
            <label class="schedule-student-option">
                <input type="checkbox" value="${s.id}" ${checked} />
                <span>${escapeHtml(s.name)}${renderStudentIdBadge(s.id)}</span>
            </label>
        `;
    });
    container.innerHTML = html;
}

function filterScheduleStudents(keyword) {
    renderScheduleStudentList(keyword);
}

function confirmAddSchedule(btn) {
    const overlay = btn.closest('.modal-overlay');
    const datetime = document.getElementById('scheduleDateTime').value;
    const content = document.getElementById('scheduleContent').value.trim();

    overlay.querySelectorAll('.schedule-student-list input[type="checkbox"]').forEach(cb => {
        const id = parseInt(cb.value, 10);
        if (cb.checked) scheduleSelectedIds.add(id);
        else scheduleSelectedIds.delete(id);
    });
    const checked = Array.from(scheduleSelectedIds);

    if (!datetime) { showToast('请选择时间', 'error'); return; }
    if (!content) { showToast('请输入内容', 'error'); return; }

    pushHistory();
    data.homeSchedules = data.homeSchedules || [];
    data.homeSchedules.push({
        id: genId(),
        time: datetime,
        content,
        studentIds: checked,
        createdAt: now()
    });
    saveData();
    closeModal(btn);
    renderHomeSchedule();
    showToast('已添加日程', 'success');
}
async function deleteSchedule(id) {
    if (!(await requireAdminAuth('删除班级日程'))) return;
    if (!confirm('确定删除该日程吗？')) return;
    pushHistory();
    data.homeSchedules = (data.homeSchedules || []).filter(s => s.id !== id);
    saveData();
    renderHomeSchedule();
    showToast('已删除', 'info');
}

function renderHomeCourseTable() {
    const container = document.getElementById('homeCourseTable');
    const badge = document.getElementById('courseStatusBadge');
    if (!container) return;

    const ct = data.courseTable;
    if (!ct || !ct.rows || ct.rows.length === 0) {
        container.innerHTML = '<div class="empty-hint">尚未导入课程表，点击「导入表格」上传 CSV</div>';
        if (badge) badge.textContent = '未导入';
        return;
    }

    const nowMin = getNowMinutes();
    let currentRowIdx = -1;
    let nextRowIdx = -1;
    ct.rows.forEach((row, i) => {
        const [start, end] = parseTimeRange(row.time);
        if (start === null) return;
        if (nowMin >= start && nowMin < end) currentRowIdx = i;
        if (nowMin < start && nextRowIdx === -1) nextRowIdx = i;
    });

    let html = `<table class="course-table"><thead><tr><th class="course-time-col">时间</th>`;
    ct.headers.forEach(h => html += `<th>${escapeHtml(h)}</th>`);
    html += '</tr></thead><tbody>';

    ct.rows.forEach((row, i) => {
        const isCurrent = i === currentRowIdx;
        const isNext = i === nextRowIdx;
        const cls = isCurrent ? 'course-row-current' : (isNext ? 'course-row-next' : '');
        html += `<tr class="${cls}"><td class="course-time-col">${escapeHtml(row.time)}</td>`;
        row.cells.forEach(cell => html += `<td>${escapeHtml(cell || '')}</td>`);
        html += '</tr>';
    });
    html += '</tbody></table>';
    container.innerHTML = html;

    if (badge) {
        if (currentRowIdx >= 0) badge.innerHTML = uiIcon('book') + ' 正在上课';
        else if (nextRowIdx >= 0) badge.innerHTML = uiIcon('clock') + ' 即将上课';
        else badge.textContent = '空闲中';
    }
}

function getNowMinutes() {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
}

function parseTimeRange(str) {
    if (!str) return [null, null];
    const m = str.match(/(\d{1,2})[:：](\d{2})\s*[-~到至]\s*(\d{1,2})[:：](\d{2})/);
    if (m) {
        return [parseInt(m[1], 10) * 60 + parseInt(m[2], 10),
                parseInt(m[3], 10) * 60 + parseInt(m[4], 10)];
    }
    const m2 = str.match(/(\d{1,2})[:：](\d{2})/);
    if (m2) {
        const start = parseInt(m2[1], 10) * 60 + parseInt(m2[2], 10);
        return [start, start + 45];
    }
    return [null, null];
}

async function importCourseTable() {
    if (!(await requireAdminAuth('导入课程表'))) return;
    document.querySelectorAll('.modal-overlay').forEach(o => o.remove());
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.xlsx,.xlsm,.csv,.txt,.tsv,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel.sheet.macroEnabled.12';
    input.onchange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        try {
            const text = await readTableFile(file);
            const parsed = parseCourseTable(text);
            if (!parsed || parsed.rows.length === 0) {
                showToast('未解析到课程数据', 'warning'); return;
            }
            showCourseImportPreview(parsed);
        } catch (err) { showToast('解析失败：' + err.message, 'error'); }
    };
    input.click();
}

function parseCourseTable(text) {
    text = text.replace(/^\uFEFF/, '');
    const lines = text.split(/\r?\n/).filter(l => l.trim());
    if (lines.length === 0) throw new Error('文件为空');

    const firstLine = lines[0];
    let delimiter = ',';
    if (firstLine.includes('\t')) delimiter = '\t';
    else if (firstLine.includes(';')) delimiter = ';';
    else if (firstLine.includes('，')) delimiter = '，';

    const grid = lines.map(line => line.split(delimiter).map(c => normalizeCell(c).replace(/^["']|["']$/g, '')));

    const headers = grid[0].slice(1);
    const rows = [];
    for (let i = 1; i < grid.length; i++) {
        const row = grid[i];
        if (!row[0]) continue;
        rows.push({
            time: row[0],
            cells: row.slice(1)
        });
    }
    return { headers, rows };
}

function showCourseImportPreview(parsed) {
    const { headers, rows } = parsed;
    let html = `<table class="course-table"><thead><tr><th class="course-time-col">时间</th>`;
    headers.forEach(h => html += `<th>${escapeHtml(h)}</th>`);
    html += `</tr></thead><tbody>`;
    rows.forEach(row => {
        html += `<tr><td class="course-time-col">${escapeHtml(row.time)}</td>`;
        row.cells.forEach(c => html += `<td>${escapeHtml(c || '')}</td>`);
        html += '</tr>';
    });
    html += '</tbody></table>';

    document.querySelectorAll('.modal-overlay').forEach(o => o.remove());
    openModal(`
        <h3><span class="ui-icon icon-book-open" aria-hidden="true"></span> 课程表预览</h3>
        <div style="font-size:13px;color:var(--text-2);margin-bottom:10px;">
            共 <strong>${rows.length}</strong> 节课 · <strong>${headers.length}</strong> 天
        </div>
        <div class="course-preview-box">${html}</div>
        <div class="modal-actions">
            <button class="btn btn-outline" onclick="closeModal(this)">取消</button>
            <button class="btn btn-primary" id="confirmCourseBtn"
                    data-parsed='${JSON.stringify(parsed).replace(/'/g, "&#39;")}'
                    onclick="confirmImportCourse(this)">确认导入</button>
        </div>
    `);
}

function confirmImportCourse(btn) {
    try {
        const parsed = JSON.parse(btn.dataset.parsed);
        pushHistory();
        data.courseTable = parsed;
        data.settings.courseDays = parsed.headers.length;
        saveData();
        closeModal(btn);
        renderHomeCourseTable();
        showToast('✅ 课程表导入成功', 'success');
    } catch (err) { showToast('导入失败：' + err.message, 'error'); }
}

function showCourseSettings() {
    document.querySelectorAll('.modal-overlay').forEach(o => o.remove());
    const days = data.settings.courseDays || 5;

    openModal(`
        <h3><span class="ui-icon icon-settings" aria-hidden="true"></span> 课程表设置</h3>
        <div class="form-group">
            <label>上课天数（每周）</label>
            <input type="number" id="setCourseDays" min="1" max="7" value="${days}" />
            <small>提示：导入课程表后会自动匹配天数</small>
        </div>
        <div class="form-group">
            <label>导入的课程表</label>
            <div style="font-size:12px;color:var(--text-3);">
                ${data.courseTable ? `已导入 ${data.courseTable.rows.length} 节课，${data.courseTable.headers.length} 天` : '未导入'}
            </div>
        </div>
        <div class="modal-actions">
            ${data.courseTable ? '<button class="btn btn-danger" onclick="clearCourseTable(this)">清空课程表</button>' : ''}
            <button class="btn btn-outline" onclick="closeModal(this)">取消</button>
            <button class="btn btn-primary" onclick="confirmCourseSettings(this)">保存</button>
        </div>
    `);
}

function confirmCourseSettings(btn) {
    const days = parseInt(document.getElementById('setCourseDays').value, 10);
    if (isNaN(days) || days < 1 || days > 7) {
        showToast('天数需为 1-7 之间', 'error'); return;
    }
    pushHistory();
    data.settings.courseDays = days;
    saveData();
    closeModal(btn);
    renderHomeCourseTable();
    showToast('已保存', 'success');
}

async function clearCourseTable(btn) {
    if (!(await requireAdminAuth('清空课程表'))) return;
    if (!confirm('确定清空课程表吗？')) return;
    pushHistory();
    data.courseTable = null;
    saveData();
    closeModal(btn);
    renderHomeCourseTable();
    showToast('已清空课程表', 'info');
}
