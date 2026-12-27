/* ============================================================
 *  File/js/morning.js —— 早读管理
 *  来源：原 File/app.js 第 1998-2223 行
 *  依赖：data.js、core.js、seating.js（渲染）
 *  ⚠ 本文件按 index.html 中的顺序加载，顺序不可随意调整
 * ============================================================ */

/* ============================================================
 *  早读管理
 * ============================================================ */
const morningState = { mode: 'praise', selectedTagId: null, marks: {}, popoverId: null };

function initMorning() {
    morningState.mode = 'praise';
    morningState.selectedTagId = null;
    morningState.marks = {};
    morningState.popoverId = null;
}
function setMorningMode(mode) { /* 已废弃 */ }
function updateMorningModeButtons() { /* 已废弃 */ }

function renderMorningTags() {
    const container = document.getElementById('morningTagsList');
    if (!container) return;
    const tags = getMorningTags();
    if (tags.length === 0) {
        container.innerHTML = '<div class="empty-hint">暂无标签，点击"管理标签"添加</div>';
        return;
    }
    let html = '';
    tags.forEach(tag => {
        const cls = tag.type === 'praise' ? 'add' : 'subtract';
        const sign = tag.type === 'praise' ? '+' : '-';
        html += `
            <div class="morning-tag-chip ${cls}">
                <span class="morning-tag-type ${cls}">${tag.type === 'praise' ? '表扬' : '批评'}</span>
                <strong>${escapeHtml(tag.name)}</strong>
                <span class="tag-points">${sign}${tag.points}</span>
            </div>
        `;
    });
    container.innerHTML = html;
}

function handleMorningSeatClick(studentId) {
    if (morningState.popoverId === studentId) {
        morningState.popoverId = null;
    } else {
        morningState.popoverId = studentId;
    }
    renderClassroomInto('classroomMorning');
}

function markMorningStudent(studentId, type) {
    const tags = getMorningTags();
    const filtered = tags.filter(t => t.type === type);
    if (filtered.length === 0) {
        showToast(`请先到「设置 → 标签管理」创建${type === 'praise' ? '表扬' : '批评'}标签`, 'warning', 3000);
        return;
    }
    // 同一学生已被表扬时不可重复表扬，已被批评时不可重复批评；只允许切换到另一类型或清除
    const currentTagId = morningState.marks[studentId];
    const currentTag = currentTagId ? tags.find(t => t.id === currentTagId) : null;
    if (currentTag && currentTag.type === type) {
        showToast(`该同学已被${type === 'praise' ? '表扬' : '批评'}，可点「清除」取消或改选另一项`, 'info', 2500);
        return;
    }
    morningState.marks[studentId] = filtered[0].id;
    morningState.popoverId = null;
    renderClassroomInto('classroomMorning');
    renderMorningMarkedList();
    const student = getStudent(studentId);
    const sign = type === 'praise' ? '+' : '-';
    showToast(`${student.name} ${type === 'praise' ? '👍 表扬' : '👎 批评'}（${sign}${filtered[0].points}）`,
        type === 'praise' ? 'success' : 'warning');
}

function unmarkMorningStudent(studentId) {
    delete morningState.marks[studentId];
    morningState.popoverId = null;
    renderClassroomInto('classroomMorning');
    renderMorningMarkedList();
}

function closeMorningPopover() {
    morningState.popoverId = null;
    renderClassroomInto('classroomMorning');
}

function renderMorningMarkedList() {
    const container = document.getElementById('morningMarkedList');
    const countEl = document.getElementById('morningMarkedCount');
    if (!container) return;
    const ids = Object.keys(morningState.marks);
    if (countEl) countEl.textContent = `${ids.length} 人`;
    if (ids.length === 0) {
        container.innerHTML = '<div class="empty-hint">暂无标记</div>';
        return;
    }
    const tags = getMorningTags();
    let html = '';
    ids.forEach(sidStr => {
        const sid = parseInt(sidStr, 10);
        const student = getStudent(sid);
        if (!student) return;
        const tagId = morningState.marks[sid];
        const tag = tags.find(t => t.id === tagId);
        const type = tag ? tag.type : 'praise';
        const cls = type === 'praise' ? 'praise' : 'criticize';
        const sign = type === 'praise' ? '+' : '-';
        const pts = tag ? tag.points : 0;
        html += `<div class="morning-marked-row">
            <div class="morning-marked-info">
                <span class="morning-marked-name">${escapeHtml(student.name)}</span>
                <span class="morning-marked-tag ${cls}">${escapeHtml(tag ? tag.name : '')} ${sign}${pts}</span>
                ${renderStudentIdBadge(student.id)}
            </div>
            <button class="btn btn-outline btn-xs" onclick="removeMorningMark(${sid})">移除</button>
        </div>`;
    });
    container.innerHTML = html;
}

function removeMorningMark(sid) {
    delete morningState.marks[sid];
    renderClassroomInto('classroomMorning');
    renderMorningMarkedList();
}

