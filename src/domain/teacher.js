// 机构采集管理领域逻辑：多级机构层级权限、纯二维码分发、按需搜索检索与「要求重拍」闭环。
// 原型本地演示实现；正式客户端需对接后台 /app/org/* 鉴权与机构子树统计接口。
import { getStore, raw, registerStore } from "../runtime/state.js";

const ROUTE_PAGE = "my";
const VIEW_WORKBENCH = "teacher";
const VIEW_TASK = "teacher-task";
const TASK_STATUS_KEYS = ["ongoing", "upcoming", "paused", "ended"];
const NON_ADMIN_DEMO_PHONE = "13600000000";

export const TEACHER_UNCOLLECTED_PLACEHOLDER =
  "assets/photo-placeholder-portrait.webp";

export const TEACHER_SEARCH_RESULT_LIMIT = 20;
export const TEACHER_ROSTER_PAGE_SIZE = 12;

let toastTimer = null;

function clearToastTimer() {
  if (toastTimer === null) return;
  clearTimeout(toastTimer);
  toastTimer = null;
}

function qrImageFor() {
  return "assets/share-zhipai-qr.png";
}

function samplePortrait(variant = "blue") {
  return variant === "alt"
    ? "assets/hero-portrait.webp"
    : "assets/print-portrait-blue.webp";
}

function pushRoute(patch) {
  if (typeof window === "undefined" || !window.location || !window.history) return;
  try {
    const url = new URL(window.location.href);
    for (const [key, value] of Object.entries(patch)) {
      if (value === null || value === undefined || value === "") {
        url.searchParams.delete(key);
      } else {
        url.searchParams.set(key, value);
      }
    }
    window.history.pushState({}, "", `${url.pathname}${url.search}${url.hash}`);
    window.dispatchEvent(new Event("zhipai-route"));
  } catch (error) {
    // 非浏览器或无完整 location 时忽略。
  }
}

function orgById(orgId) {
  return TEACHER_ORGS.find((org) => org.id === orgId) || null;
}

export const TEACHER_TASK_STATUS_META = {
  ongoing: { label: "进行中", tone: "success" },
  upcoming: { label: "未开始", tone: "neutral" },
  paused: { label: "已暂停", tone: "warning" },
  ended: { label: "已结束", tone: "muted" },
};

export const TEACHER_STUDENT_STATE_META = {
  uncollected: { label: "未采集", tone: "muted" },
  collecting: { label: "采集中", tone: "info" },
  reviewing: { label: "审核中", tone: "info" },
  completed: { label: "已完成", tone: "success" },
  retake: { label: "待重拍", tone: "warning" },
  failed: { label: "采集失败", tone: "danger" },
};

export const TEACHER_RETAKE_PRESETS = [
  "着装不符",
  "发型遮挡",
  "表情不自然",
  "画质模糊",
];

export const TEACHER_ORGS = [
  {
    id: "org-pku",
    name: "北京大学教务处",
    shortName: "北京大学",
    parentId: null,
    roleLabel: "上级机构",
  },
  {
    id: "org-pku-cs",
    name: "北京大学计算机学院",
    shortName: "计算机学院",
    parentId: "org-pku",
    roleLabel: "本级机构",
  },
];

// 原型演示机构管理员目录：体现上级管理员（可见本级+下级多任务）与下级管理员（仅见本级任务）的层级差异。
// 正式客户端由 GET /app/org/identity 按登录态手机号查询 b_open_user 权限树返回。
const TEACHER_DIRECTORY = [
  {
    phone: "13800001234",
    name: "王老师",
    primaryOrgId: "org-pku",
    orgIds: ["org-pku", "org-pku-cs"],
  },
  {
    phone: "13900001234",
    name: "李管理员",
    primaryOrgId: "org-pku-cs",
    orgIds: ["org-pku-cs"],
  },
];

export function visibleOrgIds(orgId) {
  if (!orgId) return TEACHER_ORGS.map((org) => org.id);
  const ids = [orgId];
  for (const org of TEACHER_ORGS) {
    if (org.parentId === orgId && !ids.includes(org.id)) ids.push(org.id);
  }
  return ids;
}

function tasksInScope(orgId, tasks) {
  const ids = visibleOrgIds(orgId);
  const list = Array.isArray(tasks) ? tasks : [];
  return list.filter((task) => ids.includes(task.orgId));
}

