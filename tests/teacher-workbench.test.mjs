import test, { after } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

const server = await createServer({
  server: { middlewareMode: true },
  appType: "custom",
  logLevel: "silent",
});
after(async () => {
  await server.close();
});

const teacher = await server.ssrLoadModule("/src/domain/teacher.js");
const { TeacherEntry } = await server.ssrLoadModule(
  "/src/components/MyOverview.jsx",
);
const { default: TeacherWorkbench } = await server.ssrLoadModule(
  "/src/components/TeacherWorkbench.jsx",
);

const PARENT_ADMIN_ACCOUNT = { loggedIn: true, session: { phone: "13800001234" } };
const SUB_ADMIN_ACCOUNT = { loggedIn: true, session: { phone: "13900001234" } };

function makeScope(overrides = {}) {
  return {
    myView: "teacher",
    $store: {
      teacher: teacher.createTeacherStore(),
      account: PARENT_ADMIN_ACCOUNT,
    },
    accountRoute() {},
    ...overrides,
  };
}

test("采集管理入口只对机构账号渲染，且按管理员层级区分机构与任务数量", () => {
  assert.equal(teacher.resolveTeacherIdentity({ loggedIn: false }, []), null);
  assert.equal(teacher.resolveTeacherIdentity({}, []), null);
  assert.equal(
    teacher.resolveTeacherIdentity(
      { loggedIn: true, session: { phone: "13600000000" } },
      [],
    ),
    null,
  );

  const parentIdentity = teacher.resolveTeacherIdentity(PARENT_ADMIN_ACCOUNT);
  const subIdentity = teacher.resolveTeacherIdentity(SUB_ADMIN_ACCOUNT);
  assert.equal(parentIdentity.orgs.length, 2);
  assert.equal(parentIdentity.ongoingCount, 3);
  assert.equal(subIdentity.orgs.length, 1);
  assert.equal(subIdentity.ongoingCount, 1);

  const html = renderToStaticMarkup(
    React.createElement(TeacherEntry, { identity: parentIdentity }),
  );
  assert.match(html, /采集管理/);
  assert.match(html, /my-teacher-pattern/);
  assert.doesNotMatch(html, /老师工作台/);
  assert.match(html, /北京大学教务处/);
  assert.match(html, /进行中 3 项/);

  assert.equal(
    renderToStaticMarkup(React.createElement(TeacherEntry, { identity: null })),
    "",
  );
});

test("上级机构含下级任务与统计，下级机构只看本级，且任务仅有二维码无外链", () => {
  const tasks = teacher.createInitialTeacherTasks();
  assert.deepEqual(teacher.visibleOrgIds("org-pku"), ["org-pku", "org-pku-cs"]);
  assert.deepEqual(teacher.visibleOrgIds("org-pku-cs"), ["org-pku-cs"]);

  for (const task of tasks) {
    assert.ok(task.qrImage);
    assert.equal("shareUrl" in task, false);
  }

  const mainCounts = teacher.computeTaskStatusCounts("org-pku", tasks);
  const subCounts = teacher.computeTaskStatusCounts("org-pku-cs", tasks);
  assert.equal(mainCounts.all, 5);
  assert.equal(mainCounts.ongoing, 3);
  assert.equal(subCounts.all, 1);
  assert.equal(subCounts.ongoing, 1);
});

test("照片展示保持统一格式：未采集用默认占位图，其余已拍摄状态均有照片", () => {
  const records = teacher.createInitialTeacherStudents();
  const uncollected = records.find((item) => item.state === "uncollected");
  const uncollectedMeta = teacher.getRecordPhotoMeta(uncollected);
  assert.equal(uncollectedMeta.isPlaceholder, true);
  assert.equal(uncollectedMeta.src, teacher.TEACHER_UNCOLLECTED_PLACEHOLDER);

  for (const state of ["completed", "reviewing", "collecting", "retake", "failed"]) {
    const sample = records.find((item) => item.state === state);
    assert.ok(sample, `missing sample for state ${state}`);
    const meta = teacher.getRecordPhotoMeta(sample);
    assert.equal(meta.isPlaceholder, false);
    assert.ok(meta.src && meta.src !== teacher.TEACHER_UNCOLLECTED_PLACEHOLDER);
  }
});