function saveMorningSession() {
    const ids = Object.keys(morningState.marks);
    if (ids.length === 0) { showToast('暂无标记可保存', 'info'); return; }
    const tags = getMorningTags();
    const timestamp = now();
    let total = 0;
    pushHistory();
    ids.forEach(sidStr => {
        const sid = parseInt(sidStr, 10);
        const tagId = morningState.marks[sid];
        const tag = tags.find(t => t.id === tagId);
        if (!tag) return;
        const amount = tag.type === 'praise' ? tag.points : -tag.points;
        data.points.push({
            studentId: sid, amount,
            reason: tag.reason || tag.name,
            tagId: null, tagName: tag.name,
            time: timestamp
        });
        total += amount;
    });
    saveData();
    morningState.marks = {};
    renderClassroomInto('classroomMorning');
    renderMorningMarkedList();
    updateUI();
    showToast(`✅ 已保存 ${ids.length} 名学生的早读积分（共 ${total > 0 ? '+' : ''}${total}）`, 'success', 3000);
}

function clearMorningMarks() {
    if (Object.keys(morningState.marks).length === 0) { showToast('暂无标记', 'info'); return; }
    if (!confirm('确定清空所有标记吗？不会应用积分。')) return;
    morningState.marks = {};
    renderClassroomInto('classroomMorning');
    renderMorningMarkedList();
    showToast('已清空标记', 'info');
}