export function computeOrgStats(orgId, tasks) {
  const list = tasksInScope(orgId, tasks);
  let completed = 0;
  let listCompleted = 0;
  let listTotal = 0;
  let monthNew = 0;
  for (const task of list) {
    const counts = task.baseCounts || {};
    const taskCompleted = counts.completed || 0;
    const taskTotal = counts.total || 0;
    completed += taskCompleted;
    if (taskTotal > 0) {
      listCompleted += taskCompleted;
      listTotal += taskTotal;
    }
    monthNew += counts.monthNew || 0;
  }
  const successRate =
    listTotal > 0
      ? Math.min(100, Math.round((listCompleted / listTotal) * 1000) / 10)
      : 0;
  return {
    ongoingNum: list.filter((task) => task.status === "ongoing").length,
    totalsNum: completed,
    successRate,
    monthNewNum: monthNew,
  };
}

export function computeTaskStatusCounts(orgId, tasks) {
  const counts = { all: 0, ongoing: 0, upcoming: 0, paused: 0, ended: 0 };
  for (const task of tasksInScope(orgId, tasks)) {
    counts.all += 1;
    if (TASK_STATUS_KEYS.includes(task.status)) counts[task.status] += 1;
  }
  return counts;
}

// 详情照片统一展示规则：未采集（无拍摄照片）使用默认占位图；其余已拍摄状态均展示实际照片。
export function getRecordPhotoMeta(record) {
  if (!record || record.state === "uncollected" || !record.photoUrl) {
    return {
      src: TEACHER_UNCOLLECTED_PLACEHOLDER,
      isPlaceholder: true,
    };
  }
  return {
    src: record.photoUrl,
    isPlaceholder: false,
  };
}

// 兼容校验：仅「已完成」状态为已过审可交付机构下载的成片。
export function getStudentDeliverablePhoto(record) {
  if (!record || record.state !== "completed") return "";
  return record.photoUrl || "";
}

// 人员检索：仅在输入关键词时返回匹配记录（支持姓名模糊、手机号/证件号/学号精准或后缀查询）。
export function searchTaskRecords(records, taskId, rawQuery, stateFilter = "all") {
  const keyword = String(rawQuery || "").trim();
  if (!keyword || !taskId) {
    return { items: [], total: 0, truncated: false, states: [] };
  }
  const normalized = keyword.toLowerCase();
  const matchedAll = (Array.isArray(records) ? records : []).filter((item) => {
    if (item.taskId !== taskId) return false;
    return [item.name, item.studentNo, item.phoneFull, item.phoneMasked].some(
      (value) => String(value || "").toLowerCase().includes(normalized),
    );
  });
  const states = [...new Set(matchedAll.map((item) => item.state))];
  const filtered =
    stateFilter && stateFilter !== "all"
      ? matchedAll.filter((item) => item.state === stateFilter)
      : matchedAll;
  const truncated = filtered.length > TEACHER_SEARCH_RESULT_LIMIT;
  return {
    items: truncated ? filtered.slice(0, TEACHER_SEARCH_RESULT_LIMIT) : filtered,
    total: filtered.length,
    allMatchedTotal: matchedAll.length,
    truncated,
    states,
  };
}

// 名单抽屉筛选：支持按状态 + 关键词过滤该任务记录（按需在抽屉内浏览与排查）。
export function filterRosterRecords(records, taskId, stateFilter = "all", rawQuery = "") {
  const keyword = String(rawQuery || "").trim().toLowerCase();
  const list = (Array.isArray(records) ? records : []).filter((item) => {
    if (item.taskId !== taskId) return false;
    if (stateFilter && stateFilter !== "all" && item.state !== stateFilter) {
      return false;
    }
    if (!keyword) return true;
    return [item.name, item.studentNo, item.phoneFull, item.phoneMasked].some(
      (value) => String(value || "").toLowerCase().includes(keyword),
    );
  });
  return list;
}

