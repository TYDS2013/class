/* ============================================================
 *  File/js/admin.js —— 管理员密码（设置 / 验证 / 会话锁定）
 *  依赖：core.js（goToSetting、showToast）
 *  说明：纯前端课堂防护，密码以随机盐+哈希保存在独立 localStorage 键，
 *        不随数据导入导出、重置全部数据、撤销/恢复改变。
 * ============================================================ */

const ADMIN_AUTH_KEY = 'classManagerAdminAuth';
let adminSessionUnlocked = false;   // 仅内存有效：刷新/关闭页面自动重新锁定
let adminAuthPending = null;        // 当前验证弹窗的挂起状态

/* ---------- 密码记录读写 ---------- */
function getAdminAuthRecord() {
    try {
        const raw = localStorage.getItem(ADMIN_AUTH_KEY);
        if (!raw) return null;
        const rec = JSON.parse(raw);
        if (!rec || typeof rec.hash !== 'string' || typeof rec.salt !== 'string') return null;
        return rec;
    } catch (e) { return null; }
}

function isAdminPasswordSet() {
    return !!getAdminAuthRecord();
}

function isAdminUnlocked() {
    return adminSessionUnlocked === true;
}

/* ---------- 哈希（优先 SHA-256，降级为带盐简单哈希） ---------- */
function adminBytesToHex(bytes) {
    return Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
}

function simpleAdminHash(text) {
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < text.length; i++) {
        const c = text.charCodeAt(i);
        h1 ^= c;
        h1 = Math.imul(h1, 0x01000193);
        h2 = Math.imul(h2 ^ c, 0x85ebca6b);
        h2 ^= h2 >>> 13;
    }
    return ('00000000' + (h1 >>> 0).toString(16)).slice(-8) +
           ('00000000' + (h2 >>> 0).toString(16)).slice(-8);
}

async function computeAdminHash(password, salt, algo) {
    const input = salt + ':' + password;
    if (algo === 'sha256') {
        if (typeof crypto === 'undefined' || !crypto.subtle) return null;
        const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
        return adminBytesToHex(new Uint8Array(buf));
    }
    return simpleAdminHash(input);
}

function makeAdminSalt() {
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
        const arr = new Uint8Array(16);
        crypto.getRandomValues(arr);
        return adminBytesToHex(arr);
    }
    return 's' + Date.now().toString(36) + Math.random().toString(36).slice(2);
}

async function saveAdminPasswordRecord(password) {
    const salt = makeAdminSalt();
    let algo = 'sha256';
    let hash = null;
    try { hash = await computeAdminHash(password, salt, 'sha256'); } catch (e) { hash = null; }
    if (!hash) {
        algo = 'fallback';
        hash = await computeAdminHash(password, salt, 'fallback');
    }
    const rec = { salt, hash, algo, updatedAt: now() };
    localStorage.setItem(ADMIN_AUTH_KEY, JSON.stringify(rec));
    return rec;
}

async function verifyAdminPassword(password) {
    const rec = getAdminAuthRecord();
    if (!rec) return false;
    let hash = null;
    try { hash = await computeAdminHash(String(password), rec.salt, rec.algo); } catch (e) { return false; }
    if (!hash || hash.length !== rec.hash.length) return false;
    let diff = 0;
    for (let i = 0; i < hash.length; i++) diff |= hash.charCodeAt(i) ^ rec.hash.charCodeAt(i);
    return diff === 0;
}

