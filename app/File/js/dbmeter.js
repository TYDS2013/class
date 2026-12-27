/* ============================================================
 *  File/js/dbmeter.js —— 分贝仪
 *  来源：原 File/app.js 第 1673-1997 行
 *  依赖：data.js、core.js
 *  ⚠ 本文件按 index.html 中的顺序加载，顺序不可随意调整
 * ============================================================ */

function archiveDbSessionsSnapshot(reason) {
    if (dbState && dbState.session && dbState.session.warnings && dbState.session.warnings.length > 0) {
        dbState.session.endTime = now();
        archiveDbSession(dbState.session);
        dbState.session = null;
    }
}

/* ============================================================
 *  分贝仪
 * ============================================================ */
const dbState = {
    active: false, stream: null, audioCtx: null, analyser: null,
    rafId: null, threshold: 70, cooldownMs: 2500,
    lastWarningAt: 0, session: null
};

function initDbMeter() {
    const t = (data.settings && data.settings.dbThreshold) || 70;
    dbState.threshold = t;
    dbState.cooldownMs = (data.settings.dbCooldown || 2.5) * 1000;
    const display = document.getElementById('dbThresholdDisplay');
    if (display) display.textContent = t;
    try { drawDbTicks(); } catch (e) {}
    try { renderDbSessionList(); } catch (e) {}
    try { updateDbThresholdLine(); } catch (e) {}
}

function drawDbTicks() {
    const g = document.getElementById('dbTicks');
    if (!g || g.childElementCount > 0) return;
    const cx = 160, cy = 160, r = 120;
    for (let v = 0; v <= 100; v += 5) {
        const angle = -90 + (v / 100) * 180;
        const rad = angle * Math.PI / 180;
        const isMajor = v % 25 === 0;
        const innerR = r - (isMajor ? 22 : 16);
        const outerR = r - 16;
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', cx + innerR * Math.sin(rad));
        line.setAttribute('y1', cy - innerR * Math.cos(rad));
        line.setAttribute('x2', cx + outerR * Math.sin(rad));
        line.setAttribute('y2', cy - outerR * Math.cos(rad));
        line.setAttribute('stroke-width', isMajor ? '2' : '1');
        g.appendChild(line);
    }
}

function updateDbGauge(db) {
    const arc = document.getElementById('dbValueArc');
    const needle = document.getElementById('dbNeedle');
    const txt = document.getElementById('dbValueText');
    if (!arc || !needle || !txt) return;
    const clamped = Math.max(0, Math.min(100, db));
    const cx = 160, cy = 160, r = 120;
    const angleOf = v => -90 + (v / 100) * 180;
    const startRad = angleOf(0) * Math.PI / 180;
    const endRad = angleOf(clamped) * Math.PI / 180;
    const startX = cx + r * Math.sin(startRad);
    const startY = cy - r * Math.cos(startRad);
    const endX = cx + r * Math.sin(endRad);
    const endY = cy - r * Math.cos(endRad);
    if (clamped < 0.5) arc.setAttribute('d', '');
    else {
        const largeArc = (angleOf(clamped) - angleOf(0)) > 180 ? 1 : 0;
        arc.setAttribute('d', `M ${startX} ${startY} A ${r} ${r} 0 ${largeArc} 1 ${endX} ${endY}`);
    }
    needle.setAttribute('transform', `rotate(${angleOf(clamped)}, ${cx}, ${cy})`);
    txt.textContent = Math.round(clamped);
    txt.setAttribute('fill',
        clamped >= dbState.threshold ? 'var(--danger)' :
        clamped >= dbState.threshold * 0.85 ? 'var(--warn)' : 'var(--text)');
}

function updateDbThresholdLine() {
    const line = document.getElementById('dbThresholdLine');
    if (!line) return;
    const cx = 160, cy = 160, r = 120;
    const angle = -90 + (dbState.threshold / 100) * 180;
    const rad = angle * Math.PI / 180;
    const innerR = r - 20, outerR = r + 20;
    line.setAttribute('x1', cx + innerR * Math.sin(rad));
    line.setAttribute('y1', cy - innerR * Math.cos(rad));
    line.setAttribute('x2', cx + outerR * Math.sin(rad));
    line.setAttribute('y2', cy - outerR * Math.cos(rad));
}

