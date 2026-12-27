/* 在线演示专用：虚构示例数据 + 演示模式。正常本地看板不加载此文件。 */
(function () {
  'use strict';
  window.__CLASS_DEMO__ = true;

  var names = [
    ['小禾', '女'], ['小满', '男'], ['小川', '男'], ['小舟', '女'], ['小鹿', '女'], ['小云', '女'],
    ['小树', '男'], ['小安', '男'], ['小宁', '女'], ['小乐', '男'], ['小星', '男'], ['小言', '女'],
    ['小风', '男'], ['小清', '女'], ['小和', '男'], ['小夏', '女'], ['小初', '女'], ['小远', '男'],
    ['小知', '男'], ['小行', '男'], ['小愿', '女'], ['小晨', '女'], ['小暖', '女'], ['小光', '男']
  ];
  var students = names.map(function (n, i) {
    return { id: i + 1, name: n[0], gender: n[1], seat: { row: Math.floor(i / 6) + 1, col: (i % 6) + 1 } };
  });
  var totals = [14, 11, 10, 9, 8, 8, 7, 6, 6, 5, 5, 4, 4, 3, 3, 2, 2, 1, 1, 1, 0, 0, 0, 0];
  var reasons = [
    { text: '课堂表现优秀', amount: 2, tagId: 1 },
    { text: '作业按时完成', amount: 3, tagId: 2 },
    { text: '主动帮助同学', amount: 2, tagId: null },
    { text: '朗读优秀', amount: 2, tagId: null }
  ];
  var points = [];
  totals.forEach(function (total, idx) {
    var remain = total, k = 0;
    while (remain > 0) {
      var r = reasons[(idx + k) % reasons.length];
      var amount = Math.min(r.amount, remain);
      points.push({ studentId: idx + 1, amount: amount, reason: r.text, tagId: amount === r.amount ? r.tagId : null, time: '2026-12-2' + (4 + (k % 3)) + ' 0' + (8 + (k % 2)) + ':30:00' });
      remain -= amount; k++;
    }
  });
  var demo = {
    students: students,
    attendance: [],
    points: points,
    tags: [
      { id: 1, name: '课堂表现', type: 'add', points: 2, reason: '课堂表现优秀' },
      { id: 2, name: '作业完成', type: 'add', points: 3, reason: '作业按时完成' },
      { id: 3, name: '迟到', type: 'subtract', points: 2, reason: '迟到' }
    ],
    morningTags: [
      { id: 4, name: '朗读优秀', type: 'praise', points: 2, reason: '早读朗读优秀' },
      { id: 5, name: '开小差', type: 'criticize', points: 2, reason: '早读开小差' }
    ],
    homeSchedules: [
      { id: 100, time: '2026-12-29T14:00', content: '主题班会：我心中的好习惯', studentIds: [1, 2, 3, 4], createdAt: '2026-12-27 08:00:00' },
      { id: 101, time: '2026-12-31T16:00', content: '元旦联欢会节目筹备', studentIds: [7, 8, 10, 12], createdAt: '2026-12-27 08:05:00' }
    ],
    courseTable: {
      headers: ['周一', '周二', '周三', '周四', '周五'],
      rows: [
        { time: '08:20-09:00', cells: ['语文', '数学', '英语', '语文', '数学'] },
        { time: '09:10-09:50', cells: ['数学', '语文', '语文', '英语', '语文'] },
        { time: '10:00-10:40', cells: ['英语', '科学', '数学', '数学', '英语'] },
        { time: '10:50-11:30', cells: ['体育', '美术', '音乐', '科学', '班会'] }
      ]
    },
    attendanceArchives: [],
    dbSessions: [],
    lotteryArchives: [],
    lastLotteryResult: [],
    settings: {
      rows: 4, cols: 6, aisles: [2], teacherDesk: true, teacherDeskPosition: 'top', teacherDeskSideLeft: [], teacherDeskSideRight: [],
      viewMode: 'student', dbThreshold: 70, lotteryCount: 1, courseDays: 5, hideTopClock: false, dbCooldown: 2.5,
      defaultTab: 'home', showStudentId: false, themeStyle: 'original', themeColor: ''
    },
    nextId: 102,
    nextTagId: 6
  };

  var KEY = 'classManagerData';
  try {
    if (!localStorage.getItem(KEY)) localStorage.setItem(KEY, JSON.stringify(demo));
  } catch (e) { /* 存储不可用时由看板自行处理 */ }

  /* 演示模式：无需管理员验证，所有写操作直接通过（仅在线演示副本加载） */
  try {
    requireAdminAuth = function () { return Promise.resolve(true); };
  } catch (e) {}

  window.resetDemoData = function () {
    try {
      ['classManagerData', 'classManagerAttendanceArchive', 'classManagerDbSessions', 'classManagerAdminAuth'].forEach(function (k) { localStorage.removeItem(k); });
    } catch (e) {}
    window.location.replace(window.location.pathname);
  };

  function mountBanner() {
    if (document.getElementById('demoBanner')) return;
    var bar = document.createElement('div');
    bar.id = 'demoBanner';
    bar.className = 'demo-banner';
    bar.setAttribute('role', 'status');
    bar.innerHTML = '<span class="demo-banner-dot"></span><strong>在线演示版</strong><span class="demo-banner-text">虚构示例数据，仅保存在你的浏览器中；可自由体验全部功能。</span><span class="demo-banner-actions"><button type="button" class="demo-banner-btn primary" onclick="resetDemoData()">重置演示数据</button><a class="demo-banner-btn" href="../">返回官网</a><a class="demo-banner-btn" href="../wiki/">Wiki 教程</a></span>';
    document.body.appendChild(bar);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountBanner);
  else mountBanner();
})();