/* ---------- 设置/修改管理员密码 ---------- */
async function setAdminPassword(currentPwd, newPwd, confirmPwd) {
    const pwd = newPwd == null ? '' : String(newPwd);
    const confirm = confirmPwd == null ? '' : String(confirmPwd);
    if (pwd !== pwd.trim()) return { ok: false, message: '密码首尾不能包含空格' };
    if (pwd.length < 4 || pwd.length > 32) return { ok: false, message: '密码长度需为 4-32 个字符' };
    if (pwd !== confirm) return { ok: false, message: '两次输入的新密码不一致' };
    const rec = getAdminAuthRecord();
    if (rec) {
        const current = currentPwd == null ? '' : String(currentPwd);
        if (!current) return { ok: false, message: '请输入当前密码' };
        const ok = await verifyAdminPassword(current);
        if (!ok) return { ok: false, message: '当前密码不正确' };
    }
    await saveAdminPasswordRecord(pwd);
    adminSessionUnlocked = true;   // 刚刚设置/修改成功，本次页面会话视为已验证
    return { ok: true, message: rec ? '管理员密码已修改' : '管理员密码已设置' };
}

function lockAdminSession(silent) {
    adminSessionUnlocked = false;
    initAdminSettingsPanel();
    if (!silent && typeof showToast === 'function') showToast('已锁定管理员验证', 'info');
}

function handleAdminLock() {
    if (!adminSessionUnlocked) {
        showToast('当前已处于锁定状态', 'info');
        return;
    }
    lockAdminSession();
}

