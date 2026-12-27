/* ============================================================
 *  File/js/students-tags.js —— 学生增删改 / 积分标签管理
 *  来源：原 File/app.js 第 1294-1486 行
 *  依赖：data.js、core.js
 *  ⚠ 本文件按 index.html 中的顺序加载，顺序不可随意调整
 * ============================================================ */
/* ============================================================
 *  添加 / 修改学生
 * ============================================================ */
async function showAddStudentModal(preRow, preCol, side) {
    if (!(await requireAdminAuth('添加学生'))) return;
    document.querySelectorAll('.modal-overlay').forEach(o => o.remove());
    openModal(`
        <h3><span class="ui-icon icon-plus" aria-hidden="true"></span> 添加学生</h3>
        <div class="form-group"><label>姓名</label><input type="text" id="newStudentName" placeholder="请输入学生姓名" /></div>
        <div class="form-group"><label>性别（可不选）</label>
            <div class="gender-picker">
                <button type="button" class="gender-btn active" data-gender="">不设置</button>
                <button type="button" class="gender-btn" data-gender="男"><span class="ui-icon icon-male" aria-hidden="true"></span> 男</button>
                <button type="button" class="gender-btn" data-gender="女"><span class="ui-icon icon-female" aria-hidden="true"></span> 女</button>
            </div>
        </div>
        <div class="modal-actions">
            <button class="btn btn-outline" onclick="closeModal(this)">取消</button>
            <button class="btn btn-primary" onclick="confirmAddStudent(this, ${preRow ?? 'null'}, ${preCol ?? 'null'}, '${side || ''}')">确定添加</button>
        </div>
    `, () => { bindGenderPicker(); setTimeout(() => document.getElementById('newStudentName')?.focus(), 60); });
}
async function confirmAddStudent(btn, preRow, preCol, side) {
    if (!(await requireAdminAuth('添加学生'))) return;
    const overlay = btn.closest('.modal-overlay');
    const name = document.getElementById('newStudentName').value.trim();
    const genderBtn = overlay.querySelector('.gender-btn.active');
    const genderVal = genderBtn?.dataset.gender;
    const gender = (genderVal === '男' || genderVal === '女') ? genderVal : null;
    if (!name) { showToast('请输入姓名', 'error'); return; }
    if (data.students.some(s => s.name === name)) { showToast(`学生「${name}」已存在`, 'error'); return; }
    let seat = null, seatTip = '';
    if (side === 'left' || side === 'right') seatTip = ` 到讲台${side === 'left' ? '左' : '右'}侧`;
    else if (preRow !== null && preCol !== null && !getStudentBySeat(preRow, preCol)) {
        seat = { row: preRow, col: preCol };
        seatTip = ` 并填入 (${preRow + 1}, ${preCol + 1})`;
    }
    pushHistory();
    const newStudent = { id: genId(), name, gender, seat };
    data.students.push(newStudent);
    if (side === 'left') data.settings.teacherDeskSideLeft.push(newStudent.id);
    if (side === 'right') data.settings.teacherDeskSideRight.push(newStudent.id);
    saveData();
    document.querySelectorAll('.modal-overlay').forEach(o => o.remove());
    updateUI();
    showToast(`已添加学生「${name}」${seatTip}`, 'success');
}
async function showEditStudentModal(id) {
    const student = getStudent(id);
    if (!student) return;
    if (!(await requireAdminAuth('修改学生信息'))) return;
    document.querySelectorAll('.modal-overlay').forEach(o => o.remove());
    openModal(`
        <h3><span class="ui-icon icon-edit" aria-hidden="true"></span> 修改学生信息</h3>
        <div class="form-group"><label>姓名</label><input type="text" id="editStudentName" value="${escapeHtml(student.name)}" /></div>
        <div class="form-group"><label>性别（可不选）</label>
            <div class="gender-picker">
                <button type="button" class="gender-btn ${!student.gender ? 'active' : ''}" data-gender="">不设置</button>
                <button type="button" class="gender-btn ${student.gender === '男' ? 'active' : ''}" data-gender="男"><span class="ui-icon icon-male" aria-hidden="true"></span> 男</button>
                <button type="button" class="gender-btn ${student.gender === '女' ? 'active' : ''}" data-gender="女"><span class="ui-icon icon-female" aria-hidden="true"></span> 女</button>
            </div>
        </div>
        <div class="modal-actions">
            <button class="btn btn-outline" onclick="closeModal(this)">取消</button>
            <button class="btn btn-primary" onclick="confirmEditStudent(this, ${id})">保存</button>
        </div>
    `, () => bindGenderPicker());
}
async function confirmEditStudent(btn, id) {
    if (!(await requireAdminAuth('修改学生信息'))) return;
    const overlay = btn.closest('.modal-overlay');
    const name = document.getElementById('editStudentName').value.trim();
    const genderBtn = overlay.querySelector('.gender-btn.active');
    const genderVal = genderBtn?.dataset.gender;
    const gender = (genderVal === '男' || genderVal === '女') ? genderVal : null;
    const student = getStudent(id);
    if (!student) return;
    if (!name) { showToast('姓名不能为空', 'error'); return; }
    if (name !== student.name && data.students.some(s => s.name === name)) { showToast(`学生「${name}」已存在`, 'error'); return; }
    pushHistory();
    student.name = name;
    student.gender = gender;
    saveData();
    closeModal(btn);
    updateUI();
    showToast('已保存', 'success');
}

