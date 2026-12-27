/* ============================================================
 *  File/js/seating.js —— 座位表布局 / 渲染 / 座位交互 / 填座
 *  来源：原 File/app.js 第 255-671 行（已删除原 402-405 行重复的 closeMorningPopover）
 *  依赖：data.js、core.js
 *  ⚠ 本文件按 index.html 中的顺序加载，顺序不可随意调整
 * ============================================================ */

/* ============================================================
 *  视角布局
 * ============================================================ */
function computeDisplayLayout() {
    const { rows, cols, teacherDeskPosition, viewMode } = data.settings;
    const isTeacher = viewMode === 'teacher';

    const deskAtTop = isTeacher
        ? (teacherDeskPosition !== 'top')
        : (teacherDeskPosition === 'top');

    const rowOrder = [];
    for (let r = 0; r < rows; r++) rowOrder.push(r);
    if (!deskAtTop) rowOrder.reverse();

    const colOrder = [];
    for (let c = 0; c < cols; c++) colOrder.push(c);
    if (!isTeacher) colOrder.reverse();

    return { deskAtTop, rowOrder, colOrder };
}

/* ============================================================
 *  教室渲染
 * ============================================================ */
function renderClassroomInto(containerId) {
    const container = document.getElementById(containerId);
    if (!container) return;

    const { aisles, teacherDesk } = data.settings;
    const { deskAtTop, rowOrder, colOrder } = computeDisplayLayout();

    const colParts = [];
    for (let vi = 0; vi < colOrder.length; vi++) {
        colParts.push('minmax(0, 1fr)');
        if (aisles.includes(vi)) colParts.push('minmax(0, 0.35fr)');
    }

    let html = '';
    if (teacherDesk && deskAtTop) html += renderTeacherDeskRow();

    const isMorning = containerId === 'classroomMorning';
    html += `<div class="seat-grid" style="grid-template-columns:${colParts.join(' ')};">`;

    for (const r of rowOrder) {
        for (let vi = 0; vi < colOrder.length; vi++) {
            const c = colOrder[vi];
            const student = getStudentBySeat(r, c);
            if (student) {
                html += isMorning ? renderMorningSeat(student, r, c) : renderOccupiedSeat(student, r, c);
            } else {
                html += renderEmptySeat(r, c);
            }
            if (aisles.includes(vi)) html += `<div class="aisle-cell"></div>`;
        }
    }
    html += `</div>`;

    if (teacherDesk && !deskAtTop) html += renderTeacherDeskRow();

    if (isMorning && morningState.popoverId) {
        const popStudent = getStudent(morningState.popoverId);
        if (popStudent) {
            const tagId = morningState.marks[popStudent.id];
            const tags = getMorningTags();
            const tag = tagId ? tags.find(t => t.id === tagId) : null;
            const activeType = tag ? tag.type : null;
            html += `
                <div class="morning-popover-fixed" id="morningPopoverFixed" onclick="event.stopPropagation();">
                    <div class="morning-popover-title">
                        ${renderGenderDot(popStudent.gender)}
                        <span>${escapeHtml(popStudent.name)}</span>
                    </div>
                    <div class="morning-popover-buttons">
                        <button class="morning-popover-btn praise${activeType === 'praise' ? ' is-active' : ''}"${activeType === 'praise' ? ' disabled aria-disabled="true"' : ''} onclick="markMorningStudent(${popStudent.id}, 'praise')"><span class="ui-icon icon-smile" aria-hidden="true"></span> 表扬</button>
                        <button class="morning-popover-btn criticize${activeType === 'criticize' ? ' is-active' : ''}"${activeType === 'criticize' ? ' disabled aria-disabled="true"' : ''} onclick="markMorningStudent(${popStudent.id}, 'criticize')"><span class="ui-icon icon-frown" aria-hidden="true"></span> 批评</button>
                        ${tag ? `<button class="morning-popover-btn clear" onclick="unmarkMorningStudent(${popStudent.id})"><span class="ui-icon icon-trash" aria-hidden="true"></span> 清除</button>` : ''}
                        <button class="morning-popover-btn close" onclick="closeMorningPopover()" title="关闭"><span class="ui-icon icon-x" aria-hidden="true"></span></button>
                    </div>
                </div>
            `;
        }
    }

    container.innerHTML = html;

    // ⭐ 只给状态变化的座位加动画
    try { applySeatAnimClasses(container); } catch (e) {}

    if (isMorning && morningState.popoverId) {
        requestAnimationFrame(positionMorningPopover);
    }
}

