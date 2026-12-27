/* ============================================================
 *  File/js/data-transfer.js —— 导入导出 / CSV 解析 / 文本编码识别
 *  来源：原 File/app.js 第 844-1293、3187-3220 行
 *  依赖：data.js、core.js
 *  ⚠ 本文件按 index.html 中的顺序加载，顺序不可随意调整
 * ============================================================ */

/* ============================================================
 *  导出实现
 * ============================================================ */
function exportJSON() {
    downloadBlob(JSON.stringify(data, null, 2), 'class-data.json', 'application/json');
    document.querySelectorAll('.modal-overlay').forEach(o => o.remove());
    showToast('📁 已导出 class-data.json', 'success', 3000);
}
function exportSeatMap() {
    const { rows, cols, aisles, teacherDesk, teacherDeskPosition,
            teacherDeskSideLeft, teacherDeskSideRight, viewMode } = data.settings;
    const isTeacher = viewMode === 'teacher';
    const deskAtTop = isTeacher ? (teacherDeskPosition !== 'top') : (teacherDeskPosition === 'top');

    const visualRowOrder = [];
    for (let r = 0; r < rows; r++) visualRowOrder.push(r);
    if (!deskAtTop) visualRowOrder.reverse();

    const visualColOrder = [];
    for (let c = 0; c < cols; c++) visualColOrder.push(c);
    if (!isTeacher) visualColOrder.reverse();

    const visualSideLeft  = isTeacher ? teacherDeskSideLeft  : teacherDeskSideRight;
    const visualSideRight = isTeacher ? teacherDeskSideRight : teacherDeskSideLeft;

    const totalCols = cols + aisles.length;
    const leftNames  = visualSideLeft.map(id => getStudent(id)?.name || '');
    const rightNames = visualSideRight.map(id => getStudent(id)?.name || '');
    const deskRow = [...leftNames, '讲台', ...rightNames];
    while (deskRow.length < totalCols) deskRow.push('');
    const deskRowTrimmed = deskRow.slice(0, totalCols);

    const lines = [];
    if (teacherDesk && deskAtTop) lines.push(deskRowTrimmed.join(','));

    for (const r of visualRowOrder) {
        const rowCells = [];
        for (let vi = 0; vi < visualColOrder.length; vi++) {
            const c = visualColOrder[vi];
            const student = getStudentBySeat(r, c);
            rowCells.push(student ? student.name : '');
            if (aisles.includes(vi)) rowCells.push('');
        }
        lines.push(rowCells.join(','));
    }
    if (teacherDesk && !deskAtTop) lines.push(deskRowTrimmed.join(','));

    downloadBlob('\uFEFF' + lines.join('\r\n'), `座位表_${today()}.csv`, 'text/csv;charset=utf-8');
    document.querySelectorAll('.modal-overlay').forEach(o => o.remove());
    showToast('座位表已导出', 'success');
}
function exportStudentList() {
    const lines = ['姓名,性别,座位,积分'];
    data.students.forEach(s => {
        const points = getStudentPoints(s.id);
        let seatText = '未入座';
        if (s.seat) seatText = `${s.seat.row + 1}排${s.seat.col + 1}列`;
        else if (data.settings.teacherDeskSideLeft.includes(s.id)) seatText = '讲台左侧';
        else if (data.settings.teacherDeskSideRight.includes(s.id)) seatText = '讲台右侧';
        lines.push(`${csvCell(s.name)},${csvCell(s.gender || '')},${csvCell(seatText)},${points}`);
    });
    downloadBlob('\uFEFF' + lines.join('\r\n'), `名单册_${today()}.csv`, 'text/csv;charset=utf-8');
    document.querySelectorAll('.modal-overlay').forEach(o => o.remove());
    showToast('名单册已导出', 'success');
}
function exportPoints() {
    const lines = ['姓名,时间,分值,原因,标签'];
    const sorted = [...data.points].sort((a, b) => b.time.localeCompare(a.time));
    sorted.forEach(p => {
        const student = getStudent(p.studentId);
        const name = student ? student.name : `已删除(${p.studentId})`;
        const tagName = p.tagId ? getTagName(p.tagId) : (p.tagName || '通用');
        const sign = p.amount > 0 ? `+${p.amount}` : `${p.amount}`;
        lines.push(`${csvCell(name)},${csvCell(p.time)},${sign},${csvCell(p.reason || '')},${csvCell(tagName)}`);
    });
    downloadBlob('\uFEFF' + lines.join('\r\n'), `积分明细_${today()}.csv`, 'text/csv;charset=utf-8');
    document.querySelectorAll('.modal-overlay').forEach(o => o.remove());
    showToast('积分明细已导出', 'success');
}

