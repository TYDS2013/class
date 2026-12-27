/* ============================================================
 *  File/js/transfer-ui.js —— 导入导出菜单、分类卡片、示例说明与模板下载
 *  依赖：core.js（openModal/downloadBlob/showToast）、xlsx.js（buildXlsxBlob）
 * ============================================================ */

const EXPORT_GROUPS = [
    {
        title: '完整备份', icon: '<span class="ui-icon icon-archive" aria-hidden="true"></span>', tone: 'blue',
        desc: '保存或迁移整个看板，包含全部数据与设置',
        items: [
            { icon: '<span class="ui-icon icon-package" aria-hidden="true"></span>', title: '完整数据备份', format: 'JSON', desc: '学生、积分、点名、日程、课程表、标签、设置与归档等全部数据', onclick: 'exportJSON()' }
        ]
    },
    {
        title: '学生与座位', icon: '<span class="ui-icon icon-users" aria-hidden="true"></span>', tone: 'green',
        desc: '名单册与按当前视角导出的座位表',
        items: [
            { icon: '<span class="ui-icon icon-clipboard" aria-hidden="true"></span>', title: '学生名单册', format: 'CSV', desc: '姓名、性别、座位、积分，适合打印或存档', onclick: 'exportStudentList()' },
            { icon: '<span class="ui-icon icon-chair" aria-hidden="true"></span>', title: '座位表', format: 'CSV', desc: '按当前视角导出；过道为空列，含讲台与两侧座位', onclick: 'exportSeatMap()' }
        ]
    },
    {
        title: '积分与教学', icon: '<span class="ui-icon icon-book-open" aria-hidden="true"></span>', tone: 'orange',
        desc: '积分明细与课程表',
        items: [
            { icon: '<span class="ui-icon icon-star" aria-hidden="true"></span>', title: '积分明细', format: 'CSV', desc: '姓名、时间、分值、原因、标签，适合统计核对', onclick: 'exportPoints()' },
            { icon: '<span class="ui-icon icon-book-open" aria-hidden="true"></span>', title: '课程表', format: 'CSV', desc: '时间、星期、课程（需已导入课程表）', onclick: 'exportCourseTable()' }
        ]
    },
    {
        title: '归档数据', icon: '<span class="ui-icon icon-archive" aria-hidden="true"></span>', tone: 'purple',
        desc: '点名、分贝与抽奖的历史归档',
        items: [
            { icon: '<span class="ui-icon icon-scroll" aria-hidden="true"></span>', title: '全部归档记录', format: 'JSON', desc: '点名归档、分贝时间段归档、抽奖归档', onclick: 'exportArchives()' }
        ]
    }
];

const IMPORT_GROUPS = [
    {
        title: '完整恢复', icon: '<span class="ui-icon icon-archive" aria-hidden="true"></span>', tone: 'blue',
        desc: '从完整备份恢复看板（覆盖现有数据）',
        items: [
            { guide: 'json', icon: '<span class="ui-icon icon-package" aria-hidden="true"></span>', title: '完整数据（JSON 备份）', formats: ['JSON'], desc: '恢复全部学生、积分、日程、课程表、标签与设置；需要管理员密码' }
        ]
    },
    {
        title: '学生与座位', icon: '<span class="ui-icon icon-users" aria-hidden="true"></span>', tone: 'green',
        desc: '批量添加学生，或按表格批量排座',
        items: [
            { guide: 'students', icon: '<span class="ui-icon icon-clipboard" aria-hidden="true"></span>', title: '学生名单', formats: ['Excel', 'CSV', 'TSV'], desc: '仅添加新学生到学生池，按姓名去重；支持 .xlsx/.xlsm/.csv/.tsv/.txt' },
            { guide: 'seatmap', icon: '<span class="ui-icon icon-chair" aria-hidden="true"></span>', title: '座位表', formats: ['Excel', 'CSV', 'TSV'], desc: '识别讲台、侧座、过道与空位，批量创建或安排学生；支持 .xlsx/.xlsm/.csv/.tsv/.txt' }
        ]
    },
    {
        title: '教学表格', icon: '<span class="ui-icon icon-book-open" aria-hidden="true"></span>', tone: 'orange',
        desc: '每周课程表',
        items: [
            { guide: 'course', icon: '<span class="ui-icon icon-book-open" aria-hidden="true"></span>', title: '课程表', formats: ['Excel', 'CSV', 'TSV'], desc: '第一行星期，第一列时间；支持 .xlsx/.xlsm/.csv/.tsv/.txt' }
        ]
    }
];

