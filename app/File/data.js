// ============================================================
//  data.js —— 数据层
// ============================================================

const STORAGE_KEY = 'classManagerData';
const ARCHIVE_KEY = 'classManagerAttendanceArchive';
const DB_SESSIONS_KEY = 'classManagerDbSessions';

const DEFAULT_SETTINGS = {
    rows: 6,
    cols: 6,
    aisles: [],
    teacherDesk: true,
    teacherDeskPosition: 'top',
    teacherDeskSideLeft: [],
    teacherDeskSideRight: [],
    viewMode: 'student',
    dbThreshold: 70,
    lotteryCount: 1,        // ⭐ 删除 lotteryProbability
    courseDays: 5,
    hideTopClock: false,     // ⭐ 顶部时钟显隐
    dbCooldown: 2.5,  // 秒
    defaultTab: 'home',      // ⭐ 默认启动页（未设置/旧数据时进入首页）
    showStudentId: false,    // ⭐ 是否显示固定学生编号 #N
    themeStyle: 'original',  // ⭐ 主题样式：original / ink / liquid；与主题颜色互斥
    themeColor: '',          // ⭐ 单调主题颜色（#RRGGBB）；非空时主题样式为 color
};

const MAIN_TAB_KEYS = ['home', 'attendance', 'points', 'morning', 'lottery', 'dbmeter', 'students', 'settings'];

const DEFAULT_TAGS = [
    { name: '课堂表现', type: 'add',      points: 2, reason: '课堂表现优秀' },
    { name: '作业完成', type: 'add',      points: 3, reason: '作业按时完成' },
    { name: '迟到',     type: 'subtract', points: 2, reason: '迟到' }
];

const DEFAULT_MORNING_TAGS = [
    { name: '朗读优秀', type: 'praise',    points: 2, reason: '早读朗读优秀' },
    { name: '开小差',   type: 'criticize', points: 2, reason: '早读开小差' }
];

let data = null;

/* ---------- 加载 / 保存 ---------- */
function loadData() {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
        try {
            data = normalizeData(JSON.parse(raw));
            saveData();
            return;
        } catch (e) { console.warn('数据解析失败', e); }
    }
    data = createDefaultData();
    saveData();
}

function saveData() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function createDefaultData() {
    const d = {
        students: [], attendance: [], points: [],
        tags: [], morningTags: [],
        homeSchedules: [],       // ⭐ 新增：班级日程
        courseTable: null,       // ⭐ 新增：课程表
        attendanceArchives: [],       // ⭐
        dbSessions: [],               // ⭐
        lotteryArchives: [],          // ⭐
        lastLotteryResult: [],        // ⭐ 最近一次
        settings: Object.assign({}, DEFAULT_SETTINGS),
        nextId: 1, nextTagId: 1
    };
    d.tags = DEFAULT_TAGS.map(t => ({ id: d.nextTagId++, ...t }));
    d.morningTags = DEFAULT_MORNING_TAGS.map(t => ({ id: d.nextTagId++, ...t }));
    d.attendanceArchives = [];
    d.dbSessions = [];
    d.lotteryArchives = [];
    return d;
}

// 早读表扬项、批评项各最多保留一个：按原顺序保留每类第一个
function normalizeMorningTags(tags) {
    const list = Array.isArray(tags) ? tags : [];
    const seen = new Set();
    const result = [];
    for (const tag of list) {
        if (!tag || (tag.type !== 'praise' && tag.type !== 'criticize')) continue;
        if (seen.has(tag.type)) continue;
        seen.add(tag.type);
        result.push(tag);
    }
    return result;
}