function positionMorningPopover() {
    const popover = document.getElementById('morningPopoverFixed');
    if (!popover) return;

    const seat = document.querySelector('.seat-item.has-popover');
    if (!seat) return;

    const PAD = 8;
    const GAP = 8;

    const seatRect = seat.getBoundingClientRect();

    popover.classList.remove('show');
    popover.style.visibility = 'hidden';
    popover.style.left = '0px';
    popover.style.top = '0px';

    void popover.offsetWidth;

    const popRect = popover.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let left, top;

    left = seatRect.right + GAP;
    top  = seatRect.top + seatRect.height / 2 - popRect.height / 2;

    if (left + popRect.width > vw - PAD ||
        top < PAD ||
        top + popRect.height > vh - PAD) {

        left = seatRect.left - popRect.width - GAP;
        if (left < PAD) {
            left = seatRect.left + seatRect.width / 2 - popRect.width / 2;
            top  = seatRect.bottom + GAP;
            if (top + popRect.height > vh - PAD) {
                top = seatRect.top - popRect.height - GAP;
            }
        }
    }

    left = Math.max(PAD, Math.min(left, vw - popRect.width - PAD));
    top  = Math.max(PAD, Math.min(top, vh - popRect.height - PAD));

    popover.style.left = left + 'px';
    popover.style.top  = top + 'px';
    popover.style.visibility = 'visible';

    requestAnimationFrame(() => {
        popover.classList.add('show');
    });
}

function renderTeacherDeskRow() {
    const { teacherDeskSideLeft, teacherDeskSideRight, viewMode } = data.settings;
    const isTeacher = viewMode === 'teacher';

    const visualLeft  = isTeacher ? teacherDeskSideLeft  : teacherDeskSideRight;
    const visualRight = isTeacher ? teacherDeskSideRight : teacherDeskSideLeft;
    const leftPhysSide  = isTeacher ? 'left'  : 'right';
    const rightPhysSide = isTeacher ? 'right' : 'left';

    const isMorning = activeMainTab === 'morning';

    const leftHtml = visualLeft.map(id =>
        isMorning ? renderMorningSideSeat(id) : renderSideSeat(id)
    ).join('');
    const rightHtml = visualRight.map(id =>
        isMorning ? renderMorningSideSeat(id) : renderSideSeat(id)
    ).join('');

    const leftEmpty  = visualLeft.length  === 0 ? renderEmptySideSeat(leftPhysSide)  : '';
    const rightEmpty = visualRight.length === 0 ? renderEmptySideSeat(rightPhysSide) : '';

    return `
        <div class="teacher-desk-row">
            <div class="desk-side desk-side-left">${leftHtml}${leftEmpty}</div>
            <div class="teacher-desk">讲 台</div>
            <div class="desk-side desk-side-right">${rightHtml}${rightEmpty}</div>
        </div>
    `;
}

function renderSideSeat(studentId) {
    const student = getStudent(studentId);
    if (!student) return '';
    const points = getStudentPoints(studentId);
    const isSelected = selectedStudentIds.includes(studentId);

    let cls = 'seat-item side-seat';
    if (activeMainTab === 'points' && isSelected) cls += ' selected-multi';
    if (activeMainTab === 'attendance' && getStudentStatus(studentId) === 'in') cls += ' arrived';

    return `
        <div class="${cls}" data-student-id="${student.id}" onclick="handleSeatClick(${student.id})">
            ${renderGenderDot(student.gender)}
            ${renderStudentIdBadge(student.id)}
            <div class="name">${escapeHtml(student.name)}</div>
            <div class="score">${points} 分</div>
        </div>
    `;
}

function renderMorningSideSeat(studentId) {
    const student = getStudent(studentId);
    if (!student) return '';
    const points = getStudentPoints(studentId);
    const tagId = morningState.marks[student.id];
    const tags = getMorningTags();
    const tag = tagId ? tags.find(t => t.id === tagId) : null;

    let cls = 'seat-item side-seat';
    if (tag) cls += tag.type === 'praise' ? ' morning-praise' : ' morning-criticize';
    if (morningState.popoverId === student.id) cls += ' has-popover';

    return `
        <div class="${cls}" data-student-id="${student.id}" onclick="handleMorningSeatClick(${student.id})">
            ${renderGenderDot(student.gender)}
            ${renderStudentIdBadge(student.id)}
            <div class="name">${escapeHtml(student.name)}</div>
            <div class="score">${points} 分</div>
        </div>
    `;
}
function renderGenderDot(gender) {
    if (gender !== '男' && gender !== '女') return '';
    const cls = gender === '女' ? 'female' : 'male';
    return `<span class="gender-dot ${cls}" title="${gender}"></span>`;
}