const IMPORT_GUIDES = {
    json: {
        title: '完整数据（JSON 备份）', icon: '<span class="ui-icon icon-package" aria-hidden="true"></span>',
        formats: '仅支持 .json',
        intro: '用于从完整备份恢复看板。导入会覆盖当前全部学生、积分、点名、日程、课程表、标签与设置；管理员密码独立保存，不受影响。',
        notes: [
            '建议直接使用本看板“导出 → 完整数据备份”得到的 JSON 文件',
            '文件至少需要包含 students 数组；缺少的新设置项会自动补默认值',
            '执行导入前需要管理员密码'
        ],
        jsonSample: {
            students: [
                { id: 1, name: '张三', gender: '男', seat: { row: 0, col: 0 } },
                { id: 2, name: '李四', gender: '女', seat: { row: 0, col: 1 } }
            ],
            points: [
                { studentId: 1, amount: 2, reason: '课堂表现优秀', tagId: null, time: '2026-01-01 08:00:00' }
            ],
            tags: [
                { id: 1, name: '课堂表现', type: 'add', points: 2, reason: '课堂表现优秀' }
            ]
        },
        downloads: [{ format: 'json', label: '下载 JSON 示例' }],
        actionLabel: '选择 JSON 文件并导入', action: 'importData()'
    },
    students: {
        title: '学生名单', icon: '<span class="ui-icon icon-clipboard" aria-hidden="true"></span>',
        formats: 'Excel（.xlsx / .xlsm）或 CSV / TSV / TXT（UTF-8 或 GBK）',
        intro: '向学生池批量添加学生，只新增名单，不会自动排座。',
        notes: [
            '第一列：姓名（必填；已存在的同名学生会自动跳过）',
            '第二列：性别（男 / 女，可留空；也识别 M/F、male/female）',
            '第一行可以写表头“姓名,性别”，也可以直接写学生数据',
            'Excel 读取第一个工作表；CSV/TSV/TXT 自动识别 UTF-8 与 GBK 编码'
        ],
        sampleRows: [
            ['姓名', '性别'],
            ['张三', '男'],
            ['李四', '女'],
            ['王五', '']
        ],
        sampleHeader: true,
        sheetName: '学生名单示例',
        fileBase: '学生名单_示例模板',
        downloads: [
            { format: 'xlsx', label: '下载 Excel 模板 (.xlsx)' },
            { format: 'csv', label: '下载 CSV 模板 (.csv)' }
        ],
        actionLabel: '选择文件并导入名单', action: 'importStudentsTable()'
    },
    seatmap: {
        title: '座位表', icon: '<span class="ui-icon icon-chair" aria-hidden="true"></span>',
        formats: 'Excel（.xlsx / .xlsm）或 CSV / TSV / TXT（UTF-8 或 GBK）',
        intro: '按表格布局批量排座。导入会按表格重新设置行列、过道、讲台与两侧座位；名单中不存在的姓名会自动创建学生。',
        notes: [
            '写了姓名的格子 = 该位置坐该学生；留空的格子 = 空座位',
            '含“讲台”的一行 = 讲台行；讲台左右两侧写的姓名 = 讲台侧座学生',
            '整列都为空的列 = 过道（不是空座位）',
            '讲台行在表格顶部时按学生视角导入；在底部时按教师视角导入',
            '座位表不要加表头；不需要讲台或侧座时可以省略对应内容'
        ],
        sampleRows: [
            ['小明', '讲台', '小红'],
            ['张三', '', '李四', '王五'],
            ['赵六', '', '钱七', '孙八']
        ],
        sampleHeader: false,
        sheetName: '座位表示例',
        fileBase: '座位表_示例模板',
        downloads: [
            { format: 'xlsx', label: '下载 Excel 模板 (.xlsx)' },
            { format: 'csv', label: '下载 CSV 模板 (.csv)' }
        ],
        actionLabel: '选择文件并导入座位表', action: 'importSeatMap()'
    },
    course: {
        title: '课程表', icon: '<span class="ui-icon icon-book-open" aria-hidden="true"></span>',
        formats: 'Excel（.xlsx / .xlsm）或 CSV / TSV / TXT（UTF-8 或 GBK）',
        intro: '导入每周课程表，用于首页显示当前课与下节课；导入后会自动按表头列数更新“上课天数”。',
        notes: [
            '第一行：第一格写“时间”，后面依次是星期或日期（如 周一、周二…）',
            '第一列：每节课的时间段，如 08:00-08:40（也支持 08:00~08:40、08:00到08:40）',
            '其余格子：对应星期与时间的课程名称；空格表示无课',
            '时间建议直接写成文本，避免 Excel 自动变成小数'
        ],
        sampleRows: [
            ['时间', '周一', '周二', '周三', '周四', '周五'],
            ['08:00-08:40', '语文', '数学', '英语', '语文', '数学'],
            ['08:50-09:30', '数学', '英语', '语文', '数学', '英语']
        ],
        sampleHeader: true,
        sheetName: '课程表示例',
        fileBase: '课程表_示例模板',
        downloads: [
            { format: 'xlsx', label: '下载 Excel 模板 (.xlsx)' },
            { format: 'csv', label: '下载 CSV 模板 (.csv)' }
        ],
        actionLabel: '选择文件并导入课程表', action: 'importCourseTable()'
    }
};

