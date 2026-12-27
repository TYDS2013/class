/* ============================================================
 *  File/js/points-table.js —— 积分表弹窗（积分排名 / 名字 / 分数）
 *  依赖：data.js、core.js
 *  ⚠ 本文件按 index.html 中的顺序加载，顺序不可随意调整
 * ============================================================ */

let pointsTableSortMode = 'points-high';

const POINTS_TABLE_SORTS = [
    { value: 'id', label: '按看板内部编号排序' },
    { value: 'points-high', label: '按积分正序' },   // 分数从高到低
    { value: 'points-low', label: '按积分倒序' }     // 分数从低到高
];

function normalizePointsTableSort(mode) {
    return POINTS_TABLE_SORTS.some(opt => opt.value === mode) ? mode : 'points-high';
}

function renderPointsTableRows() {
    const tbody = document.getElementById('pointsTableBody');
    if (!tbody) return;
    const rows = getRankingBySort(pointsTableSortMode);
    if (rows.length === 0) {
        tbody.innerHTML = '<tr><td colspan="3" class="points-table-empty">暂无学生</td></tr>';
        return;
    }
    let html = '';
    rows.forEach(item => {
        const topCls = item.rank === 1 ? ' top1' : item.rank === 2 ? ' top2' : item.rank === 3 ? ' top3' : '';
        html += `<tr class="points-table-row">
            <td class="points-table-rank-cell"><span class="points-table-rank${topCls}">${item.rank}</span></td>
            <td class="points-table-name">${renderStudentIdBadge(item.id)}<span>${escapeHtml(item.name)}</span></td>
            <td class="points-table-score">${item.points} 分</td>
        </tr>`;
    });
    tbody.innerHTML = html;
}

function onPointsTableSortChange(value) {
    pointsTableSortMode = normalizePointsTableSort(value);
    renderPointsTableRows();
}

function showPointsTable() {
    document.querySelectorAll('.modal-overlay').forEach(o => o.remove());
    // 每次打开默认：按积分正序（从高到低）
    pointsTableSortMode = 'points-high';
    const optionsHtml = POINTS_TABLE_SORTS.map(opt =>
        `<option value="${opt.value}"${opt.value === pointsTableSortMode ? ' selected' : ''}>${opt.label}</option>`
    ).join('');
    openModal(`
        <h3><span class="ui-icon icon-bar-chart" aria-hidden="true"></span> 积分表</h3>
        <div class="points-table-toolbar">
            <label class="points-table-sort-label" for="pointsTableSort">排序方式</label>
            <select id="pointsTableSort" class="points-table-select" onchange="onPointsTableSortChange(this.value)">
                ${optionsHtml}
            </select>
            <span class="points-table-count" id="pointsTableCount">共 ${data.students.length} 人</span>
        </div>
        <div class="points-table-scroll">
            <table class="points-table">
                <thead>
                    <tr>
                        <th class="points-table-col-rank">积分排名</th>
                        <th class="points-table-col-name">名字</th>
                        <th class="points-table-col-score">分数</th>
                    </tr>
                </thead>
                <tbody id="pointsTableBody"></tbody>
            </table>
        </div>
        <div class="modal-actions">
            <button class="btn btn-outline" onclick="closeModal(this)">关闭</button>
        </div>
    `, () => { renderPointsTableRows(); });
}