/* ---------- 管理员设置页回填 ---------- */
function initAdminSettingsPanel() {
    const has = isAdminPasswordSet();
    const statusEl = document.getElementById('adminPwdStatus');
    const sessionEl = document.getElementById('adminSessionStatus');
    const currentWrap = document.getElementById('adminCurrentPwdWrap');
    const saveBtn = document.getElementById('adminSavePwdBtn');
    const lockBtn = document.getElementById('adminLockBtn');

    if (statusEl) {
        statusEl.textContent = has ? '已设置' : '未设置';
        statusEl.className = 'admin-status-badge ' + (has ? 'is-on' : 'is-off');
    }
    if (sessionEl) {
        sessionEl.textContent = adminSessionUnlocked ? '本次会话已解锁' : '已锁定';
        sessionEl.className = 'admin-status-badge ' + (adminSessionUnlocked ? 'is-on' : 'is-off');
    }
    if (currentWrap) currentWrap.style.display = has ? '' : 'none';
    if (saveBtn) saveBtn.textContent = has ? '修改密码' : '设置密码';
    if (lockBtn) lockBtn.disabled = !adminSessionUnlocked;
    ['adminCurrentPwd', 'adminNewPwd', 'adminConfirmPwd'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
}

async function handleAdminPasswordSave() {
    const currentEl = document.getElementById('adminCurrentPwd');
    const newEl = document.getElementById('adminNewPwd');
    const confirmEl = document.getElementById('adminConfirmPwd');
    const currentPwd = currentEl ? currentEl.value : '';
    const newPwd = newEl ? newEl.value : '';
    const confirmPwd = confirmEl ? confirmEl.value : '';
    const result = await setAdminPassword(currentPwd, newPwd, confirmPwd);
    if (result.ok) {
        initAdminSettingsPanel();
        showToast('✅ ' + result.message, 'success', 2500);
    } else {
        showToast(result.message, 'error', 3000);
    }
}

/* ---------- 管理员验证弹窗 ---------- */
function finishAdminAuth(value) {
    if (!adminAuthPending) return;
    const pending = adminAuthPending;
    adminAuthPending = null;
    if (pending.overlay && pending.overlay.parentNode) pending.overlay.remove();
    pending.rawResolve(value);
}

function cancelAdminAuthPrompt() {
    if (!adminAuthPending) return false;
    finishAdminAuth(false);
    return true;
}

function requireAdminAuth(actionLabel) {
    if (adminSessionUnlocked) return Promise.resolve(true);
    const label = actionLabel || '此操作';
    if (!isAdminPasswordSet()) return showAdminAuthNotice(label);
    return showAdminPasswordPrompt(label);
}

function showAdminAuthNotice(actionLabel) {
    return new Promise(resolve => {
        if (adminAuthPending) finishAdminAuth(false);
        document.querySelectorAll('.admin-auth-overlay').forEach(o => o.remove());
        const overlay = document.createElement('div');
        overlay.className = 'modal-overlay admin-auth-overlay';
        overlay.innerHTML = `
            <div class="modal-box admin-auth-box">
                <h3><span class="ui-icon icon-lock" aria-hidden="true"></span> 管理员验证</h3>
                <div class="admin-auth-message">尚未设置管理员密码。请先到「设置 → 管理员」设置密码后，再执行「${escapeHtml(actionLabel)}」。</div>
                <div class="modal-actions">
                    <button class="btn btn-outline" data-auth-action="cancel">取消</button>
                    <button class="btn btn-primary" data-auth-action="go-settings">前往管理员设置</button>
                </div>
            </div>`;
        document.getElementById('modalContainer').appendChild(overlay);
        adminAuthPending = { overlay, rawResolve: resolve };
        overlay.querySelector('[data-auth-action="cancel"]').onclick = () => finishAdminAuth(false);
        overlay.querySelector('[data-auth-action="go-settings"]').onclick = () => {
            finishAdminAuth(false);
            // 关闭管理员提示下方可能残留的编辑/管理弹窗，避免遮挡设置页
            document.querySelectorAll('.modal-overlay').forEach(o => o.remove());
            goToSetting('admin');
        };
    });
}

function showAdminPasswordPrompt(actionLabel) {
    return new Promise(resolve => {
        if (adminAuthPending) finishAdminAuth(false);
        document.querySelectorAll('.admin-auth-overlay').forEach(o => o.remove());
        const overlay = document.createElement('div');
        overlay.className = 'modal-overlay admin-auth-overlay';
        overlay.innerHTML = `
            <div class="modal-box admin-auth-box">
                <h3><span class="ui-icon icon-lock" aria-hidden="true"></span> 管理员验证</h3>
                <div class="admin-auth-message">执行「${escapeHtml(actionLabel)}」需要管理员密码。</div>
                <div class="form-group admin-auth-field">
                    <label for="adminAuthPassword">管理员密码</label>
                    <input type="password" id="adminAuthPassword" autocomplete="off" placeholder="请输入管理员密码" />
                </div>
                <div class="admin-auth-error" id="adminAuthError" style="display:none;"></div>
                <div class="modal-actions">
                    <button class="btn btn-outline" data-auth-action="cancel">取消</button>
                    <button class="btn btn-primary" data-auth-action="confirm">确认</button>
                </div>
            </div>`;
        document.getElementById('modalContainer').appendChild(overlay);
        const input = overlay.querySelector('#adminAuthPassword');
        const errorEl = overlay.querySelector('#adminAuthError');
        const confirmBtn = overlay.querySelector('[data-auth-action="confirm"]');
        const pending = { overlay, rawResolve: resolve };
        adminAuthPending = pending;
        let checking = false;
        const showError = msg => {
            errorEl.textContent = msg;
            errorEl.style.display = 'block';
        };
        const submit = async () => {
            if (checking) return;
            const pwd = input.value;
            if (!pwd) { showError('请输入管理员密码'); input.focus(); return; }
            checking = true;
            confirmBtn.disabled = true;
            try {
                const ok = await verifyAdminPassword(pwd);
                if (adminAuthPending !== pending) return;
                if (ok) {
                    adminSessionUnlocked = true;
                    finishAdminAuth(true);
                    initAdminSettingsPanel();
                } else {
                    showError('密码错误，请重试');
                    input.value = '';
                    input.focus();
                }
            } catch (e) {
                if (adminAuthPending === pending) showError('验证失败，请重试');
            } finally {
                checking = false;
                confirmBtn.disabled = false;
            }
        };
        overlay.querySelector('[data-auth-action="cancel"]').onclick = () => finishAdminAuth(false);
        confirmBtn.onclick = submit;
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') { e.preventDefault(); submit(); }
        });
        setTimeout(() => input.focus(), 50);
    });
}
