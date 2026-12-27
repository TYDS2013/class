/* ============================================================
 *  File/js/settings.js —— 设置面板 / 归档 / 清空重置
 *  来源：原 File/app.js 第 1487-1672、2224-2344 行
 *  依赖：data.js、core.js、dbmeter.js
 *  ⚠ 本文件按 index.html 中的顺序加载，顺序不可随意调整
 * ============================================================ */

/* ============================================================
 *  座位设置弹窗（快速入口）
 * ============================================================ */
function showSettingsModal() {
    const s = data.settings || {};
    const viewMode = s.viewMode === 'teacher' ? 'teacher' : 'student';
    document.querySelectorAll('.modal-overlay').forEach(o => o.remove());
    openModal(`
        <h3><span class="ui-icon icon-chair" aria-hidden="true"></span> 座位设置</h3>
        <div class="form-group"><label>行数（1-20）</label><input type="number" id="modalSetRows" min="1" max="20" value="${s.rows || 6}" /></div>
        <div class="form-group"><label>列数（1-20）</label><input type="number" id="modalSetCols" min="1" max="20" value="${s.cols || 6}" /></div>
        <div class="form-group"><label>过道位置</label><input type="text" id="modalSetAisles" placeholder="例如 2,5" value="${escapeHtml((s.aisles || []).map(a => a + 1).join(','))}" /><small>在第 N 列之后插入过道，列号从 1 开始，用逗号分隔</small></div>
        <div class="form-group"><label>视角</label>
            <div class="type-picker modal-view-picker">
                <button type="button" class="type-btn add${viewMode === 'student' ? ' active' : ''}" data-mview="student"><span class="ui-icon icon-student" aria-hidden="true"></span> 学生</button>
                <button type="button" class="type-btn add${viewMode === 'teacher' ? ' active' : ''}" data-mview="teacher"><span class="ui-icon icon-teacher" aria-hidden="true"></span> 教师</button>
            </div>
        </div>
        <div class="form-group"><label class="form-check-inline"><input type="checkbox" id="modalSetTeacherDesk"${s.teacherDesk !== false ? ' checked' : ''} /> 显示讲台</label></div>
        <div class="modal-actions">
            <button class="btn btn-outline" onclick="closeModal(this)">取消</button>
            <button class="btn btn-primary" onclick="applySeatSettingsFromModal(this)">保存座位设置</button>
        </div>
    `, () => {
        const btns = document.querySelectorAll('.modal-view-picker [data-mview]');
        btns.forEach(btn => {
            btn.onclick = () => {
                btns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
            };
        });
        setTimeout(() => document.getElementById('modalSetRows')?.focus(), 60);
    });
}

function scrollToSetting(section) {
    document.querySelectorAll('.settings-block').forEach(el => {
        el.classList.toggle('active', el.id === 'settings-block-' + section);
    });
    document.querySelectorAll('.settings-nav-item').forEach(a => {
        a.classList.toggle('active', a.dataset.section === section);
    });
}

/* ============================================================
 *  归档查看（点名）
 * ============================================================ */
function showAttendanceArchive() {
    document.querySelectorAll('.modal-overlay').forEach(o => o.remove());
    const archives = getAttendanceArchives();
    let listHtml = '';
    if (archives.length === 0) {
        listHtml = '<div class="empty-hint">暂无归档记录</div>';
    } else {
        [...archives].reverse().forEach((arc, i) => {
            const realIdx = archives.length - 1 - i;
            const present = arc.presentCount || 0;
            const total = arc.totalStudents || arc.students?.length || 0;
            const absent = arc.absentCount || (total - present);
            listHtml += `
                <div class="archive-item">
                    <div class="archive-header">
                        <div>
                            <strong><span class="ui-icon icon-calendar" aria-hidden="true"></span> ${arc.startTime || arc.archivedAt} → ${arc.endTime || '—'}</strong>
                            <span class="archive-reason">（${escapeHtml(arc.reason || '')}）</span>
                        </div>
                        <div class="archive-actions">
                            <button class="btn btn-outline btn-xs" onclick="viewArchive(${realIdx})">查看</button>
                            <button class="btn btn-danger btn-xs" onclick="removeArchive(${realIdx})">删除</button>
                        </div>
                    </div>
                    <div class="archive-summary">
                        <span class="ui-icon icon-check-circle" aria-hidden="true"></span> 已签到 <strong>${present}</strong> 人 · <span class="ui-icon icon-x-circle" aria-hidden="true"></span> 未签到 <strong>${absent}</strong> 人 · 共 ${total} 人
                    </div>
                </div>
            `;
        });
    }
    openModal(`
        <h3><span class="ui-icon icon-scroll" aria-hidden="true"></span> 点名归档</h3>
        <div class="archive-list">${listHtml}</div>
        <div class="modal-actions">
            ${archives.length > 0 ? '<button class="btn btn-danger" onclick="confirmClearArchives()">清空全部归档</button>' : ''}
            <button class="btn btn-outline" onclick="closeModal(this)">关闭</button>
        </div>
    `);
}