function renderEmptySideSeat(physSide) {
    return `<div class="seat-item empty side-seat" onclick="handleEmptySideSeatClick('${physSide}')"><div class="name">+ 侧座</div></div>`;
}

function renderOccupiedSeat(student, r, c) {
    const status = getStudentStatus(student.id);
    const points = getStudentPoints(student.id);
    const isSelected = selectedStudentIds.includes(student.id);
    let cls = 'seat-item';
    if (activeMainTab === 'attendance' && status === 'in') cls += ' arrived';
    if (activeMainTab === 'points' && isSelected) cls += ' selected-multi';
    return `
        <div class="${cls}" data-student-id="${student.id}" onclick="handleSeatClick(${student.id})">
            ${renderGenderDot(student.gender)}
            ${renderStudentIdBadge(student.id)}
            <div class="name">${escapeHtml(student.name)}</div>
            <div class="score">${points} 分</div>
            <div class="seat-index">${r + 1}-${c + 1}</div>
        </div>
    `;
}
function renderEmptySeat(r, c) {
    return `
        <div class="seat-item empty" onclick="handleEmptySeatClick(${r}, ${c})">
            <div class="name">+ 空位</div>
            <div class="seat-index">${r + 1}-${c + 1}</div>
        </div>
    `;
}

function renderMorningSeat(student, r, c) {
    const points = getStudentPoints(student.id);
    const tagId = morningState.marks[student.id];
    const tags = getMorningTags();
    const tag = tagId ? tags.find(t => t.id === tagId) : null;
    let cls = 'seat-item';
    if (tag) cls += tag.type === 'praise' ? ' morning-praise' : ' morning-criticize';
    if (morningState.popoverId === student.id) cls += ' has-popover';

    return `
        <div class="${cls}" data-student-id="${student.id}" onclick="handleMorningSeatClick(${student.id})">
            ${renderGenderDot(student.gender)}
            ${renderStudentIdBadge(student.id)}
            <div class="name">${escapeHtml(student.name)}</div>
            <div class="score">${points} 分</div>
            <div class="seat-index">${r + 1}-${c + 1}</div>
        </div>
    `;
}
/* ============================================================
 *  座位交互
 * ============================================================ */
function handleSeatClick(studentId) {
    if (isDebounced(studentId)) return;
    if (activeMainTab === 'attendance') { toggleAttendance(studentId); return; }
    if (activeMainTab === 'points') {
        const idx = selectedStudentIds.indexOf(studentId);
        if (idx >= 0) selectedStudentIds.splice(idx, 1);
        else selectedStudentIds.push(studentId);
        updateUI();
    }
}
function handleEmptySeatClick(row, col) {
    // 早读面板同样允许点击空座位添加/安排学生；
    // 若表扬/批评气泡正开着，先关闭，避免遮挡弹窗和状态残留。
    if (activeMainTab === 'morning' && morningState.popoverId) closeMorningPopover();
    showSeatAssignModal(row, col, null);
}
function handleEmptySideSeatClick(physSide) {
    if (activeMainTab === 'morning' && morningState.popoverId) closeMorningPopover();
    showSeatAssignModal(-1, -1, physSide);
}
async function handleUnassignSeat(studentId) {
    const student = getStudent(studentId);
    if (!student) return;
    if (!(await requireAdminAuth('移出学生座位'))) return;
    if (!confirm(`确定将「${student.name}」移出座位吗？`)) return;
    pushHistory();
    unassignSeat(studentId);
    saveData(); updateUI();
    showToast(`已将「${student.name}」移出座位`, 'info');
}
async function handleSideSeatRemove(studentId, physSide) {
    const student = getStudent(studentId);
    if (!student) return;
    if (!(await requireAdminAuth('移出讲台侧座'))) return;
    if (!confirm(`将「${student.name}」从讲台${physSide === 'left' ? '左' : '右'}侧移除？`)) return;
    pushHistory();
    if (physSide === 'left') {
        data.settings.teacherDeskSideLeft = data.settings.teacherDeskSideLeft.filter(id => id !== studentId);
    } else {
        data.settings.teacherDeskSideRight = data.settings.teacherDeskSideRight.filter(id => id !== studentId);
    }
    saveData(); updateUI();
    showToast(`已移除「${student.name}」`, 'info');
}
function toggleAttendance(studentId) {
    const student = getStudent(studentId);
    if (!student) return;
    pushHistory();
    const status = getStudentStatus(studentId);
    if (status === 'in') {
        data.attendance.push({ studentId, time: now(), action: 'out' });
        showToast(`${student.name} 已离班`, 'info');
    } else {
        data.attendance.push({ studentId, time: now(), action: 'in' });
        showToast(`${student.name} 已到班 ✅`, 'success');
    }
    saveData(); updateUI();
}
function updateHint() {
    const hint = document.getElementById('selectedHint');
    if (!hint) return;
    if (activeMainTab === 'points') {
        hint.textContent = selectedStudentIds.length > 0
            ? `已选 ${selectedStudentIds.length} 位学生`
            : '点击座位选择学生（可多选）';
    }
}
function clearSelection() { selectedStudentIds = []; updateUI(); }