/* ============================================================
 *  积分标签管理
 * ============================================================ */
function showTagManager() {
    document.querySelectorAll('.modal-overlay').forEach(o => o.remove());

    function buildListHtml() {
        if (data.tags.length === 0) return '<div class="empty-hint">暂无标签，请在下方添加</div>';
        let html = '';
        data.tags.forEach(tag => {
            const cls = tag.type === 'add' ? 'add' : 'subtract';
            const sign = tag.type === 'add' ? '+' : '-';
            html += `
                <div class="tag-manage-item">
                    <div class="tag-manage-info">
                        <span class="morning-tag-type ${cls}">${tag.type === 'add' ? '加分' : '扣分'}</span>
                        <strong>${escapeHtml(tag.name)}</strong>
                        <span class="morning-tag-points">${sign}${tag.points}</span>
                        <span class="tag-manage-reason">${escapeHtml(tag.reason || '')}</span>
                    </div>
                    <div style="display:flex;gap:4px;flex-shrink:0;">
                        <button class="btn btn-outline btn-xs" onclick="showEditTagModal(${tag.id})">编辑</button>
                        <button class="btn btn-danger btn-xs" onclick="deleteTagFromManager(${tag.id})">删除</button>
                    </div>
                </div>`;
        });
        return html;
    }

    openModal(`
        <h3><span class="ui-icon icon-tag" aria-hidden="true"></span> 积分标签管理</h3>
        <div style="font-weight:600;font-size:13px;margin-bottom:6px;">已有标签</div>
        <div class="tag-manage-list" id="tagManageList">${buildListHtml()}</div>

        <div style="font-weight:600;font-size:13px;margin:14px 0 6px;padding-top:12px;border-top:1px solid var(--surface-3);">新增标签</div>
        <div class="form-group"><label>标签名称</label><input type="text" id="newTagName" placeholder="例如：课堂表现" /></div>
        <div class="form-group"><label>类型</label>
            <div class="type-picker">
                <button type="button" class="type-btn add active" data-type="add"><span class="ui-icon icon-plus" aria-hidden="true"></span> 加分</button>
                <button type="button" class="type-btn subtract" data-type="subtract"><span class="ui-icon icon-minus" aria-hidden="true"></span> 扣分</button>
            </div>
        </div>
        <div class="form-group"><label>分值</label><input type="number" id="newTagPoints" value="1" min="1" max="100" /></div>
        <div class="form-group"><label>理由（可选）</label><input type="text" id="newTagReason" placeholder="例如：回答问题积极" /></div>

        <div class="modal-actions">
            <button class="btn btn-outline" onclick="closeModal(this)">关闭</button>
            <button class="btn btn-primary" onclick="addTagFromManager(this)"><span class="ui-icon icon-plus" aria-hidden="true"></span> 添加</button>
        </div>
    `, () => {
        bindTypePicker();
        setTimeout(() => document.getElementById('newTagName')?.focus(), 60);
    });
}
async function addTagFromManager(btn) {
    const overlay = btn.closest('.modal-overlay');
    const name = document.getElementById('newTagName').value.trim();
    const type = overlay.querySelector('.type-btn.active')?.dataset.type || 'add';
    const points = parseInt(document.getElementById('newTagPoints').value, 10);
    const reason = document.getElementById('newTagReason').value.trim();
    if (!name) { showToast('请输入标签名称', 'error'); return; }
    if (isNaN(points) || points < 1) { showToast('分值需为大于 0 的整数', 'error'); return; }
    if (data.tags.some(t => t.name === name)) { showToast('标签名称已存在', 'error'); return; }
    if (!(await requireAdminAuth('新增积分标签'))) return;
    pushHistory();
    data.tags.push({ id: genTagId(), name, type, points, reason: reason || name });
    saveData();
    updateUI();
    document.getElementById('newTagName').value = '';
    document.getElementById('newTagPoints').value = '1';
    document.getElementById('newTagReason').value = '';
    const list = document.getElementById('tagManageList');
    if (list) {
        let html = '';
        data.tags.forEach(tag => {
            const cls = tag.type === 'add' ? 'add' : 'subtract';
            const sign = tag.type === 'add' ? '+' : '-';
            html += `<div class="tag-manage-item">
                <div class="tag-manage-info">
                    <span class="morning-tag-type ${cls}">${tag.type === 'add' ? '加分' : '扣分'}</span>
                    <strong>${escapeHtml(tag.name)}</strong>
                    <span class="morning-tag-points">${sign}${tag.points}</span>
                    <span class="tag-manage-reason">${escapeHtml(tag.reason || '')}</span>
                </div>
                <div style="display:flex;gap:4px;flex-shrink:0;">
                    <button class="btn btn-outline btn-xs" onclick="showEditTagModal(${tag.id})">编辑</button>
                    <button class="btn btn-danger btn-xs" onclick="deleteTagFromManager(${tag.id})">删除</button>
                </div>
            </div>`;
        });
        list.innerHTML = html;
    }
    showToast(`已创建标签「${name}」`, 'success');
}
async function deleteTagFromManager(tagId) {
    const tag = data.tags.find(t => t.id === tagId);
    if (!tag) return;
    if (!(await requireAdminAuth('删除积分标签'))) return;
    if (!confirm(`确定删除标签「${tag.name}」吗？`)) return;
    pushHistory();
    data.tags = data.tags.filter(t => t.id !== tagId);
    saveData();
    updateUI();
    showTagManager();
    showToast(`已删除标签「${tag.name}」`, 'info');
}
async function deleteTag(tagId) {
    const tag = data.tags.find(t => t.id === tagId);
    if (!tag) return;
    if (!(await requireAdminAuth('删除积分标签'))) return;
    if (!confirm(`确定删除标签「${tag.name}」吗？`)) return;
    pushHistory();
    data.tags = data.tags.filter(t => t.id !== tagId);
    saveData(); updateUI();
    showToast(`已删除标签「${tag.name}」`, 'info');
}
function showCreateTagModal() { showTagManager(); }
function confirmCreateTag(btn) { addTagFromManager(btn); }