function viewArchive(idx) {
    const archives = getAttendanceArchives();
    const arc = archives[idx];
    if (!arc) return;

    const total = arc.totalStudents || arc.students?.length || 0;
    const present = arc.presentStudents ? [...arc.presentStudents] : [];
    const absent = arc.absentStudents ? [...arc.absentStudents] : [];

    if (!arc.presentStudents) {
        const lastAction = {};
        arc.attendance.forEach(a => {
            const prev = lastAction[a.studentId];
            if (!prev || a.time > prev.time) lastAction[a.studentId] = { action: a.action, time: a.time };
        });
        const presentIds = new Set();
        Object.entries(lastAction).forEach(([sid, act]) => {
            if (act.action === 'in') presentIds.add(parseInt(sid, 10));
        });
        arc.students.forEach(s => {
            if (presentIds.has(s.id)) present.push(s);
            else absent.push(s);
        });
    }

    const presentRows = present.map(s =>
        `<div class="att-row"><span class="att-name">${escapeHtml(s.name)}</span><span class="att-action in">已签到</span></div>`
    ).join('');
    const absentRows = absent.map(s =>
        `<div class="att-row"><span class="att-name">${escapeHtml(s.name)}</span><span class="att-action out">未签到</span></div>`
    ).join('');

    document.querySelectorAll('.modal-overlay').forEach(o => o.remove());
    openModal(`
        <h3><span class="ui-icon icon-scroll" aria-hidden="true"></span> 点名归档详情</h3>
        <div style="background:var(--surface-2);border-radius:8px;padding:12px;margin-bottom:12px;font-size:13px;line-height:1.8;">
            <div><strong>时间段：</strong>${arc.startTime || '—'} → ${arc.endTime || '—'}</div>
            <div><strong>归档时间：</strong>${arc.archivedAt}</div>
            <div><strong>归档原因：</strong>${escapeHtml(arc.reason || '')}</div>
            <div><strong>总计：</strong>${total} 人 ·
                已签到 <strong style="color:var(--success);">${present.length}</strong> 人 ·
                未签到 <strong style="color:var(--danger);">${absent.length}</strong> 人
            </div>
        </div>

        <div style="margin-bottom:8px;font-weight:600;"><span class="ui-icon icon-check-circle" aria-hidden="true"></span> 已签到 (${present.length})</div>
        <div style="max-height:140px;overflow-y:auto;border:1px solid var(--surface-3);border-radius:8px;padding:4px;margin-bottom:12px;">
            ${presentRows || '<div class="empty-hint">无</div>'}
        </div>

        <div style="margin-bottom:8px;font-weight:600;"><span class="ui-icon icon-x-circle" aria-hidden="true"></span> 未签到 (${absent.length})</div>
        <div style="max-height:140px;overflow-y:auto;border:1px solid var(--surface-3);border-radius:8px;padding:4px;">
            ${absentRows || '<div class="empty-hint">无</div>'}
        </div>

        <div class="modal-actions">
            <button class="btn btn-outline" onclick="showAttendanceArchive()">返回</button>
        </div>
    `);
}

async function removeArchive(idx) {
    if (!(await requireAdminAuth('删除点名归档'))) return;
    if (!confirm('确定删除该归档吗？')) return;
    deleteArchive(idx);
    showAttendanceArchive();
}
async function confirmClearArchives() {
    if (!(await requireAdminAuth('清空全部点名归档'))) return;
    if (!confirm('确定清空所有点名归档吗？此操作不可恢复。')) return;
    clearArchives();
    document.querySelectorAll('.modal-overlay').forEach(o => o.remove());
    showAttendanceArchive();
}