export function resolveTeacherIdentity(account, tasks) {
  if (!account || !account.loggedIn) return null;
  const phone = account.session?.phone || "";
  if (!phone || phone === NON_ADMIN_DEMO_PHONE) return null;
  const entry =
    TEACHER_DIRECTORY.find((item) => item.phone === phone) ||
    TEACHER_DIRECTORY[0];
  if (!entry) return null;
  const orgs = entry.orgIds.map((id) => orgById(id)).filter(Boolean);
  if (!orgs.length) return null;
  const primary = orgById(entry.primaryOrgId) || orgs[0];
  const scopeTasks = Array.isArray(tasks) ? tasks : createInitialTeacherTasks();
  return {
    phone,
    name: entry.name,
    primaryOrgId: primary.id,
    orgName: primary.name,
    orgs,
    ongoingCount: computeOrgStats(primary.id, scopeTasks).ongoingNum,
  };
}

export function openTeacherWorkbench() {
  if (getStore("i18n")?.isEnglish) return;
  pushRoute({ page: ROUTE_PAGE, my: VIEW_WORKBENCH, task: null });
}

export function openTeacherTask(taskId) {
  if (getStore("i18n")?.isEnglish) return;
  pushRoute({ page: ROUTE_PAGE, my: VIEW_TASK, task: taskId || null });
}

export function backToTeacherWorkbench() {
  pushRoute({ page: ROUTE_PAGE, my: VIEW_WORKBENCH, task: null });
}

export function backToMyFromTeacher() {
  pushRoute({ page: ROUTE_PAGE, my: null, task: null });
}

export function createInitialTeacherTasks() {
  return [
    {
      id: "task-2026-grad",
      taskNo: "CJ2026090101",
      orgId: "org-pku",
      title: "2026届毕业生图像采集",
      specialType: "毕业生采集",
      idLabel: "学号",
      collectMode: "list",
      status: "ongoing",
      startDate: "2026-09-01",
      endDate: "2026-12-20",
      specLabel: "二寸蓝底 · 480×640px",
      sourceRestrictLabel: "拍照 / 相册均可",
      feeLabel: "免费采集",
      auditLabel: "知拍平台审核",
      paymentEnable: false,
      qrImage: qrImageFor(),
      recentTrend: [
        { label: "11-27", count: 6 },
        { label: "11-28", count: 11 },
        { label: "11-29", count: 8 },
        { label: "11-30", count: 15 },
        { label: "12-01", count: 9 },
        { label: "12-02", count: 14 },
        { label: "12-03", count: 12 },
      ],
      baseCounts: {
        total: 120,
        completed: 86,
        reviewing: 8,
        retake: 4,
        uncollected: 20,
        failed: 2,
        monthNew: 12,
      },
    },
    {
      id: "task-2026-cs",
      taskNo: "CJ2026091002",
      orgId: "org-pku-cs",
      title: "计算机学院2026届毕业生图像采集",
      specialType: "毕业生采集",
      idLabel: "学号",
      collectMode: "list",
      status: "ongoing",
      startDate: "2026-09-10",
      endDate: "2026-12-10",
      specLabel: "二寸蓝底 · 480×640px",
      sourceRestrictLabel: "仅支持现场拍照",
      feeLabel: "¥20.00 / 人",
      auditLabel: "知拍平台审核",
      paymentEnable: true,
      qrImage: qrImageFor(),
      recentTrend: [
        { label: "11-27", count: 2 },
        { label: "11-28", count: 4 },
        { label: "11-29", count: 1 },
        { label: "11-30", count: 5 },
        { label: "12-01", count: 3 },
        { label: "12-02", count: 2 },
        { label: "12-03", count: 5 },
      ],
      baseCounts: {
        total: 30,
        completed: 18,
        reviewing: 3,
        retake: 1,
        uncollected: 8,
        failed: 0,
        monthNew: 5,
      },
    },
    {
      id: "task-2026-assoc",
      taskNo: "CJ2026110103",
      orgId: "org-pku",
      title: "2026年度行业会员证件照采集",
      specialType: "行业协会",
      idLabel: "证件号",
      collectMode: "open",
      status: "ongoing",
      startDate: "2026-11-01",
      endDate: "2026-12-31",
      specLabel: "一寸白底 · 295×413px",
      sourceRestrictLabel: "拍照 / 相册均可",
      feeLabel: "¥25.00 / 人",
      auditLabel: "知拍平台审核",
      paymentEnable: true,
      qrImage: qrImageFor(),
      recentTrend: [
        { label: "11-27", count: 4 },
        { label: "11-28", count: 7 },
        { label: "11-29", count: 5 },
        { label: "11-30", count: 10 },
        { label: "12-01", count: 12 },
        { label: "12-02", count: 8 },
        { label: "12-03", count: 11 },
      ],
      baseCounts: {
        total: 0,
        completed: 64,
        reviewing: 5,
        retake: 2,
        uncollected: 0,
        failed: 1,
        monthNew: 19,
      },
    },
    {
      id: "task-2026-fresh",
      taskNo: "CJ2027030101",
      orgId: "org-pku",
      title: "2026级新生图像采集",
      specialType: "新生采集",
      idLabel: "学号",
      collectMode: "open",
      status: "upcoming",
      startDate: "2027-03-01",
      endDate: "2027-04-30",
      specLabel: "一寸蓝底 · 295×413px",
      sourceRestrictLabel: "拍照 / 相册均可",
      feeLabel: "免费采集",
      auditLabel: "知拍平台审核",
      paymentEnable: false,
      qrImage: qrImageFor(),
      recentTrend: [],
      baseCounts: {
        total: 0,
        completed: 0,
        reviewing: 0,
        retake: 0,
        uncollected: 0,
        failed: 0,
        monthNew: 0,
      },
    },
    {
      id: "task-2025-grad",
      taskNo: "CJ2025090101",
      orgId: "org-pku",
      title: "2025届毕业生图像采集",
      specialType: "毕业生采集",
      idLabel: "学号",
      collectMode: "list",
      status: "ended",
      startDate: "2025-09-01",
      endDate: "2025-12-15",
      specLabel: "二寸蓝底 · 480×640px",
      sourceRestrictLabel: "拍照 / 相册均可",
      feeLabel: "免费采集",
      auditLabel: "知拍平台审核",
      paymentEnable: false,
      qrImage: qrImageFor(),
      recentTrend: [],
      baseCounts: {
        total: 110,
        completed: 102,
        reviewing: 0,
        retake: 2,
        uncollected: 6,
        failed: 0,
        monthNew: 0,
      },
    },
  ];
}

