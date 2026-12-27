/* ============================================================
 *  File/js/theme.js —— 主题系统：主题样式（原版/水墨/液态玻璃）+ 单调主题颜色
 *  规则：主题颜色与主题样式互斥；默认选中“原版样式”。
 *  依赖：data.js（data / saveData）、core.js（pushHistory / showToast / updateUI）
 * ============================================================ */

const THEME_STYLES = [
    { id: 'original', name: '原版样式', desc: '保留原看板布局与蓝色主调，换成更克制自然的配色' },
    { id: 'ink', name: '水墨样式', desc: '宣纸米白、墨色层次与朱砂印章，安静克制的中式书写感' },
    { id: 'liquid', name: '液态玻璃', desc: '通透浅色、圆角胶囊、边缘高光与柔和景深' }
];

const THEME_COLOR_PRESETS = [
    { name: '靛青', hex: '#3D5FC4' },
    { name: '黛蓝', hex: '#2F5D8A' },
    { name: '竹青', hex: '#267C5D' },
    { name: '松烟', hex: '#56606B' },
    { name: '朱砂', hex: '#B5473A' },
    { name: '赭石', hex: '#A85E34' },
    { name: '藤黄', hex: '#9A6F12' },
    { name: '紫檀', hex: '#7A4E79' }
];

let appliedColorThemeKeys = [];
let appliedThemeSignature = '';

function normalizeThemeHex(value) {
    const s = String(value || '').trim();
    return /^#[0-9a-fA-F]{6}$/.test(s) ? s.toUpperCase() : '';
}
function getValidThemeStyle(value) {
    return ['original', 'ink', 'liquid'].includes(value) ? value : '';
}