test("要求重拍完整闭环：校验原因、保留已拍照片并实时联动统计", () => {
  const tasks = teacher.createInitialTeacherTasks();
  const students = teacher.createInitialTeacherStudents();
  const target = students.find(
    (item) => item.taskId === "task-2026-grad" && item.state === "completed",
  );
  assert.equal(
    teacher.applyTeacherRetake(tasks, students, target.id, "   ").error,
    "请填写重拍原因",
  );

  const ended = students.find(
    (item) => item.taskId === "task-2025-grad" && item.state === "completed",
  );
  assert.equal(
    teacher.applyTeacherRetake(tasks, students, ended.id, "着装不符").error,
    "已结束任务无法要求重拍",
  );

  const result = teacher.applyTeacherRetake(tasks, students, target.id, " 着装不符 ");
  assert.equal(result.ok, true);
  assert.equal(result.student.state, "retake");
  assert.equal(result.student.reason, "着装不符");
  assert.equal(teacher.getRecordPhotoMeta(result.student).isPlaceholder, false);
  assert.equal(teacher.getStudentDeliverablePhoto(result.student), "");

  const beforeTask = tasks.find((item) => item.id === "task-2026-grad");
  const afterTask = result.tasks.find((item) => item.id === "task-2026-grad");
  assert.equal(afterTask.baseCounts.completed, beforeTask.baseCounts.completed - 1);
  assert.equal(afterTask.baseCounts.retake, beforeTask.baseCounts.retake + 1);
});

test("任务进度展示查询触发卡与 F3 趋势/任务信息，移动端不支持退回重拍", () => {
  const idleHtml = renderToStaticMarkup(
    React.createElement(TeacherWorkbench, {
      scope: makeScope({ myView: "teacher-task" }),
      taskId: "task-2026-grad",
    }),
  );
  assert.match(idleHtml, /未采集/);
  assert.match(idleHtml, /查询采集人员/);
  assert.match(idleHtml, /点击输入关键词查询/);
  assert.doesNotMatch(idleHtml, /type="search"/);
  assert.match(idleHtml, /近 7 日采集趋势/);
  assert.match(idleHtml, /任务信息/);
  assert.match(idleHtml, /CJ2026090101/);
  assert.doesNotMatch(idleHtml, /审核方式/);
  assert.doesNotMatch(idleHtml, /查看待重拍/);
  assert.doesNotMatch(idleHtml, /不满意，要求重拍/);
  assert.doesNotMatch(idleHtml, /张明远/);
  assert.doesNotMatch(idleHtml, /王浩然/);
  assert.doesNotMatch(idleHtml, /复制任务链接/);

  const fuzzySearch = teacher.searchTaskRecords(
    teacher.createInitialTeacherStudents(),
    "task-2026-grad",
    "张明远",
  );
  assert.equal(fuzzySearch.total, 2);

  const exactSearch = teacher.searchTaskRecords(
    teacher.createInitialTeacherStudents(),
    "task-2026-grad",
    "2022010101",
  );
  assert.equal(exactSearch.total, 1);

  const rosterAll = teacher.filterRosterRecords(
    teacher.createInitialTeacherStudents(),
    "task-2026-grad",
    "all",
    "",
  );
  assert.ok(rosterAll.length > teacher.TEACHER_ROSTER_PAGE_SIZE);

  const rosterRetake = teacher.filterRosterRecords(
    teacher.createInitialTeacherStudents(),
    "task-2026-grad",
    "retake",
    "",
  );
  assert.equal(rosterRetake.length, 4);
  assert.equal(rosterRetake[0].name, "周子涵");

  const rosterFiltered = teacher.filterRosterRecords(
    teacher.createInitialTeacherStudents(),
    "task-2026-grad",
    "all",
    "孙悦",
  );
  assert.equal(rosterFiltered.length, 1);
  assert.equal(rosterFiltered[0].state, "uncollected");

  const openHtml = renderToStaticMarkup(
    React.createElement(TeacherWorkbench, {
      scope: makeScope({ myView: "teacher-task" }),
      taskId: "task-2026-assoc",
    }),
  );
  assert.doesNotMatch(openHtml, /未采集/);
  assert.match(openHtml, /证件号/);

  const workbenchHtml = renderToStaticMarkup(
    React.createElement(TeacherWorkbench, { scope: makeScope() }),
  );
  assert.match(workbenchHtml, /采集管理/);
  assert.doesNotMatch(workbenchHtml, /老师工作台/);
});