async function startDbMeter() {
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 2048;
        source.connect(analyser);

        dbState.stream = stream;
        dbState.audioCtx = ctx;
        dbState.analyser = analyser;
        dbState.active = true;
        dbState.lastWarningAt = 0;

        dbState.session = {
            startTime: now(),
            endTime: null,
            threshold: dbState.threshold,
            warnings: []
        };

        document.getElementById('dbStartBtn').style.display = 'none';
        document.getElementById('dbStopBtn').style.display = 'inline-flex';
        document.getElementById('dbStatus').textContent = '检测中';
        document.getElementById('dbStatus').style.background = 'var(--success-soft-2)';
        document.getElementById('dbStatus').style.color = 'var(--success-text)';

        const buf = new Uint8Array(analyser.fftSize);
        const loop = () => {
            if (!dbState.active) return;
            analyser.getByteTimeDomainData(buf);
            let sum = 0;
            for (let i = 0; i < buf.length; i++) {
                const v = (buf[i] - 128) / 128;
                sum += v * v;
            }
            const rms = Math.sqrt(sum / buf.length);
            let display;
            if (rms <= 0.0001) display = 0;
            else {
                const dbRaw = 20 * Math.log10(rms);
                display = Math.max(0, Math.min(100, 30 + (dbRaw + 60) * (70 / 60)));
            }
            updateDbGauge(display);
            checkDbThreshold(display);
            dbState.rafId = requestAnimationFrame(loop);
        };
        updateDbThresholdLine();
        loop();
        renderDbSessionList();
        showToast('🎤 分贝仪已启动，开始记录时间段', 'success');
    } catch (e) { showToast('无法访问麦克风：' + e.message, 'error', 4000); }
}

function stopDbMeter() {
    dbState.active = false;
    if (dbState.rafId) cancelAnimationFrame(dbState.rafId);
    if (dbState.stream) dbState.stream.getTracks().forEach(t => t.stop());
    if (dbState.audioCtx) dbState.audioCtx.close();
    dbState.stream = null; dbState.audioCtx = null; dbState.analyser = null;

    if (dbState.session) {
        dbState.session.endTime = now();
        archiveDbSession(dbState.session);
        saveData();
        const cnt = dbState.session.warnings.length;
        dbState.session = null;
        if (cnt > 0) showToast(`⏹ 已停止，本次记录 ${cnt} 次超标（已归档）`, 'info', 3000);
        else showToast('⏹ 已停止，本次无超标记录（已归档）', 'info', 2500);
    }

    document.getElementById('dbStartBtn').style.display = 'inline-flex';
    document.getElementById('dbStopBtn').style.display = 'none';
    document.getElementById('dbStatus').textContent = '已停止';
    document.getElementById('dbStatus').style.background = '';
    document.getElementById('dbStatus').style.color = '';
    updateDbGauge(0);
    renderDbSessionList();
}

function checkDbThreshold(db) {
    if (db < dbState.threshold) return;
    const t = Date.now();
    if (t - dbState.lastWarningAt < dbState.cooldownMs) return;
    dbState.lastWarningAt = t;
    const warning = { time: now(), db: Math.round(db) };
    if (dbState.session) dbState.session.warnings.push(warning);
    renderDbSessionList();
    showToast(`⚠️ 分贝超标：${warning.db} dB`, 'warning', 1500);
}

function renderDbSessionList() {
    const container = document.getElementById('dbWarningList');
    const countEl = document.getElementById('dbWarningCount');
    if (!container) return;

    const sessions = getDbSessions();
    const current = dbState.session;

    if (countEl) {
        const totalCurrent = current ? current.warnings.length : 0;
        countEl.textContent = current ? `进行中 · ${totalCurrent} 次超标` : `${sessions.length} 个时间段`;
    }

    let html = '';
    if (current) html += renderSessionCard(current, -1, true);
    [...sessions].reverse().forEach((s, i) => {
        const realIdx = sessions.length - 1 - i;
        html += renderSessionCard(s, realIdx, false);
    });

    if (!current && sessions.length === 0) {
        container.innerHTML = '<div class="empty-hint">暂无记录，点击「开始检测」后自动记录时间段</div>';
        return;
    }
    container.innerHTML = html;
}

function renderSessionCard(session, idx, isCurrent) {
    const cnt = session.warnings.length;
    const peak = cnt > 0 ? Math.max(...session.warnings.map(w => w.db)) : 0;
    const label = isCurrent ? '<span class="ui-icon icon-record" aria-hidden="true"></span> 进行中' : '<span class="ui-icon icon-check-circle" aria-hidden="true"></span> 已归档';
    const clickAttr = isCurrent ? '' : `onclick="viewDbSession(${idx})" style="cursor:pointer;"`;
    return `
        <div class="db-session-card${isCurrent ? ' active' : ''}" ${clickAttr}>
            <div class="db-session-header">
                <span class="db-session-badge">${label}</span>
                <span class="db-session-count">${cnt} 次超标</span>
            </div>
            <div class="db-session-time">${session.startTime} → ${session.endTime || '进行中'}</div>
            <div class="db-session-stats">峰值 ${peak} dB · 阈值 ${session.threshold} dB</div>
            ${!isCurrent ? '<div class="db-session-arrow">点击查看详情 →</div>' : ''}
        </div>
    `;
}