/* ============================================================
 *  删除 / 清空 / 重置
 * ============================================================ */
async function deleteStudent(id) {
    const student = getStudent(id);
    if (!student) return;
    if (!(await requireAdminAuth('删除学生'))) return;
    if (!confirm(`确定删除学生「${student.name}」吗？`)) return;
    pushHistory();
    data.students = data.students.filter(s => s.id !== id);
    data.points = data.points.filter(p => p.studentId !== id);
    data.attendance = data.attendance.filter(a => a.studentId !== id);
    data.settings.teacherDeskSideLeft = data.settings.teacherDeskSideLeft.filter(sid => sid !== id);
    data.settings.teacherDeskSideRight = data.settings.teacherDeskSideRight.filter(sid => sid !== id);
    selectedStudentIds = selectedStudentIds.filter(sid => sid !== id);
    saveData(); updateUI();
    showToast(`已删除学生「${student.name}」`, 'info');
}
async function clearAttendance() {
    if (data.attendance.length === 0) { showToast('暂无点名记录', 'info'); return; }
    if (!(await requireAdminAuth('清空点名记录'))) return;
    if (!confirm(`确定清空所有点名记录吗？\n（将先归档当前记录）`)) return;
    archiveAttendance('清空点名');
    pushHistory();
    data.attendance = [];
    saveData(); updateUI();
    showToast('已归档并清空点名记录', 'info', 3000);
}
async function resetAllData() {
    if (!(await requireAdminAuth('重置全部数据'))) return;
    if (!confirm('⚠️ 确定重置所有数据吗？\n（将先归档点名、抽奖、分贝记录，可在归档管理中查看）')) return;

    archiveAttendance('重置前归档');
    archiveDbSessionsSnapshot('重置前归档');

    pushHistory();

    const oldArchives = {
        attendanceArchives: data.attendanceArchives || [],
        dbSessions: data.dbSessions || [],
        lotteryArchives: data.lotteryArchives || []
    };

    data = createDefaultData();

    data.attendanceArchives = oldArchives.attendanceArchives;
    data.dbSessions = oldArchives.dbSessions;
    data.lotteryArchives = oldArchives.lotteryArchives;

    selectedStudentIds = [];
    saveData();
    updateUI();
    showToast('已归档并重置所有数据（归档已保留）', 'info', 3000);
}

/* ============================================================
 *  设置面板
 * ============================================================ */
function initSettingsPanel() {
    const s = data.settings || {};
    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    const setChk = (id, v) => { const el = document.getElementById(id); if (el) el.checked = !!v; };

    setChk('setShowTopClock', s.hideTopClock !== true);
    setVal('setCourseDays', s.courseDays || 5);
    setVal('setDefaultTab', getDefaultMainTab());
    setChk('setShowStudentId', s.showStudentId === true);

    setVal('setLotteryCount', s.lotteryCount || 1);

    setVal('setRows', s.rows || 6);
    setVal('setCols', s.cols || 6);
    setVal('setAisles', (s.aisles || []).map(a => a + 1).join(','));
    setChk('setTeacherDesk', s.teacherDesk !== false);

    setVal('setDbThreshold', s.dbThreshold || 70);
    setVal('setDbCooldown', s.dbCooldown || 2.5);

    refreshViewButtons();
    if (typeof initAdminSettingsPanel === 'function') initAdminSettingsPanel();
    if (typeof initThemeSettingsPanel === 'function') initThemeSettingsPanel();
}

