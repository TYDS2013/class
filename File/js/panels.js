/* ============================================================
 *  File/js/panels.js —— 点名记录 / 积分标签 / 排名 / 学生数据表格
 *  来源：原 File/app.js 第 672-843 行
 *  依赖：data.js、core.js
 *  ⚠ 本文件按 index.html 中的顺序加载，顺序不可随意调整
 * ============================================================ */

/* ============================================================
 *  点名记录
 * ============================================================ */
function renderAttendanceList() {
    const container = document.getElementById('attendanceList');
    if (!container) return;
    const records = [...data.attendance].sort((a, b) => b.time.localeCompare(a.time));
    if (records.length === 0) { container.innerHTML = '<div class="empty-hint">暂无点名记录</div>'; return; }
    let html = '';
    records.forEach(a => {
        const s = getStudent(a.studentId);
        const name = s
            ? `${escapeHtml(s.name)}${renderStudentIdBadge(s.id)}`
            : (data.settings.showStudentId ? `已删除 ${renderStudentIdBadge(a.studentId)}` : '已删除学生');
        const actionText = a.action === 'in' ? '已到班' : '已离班';
        html += `<div class="att-row"><span class="att-name">${name}</span><span class="att-time">${a.time}</span><span class="att-action ${a.action}">${actionText}</span></div>`;
    });
    container.innerHTML = html;
}

/* ============================================================
 *  积分标签
 * ============================================================ */
function renderTagList() {
    const container = document.getElementById('tagList');
    if (!container) return;
    if (data.tags.length === 0) { container.innerHTML = '<div class="empty-hint">暂无标签</div>'; return; }
    let html = '';
    data.tags.forEach(tag => {
        const cls = tag.type === 'add' ? 'add' : 'subtract';
        const sign = tag.type === 'add' ? '+' : '-';
        html += `<button class="tag-btn ${cls}" onclick="applyTag(${tag.id})">
            <span>${escapeHtml(tag.name)}</span><span class="tag-points">${sign}${tag.points}</span>
            <span class="tag-delete" onclick="event.stopPropagation();deleteTag(${tag.id})">✕</span></button>`;
    });
    container.innerHTML = html;
}
function applyTag(tagId) {
    const tag = data.tags.find(t => t.id === tagId);
    if (!tag) return;
    if (selectedStudentIds.length === 0) { showToast('请先选择学生', 'error'); return; }
    pushHistory();
    const amount = tag.type === 'add' ? tag.points : -tag.points;
    selectedStudentIds.forEach(id => {
        data.points.push({ studentId: id, amount, reason: tag.reason || tag.name, tagId: tag.id, time: now() });
    });
    saveData(); updateUI();
    showToast(`已为 ${selectedStudentIds.length} 名学生应用「${tag.name}」`, tag.type === 'add' ? 'success' : 'warning');
}
function applyManualPoints(amount) {
    if (selectedStudentIds.length === 0) { showToast('请先选择学生', 'error'); return; }
    pushHistory();
    selectedStudentIds.forEach(id => {
        data.points.push({ studentId: id, amount, reason: '手动调整', tagId: null, time: now() });
    });
    saveData(); updateUI();
    showToast(`已为 ${selectedStudentIds.length} 名学生 ${amount > 0 ? '+' : ''}${amount} 分`, amount > 0 ? 'success' : 'warning');
}

/* ============================================================
 *  学生详情 / 排名
 * ============================================================ */