function normalizeData(p) {
    const d = {
        students: (p.students || []).map(s => {
            let seat = s.seat;
            if (!seat && s.row !== undefined && s.col !== undefined && s.row >= 0 && s.col >= 0) {
                seat = { row: s.row, col: s.col };
            }
            let gender = s.gender;
            if (gender !== '男' && gender !== '女' && gender !== null) gender = '男';
            return { id: s.id, name: s.name || '未命名', gender, seat: seat || null };
        }),
        attendance: p.attendance || [],
        points: p.points || [],
        tags: p.tags || [],
        morningTags: normalizeMorningTags(p.morningTags),
        homeSchedules: p.homeSchedules || [],   // ⭐ 新增
        courseTable: p.courseTable || null,      // ⭐ 新增
        attendanceArchives: p.attendanceArchives || [],    // ⭐
        dbSessions: p.dbSessions || [],                    // ⭐
        lotteryArchives: p.lotteryArchives || [],          // ⭐
        lastLotteryResult: p.lastLotteryResult || [],      // ⭐
        settings: Object.assign({}, DEFAULT_SETTINGS, p.settings || {}),
        nextId: p.nextId || 1,
        nextTagId: p.nextTagId || 1
    };
    if (!Array.isArray(d.settings.teacherDeskSideLeft)) d.settings.teacherDeskSideLeft = [];
    if (!Array.isArray(d.settings.teacherDeskSideRight)) d.settings.teacherDeskSideRight = [];
    const ids = new Set(d.students.map(s => s.id));
    d.settings.teacherDeskSideLeft = d.settings.teacherDeskSideLeft.filter(id => ids.has(id));
    d.settings.teacherDeskSideRight = d.settings.teacherDeskSideRight.filter(id => ids.has(id));
    if (!MAIN_TAB_KEYS.includes(d.settings.defaultTab)) d.settings.defaultTab = 'home';
    d.settings.showStudentId = d.settings.showStudentId === true;
    const rawThemeColor = typeof d.settings.themeColor === 'string' ? d.settings.themeColor.trim() : '';
    const validThemeColor = /^#[0-9a-fA-F]{6}$/.test(rawThemeColor) ? rawThemeColor.toUpperCase() : '';
    if (validThemeColor) {
        // 主题颜色与主题样式互斥：存在有效主题颜色时清除样式
        d.settings.themeColor = validThemeColor;
        d.settings.themeStyle = '';
    } else {
        d.settings.themeColor = '';
        if (!['original', 'ink', 'liquid'].includes(d.settings.themeStyle)) d.settings.themeStyle = 'original';
    }
    if (d.tags.length === 0) d.tags = DEFAULT_TAGS.map(t => ({ id: d.nextTagId++, ...t }));
    if (d.morningTags.length === 0) d.morningTags = DEFAULT_MORNING_TAGS.map(t => ({ id: d.nextTagId++, ...t }));


        // ⭐ 归档：优先用 data 内的，否则从 localStorage 迁移
    if (!Array.isArray(d.attendanceArchives)) {
        try {
            d.attendanceArchives = JSON.parse(localStorage.getItem(ARCHIVE_KEY) || '[]');
        } catch (e) { d.attendanceArchives = []; }
    }
    if (!Array.isArray(d.dbSessions)) {
        try {
            d.dbSessions = JSON.parse(localStorage.getItem(DB_SESSIONS_KEY) || '[]');
        } catch (e) { d.dbSessions = []; }
    }
    if (!Array.isArray(d.lotteryArchives)) d.lotteryArchives = [];
    return d;
}