/* ============================================================
 *  编辑积分标签（需管理员验证）
 * ============================================================ */
function showEditTagModal(tagId) {
    const tag = data.tags.find(t => t.id === tagId);
    if (!tag) return;
    document.querySelectorAll('.modal-overlay').forEach(o => o.remove());
    openModal(`
        <h3><span class="ui-icon icon-edit" aria-hidden="true"></span> 修改积分标签</h3>
        <div class="form-group"><label>标签名称</label><input type="text" id="editTagName" value="${escapeHtml(tag.name)}" /></div>
        <div class="form-group"><label>类型</label>
            <div class="type-picker">
                <button type="button" class="type-btn add${tag.type === 'add' ? ' active' : ''}" data-type="add"><span class="ui-icon icon-plus" aria-hidden="true"></span> 加分</button>
                <button type="button" class="type-btn subtract${tag.type === 'subtract' ? ' active' : ''}" data-type="subtract"><span class="ui-icon icon-minus" aria-hidden="true"></span> 扣分</button>
            </div>
        </div>
        <div class="form-group"><label>分值</label><input type="number" id="editTagPoints" value="${tag.points}" min="1" max="100" /></div>
        <div class="form-group"><label>理由（可选）</label><input type="text" id="editTagReason" value="${escapeHtml(tag.reason || '')}" placeholder="例如：回答问题积极" /></div>
        <div class="modal-actions">
            <button class="btn btn-outline" onclick="closeModal(this)">取消</button>
            <button class="btn btn-primary" onclick="confirmEditTag(this, ${tag.id})">保存修改</button>
        </div>
    `, () => {
        bindTypePicker();
        setTimeout(() => document.getElementById('editTagName')?.focus(), 60);
    });
}
async function confirmEditTag(btn, tagId) {
    const overlay = btn.closest('.modal-overlay');
    const name = document.getElementById('editTagName').value.trim();
    const type = overlay.querySelector('.type-btn.active')?.dataset.type || 'add';
    const points = parseInt(document.getElementById('editTagPoints').value, 10);
    const reason = document.getElementById('editTagReason').value.trim();
    const tag = data.tags.find(t => t.id === tagId);
    if (!tag) return;
    if (!name) { showToast('请输入标签名称', 'error'); return; }
    if (isNaN(points) || points < 1) { showToast('分值需为大于 0 的整数', 'error'); return; }
    if (data.tags.some(t => t.id !== tagId && t.name === name)) { showToast('标签名称已存在', 'error'); return; }
    if (!(await requireAdminAuth('修改积分标签'))) return;
    pushHistory();
    tag.name = name;
    tag.type = type;
    tag.points = points;
    tag.reason = reason || name;
    saveData();
    updateUI();
    closeModal(btn);
    showTagManager();
    showToast(`已保存积分标签「${name}」`, 'success');
}