export function createInitialTeacherStudents() {
  return [
    {
      id: "stu-grad-01",
      taskId: "task-2026-grad",
      name: "张明远",
      studentNo: "2022010101",
      phoneFull: "13800000001",
      phoneMasked: "138****0001",
      state: "completed",
      photoUrl: samplePortrait("blue"),
      reason: "",
      submitTime: "2026-10-08 10:24",
      paymentLabel: "",
    },
    {
      id: "stu-grad-06",
      taskId: "task-2026-grad",
      name: "张明远",
      studentNo: "2022010199",
      phoneFull: "13800000099",
      phoneMasked: "138****0099",
      state: "reviewing",
      photoUrl: samplePortrait("alt"),
      reason: "",
      submitTime: "2026-11-12 09:42",
      paymentLabel: "",
    },
    {
      id: "stu-grad-02",
      taskId: "task-2026-grad",
      name: "王浩然",
      studentNo: "2022010102",
      phoneFull: "13800000002",
      phoneMasked: "138****0002",
      state: "reviewing",
      photoUrl: samplePortrait("alt"),
      reason: "",
      submitTime: "2026-11-02 15:10",
      paymentLabel: "",
    },
    {
      id: "stu-grad-03",
      taskId: "task-2026-grad",
      name: "赵一诺",
      studentNo: "2022010103",
      phoneFull: "13800000003",
      phoneMasked: "138****0003",
      state: "collecting",
      photoUrl: samplePortrait("blue"),
      reason: "",
      submitTime: "2026-11-28 11:05",
      paymentLabel: "",
    },
    {
      id: "stu-grad-04",
      taskId: "task-2026-grad",
      name: "孙悦",
      studentNo: "2022010104",
      phoneFull: "13800000004",
      phoneMasked: "138****0004",
      state: "uncollected",
      photoUrl: "",
      reason: "",
      submitTime: "",
      paymentLabel: "",
    },
    {
      id: "stu-grad-05",
      taskId: "task-2026-grad",
      name: "周子涵",
      studentNo: "2022010105",
      phoneFull: "13800000005",
      phoneMasked: "138****0005",
      state: "retake",
      photoUrl: samplePortrait("alt"),
      reason: "发型遮挡眉毛，需重新拍摄",
      submitTime: "2026-10-12 09:06",
      paymentLabel: "",
    },
    ...[
      ["林知行", "2022010106", "13800000006", "138****0006", "completed", "2026-11-27 09:15", ""],
      ["许清欢", "2022010107", "13800000007", "138****0007", "completed", "2026-11-27 10:40", ""],
      ["沈星河", "2022010108", "13800000008", "138****0008", "completed", "2026-11-27 14:12", ""],
      ["宋嘉宁", "2022010109", "13800000009", "138****0009", "reviewing", "2026-11-28 08:50", ""],
      ["谢雨辰", "2022010110", "13800000010", "138****0010", "completed", "2026-11-28 11:22", ""],
      ["韩思远", "2022010111", "13800000011", "138****0011", "uncollected", "", ""],
      ["唐婉清", "2022010112", "13800000012", "138****0012", "completed", "2026-11-28 16:05", ""],
      ["冯景行", "2022010113", "13800000013", "138****0013", "retake", "2026-11-29 09:30", "着装不符，需重新拍摄"],
      ["董一凡", "2022010114", "13800000014", "138****0014", "completed", "2026-11-29 13:18", ""],
      ["萧沐阳", "2022010115", "13800000015", "138****0015", "completed", "2026-11-29 15:44", ""],
      ["程安然", "2022010116", "13800000016", "138****0016", "reviewing", "2026-11-30 09:05", ""],
      ["曹明轩", "2022010117", "13800000017", "138****0017", "completed", "2026-11-30 10:19", ""],
      ["袁诗涵", "2022010118", "13800000018", "138****0018", "uncollected", "", ""],
      ["邓泽宇", "2022010119", "13800000019", "138****0019", "completed", "2026-11-30 14:52", ""],
      ["傅语嫣", "2022010120", "13800000020", "138****0020", "completed", "2026-12-01 09:40", ""],
      ["彭子墨", "2022010121", "13800000021", "138****0021", "retake", "2026-12-01 11:08", "表情不自然，请重新拍摄"],
      ["曾若汐", "2022010122", "13800000022", "138****0022", "completed", "2026-12-01 15:27", ""],
      ["吕承泽", "2022010123", "13800000023", "138****0023", "uncollected", "", ""],
      ["苏锦程", "2022010124", "13800000024", "138****0024", "completed", "2026-12-02 10:11", ""],
      ["卢静怡", "2022010125", "13800000025", "138****0025", "reviewing", "2026-12-02 13:36", ""],
      ["蒋文博", "2022010126", "13800000026", "138****0026", "completed", "2026-12-02 16:48", ""],
      ["蔡雨桐", "2022010127", "13800000027", "138****0027", "completed", "2026-12-03 08:55", ""],
      ["贾皓轩", "2022010128", "13800000028", "138****0028", "retake", "2026-12-03 09:20", "画质模糊，请重新拍摄"],
      ["丁婉宁", "2022010129", "13800000029", "138****0029", "completed", "2026-12-03 10:15", ""],
      ["魏景澄", "2022010130", "13800000030", "138****0030", "uncollected", "", ""],
      ["薛晨曦", "2022010131", "13800000031", "138****0031", "completed", "2026-12-03 11:30", ""],
    ].map(([name, studentNo, phoneFull, phoneMasked, state, submitTime, reason], idx) => ({
      id: `stu-grad-extra-${idx + 1}`,
      taskId: "task-2026-grad",
      name,
      studentNo,
      phoneFull,
      phoneMasked,
      state,
      photoUrl: state === "uncollected" ? "" : samplePortrait(idx % 2 === 0 ? "blue" : "alt"),
      reason,
      submitTime,
      paymentLabel: "",
    })),
    {
      id: "stu-cs-01",
      taskId: "task-2026-cs",
      name: "陈嘉禾",
      studentNo: "2022020101",
      phoneFull: "13900000001",
      phoneMasked: "139****0001",
      state: "completed",
      photoUrl: samplePortrait("blue"),
      reason: "",
      submitTime: "2026-10-20 11:32",
      paymentLabel: "已支付",
    },
    {
      id: "stu-cs-02",
      taskId: "task-2026-cs",
      name: "林晓彤",
      studentNo: "2022020102",
      phoneFull: "13900000002",
      phoneMasked: "139****0002",
      state: "retake",
      photoUrl: samplePortrait("alt"),
      reason: "着装不符，需重新拍摄",
      submitTime: "2026-11-18 16:45",
      paymentLabel: "已支付",
    },
    {
      id: "stu-assoc-01",
      taskId: "task-2026-assoc",
      name: "刘致远",
      studentNo: "HY20260018",
      phoneFull: "13500000018",
      phoneMasked: "135****0018",
      state: "completed",
      photoUrl: samplePortrait("blue"),
      reason: "",
      submitTime: "2026-11-22 14:15",
      paymentLabel: "已支付",
    },
    {
      id: "stu-assoc-02",
      taskId: "task-2026-assoc",
      name: "何思琪",
      studentNo: "HY20260024",
      phoneFull: "13500000024",
      phoneMasked: "135****0024",
      state: "retake",
      photoUrl: samplePortrait("alt"),
      reason: "画质模糊，请重新拍摄",
      submitTime: "2026-11-25 17:08",
      paymentLabel: "已支付",
    },
    {
      id: "stu-2025-01",
      taskId: "task-2025-grad",
      name: "黄雨桐",
      studentNo: "2021010101",
      phoneFull: "13700000001",
      phoneMasked: "137****0001",
      state: "completed",
      photoUrl: samplePortrait("blue"),
      reason: "",
      submitTime: "2025-10-09 09:18",
      paymentLabel: "",
    },
    {
      id: "stu-2025-02",
      taskId: "task-2025-grad",
      name: "吴俊熙",
      studentNo: "2021010102",
      phoneFull: "13700000002",
      phoneMasked: "137****0002",
      state: "failed",
      photoUrl: samplePortrait("alt"),
      reason: "任务截止前未完成重拍",
      submitTime: "2025-11-30 18:20",
      paymentLabel: "",
    },
  ];
}