/* ---------- 时间 / ID ---------- */
function now() {
    const d = new Date();
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}
function today() {
    const d = new Date();
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`;
}
function genId() { return data.nextId++; }
function genTagId() { return data.nextTagId++; }

/* ---------- 查询 ---------- */
function getStudent(id) { return data.students.find(s => s.id === id); }
function getStudentBySeat(row, col) {
    return data.students.find(s => s.seat && s.seat.row === row && s.seat.col === col);
}
function isStudentOnSideSeat(id) {
    return data.settings.teacherDeskSideLeft.includes(id)
        || data.settings.teacherDeskSideRight.includes(id);
}
function getUnseatedStudents() {
    return data.students.filter(s => !s.seat && !isStudentOnSideSeat(s.id));
}
function getStudentPoints(id) {
    return data.points.filter(p => p.studentId === id).reduce((sum, p) => sum + p.amount, 0);
}
function getStudentStatus(id) {
    const t = today();
    const records = data.attendance
        .filter(a => a.studentId === id && a.time.startsWith(t))
        .sort((a, b) => b.time.localeCompare(a.time));
    return records.length === 0 ? 'none' : records[0].action;
}
function getTagName(tagId) {
    const t = data.tags.find(t => t.id === tagId);
    return t ? t.name : '通用';
}

/* ---------- 默认启动页 ---------- */
function getDefaultMainTab() {
    const tab = data && data.settings && data.settings.defaultTab;
    return MAIN_TAB_KEYS.includes(tab) ? tab : 'home';
}

/* ---------- 积分排名 ---------- */
// 竞赛排名：同分同名次，后续名次跳号（例如 5、3、3、1 → 第 1、2、2、4 名）
// 同分次序统一按固定学生编号（student.id）升序，保证展示稳定
function getRanking() {
    const arr = data.students.map(s => ({
        id: s.id, name: s.name, gender: s.gender, points: getStudentPoints(s.id)
    }));
    arr.sort((a, b) => b.points - a.points || a.id - b.id);
    let prevPoints = null;
    let prevRank = 0;
    arr.forEach((item, idx) => {
        if (prevPoints === null || item.points !== prevPoints) {
            prevRank = idx + 1;
            prevPoints = item.points;
        }
        item.rank = prevRank;
    });
    return arr;
}

// 积分表排序：只改变行序，不改变 item.rank
// mode: 'id'（内部编号升序）| 'points-high'（按积分正序：高→低）| 'points-low'（按积分倒序：低→高）
function getRankingBySort(mode) {
    const arr = getRanking();
    if (mode === 'id') {
        arr.sort((a, b) => a.id - b.id);
    } else if (mode === 'points-low') {
        arr.sort((a, b) => a.points - b.points || a.id - b.id);
    } else {
        arr.sort((a, b) => b.points - a.points || a.id - b.id);
    }
    return arr;
}

/* ---------- 早读标签 ---------- */
function getMorningTags() {
    if (!data.morningTags) data.morningTags = DEFAULT_MORNING_TAGS.map((t, i) => ({ id: i + 1, ...t }));
    return data.morningTags;
}

function genMorningTagId() {
    const tags = getMorningTags();
    return tags.reduce((m, t) => Math.max(m, t.id || 0), 0) + 1;
}

/* ---------- 座位 ---------- */
function getEmptySeats() {
    const { rows, cols } = data.settings;
    const occupied = new Set();
    data.students.forEach(s => { if (s.seat) occupied.add(`${s.seat.row},${s.seat.col}`); });
    const empty = [];
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            if (!occupied.has(`${r},${c}`)) empty.push({ row: r, col: c });
        }
    }
    return empty;
}
function assignSeat(studentId, row, col) {
    const student = getStudent(studentId);
    if (!student) return false;
    const occupant = getStudentBySeat(row, col);
    if (occupant && occupant.id !== studentId) return false;
    data.settings.teacherDeskSideLeft = data.settings.teacherDeskSideLeft.filter(id => id !== studentId);
    data.settings.teacherDeskSideRight = data.settings.teacherDeskSideRight.filter(id => id !== studentId);
    student.seat = { row, col };
    return true;
}
function unassignSeat(studentId) {
    const student = getStudent(studentId);
    if (student) student.seat = null;
}

/* ============================================================
 *  点名归档（存于 data 对象）
 * ============================================================ */
function archiveAttendance(reason) {
    if (!data.attendance || data.attendance.length === 0) return false;
    try {
        if (!Array.isArray(data.attendanceArchives)) data.attendanceArchives = [];

        const sorted = [...data.attendance].sort((a, b) => a.time.localeCompare(b.time));
        const startTime = sorted[0]?.time || '';
        const endTime = sorted[sorted.length - 1]?.time || '';

        const lastAction = {};
        data.attendance.forEach(a => {
            const prev = lastAction[a.studentId];
            if (!prev || a.time > prev.time) {
                lastAction[a.studentId] = { action: a.action, time: a.time };
            }
        });

        const presentIds = new Set();
        Object.entries(lastAction).forEach(([sid, act]) => {
            if (act.action === 'in') presentIds.add(parseInt(sid, 10));
        });

        const studentSnapshot = data.students.map(s => ({ id: s.id, name: s.name, gender: s.gender }));
        const presentStudents = studentSnapshot.filter(s => presentIds.has(s.id));
        const absentStudents = studentSnapshot.filter(s => !presentIds.has(s.id));

        data.attendanceArchives.push({
            archivedAt: now(),
            reason: reason || '手动归档',
            startTime, endTime,
            totalStudents: studentSnapshot.length,
            presentCount: presentStudents.length,
            absentCount: absentStudents.length,
            presentStudents, absentStudents,
            attendance: JSON.parse(JSON.stringify(data.attendance)),
            students: studentSnapshot
        });
        while (data.attendanceArchives.length > 50) data.attendanceArchives.shift();

        // 清理旧 localStorage 键
        try { localStorage.removeItem(ARCHIVE_KEY); } catch (e) {}
        return true;
    } catch (e) { return false; }
}

function getAttendanceArchives() {
    return Array.isArray(data.attendanceArchives) ? data.attendanceArchives : [];
}

function deleteArchive(index) {
    if (!Array.isArray(data.attendanceArchives)) return;
    if (index < 0 || index >= data.attendanceArchives.length) return;
    data.attendanceArchives.splice(index, 1);
}

function clearArchives() {
    data.attendanceArchives = [];
}

/* ============================================================
 *  分贝时间段（存于 data 对象）
 * ============================================================ */
function archiveDbSession(session) {
    if (!session) return false;
    if (!Array.isArray(data.dbSessions)) data.dbSessions = [];
    data.dbSessions.push(session);
    while (data.dbSessions.length > 50) data.dbSessions.shift();
    try { localStorage.removeItem(DB_SESSIONS_KEY); } catch (e) {}
    return true;
}

function getDbSessions() {
    return Array.isArray(data.dbSessions) ? data.dbSessions : [];
}

function deleteDbSession(index) {
    if (!Array.isArray(data.dbSessions)) return;
    if (index < 0 || index >= data.dbSessions.length) return;
    data.dbSessions.splice(index, 1);
}

function clearDbSessions() {
    data.dbSessions = [];
}

/* ============================================================
 *  抽奖历史（存于 data 对象）
 * ============================================================ */
function archiveLotteryResult(winners) {
    if (!winners || winners.length === 0) return false;
    if (!Array.isArray(data.lotteryArchives)) data.lotteryArchives = [];
    data.lotteryArchives.push({
        archivedAt: now(),
        winners: winners.map(w => ({ id: w.id, name: w.name })),
        count: winners.length
    });
    while (data.lotteryArchives.length > 100) data.lotteryArchives.shift();
    return true;
}

function getLotteryArchives() {
    return Array.isArray(data.lotteryArchives) ? data.lotteryArchives : [];
}

function deleteLotteryArchive(index) {
    if (!Array.isArray(data.lotteryArchives)) return;
    if (index < 0 || index >= data.lotteryArchives.length) return;
    data.lotteryArchives.splice(index, 1);
}

function clearLotteryArchives() {
    data.lotteryArchives = [];
}

/* ---------- 通用工具 ---------- */
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text == null ? '' : text;
    return div.innerHTML;
}

/* ---------- 抽奖归档 ---------- */
function archiveLotteryResult(winners) {
    if (!winners || winners.length === 0) return false;
    if (!Array.isArray(data.lotteryArchives)) data.lotteryArchives = [];
    data.lotteryArchives.push({
        archivedAt: now(),
        winners: winners.map(w => ({ id: w.id, name: w.name })),
        count: winners.length
    });
    while (data.lotteryArchives.length > 100) data.lotteryArchives.shift();
    return true;
}
function getLotteryArchives() {
    return Array.isArray(data.lotteryArchives) ? data.lotteryArchives : [];
}
function deleteLotteryArchive(index) {
    if (!Array.isArray(data.lotteryArchives)) return;
    if (index < 0 || index >= data.lotteryArchives.length) return;
    data.lotteryArchives.splice(index, 1);
}
function clearLotteryArchives() { data.lotteryArchives = []; }

/* ---------- 分贝时间段 ---------- */
function archiveDbSession(session) {
    if (!session) return false;
    if (!Array.isArray(data.dbSessions)) data.dbSessions = [];
    data.dbSessions.push(session);
    while (data.dbSessions.length > 50) data.dbSessions.shift();
    return true;
}
function getDbSessions() {
    return Array.isArray(data.dbSessions) ? data.dbSessions : [];
}
function deleteDbSession(index) {
    if (!Array.isArray(data.dbSessions)) return;
    if (index < 0 || index >= data.dbSessions.length) return;
    data.dbSessions.splice(index, 1);
}
function clearDbSessions() { data.dbSessions = []; }