function exportCourseTable() {
    const ct = data.courseTable;
    if (!ct || !Array.isArray(ct.headers) || !Array.isArray(ct.rows) || ct.rows.length === 0) {
        document.querySelectorAll('.modal-overlay').forEach(o => o.remove());
        showToast('尚未导入课程表，暂无可导出的内容', 'info', 2500);
        return;
    }
    const lines = [];
    lines.push(['时间', ...ct.headers].map(csvCell).join(','));
    ct.rows.forEach(row => {
        lines.push([row.time || '', ...(row.cells || [])].map(csvCell).join(','));
    });
    downloadBlob('\uFEFF' + lines.join('\r\n'), `课程表_${today()}.csv`, 'text/csv;charset=utf-8');
    document.querySelectorAll('.modal-overlay').forEach(o => o.remove());
    showToast('课程表已导出', 'success');
}

/* ============================================================
 *  导入实现
 * ============================================================ */
async function importData() {
    if (!(await requireAdminAuth('导入数据（JSON）'))) return;
    document.querySelectorAll('.modal-overlay').forEach(o => o.remove());
    const input = document.createElement('input');
    input.type = 'file'; input.accept = '.json,application/json';
    input.onchange = (e) => {
        const file = e.target.files[0]; if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
            try {
                const imported = JSON.parse(ev.target.result);
                if (!imported.students || !Array.isArray(imported.students)) throw new Error('文件格式不正确');
                pushHistory();
                data = normalizeData(imported);
                selectedStudentIds = [];
                saveData(); updateUI();
                showToast('✅ 导入成功', 'success', 3000);
            } catch (err) { showToast('导入失败：' + err.message, 'error'); }
        };
        reader.readAsText(file);
    };
    input.click();
}