function openTransferModal(html) {
    openModal(html, () => {
        const boxes = document.querySelectorAll('.modal-box');
        if (boxes.length) boxes[boxes.length - 1].classList.add('transfer-modal');
    });
}

function renderTransferGroups(groups, isImport) {
    return groups.map(group => `
        <section class="transfer-group transfer-tone-${group.tone}">
            <div class="transfer-group-head">
                <span class="transfer-group-icon">${group.icon}</span>
                <div class="transfer-group-text">
                    <div class="transfer-group-title">${escapeHtml(group.title)}</div>
                    <div class="transfer-group-desc">${escapeHtml(group.desc)}</div>
                </div>
            </div>
            <div class="transfer-group-items">
                ${group.items.map(item => {
                    const onclick = isImport ? `openImportGuide('${item.guide}')` : item.onclick;
                    const pills = isImport
                        ? item.formats.map(f => `<span class="transfer-format-pill">${escapeHtml(f)}</span>`).join('')
                        : `<span class="transfer-format-pill">${escapeHtml(item.format)}</span>`;
                    return `<button class="transfer-item" onclick="${onclick}">
                        <span class="transfer-item-icon">${item.icon}</span>
                        <span class="transfer-item-main">
                            <span class="transfer-item-title">${escapeHtml(item.title)}</span>
                            <span class="transfer-item-desc">${escapeHtml(item.desc)}</span>
                        </span>
                        <span class="transfer-format-pills">${pills}</span>
                    </button>`;
                }).join('')}
            </div>
        </section>
    `).join('');
}

function showExportMenu() {
    document.querySelectorAll('.modal-overlay').forEach(o => o.remove());
    openTransferModal(`
        <h3><span class="ui-icon icon-upload" aria-hidden="true"></span> 导出数据</h3>
        <div class="transfer-menu transfer-export">${renderTransferGroups(EXPORT_GROUPS, false)}</div>
        <div class="modal-actions"><button class="btn btn-outline" onclick="closeModal(this)">关闭</button></div>
    `);
}