function refreshViewButtons() {
    const viewBtns = document.querySelectorAll('#settingsPanel [data-view]');
    if (viewBtns.length === 0) return;

    const currentView = data.settings.viewMode === 'teacher' ? 'teacher' : 'student';
    let hasActive = false;

    viewBtns.forEach(btn => {
        const isActive = btn.dataset.view === currentView;
        btn.classList.toggle('active', isActive);
        if (isActive) hasActive = true;

       btn.onclick = () => {
    viewBtns.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    data.settings.viewMode = btn.dataset.view;
    saveData();
    updateUI();
    showToast(`视角已切换为「${btn.dataset.view === 'teacher' ? '教师' : '学生'}」`, 'success', 1500);
};
    });

    if (!hasActive) {
        const fallback = document.querySelector('#settingsPanel [data-view="student"]');
        if (fallback) fallback.classList.add('active');
    }
}
// 座位设置的统一保存逻辑：设置页与面板弹层共用
function applySeatSettingsValues(rows, cols, aislesStr, teacherDesk, viewMode) {
    if (isNaN(rows) || rows < 1 || rows > 20 || isNaN(cols) || cols < 1 || cols > 20) {
        showToast('行列数需为 1-20 之间的整数', 'error'); return false;
    }

    const rawParts = aislesStr
        ? aislesStr.split(/[,，;；\s]+/).map(s => s.trim()).filter(s => s !== '')
        : [];
    const valid = [], invalid = [];
    rawParts.forEach(p => {
        const n = parseInt(p, 10);
        if (isNaN(n) || n < 1 || n > cols - 1) invalid.push(p);
        else valid.push(n - 1);
    });
    const aisles = [...new Set(valid)].sort((a, b) => a - b);
    if (invalid.length) showToast(`已忽略无效过道位置：${invalid.join('、')}`, 'warning', 3500);

    pushHistory();
    data.settings.rows = rows;
    data.settings.cols = cols;
    data.settings.aisles = aisles;
    data.settings.teacherDesk = teacherDesk;
    data.settings.viewMode = viewMode;

    const outOfBounds = data.students.filter(s => s.seat && (s.seat.row >= rows || s.seat.col >= cols));
    if (outOfBounds.length > 0) {
        outOfBounds.forEach(s => s.seat = null);
        showToast(`已移出 ${outOfBounds.length} 名超出边界的学生`, 'info');
    }

    saveData();
    updateUI();
    refreshViewButtons();
    showToast(`✅ 座位设置已保存（${viewMode === 'teacher' ? '教师' : '学生'}视角）`, 'success');
    return true;
}
function applySeatSettingsFromPanel() {
    const rows = parseInt(document.getElementById('setRows').value, 10);
    const cols = parseInt(document.getElementById('setCols').value, 10);
    const aislesStr = document.getElementById('setAisles').value.trim();
    const teacherDesk = document.getElementById('setTeacherDesk').checked;
    const viewBtn = document.querySelector('#settingsPanel [data-view].active');
    const viewMode = viewBtn ? viewBtn.dataset.view : 'student';
    applySeatSettingsValues(rows, cols, aislesStr, teacherDesk, viewMode);
}
function applySeatSettingsFromModal(btn) {
    const rows = parseInt(document.getElementById('modalSetRows').value, 10);
    const cols = parseInt(document.getElementById('modalSetCols').value, 10);
    const aislesStr = document.getElementById('modalSetAisles').value.trim();
    const teacherDesk = document.getElementById('modalSetTeacherDesk').checked;
    const viewBtn = document.querySelector('.modal-view-picker [data-mview].active');
    const viewMode = viewBtn ? viewBtn.dataset.mview : 'student';
    if (applySeatSettingsValues(rows, cols, aislesStr, teacherDesk, viewMode)) {
        closeModal(btn);
    }
}
function applyDbSettingsFromPanel() {
    const threshold = parseInt(document.getElementById('setDbThreshold').value, 10);
    const cooldown = parseFloat(document.getElementById('setDbCooldown').value);
    if (isNaN(threshold) || threshold < 30 || threshold > 100) { showToast('阈值需为 30-100 之间的整数', 'error'); return; }
    if (isNaN(cooldown) || cooldown < 1 || cooldown > 30) { showToast('冷却时间需为 1-30 秒', 'error'); return; }
    pushHistory();
    data.settings.dbThreshold = threshold;
    dbState.threshold = threshold;
    dbState.cooldownMs = cooldown * 1000;
    const input = document.getElementById('dbThresholdInput');
    if (input) input.value = threshold;
    saveData();
    updateDbThresholdLine();
    showToast('✅ 分贝设置已保存', 'success');
}

function exportArchives() {
    const payload = {
        exportedAt: now(),
        attendanceArchives: getAttendanceArchives(),
        dbSessions: getDbSessions(),
        lotteryArchives: getLotteryArchives()
    };
    downloadBlob(JSON.stringify(payload, null, 2), `归档记录_${today()}.json`, 'application/json');
    document.querySelectorAll('.modal-overlay').forEach(o => o.remove());
    showToast('📁 已导出全部归档 JSON', 'success');
}