/* ---------- 颜色转换工具 ---------- */
function themeHexToRgb(hex) {
    const n = parseInt(String(hex).replace('#', ''), 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}
function themeRgbToHex(r, g, b) {
    const to = v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
    return '#' + to(r) + to(g) + to(b);
}
function themeRgbString(hex) {
    const { r, g, b } = themeHexToRgb(hex);
    return `${r}, ${g}, ${b}`;
}
function themeRgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        switch (max) {
            case r: h = (g - b) / d + (g < b ? 6 : 0); break;
            case g: h = (b - r) / d + 2; break;
            default: h = (r - g) / d + 4;
        }
        h *= 60;
    }
    return { h, s, l };
}
function themeHslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360 / 360;
    if (s === 0) { const v = l * 255; return { r: v, g: v, b: v }; }
    const hue2rgb = (p, q, t) => {
        if (t < 0) t += 1;
        if (t > 1) t -= 1;
        if (t < 1 / 6) return p + (q - p) * 6 * t;
        if (t < 1 / 2) return q;
        if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
        return p;
    };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    return { r: hue2rgb(p, q, h + 1 / 3) * 255, g: hue2rgb(p, q, h) * 255, b: hue2rgb(p, q, h - 1 / 3) * 255 };
}
function themeHslHex(h, s, lPct) {
    s = Math.max(0, Math.min(1, s));
    const l = Math.max(0, Math.min(1, lPct / 100));
    const { r, g, b } = themeHslToRgb(h, s, l);
    return themeRgbToHex(r, g, b);
}
function themeLuminance(hex) {
    const { r, g, b } = themeHexToRgb(hex);
    const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

/* ---------- 由单个主题色派生整站单色系变量 ---------- */
function buildColorThemeVars(hex) {
    const base = normalizeThemeHex(hex) || '#3D5FC4';
    const { r, g, b } = themeHexToRgb(base);
    const hsl = themeRgbToHsl(r, g, b);
    const H = hsl.h;
    const S = hsl.s;
    const L = hsl.l * 100;
    const semS = Math.max(S, 0.18);
    const mk = (satFrac, lPct) => themeHslHex(H, satFrac, lPct);
    const sat = (minV, factor, add) => Math.max(minV, Math.min(1, S * factor + (add || 0)));
    const accent = base;
    const accentHover = mk(Math.min(1, Math.max(S, 0.35) * 1.04), Math.max(18, L - 8));
    const accentText = mk(Math.min(1, Math.max(S, 0.32)), Math.max(22, Math.min(40, L - 8)));
    const accentSoft = mk(sat(0.20, 0.55), 94);
    const accentSoft2 = mk(sat(0.24, 0.60), 89.5);
    const success = mk(semS * 0.82, 32);
    const successHover = mk(semS * 0.84, 25.5);
    const successText = mk(semS * 0.84, 26);
    const successTextStrong = mk(semS * 0.86, 21);
    const danger = mk(semS * 0.86, 28);
    const dangerHover = mk(semS * 0.88, 22.5);
    const dangerText = mk(semS * 0.86, 26.5);
    const warn = mk(semS * 0.76, 38);
    const warnHover = mk(semS * 0.78, 32);
    const warnStrong = mk(semS * 0.78, 30);
    const warnText = mk(semS * 0.80, 28.5);
    const pink = mk(sat(0.30, 0.62, 0.12), 46);
    const pinkSoft = mk(sat(0.25, 0.50), 94);
    const podiumGold = mk(semS * 0.72, 46);
    const podiumGoldEnd = mk(semS * 0.74, 37);
    const podiumGoldText = mk(semS * 0.78, 31);
    const podiumSilver = mk(semS * 0.28, 68);
    const podiumSilverEnd = mk(semS * 0.30, 57);
    const podiumBronze = mk(semS * 0.52, 57);
    const podiumBronzeEnd = mk(semS * 0.54, 45);
    const text = mk(sat(0.14, 0.28), 14);
    const textRgb = themeHexToRgb(text);
    const shadowRgb = `${textRgb.r}, ${textRgb.g}, ${textRgb.b}`;
    const tonePurple = mk(sat(0.28, 0.50, 0.08), 47);
    const tonePurpleSoft = mk(sat(0.20, 0.42), 94);
    const tonePurpleText = mk(sat(0.25, 0.50), 32);
    const whiteContrast = 1.05 / (themeLuminance(base) + 0.05);
    const darkContrast = (themeLuminance(base) + 0.05) / (themeLuminance('#10233F') + 0.05);
    return {
        '--white': '#FFFFFF',
        '--on-accent': darkContrast > whiteContrast ? '#10233F' : '#FFFFFF',
        '--accent': accent,
        '--accent-rgb': `${r}, ${g}, ${b}`,
        '--accent-hover': accentHover,
        '--accent-soft': accentSoft,
        '--accent-soft-2': accentSoft2,
        '--accent-text': accentText,
        '--bg': mk(sat(0.08, 0.25), 95.5),
        '--surface': mk(sat(0.08, 0.16), 99),
        '--surface-2': mk(sat(0.10, 0.22), 96.6),
        '--surface-3': mk(sat(0.12, 0.24), 93.4),
        '--surface-strong': mk(sat(0.14, 0.26), 89.5),
        '--surface-hover': mk(sat(0.14, 0.24), 91.5),
        '--surface-tint': mk(sat(0.08, 0.18), 98),
        '--border': mk(sat(0.14, 0.24), 87.5),
        '--border-strong': mk(sat(0.12, 0.22), 80),
        '--border-soft': mk(sat(0.10, 0.18), 92.5),
        '--text': text,
        '--text-2': mk(sat(0.12, 0.22), 31),
        '--text-3': mk(sat(0.10, 0.18), 46),
        '--text-4': mk(sat(0.08, 0.15), 71),
        '--text-5': mk(sat(0.08, 0.13), 80),
        '--success': success,
        '--success-rgb': themeRgbString(success),
        '--success-hover': successHover,
        '--success-soft': mk(sat(0.20, 0.42), 93),
        '--success-soft-hover': mk(sat(0.22, 0.48), 87.5),
        '--success-soft-2': mk(sat(0.22, 0.46), 90),
        '--success-border': mk(sat(0.20, 0.40), 78),
        '--success-text': successText,
        '--success-text-strong': successTextStrong,
        '--success-wash': mk(sat(0.15, 0.32), 96.5),
        '--danger': danger,
        '--danger-rgb': themeRgbString(danger),
        '--danger-hover': dangerHover,
        '--danger-soft': mk(sat(0.22, 0.46), 94),
        '--danger-soft-hover': mk(sat(0.24, 0.50), 88),
        '--danger-text': dangerText,
        '--danger-border': mk(sat(0.22, 0.40), 78),
        '--danger-border-soft': mk(sat(0.20, 0.36), 84),
        '--danger-bg': mk(sat(0.12, 0.30), 97),
        '--warn': warn,
        '--warn-rgb': themeRgbString(warn),
        '--warn-strong': warnStrong,
        '--warn-hover': warnHover,
        '--warn-soft': mk(sat(0.24, 0.58), 94),
        '--warn-soft-2': mk(sat(0.26, 0.62), 92),
        '--warn-soft-strong': mk(sat(0.30, 0.68), 85),
        '--warn-text': warnText,
        '--pink': pink,
        '--pink-soft': pinkSoft,
        '--brand-grad-start': mk(Math.min(1, Math.max(S, 0.35) * 0.95), Math.max(32, Math.min(48, L))),
        '--brand-grad-end': mk(Math.min(1, Math.max(S, 0.35)), Math.max(21, L - 16)),
        '--podium-gold': podiumGold,
        '--podium-gold-end': podiumGoldEnd,
        '--podium-gold-text': podiumGoldText,
        '--podium-silver': podiumSilver,
        '--podium-silver-end': podiumSilverEnd,
        '--podium-bronze': podiumBronze,
        '--podium-bronze-end': podiumBronzeEnd,
        '--scrollbar-thumb': mk(sat(0.12, 0.24), 67),
        '--stripe': mk(sat(0.10, 0.18), 88),
        '--tone-green': success,
        '--tone-green-soft': mk(sat(0.20, 0.42), 93),
        '--tone-green-text': successText,
        '--tone-orange-soft': mk(sat(0.24, 0.58), 94),
        '--tone-purple': tonePurple,
        '--tone-purple-soft': tonePurpleSoft,
        '--tone-purple-text': tonePurpleText,
        '--shadow-card': `0 1px 3px rgba(${shadowRgb}, 0.09), 0 4px 12px rgba(${shadowRgb}, 0.05)`,
        '--glass-blur': '0px'
    };
}

/* ---------- 应用 / 清理主题 ---------- */
function clearColorThemeVars() {
    const root = document.documentElement;
    appliedColorThemeKeys.forEach(k => root.style.removeProperty(k));
    appliedColorThemeKeys = [];
}
function applyTheme() {
    if (typeof data === 'undefined' || !data) return;
    data.settings = data.settings || {};
    const color = normalizeThemeHex(data.settings.themeColor);
    const style = color ? 'color' : (getValidThemeStyle(data.settings.themeStyle) || 'original');
    const sig = color ? ('color:' + color) : ('style:' + style);
    if (sig === appliedThemeSignature) return;
    const root = document.documentElement;
    clearColorThemeVars();
    if (color) {
        root.dataset.themeStyle = 'color';
        const vars = buildColorThemeVars(color);
        Object.keys(vars).forEach(k => root.style.setProperty(k, vars[k]));
        appliedColorThemeKeys = Object.keys(vars);
    } else {
        root.dataset.themeStyle = style;
    }
    appliedThemeSignature = sig;
}

/* ---------- 性能分级（希沃/触摸/低配/减少动画） ---------- */
function detectLowPerformance() {
    try {
        if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return true;
        if (window.matchMedia && (window.matchMedia('(hover: none)').matches || window.matchMedia('(pointer: coarse)').matches)) return true;
        if (typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 4) return true;
        if (typeof navigator.deviceMemory === 'number' && navigator.deviceMemory > 0 && navigator.deviceMemory <= 4) return true;
    } catch (e) {}
    return false;
}
function initPerformanceTier() {
    document.documentElement.classList.toggle('perf-low', detectLowPerformance());
}

/* ---------- 主题设置界面 ---------- */
function renderThemeColorPreviewSvg(hex) {
    const v = buildColorThemeVars(hex);
    const bg = v['--bg'], accent = v['--accent'], soft = v['--accent-soft'];
    const surface = v['--surface'], surface2 = v['--surface-2'], text = v['--text'], text3 = v['--text-3'];
    const border = v['--border'], text2 = v['--text-2'];
    const strong = v['--accent-text'];
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90" aria-hidden="true">
      <rect width="160" height="90" rx="10" fill="${bg}"/>
      <rect x="7" y="7" width="146" height="17" rx="5" fill="${surface}" stroke="${border}"/>
      <rect x="13" y="12" width="8" height="7" rx="2" fill="${accent}"/>
      <rect x="26" y="13" width="42" height="4" rx="2" fill="${text}"/>
      <rect x="124" y="11" width="23" height="9" rx="4.5" fill="${accent}"/>
      <rect x="7" y="29" width="35" height="56" rx="5" fill="${surface}" stroke="${border}"/>
      <rect x="12" y="34" width="25" height="9" rx="3" fill="${accent}"/>
      <rect x="12" y="49" width="25" height="3" rx="1.5" fill="${text3}" opacity="0.55"/>
      <rect x="12" y="57" width="18" height="3" rx="1.5" fill="${text3}" opacity="0.4"/>
      <rect x="12" y="65" width="22" height="3" rx="1.5" fill="${text3}" opacity="0.4"/>
      <rect x="47" y="29" width="106" height="56" rx="6" fill="${surface}" stroke="${border}"/>
      <rect x="53" y="35" width="38" height="4" rx="2" fill="${text2}"/>
      <rect x="53" y="45" width="42" height="13" rx="4" fill="${soft}" stroke="${accent}"/>
      <rect x="100" y="45" width="42" height="13" rx="4" fill="${surface2}" stroke="${border}"/>
      <rect x="53" y="62" width="42" height="13" rx="4" fill="${surface2}" stroke="${border}"/>
      <rect x="100" y="62" width="42" height="13" rx="4" fill="${soft}" stroke="${strong}"/>
      <rect x="62" y="50" width="24" height="3" rx="1.5" fill="${strong}"/>
      <rect x="109" y="50" width="24" height="3" rx="1.5" fill="${text3}"/>
      <rect x="62" y="67" width="24" height="3" rx="1.5" fill="${text3}"/>
      <rect x="109" y="67" width="24" height="3" rx="1.5" fill="${strong}"/>
    </svg>`;
}
function renderThemeColorSwatches() {
    const grid = document.getElementById('themeColorGrid');
    if (!grid || grid.dataset.ready === '1') return;
    grid.innerHTML = THEME_COLOR_PRESETS.map(p => `
        <button type="button" class="theme-color-swatch" role="radio" aria-checked="false" data-color="${p.hex}" onclick="setThemeColor('${p.hex}')">
            <span class="theme-color-preview">${renderThemeColorPreviewSvg(p.hex)}</span>
            <span class="theme-color-swatch-name"><span class="theme-radio" aria-hidden="true"></span>${p.name}</span>
        </button>
    `).join('');
    grid.dataset.ready = '1';
}
function updateThemeSettingsUI() {
    if (typeof data === 'undefined' || !data) return;
    renderThemeColorSwatches();
    const currentColor = normalizeThemeHex(data.settings.themeColor);
    const currentStyle = currentColor ? '' : (getValidThemeStyle(data.settings.themeStyle) || 'original');
    document.querySelectorAll('.theme-style-option').forEach(btn => {
        const on = btn.dataset.themeStyle === currentStyle;
        btn.classList.toggle('active', on);
        btn.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    let customActive = false;
    document.querySelectorAll('.theme-color-swatch').forEach(btn => {
        const on = !!currentColor && btn.dataset.color.toUpperCase() === currentColor;
        btn.classList.toggle('active', on);
        btn.setAttribute('aria-checked', on ? 'true' : 'false');
        if (on) customActive = false;
    });
    if (currentColor && !THEME_COLOR_PRESETS.some(p => p.hex.toUpperCase() === currentColor)) customActive = true;
    const customRow = document.getElementById('themeCustomColorRow');
    if (customRow) customRow.classList.toggle('active', customActive);
    const picker = document.getElementById('themeCustomColor');
    if (picker && currentColor) picker.value = currentColor;
    const hexEl = document.getElementById('themeColorHex');
    if (hexEl) hexEl.textContent = currentColor || '未选择';
    const summary = document.getElementById('themeCurrentSummary');
    if (summary) {
        if (currentColor) {
            const preset = THEME_COLOR_PRESETS.find(p => p.hex.toUpperCase() === currentColor);
            summary.textContent = `当前：单色主题 · ${preset ? preset.name : '自定义'} ${currentColor}`;
        } else {
            const s = THEME_STYLES.find(x => x.id === currentStyle) || THEME_STYLES[0];
            summary.textContent = `当前：${s.name}`;
        }
    }
}
function updateThemeColorLabel(value) {
    const c = normalizeThemeHex(value);
    const el = document.getElementById('themeColorHex');
    if (el && c) el.textContent = c;
}
function setThemeStyle(style) {
    const s = getValidThemeStyle(style);
    if (!s) return;
    const curColor = normalizeThemeHex(data.settings.themeColor);
    const curStyle = getValidThemeStyle(data.settings.themeStyle) || 'original';
    if (!curColor && curStyle === s) { updateThemeSettingsUI(); return; }
    pushHistory();
    data.settings.themeStyle = s;
    data.settings.themeColor = '';
    saveData();
    applyTheme();
    updateThemeSettingsUI();
    const meta = THEME_STYLES.find(x => x.id === s);
    showToast(`已应用「${meta ? meta.name : s}」主题`, 'success', 1600);
}
function setThemeColor(hex) {
    const c = normalizeThemeHex(hex);
    if (!c) return;
    if (normalizeThemeHex(data.settings.themeColor) === c) return;
    pushHistory();
    data.settings.themeColor = c;
    data.settings.themeStyle = '';
    saveData();
    applyTheme();
    updateThemeSettingsUI();
    showToast(`已应用主题颜色 ${c}`, 'success', 1600);
}
function initTheme() {
    initPerformanceTier();
    renderThemeColorSwatches();
    applyTheme();
    updateThemeSettingsUI();
}
function initThemeSettingsPanel() {
    renderThemeColorSwatches();
    updateThemeSettingsUI();
}