function showMorningTagManager() {
    document.querySelectorAll('.modal-overlay').forEach(o => o.remove());
    const tags = getMorningTags();
    const hasPraise = tags.some(t => t.type === 'praise');
    const hasCriticize = tags.some(t => t.type === 'criticize');
    let listHtml = '';
    tags.forEach(t => {
        const cls = t.type === 'praise' ? 'add' : 'subtract';
        const sign = t.type === 'praise' ? '+' : '-';
        listHtml += `<div class="morning-tag-item">
            <div><span class="morning-tag-type ${cls}">${t.type === 'praise' ? '表扬' : '批评'}</span>
            <strong>${escapeHtml(t.name)}</strong><span class="morning-tag-points">${sign}${t.points}</span></div>
            <div style="display:flex;gap:4px;flex-shrink:0;">
                <button class="btn btn-outline btn-xs" onclick="showEditMorningTagModal(${t.id})">编辑</button>
                <button class="btn btn-danger btn-xs" onclick="deleteMorningTag(${t.id})">删除</button>
            </div>
        </div>`;
    });
    if (tags.length === 0) listHtml = '<div class="empty-hint">暂无标签</div>';

    // 表扬项、批评项各最多一个：两类都存在时不再提供“新增”，缺失哪类才允许新增哪类
    const missingTypes = [];
    if (!hasPraise) missingTypes.push('praise');
    if (!hasCriticize) missingTypes.push('criticize');
    const defaultNewType = missingTypes[0] || 'praise';
    let formHtml = '';
    if (missingTypes.length > 0) {
        const formTitle = missingTypes.length === 1
            ? `新增${missingTypes[0] === 'praise' ? '表扬' : '批评'}项`
            : '新增标签';
        formHtml = `
            <div class="form-group"><label>${formTitle}（每类只能保留一个）</label><input type="text" id="newMorningTagName" placeholder="标签名称" /></div>
            <div class="form-group"><label>类型</label>
                <div class="type-picker">
                    <button type="button" class="type-btn add${defaultNewType === 'praise' ? ' active' : ''}" data-mtype="praise"${hasPraise ? ' disabled' : ''}><span class="ui-icon icon-smile" aria-hidden="true"></span> 表扬</button>
                    <button type="button" class="type-btn subtract${defaultNewType === 'criticize' ? ' active' : ''}" data-mtype="criticize"${hasCriticize ? ' disabled' : ''}><span class="ui-icon icon-frown" aria-hidden="true"></span> 批评</button>
                </div>
            </div>
            <div class="form-group"><label>分值</label><input type="number" id="newMorningTagPoints" value="1" min="1" max="20" /></div>
            <div class="form-group"><label>记录理由（可选）</label><input type="text" id="newMorningTagReason" placeholder="如：早读朗读优秀" /></div>
        `;
    } else {
        formHtml = '<div class="empty-hint" style="margin:8px 0;padding:10px 0;">表扬项和批评项各只能保留一个；如需更换请点击“编辑”，或先删除原项再新增。</div>';
    }
    openModal(`
        <h3><span class="ui-icon icon-tag" aria-hidden="true"></span> 早读标签管理</h3>
        <div style="max-height:200px;overflow-y:auto;margin-bottom:10px;">${listHtml}</div>
        ${formHtml}
        <div class="modal-actions">
            <button class="btn btn-outline" onclick="closeModal(this)">关闭</button>
            ${missingTypes.length > 0 ? '<button class="btn btn-primary" onclick="addMorningTag(this)"><span class="ui-icon icon-plus" aria-hidden="true"></span> 添加</button>' : ''}
        </div>
    `, () => {
        const btns = document.querySelectorAll('[data-mtype]');
        btns.forEach(btn => {
            if (btn.disabled) return;
            btn.onclick = () => {
                btns.forEach(b => { if (!b.disabled) b.classList.remove('active'); });
                btn.classList.add('active');
            };
        });
    });
}
async function addMorningTag(btn) {
    const overlay = btn.closest('.modal-overlay');
    const name = document.getElementById('newMorningTagName').value.trim();
    const type = overlay.querySelector('[data-mtype].active')?.dataset.mtype || 'praise';
    const points = parseInt(document.getElementById('newMorningTagPoints').value, 10);
    const reason = document.getElementById('newMorningTagReason').value.trim();
    if (!name) { showToast('请输入标签名称', 'error'); return; }
    if (isNaN(points) || points < 1) { showToast('分值需为大于 0 的整数', 'error'); return; }
    const tags = getMorningTags();
    if (tags.some(t => t.type === type)) {
        showToast(`早读${type === 'praise' ? '表扬' : '批评'}项只能保留一个，请编辑或删除原有项`, 'warning', 3000);
        return;
    }
    if (tags.some(t => t.name === name)) { showToast('标签名称已存在', 'error'); return; }
    if (!(await requireAdminAuth('新增早读标签'))) return;
    const latestTags = getMorningTags();
    if (latestTags.some(t => t.type === type)) {
        showToast(`早读${type === 'praise' ? '表扬' : '批评'}项只能保留一个`, 'warning', 3000);
        return;
    }
    pushHistory();
    latestTags.push({ id: genMorningTagId(), name, type, points, reason: reason || name });
    saveData();
    closeModal(btn);
    showMorningTagManager();
    renderMorningTags();
    showToast(`已添加早读标签「${name}」`, 'success');
}
function showEditMorningTagModal(id) {
    const tag = getMorningTags().find(t => t.id === id);
    if (!tag) return;
    document.querySelectorAll('.modal-overlay').forEach(o => o.remove());
    const typeLabel = tag.type === 'praise' ? '<span class="ui-icon icon-smile" aria-hidden="true"></span> 表扬项' : '<span class="ui-icon icon-frown" aria-hidden="true"></span> 批评项';
    openModal(`
        <h3><span class="ui-icon icon-edit" aria-hidden="true"></span> 修改早读标签</h3>
        <div class="form-group"><label>类型</label><div style="font-size:13px;color:var(--text-2);">${typeLabel}（类型不可更改，每类只能保留一个）</div></div>
        <div class="form-group"><label>名称</label><input type="text" id="editMorningTagName" value="${escapeHtml(tag.name)}" /></div>
        <div class="form-group"><label>分值</label><input type="number" id="editMorningTagPoints" value="${tag.points}" min="1" max="20" /></div>
        <div class="form-group"><label>记录理由（可选）</label><input type="text" id="editMorningTagReason" value="${escapeHtml(tag.reason || '')}" /></div>
        <div class="modal-actions">
            <button class="btn btn-outline" onclick="closeModal(this)">取消</button>
            <button class="btn btn-primary" onclick="confirmEditMorningTag(this, ${tag.id})">保存修改</button>
        </div>
    `, () => { setTimeout(() => document.getElementById('editMorningTagName')?.focus(), 60); });
}
async function confirmEditMorningTag(btn, id) {
    const name = document.getElementById('editMorningTagName').value.trim();
    const points = parseInt(document.getElementById('editMorningTagPoints').value, 10);
    const reason = document.getElementById('editMorningTagReason').value.trim();
    if (!name) { showToast('请输入标签名称', 'error'); return; }
    if (isNaN(points) || points < 1) { showToast('分值需为大于 0 的整数', 'error'); return; }
    if (getMorningTags().some(t => t.id !== id && t.name === name)) { showToast('标签名称已存在', 'error'); return; }
    if (!(await requireAdminAuth('修改早读标签'))) return;
    const tag = getMorningTags().find(t => t.id === id);
    if (!tag) return;
    pushHistory();
    tag.name = name;
    tag.points = points;
    tag.reason = reason || name;
    saveData();
    closeModal(btn);
    showMorningTagManager();
    renderMorningTags();
    renderMorningMarkedList();
    showToast(`已保存早读标签「${name}」`, 'success');
}
async function deleteMorningTag(id) {
    const tags = getMorningTags();
    const tag = tags.find(t => t.id === id);
    if (!tag) return;
    if (!(await requireAdminAuth('删除早读标签'))) return;
    if (!confirm(`确定删除标签「${tag.name}」吗？`)) return;
    pushHistory();
    const latestTags = getMorningTags();
    const idx = latestTags.findIndex(t => t.id === id);
    if (idx < 0) return;
    latestTags.splice(idx, 1);
    // 清理尚未保存的标记中对该标签的引用
    Object.keys(morningState.marks).forEach(sid => {
        if (morningState.marks[sid] === id) delete morningState.marks[sid];
    });
    saveData();
    document.querySelectorAll('.modal-overlay').forEach(o => o.remove());
    showMorningTagManager();
    renderMorningTags();
    renderMorningMarkedList();
    renderClassroomInto('classroomMorning');
}