// 纯函数闭环：退回重拍后保留原拍摄照片供管理员核对，状态转为「待重拍」并同步刷新统计计数。
export function applyTeacherRetake(tasks, students, studentId, reason) {
  const text = String(reason ?? "").trim();
  if (!text) return { ok: false, error: "请填写重拍原因" };

  const taskList = raw(tasks) || [];
  const studentList = raw(students) || [];
  const student = studentList.find((item) => item.id === studentId);
  if (!student) return { ok: false, error: "未找到该采集人员" };

  const task = taskList.find((item) => item.id === student.taskId);
  if (!task) return { ok: false, error: "任务不存在或已被删除" };
  if (task.status === "ended") return { ok: false, error: "已结束任务无法要求重拍" };
  if (student.state !== "completed") {
    return { ok: false, error: "当前状态无法要求重拍" };
  }

  const nextStudent = Object.assign({}, student, {
    state: "retake",
    reason: text,
  });
  const nextStudents = studentList.map((item) =>
    item.id === student.id ? nextStudent : item,
  );
  const nextTasks = taskList.map((item) => {
    if (item.id !== task.id) return item;
    const counts = item.baseCounts || {};
    return Object.assign({}, item, {
      baseCounts: Object.assign({}, counts, {
        completed: Math.max(0, (counts.completed || 0) - 1),
        retake: (counts.retake || 0) + 1,
      }),
    });
  });

  return { ok: true, student: nextStudent, students: nextStudents, tasks: nextTasks };
}

export function createTeacherStore() {
  return {
    tasks: createInitialTeacherTasks(),
    students: createInitialTeacherStudents(),
    selectedOrgId: TEACHER_DIRECTORY[0]?.primaryOrgId || "org-pku",
    statusFilter: "ongoing",
    toast: "",
    toastTone: "info",
    selectOrg(orgId) {
      if (!orgById(orgId)) return;
      this.selectedOrgId = orgId;
    },
    setStatusFilter(value) {
      this.statusFilter =
        value === "all" || TASK_STATUS_KEYS.includes(value) ? value : "ongoing";
    },
    notify(message, tone = "info") {
      this.toast = String(message || "");
      this.toastTone = tone || "info";
      if (typeof window === "undefined") return;
      clearToastTimer();
      toastTimer = window.setTimeout(() => {
        clearToastTimer();
        this.toast = "";
      }, 2600);
    },
    requestRetake(studentId, reason) {
      const result = applyTeacherRetake(this.tasks, this.students, studentId, reason);
      if (!result.ok) return { ok: false, error: result.error, student: null };
      this.students = result.students;
      this.tasks = result.tasks;
      return { ok: true, student: result.student };
    },
  };
}

registerStore("teacher", createTeacherStore());