function viewDbSession(idx) {
    const sessions = getDbSessions();
    const s = sessions[idx];
    if (!s) return;
    let rows = '';
    if (s.warnings.length === 0) {
        rows = '<div class="empty-hint">本时间段无超标记录</div>';
    } else {
        const sorted = [...s.warnings].sort((a, b) => a.time.localeCompare(b.time));
        sorted.forEach(w => {
            const level = w.db >= 90 ? 'critical' : (w.db >= 80 ? 'high' : 'mid');
            rows += `<div class="db-warn-row">
                <span class="db-warn-time">${w.time}</span>
                <span class="db-warn-db ${level}">${w.db} dB</span>
            </div>`;
        });
    }
    const peak = s.warnings.length > 0 ? Math.max(...s.warnings.map(w => w.db)) : 0;
    const avg = s.warnings.length > 0
        ? Math.round(s.warnings.reduce((sum, w) => sum + w.db, 0) / s.warnings.length)
        : 0;
    document.querySelectorAll('.modal-overlay').forEach(o => o.remove());
    openModal(`
        <h3><span class="ui-icon icon-megaphone" aria-hidden="true"></span> 分贝时间段详情</h3>
        <div style="background:var(--surface-2);border-radius:8px;padding:12px;margin-bottom:12px;font-size:13px;line-height:1.8;">
            <div><strong>开始：</strong>${s.startTime}</div>
            <div><strong>结束：</strong>${s.endTime || '—'}</div>
            <div><strong>超标次数：</strong>${s.warnings.length}</div>
            <div><strong>峰值：</strong>${peak} dB · <strong>平均：</strong>${avg} dB · <strong>阈值：</strong>${s.threshold} dB</div>
        </div>
        <div style="max-height:300px;overflow-y:auto;border:1px solid var(--surface-3);border-radius:8px;padding:4px;">
            ${rows}
        </div>
        <div class="modal-actions">
            <button class="btn btn-danger" onclick="removeDbSession(${idx})">删除此时间段</button>
            <button class="btn btn-outline" onclick="closeModal(this)">关闭</button>
        </div>
    `);
}

async function removeDbSession(idx) {
    if (!(await requireAdminAuth('删除分贝时间段'))) return;
    if (!confirm('确定删除该时间段吗？')) return;
    deleteDbSession(idx);
    document.querySelectorAll('.modal-overlay').forEach(o => o.remove());
    renderDbSessionList();
    showToast('已删除该时间段', 'info');
}

async function clearDbWarnings() {
    if (!(await requireAdminAuth('清空分贝记录'))) return;
    if (!confirm('确定清空所有分贝时间段记录吗？此操作不可恢复。')) return;
    clearDbSessions();
    renderDbSessionList();
    showToast('已清空分贝记录', 'info');
}

function showDbSessionsArchive() {
    const sessions = getDbSessions();
    let listHtml = '';
    if (sessions.length === 0) listHtml = '<div class="empty-hint">暂无归档</div>';
    else {
        [...sessions].reverse().forEach((s, i) => {
            const realIdx = sessions.length - 1 - i;
            const peak = s.warnings.length > 0 ? Math.max(...s.warnings.map(w => w.db)) : 0;
            listHtml += `<div class="archive-item">
                <div class="archive-header">
                    <div><strong><span class="ui-icon icon-calendar" aria-hidden="true"></span> ${s.startTime}</strong> → ${s.endTime || '—'}</div>
                    <div class="archive-actions">
                        <button class="btn btn-outline btn-xs" onclick="viewDbSession(${realIdx})">查看</button>
                        <button class="btn btn-danger btn-xs" onclick="removeDbSession(${realIdx})">删除</button>
                    </div>
                </div>
                <div class="archive-summary">${s.warnings.length} 次超标 · 峰值 ${peak} dB</div>
            </div>`;
        });
    }
    document.querySelectorAll('.modal-overlay').forEach(o => o.remove());
    openModal(`
        <h3><span class="ui-icon icon-megaphone" aria-hidden="true"></span> 分贝时间段归档</h3>
        <div class="archive-list">${listHtml}</div>
        <div class="modal-actions">
            ${sessions.length > 0 ? '<button class="btn btn-danger" onclick="confirmClearDbSessions()">清空全部</button>' : ''}
            <button class="btn btn-outline" onclick="closeModal(this)">关闭</button>
        </div>
    `);
}
async function confirmClearDbSessions() {
    if (!(await requireAdminAuth('清空分贝归档'))) return;
    if (!confirm('确定清空所有分贝归档吗？')) return;
    clearDbSessions();
    document.querySelectorAll('.modal-overlay').forEach(o => o.remove());
    showDbSessionsArchive();
    renderDbSessionList();
}

function onDbThresholdChange(v) {
    const n = Math.max(30, Math.min(100, parseInt(v, 10) || 70));
    dbState.threshold = n;
    data.settings.dbThreshold = n;
    saveData();
    updateDbThresholdLine();
}