function renderStudentDetail() {
    const container = document.getElementById('studentDetail');
    if (!container) return;
    if (selectedStudentIds.length === 0) {
        container.innerHTML = '<div class="empty-hint">请在左侧座位图中选择学生（可多选）</div>';
        return;
    }
    const ranking = getRanking();
    let html = '';
    selectedStudentIds.forEach(id => {
        const student = getStudent(id);
        if (!student) return;
        const points = getStudentPoints(id);
        const rankIdx = ranking.findIndex(r => r.id === id);
        const rankText = rankIdx >= 0 ? `第${ranking[rankIdx].rank}名` : '未排名';
        let seatText = '未入座';
        if (student.seat) seatText = `${student.seat.row + 1}排${student.seat.col + 1}列`;
        else if (data.settings.teacherDeskSideLeft.includes(id)) seatText = '讲台左侧';
        else if (data.settings.teacherDeskSideRight.includes(id)) seatText = '讲台右侧';
        html += `<div class="student-detail-row">
            <div class="student-info">${renderGenderDot(student.gender)}
                <span class="student-name">${escapeHtml(student.name)}${renderStudentIdBadge(student.id)}</span>
                <span class="student-points">${points} 分</span>
                <span class="student-rank">${rankText} · ${seatText}</span>
            </div>
            <div class="student-actions"><button class="btn btn-outline btn-sm" onclick="showEditStudentModal(${id})">修改</button></div>
        </div>`;
    });
    container.innerHTML = html;
}
function renderRankList() {
    const container = document.getElementById('rankList');
    if (!container) return;
    const ranking = getRanking();
    if (ranking.length === 0) { container.innerHTML = '<div class="empty-hint">暂无学生</div>'; return; }
    let html = '';
    ranking.forEach(item => {
        const topCls = item.rank === 1 ? 'top1' : item.rank === 2 ? 'top2' : item.rank === 3 ? 'top3' : '';
        html += `<div class="rank-row"><span class="rank-num ${topCls}">${item.rank}</span>
            <span class="rank-name">${escapeHtml(item.name)}${renderStudentIdBadge(item.id)}</span>
            <span class="rank-points">${item.points} 分</span></div>`;
    });
    container.innerHTML = html;
}

/* ============================================================
 *  学生数据表格
 * ============================================================ */
function renderStudentTable() {
    const container = document.getElementById('studentTable');
    if (!container) return;

    if (data.students.length === 0) {
        container.innerHTML = '<div class="empty-hint">暂无学生，请点击「添加学生」或「导入表格」</div>';
        return;
    }

    const kw = (studentSearchKeyword || '').trim().toLowerCase();
    const filtered = kw
        ? data.students.filter(s => {
            if (s.name.toLowerCase().includes(kw)) return true;
            if (s.seat) {
                const seatText = `${s.seat.row + 1}排${s.seat.col + 1}列`;
                const seatShort = `${s.seat.row + 1}-${s.seat.col + 1}`;
                const seatNum = `${s.seat.row + 1}${s.seat.col + 1}`;
                if (seatText.includes(kw) || seatShort.includes(kw) || seatNum === kw) return true;
            }
            if (data.settings.teacherDeskSideLeft.includes(s.id) && '讲台左侧'.includes(kw)) return true;
            if (data.settings.teacherDeskSideRight.includes(s.id) && '讲台右侧'.includes(kw)) return true;
            return false;
        })
        : data.students;

    if (filtered.length === 0) {
        container.innerHTML = `<div class="empty-hint">未找到匹配「${escapeHtml(kw)}」的学生</div>`;
        return;
    }

    let html = `<div class="student-table-header">
        <div>姓名</div><div>性别</div><div>座位</div><div>积分</div><div>操作</div>
    </div><div class="student-table-body">`;

    filtered.forEach(s => {
        const points = getStudentPoints(s.id);
        let seatText = '未入座';
        if (s.seat) seatText = `${s.seat.row + 1}排${s.seat.col + 1}列`;
        else if (data.settings.teacherDeskSideLeft.includes(s.id)) seatText = '讲台左侧';
        else if (data.settings.teacherDeskSideRight.includes(s.id)) seatText = '讲台右侧';
        const genderText = s.gender || '—';
        html += `<div class="student-table-row">
            <div class="cell-name">${renderStudentIdBadge(s.id)}${escapeHtml(s.name)}</div>
            <div class="cell-gender">${renderGenderDot(s.gender)}${genderText}</div>
            <div class="cell-seat">${seatText}</div>
            <div class="cell-points">${points} 分</div>
            <div class="cell-actions">
                ${s.seat ? `<button class="btn btn-outline btn-xs" onclick="handleUnassignSeat(${s.id})">移出座位</button>` : ''}
                ${data.settings.teacherDeskSideLeft.includes(s.id) ? `<button class="btn btn-outline btn-xs" onclick="handleSideSeatRemove(${s.id}, 'left')">移出左侧</button>` : ''}
                ${data.settings.teacherDeskSideRight.includes(s.id) ? `<button class="btn btn-outline btn-xs" onclick="handleSideSeatRemove(${s.id}, 'right')">移出右侧</button>` : ''}
                <button class="btn btn-outline btn-xs" onclick="showEditStudentModal(${s.id})">编辑</button>
                <button class="btn btn-danger btn-xs" onclick="deleteStudent(${s.id})">删除</button>
            </div>
        </div>`;
    });
    html += `</div>`;
    container.innerHTML = html;
}

function onStudentSearchChange(value) {
    studentSearchKeyword = value || '';
    renderStudentTable();
}