async function importStudentsTable() {
    if (!(await requireAdminAuth('导入学生名单'))) return;
    document.querySelectorAll('.modal-overlay').forEach(o => o.remove());
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.xlsx,.xlsm,.csv,.txt,.tsv,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel.sheet.macroEnabled.12';
    input.onchange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        try {
            const text = await readTableFile(file);
            const parsed = parseStudentTable(text);
            if (parsed.length === 0) { showToast('未解析到学生数据', 'warning'); return; }
            showImportPreview(parsed);
        } catch (err) { showToast('导入失败：' + err.message, 'error'); }
    };
    input.click();
}
function parseStudentTable(text) {
    text = text.replace(/^\uFEFF/, '');
    const lines = text.split(/\r?\n/).filter(l => l.trim());
    if (lines.length === 0) return [];
    const firstLine = lines[0];
    let delimiter = ',';
    if (firstLine.includes('\t')) delimiter = '\t';
    else if (firstLine.includes(';')) delimiter = ';';
    else if (firstLine.includes('，')) delimiter = '，';
    else if (firstLine.includes('；')) delimiter = '；';
    const rows = lines.map(line =>
    line.split(delimiter).map(c => normalizeCell(c.replace(/^["']|["']$/g, '')))
);
    let start = 0;
    if (rows.length > 0) {
        const h = (rows[0][0] || '').toLowerCase();
        if (h.includes('姓名') || h.includes('name')) start = 1;
    }
    const students = [];
    for (let i = start; i < rows.length; i++) {
        const row = rows[i];
        if (!row[0]) continue;
        const name = row[0];
        let gender = null;
        if (row[1]) {
            const g = row[1].trim().toLowerCase();
            if (g.includes('男') || g === 'm' || g === 'male') gender = '男';
            else if (g.includes('女') || g === 'f' || g === 'female') gender = '女';
        }
        students.push({ name, gender });
    }
    return students;
}
function showImportPreview(students) {
    const existingNames = new Set(data.students.map(s => s.name));
    const newOnes = students.filter(s => !existingNames.has(s.name));
    const duplicates = students.filter(s => existingNames.has(s.name));
    let listHtml = newOnes.map(s => `<div class="import-item">${renderGenderDot(s.gender)}${escapeHtml(s.name)}</div>`).join('');
    if (newOnes.length === 0) listHtml = '<div class="empty-hint">没有可导入的新学生</div>';
    document.querySelectorAll('.modal-overlay').forEach(o => o.remove());
    openModal(`
        <h3><span class="ui-icon icon-clipboard" aria-hidden="true"></span> 导入名单</h3>
        <p style="color:var(--text-2);margin-bottom:12px;font-size:14px;">将导入 <strong>${newOnes.length}</strong> 名新学生${duplicates.length > 0 ? `，跳过 ${duplicates.length} 名重名学生` : ''}</p>
        <div class="import-preview">${listHtml}</div>
        <div class="modal-actions">
            <button class="btn btn-outline" onclick="closeModal(this)">取消</button>
            <button class="btn btn-primary" id="confirmImportBtn"
                    data-students='${JSON.stringify(newOnes).replace(/'/g, "&#39;")}'
                    onclick="confirmImportStudents(this)">确认导入</button>
        </div>
    `);
}
function confirmImportStudents(btn) {
    try {
        const students = JSON.parse(btn.dataset.students);
        if (students.length === 0) { closeModal(btn); return; }
        pushHistory();
        students.forEach(s => { data.students.push({ id: genId(), name: s.name, gender: s.gender, seat: null }); });
        saveData();
        document.querySelectorAll('.modal-overlay').forEach(o => o.remove());
        updateUI();
        showToast(`已导入 ${students.length} 名学生`, 'success');
    } catch (err) { showToast('导入失败：' + err.message, 'error'); }
}


function parseSeatMap(text) {
    text = text.replace(/^\uFEFF/, '');
    const lines = text.split(/\r?\n/).filter(l => l.trim());
    if (lines.length === 0) throw new Error('文件为空');
    const firstLine = lines[0];
    let delimiter = ',';
    if (firstLine.includes('\t')) delimiter = '\t';
    else if (firstLine.includes(';')) delimiter = ';';
    else if (firstLine.includes('，')) delimiter = '，';
    else if (firstLine.includes('；')) delimiter = '；';
    let grid = lines.map(line => line.split(delimiter).map(c => normalizeCell(c).replace(/^["']|["']$/g, '')));

    let deskRowIndex = -1;
    for (let i = 0; i < grid.length; i++) {
        if (grid[i].some(cell => cell === '讲台' || cell.includes('讲台'))) { deskRowIndex = i; break; }
    }
    let teacherDesk = false;
    let teacherDeskPosition = 'top';
    let teacherDeskSideLeft = [], teacherDeskSideRight = [];
    if (deskRowIndex >= 0) {
        teacherDesk = true;
        const deskRow = grid[deskRowIndex];
        const deskCols = [];
        for (let i = 0; i < deskRow.length; i++) {
            if (deskRow[i] === '讲台' || deskRow[i].includes('讲台')) deskCols.push(i);
        }
        const deskStart = Math.min(...deskCols);
        const deskEnd = Math.max(...deskCols);
        for (let i = 0; i < deskStart; i++) if (deskRow[i]) teacherDeskSideLeft.push(deskRow[i]);
        for (let i = deskEnd + 1; i < deskRow.length; i++) if (deskRow[i]) teacherDeskSideRight.push(deskRow[i]);
        if (deskRowIndex === 0) teacherDeskPosition = 'top';
        else if (deskRowIndex === grid.length - 1) teacherDeskPosition = 'bottom';
        else teacherDeskPosition = deskRowIndex < grid.length / 2 ? 'top' : 'bottom';
        grid.splice(deskRowIndex, 1);
    }
    grid = grid.filter(row => row.some(cell => (cell || '').trim() !== ''));
    const rows = grid.length;
    const maxCols = rows > 0 ? Math.max(...grid.map(r => r.length)) : 0;
    const aisles = [];
    for (let c = 0; c < maxCols; c++) {
        let allEmpty = true;
        for (let r = 0; r < rows; r++) {
            if ((grid[r][c] || '').trim() !== '') { allEmpty = false; break; }
        }
        if (allEmpty) aisles.push(c);
    }
    const cols = maxCols - aisles.length;
    return { grid, rows, maxCols, cols, aisles, teacherDesk, teacherDeskPosition, teacherDeskSideLeft, teacherDeskSideRight };
}
function showSeatMapPreview(parsed) {
    const { grid, rows, maxCols, cols, aisles, teacherDesk, teacherDeskPosition, teacherDeskSideLeft, teacherDeskSideRight } = parsed;
    const names = new Set();
    grid.forEach(row => row.forEach(cell => { if (cell) names.add(cell); }));
    teacherDeskSideLeft.forEach(n => names.add(n));
    teacherDeskSideRight.forEach(n => names.add(n));
    const matched = [], unmatched = [];
    names.forEach(name => {
        if (data.students.find(x => x.name === name)) matched.push(name);
        else unmatched.push(name);
    });
    let previewHtml = '<table class="seatmap-preview">';
    if (teacherDesk && teacherDeskPosition === 'top') {
        previewHtml += `<tr><td colspan="${maxCols}" class="preview-desk">讲 台`;
        if (teacherDeskSideLeft.length || teacherDeskSideRight.length) {
            previewHtml += `<div class="preview-side">左座: ${teacherDeskSideLeft.join('、') || '无'} | 右座: ${teacherDeskSideRight.join('、') || '无'}</div>`;
        }
        previewHtml += `</td></tr>`;
    }
    grid.forEach(row => {
        previewHtml += '<tr>';
        for (let c = 0; c < maxCols; c++) {
            const cell = row[c] || '';
            if (aisles.includes(c)) previewHtml += `<td class="preview-aisle"></td>`;
            else previewHtml += `<td class="preview-cell">${escapeHtml(cell)}</td>`;
        }
        previewHtml += '</tr>';
    });
    if (teacherDesk && teacherDeskPosition === 'bottom') {
        previewHtml += `<tr><td colspan="${maxCols}" class="preview-desk">讲 台`;
        if (teacherDeskSideLeft.length || teacherDeskSideRight.length) {
            previewHtml += `<div class="preview-side">左座: ${teacherDeskSideLeft.join('、') || '无'} | 右座: ${teacherDeskSideRight.join('、') || '无'}</div>`;
        }
        previewHtml += `</td></tr>`;
    }
    previewHtml += '</table>';
    const csvDeskAtTop = (teacherDeskPosition === 'top');
    const autoView = csvDeskAtTop ? '学生视角' : '教师视角';
    document.querySelectorAll('.modal-overlay').forEach(o => o.remove());
    openModal(`
        <h3><span class="ui-icon icon-chair" aria-hidden="true"></span> 导入座位表预览</h3>
        <div style="font-size:13px;color:var(--text-2);margin-bottom:10px;line-height:1.6;">
            <div>• 行数 <strong>${rows}</strong>，列数 <strong>${cols}</strong>，过道 <strong>${aisles.length}</strong> 条</div>
            <div>• 讲台：<strong>${teacherDesk ? (csvDeskAtTop ? '顶部' : '底部') : '无'}</strong>${teacherDesk ? `，左座 ${teacherDeskSideLeft.length}，右座 ${teacherDeskSideRight.length}` : ''}</div>
            <div>• 匹配 <strong>${matched.length}</strong> 人，未匹配 ${unmatched.length} 人（自动创建）</div>
            <div>• 导入后视角：<strong>${autoView}</strong></div>
        </div>
        <div class="seatmap-preview-box">${previewHtml}</div>
        <div class="modal-actions">
            <button class="btn btn-outline" onclick="closeModal(this)">取消</button>
            <button class="btn btn-primary" id="confirmSeatMapBtn"
                    data-parsed='${JSON.stringify(parsed).replace(/'/g, "&#39;")}'
                    onclick="confirmImportSeatMap(this)">确认导入</button>
        </div>
    `);
}

function confirmImportSeatMap(btn) {
    try {
        const parsed = JSON.parse(btn.dataset.parsed);
        const { grid, rows, maxCols, cols, aisles,
                teacherDesk, teacherDeskPosition,
                teacherDeskSideLeft, teacherDeskSideRight } = parsed;

        pushHistory();

        const csvDeskAtTop = (teacherDeskPosition === 'top');

        const visualAisles = [];
        let seatCount = 0;
        for (let c = 0; c < maxCols; c++) {
            if (aisles.includes(c)) {
                if (seatCount > 0 && !visualAisles.includes(seatCount - 1)) {
                    visualAisles.push(seatCount - 1);
                }
            } else {
                seatCount++;
            }
        }

        const physicalGrid = csvDeskAtTop ? grid : [...grid].reverse();

        data.settings.rows = rows;
        data.settings.cols = cols;
        data.settings.aisles = visualAisles;
        data.settings.teacherDesk = teacherDesk;
        data.settings.teacherDeskPosition = 'top';
        data.settings.viewMode = csvDeskAtTop ? 'student' : 'teacher';

        data.students.forEach(s => s.seat = null);
        data.settings.teacherDeskSideLeft = [];
        data.settings.teacherDeskSideRight = [];

        const csvNonAislePositions = [];
        for (let c = 0; c < maxCols; c++) {
            if (!aisles.includes(c)) csvNonAislePositions.push(c);
        }

        for (let r = 0; r < rows; r++) {
            const row = physicalGrid[r] || [];
            for (let k = 0; k < csvNonAislePositions.length; k++) {
                const csvPos = csvNonAislePositions[k];
                const name = (row[csvPos] || '').trim();
                if (!name) continue;
                if (k >= cols) continue;

                let student = data.students.find(s => s.name === name);
                if (!student) {
                    student = { id: genId(), name, gender: null, seat: null };
                    data.students.push(student);
                }
                student.seat = { row: r, col: k };
            }
        }

        const addSide = (name, list) => {
            let student = data.students.find(s => s.name === name);
            if (!student) {
                student = { id: genId(), name, gender: null, seat: null };
                data.students.push(student);
            }
            student.seat = null;
            if (!list.includes(student.id)) list.push(student.id);
        };
        teacherDeskSideLeft.forEach(n => addSide(n, data.settings.teacherDeskSideLeft));
        teacherDeskSideRight.forEach(n => addSide(n, data.settings.teacherDeskSideRight));

        saveData();
        document.querySelectorAll('.modal-overlay').forEach(o => o.remove());
        updateUI();

        const viewText = data.settings.viewMode === 'teacher' ? '教师' : '学生';
        showToast(`✅ 座位表导入成功（${viewText}视角）`, 'success', 3000);
    } catch (err) {
        showToast('导入失败：' + err.message, 'error');
    }
}
async function importSeatMap() {
    if (!(await requireAdminAuth('导入座位表'))) return;
    document.querySelectorAll('.modal-overlay').forEach(o => o.remove());
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.xlsx,.xlsm,.csv,.txt,.tsv,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel.sheet.macroEnabled.12';
    input.onchange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        try {
            const text = await readTableFile(file);
            const parsed = parseSeatMap(text);
            showSeatMapPreview(parsed);
        } catch (err) { showToast('解析失败：' + err.message, 'error'); }
    };
    input.click();
}

/* ============================================================
 *  智能读取文本文件（自动识别 UTF-8 / GBK）
 * ============================================================ */
function readFileAsText(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            const buffer = e.target.result;
            let text = '';
            try {
                text = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
            } catch (err) {
                try {
                    text = new TextDecoder('gbk').decode(buffer);
                } catch (err2) {
                    text = new TextDecoder('utf-8', { fatal: false }).decode(buffer);
                }
            }
            text = text.replace(/^\uFEFF/, '');
            resolve(text);
        };
        reader.onerror = () => reject(reader.error);
        reader.readAsArrayBuffer(file);
    });
}

function normalizeCell(text) {
    if (text == null) return '';
    return String(text)
        .replace(/\u3000/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}