/* ⭐ 清空全部积分 */
async function clearAllPoints() {
    if (!data.points || data.points.length === 0) {
        showToast('暂无积分记录', 'info');
        return;
    }
    if (!(await requireAdminAuth('清空全部积分'))) return;
    if (!confirm(`确定清空全部积分明细吗？\n共 ${data.points.length} 条记录，学生名单将保留。\n此操作不可恢复（可用顶部「撤销」回退）。`)) return;
    pushHistory();
    data.points = [];
    saveData();
    updateUI();
    showToast('已清空全部积分', 'info', 3000);
}

/* ============================================================
 *  座位填充
 * ============================================================ */
function showSeatAssignModal(row, col, side) {
    const title = side ? `讲台${side === 'left' ? '左' : '右'}侧座位` : `填入座位（第 ${row + 1} 排 第 ${col + 1} 列）`;
    openModal(`
        <h3><span class="ui-icon icon-chair" aria-hidden="true"></span> ${title}</h3>
        <div class="form-group"><div class="search-field"><span class="ui-icon icon-search" aria-hidden="true"></span><input type="text" id="seatSearchInput" placeholder="搜索学生姓名..." /></div></div>
        <div class="seat-candidate-list" id="seatCandidateList"></div>
        <div class="modal-actions">
            <button class="btn btn-outline" onclick="closeModal(this)">取消</button>
            <button class="btn btn-primary" onclick="goToCreateStudentFromSeat(this, ${row}, ${col}, '${side || ''}')"><span class="ui-icon icon-plus" aria-hidden="true"></span> 新建学生</button>
        </div>
    `, () => {
        renderSeatCandidates('', row, col, side);
        const input = document.getElementById('seatSearchInput');
        input?.addEventListener('input', (e) => renderSeatCandidates(e.target.value, row, col, side));
        setTimeout(() => input?.focus(), 60);
    });
}
function goToCreateStudentFromSeat(btn, row, col, side) { closeModal(btn); showAddStudentModal(row, col, side); }
function renderSeatCandidates(keyword, row, col, side) {
    const container = document.getElementById('seatCandidateList');
    if (!container) return;
    const unseated = getUnseatedStudents();
    const kw = (keyword || '').trim().toLowerCase();
    const filtered = kw ? unseated.filter(s => s.name.toLowerCase().includes(kw)) : unseated;
    if (filtered.length === 0) {
        const msg = unseated.length === 0 ? '没有未入座的学生，请点击「新建学生」或到「学生数据」面板添加' : '未找到匹配的学生';
        container.innerHTML = `<div class="empty-hint">${msg}</div>`;
        return;
    }
    let html = '';
    filtered.forEach(s => {
        html += `<div class="seat-candidate" onclick="pickStudentToSeat(${s.id}, ${row}, ${col}, '${side || ''}')">
            ${renderGenderDot(s.gender)}<span class="candidate-name">${escapeHtml(s.name)}${renderStudentIdBadge(s.id)}</span>
            <span class="candidate-points">${getStudentPoints(s.id)} 分</span></div>`;
    });
    container.innerHTML = html;
}
async function pickStudentToSeat(studentId, row, col, side) {
    const student = getStudent(studentId);
    if (!student) return;
    if (side !== 'left' && side !== 'right') {
        const occupied = getStudentBySeat(row, col);
        if (occupied && occupied.id !== studentId) { showToast('该座位已被占用', 'error'); return; }
    }
    if (!(await requireAdminAuth('安排学生座位'))) return;
    pushHistory();
    student.seat = null;
    data.settings.teacherDeskSideLeft = data.settings.teacherDeskSideLeft.filter(id => id !== studentId);
    data.settings.teacherDeskSideRight = data.settings.teacherDeskSideRight.filter(id => id !== studentId);
    if (side === 'left') data.settings.teacherDeskSideLeft.push(studentId);
    else if (side === 'right') data.settings.teacherDeskSideRight.push(studentId);
    else student.seat = { row, col };
    saveData();
    document.querySelectorAll('.modal-overlay').forEach(o => o.remove());
    updateUI();
    showToast(`已分配「${student.name}」`, 'success');
}