function showImportMenu() {
    document.querySelectorAll('.modal-overlay').forEach(o => o.remove());
    openTransferModal(`
        <h3><span class="ui-icon icon-inbox" aria-hidden="true"></span> 导入数据</h3>
        <div class="transfer-hint">先选择要导入的类别，查看示例表格与填写说明后，再选择文件导入。支持 Excel（.xlsx/.xlsm）或 CSV/TSV/TXT。</div>
        <div class="transfer-menu transfer-import">${renderTransferGroups(IMPORT_GROUPS, true)}</div>
        <div class="modal-actions"><button class="btn btn-outline" onclick="closeModal(this)">关闭</button></div>
    `);
}

function renderImportSample(g) {
    if (g.jsonSample) {
        return `<pre class="transfer-sample-code">${escapeHtml(JSON.stringify(g.jsonSample, null, 2))}</pre>`;
    }
    if (!g.sampleRows) return '';
    const rows = g.sampleRows;
    const head = g.sampleHeader ? rows[0] : null;
    const body = g.sampleHeader ? rows.slice(1) : rows;
    let html = '<div class="transfer-sample-wrap"><table class="transfer-sample-table">';
    if (head) html += '<thead><tr>' + head.map(c => `<th>${escapeHtml(c || '')}</th>`).join('') + '</tr></thead>';
    html += '<tbody>' + body.map(row => '<tr>' + row.map(cell => {
        if (cell === '' || cell == null) return '<td><span class="transfer-sample-empty">空</span></td>';
        return `<td>${escapeHtml(cell)}</td>`;
    }).join('') + '</tr>').join('') + '</tbody></table></div>';
    return html;
}

function openImportGuide(type) {
    const g = IMPORT_GUIDES[type];
    if (!g) return;
    document.querySelectorAll('.modal-overlay').forEach(o => o.remove());
    const notesHtml = (g.notes || []).map(n => `<li>${escapeHtml(n)}</li>`).join('');
    const downloadsHtml = (g.downloads || []).map(d =>
        `<button class="btn btn-outline btn-sm transfer-download-btn" onclick="downloadImportTemplate('${type}', '${d.format}')">${uiIcon('download')} ${escapeHtml(d.label)}</button>`
    ).join('');
    openTransferModal(`
        <h3>${g.icon} 导入${escapeHtml(g.title)} · 示例与说明</h3>
        <div class="transfer-guide">
            <div class="transfer-guide-row"><span class="transfer-guide-label">支持格式</span><span class="transfer-guide-value">${escapeHtml(g.formats)}</span></div>
            <div class="transfer-guide-intro">${escapeHtml(g.intro)}</div>
            <div class="transfer-guide-section-title">填写说明</div>
            <ul class="transfer-guide-notes">${notesHtml}</ul>
            <div class="transfer-guide-section-title">${g.jsonSample ? '示例格式' : '示例表格'}</div>
            ${renderImportSample(g)}
            ${downloadsHtml ? `<div class="transfer-guide-downloads">${downloadsHtml}</div>` : ''}
        </div>
        <div class="modal-actions">
            <button class="btn btn-outline" onclick="closeModal(this)">取消</button>
            <button class="btn btn-primary" onclick="${g.action}"><span class="ui-icon icon-upload" aria-hidden="true"></span> ${escapeHtml(g.actionLabel)}</button>
        </div>
    `);
}

function downloadImportTemplate(type, format) {
    const g = IMPORT_GUIDES[type];
    if (!g) return;
    try {
        if (format === 'xlsx') {
            const blob = buildXlsxBlob([{ name: g.sheetName || g.title, rows: g.sampleRows }]);
            downloadBlob(blob, `${g.fileBase}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        } else if (format === 'csv') {
            const csv = g.sampleRows.map(row => row.map(csvCell).join(',')).join('\r\n');
            downloadBlob('\uFEFF' + csv, `${g.fileBase}.csv`, 'text/csv;charset=utf-8');
        } else if (format === 'json') {
            downloadBlob(JSON.stringify(g.jsonSample, null, 2), '完整数据_示例模板.json', 'application/json');
        }
        showToast('示例模板已下载', 'success', 1800);
    } catch (e) {
        showToast('生成示例模板失败：' + (e && e.message ? e.message : e), 'error', 3200);
    }
}
