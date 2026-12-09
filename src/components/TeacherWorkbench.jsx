import React, { useEffect, useRef, useState } from "react";
import SharedSheet from "./SharedSheet.jsx";
import { FeedbackToast } from "./Feedback.jsx";
import { Portal } from "../runtime/components.jsx";
import {
  TEACHER_ROSTER_PAGE_SIZE,
  TEACHER_STUDENT_STATE_META,
  TEACHER_TASK_STATUS_META,
  backToMyFromTeacher,
  backToTeacherWorkbench,
  computeOrgStats,
  computeTaskStatusCounts,
  filterRosterRecords,
  getRecordPhotoMeta,
  openTeacherTask,
  resolveTeacherIdentity,
  visibleOrgIds,
} from "../domain/teacher.js";

const TASK_FILTERS = [
  ["ongoing", "进行中"],
  ["all", "全部"],
  ["upcoming", "未开始"],
  ["paused", "已暂停"],
  ["ended", "已结束"],
];

// 名单采集展示「未采集」，开放采集无名单故展示「采集失败」。
const LIST_METRICS = [
  ["completed", "已完成"],
  ["reviewing", "审核中"],
  ["retake", "待重拍"],
  ["uncollected", "未采集"],
];
const OPEN_METRICS = [
  ["completed", "已完成"],
  ["reviewing", "审核中"],
  ["retake", "待重拍"],
  ["failed", "采集失败"],
];
const LIST_ROSTER_STATES = [
  "all",
  "completed",
  "reviewing",
  "collecting",
  "retake",
  "uncollected",
  "failed",
];
const OPEN_ROSTER_STATES = [
  "all",
  "completed",
  "reviewing",
  "collecting",
  "retake",
  "failed",
];

function Icon({ name, className }) {
  return (
    <svg className={className} aria-hidden="true">
      <use href={`#i-${name}`} />
    </svg>
  );
}

function StatusPill({ meta, live = false }) {
  const label = meta?.label || "";
  return (
    <span className="teacher-pill" data-tone={meta?.tone || "neutral"}>
      {live ? <span className="teacher-pill-dot" aria-hidden="true" /> : null}
      {label}
    </span>
  );
}

function CompletionRing({ percent }) {
  const safe = Math.max(0, Math.min(100, Number(percent) || 0));
  const r = 24;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - safe / 100);
  return (
    <svg className="teacher-hero-ring" viewBox="0 0 60 60" aria-hidden="true">
      <circle className="teacher-hero-ring-track" cx="30" cy="30" r={r} />
      <circle
        className="teacher-hero-ring-fill"
        cx="30"
        cy="30"
        r={r}
        strokeDasharray={c}
        strokeDashoffset={offset}
      />
    </svg>
  );
}

function readTaskId() {
  if (typeof location === "undefined") return "";
  try {
    return new URLSearchParams(location.search).get("task") || "";
  } catch (error) {
    return "";
  }
}

export default function TeacherWorkbench({
  scope: s,
  taskId: taskIdProp,
  initialRosterState = "",
  initialRosterMode = "list",
}) {
  const store = s.$store.teacher;
  const identity = resolveTeacherIdentity(s.$store.account, store?.tasks);
  const active = s.myView === "teacher" || s.myView === "teacher-task";
  const adminPhone = identity?.phone || "";

  const [orgSheet, setOrgSheet] = useState(false);
  const [qrTaskId, setQrTaskId] = useState("");
  const [recordId, setRecordId] = useState("");
  const [viewerPhoto, setViewerPhoto] = useState("");
  const [rosterOpen, setRosterOpen] = useState(
    !!initialRosterState || initialRosterMode === "search",
  );
  const [rosterMode, setRosterMode] = useState(initialRosterMode || "list");
  const [rosterFilter, setRosterFilter] = useState(initialRosterState || "all");
  const [rosterSearch, setRosterSearch] = useState("");
  const [rosterLimit, setRosterLimit] = useState(TEACHER_ROSTER_PAGE_SIZE);
  const [rosterLoadingMore, setRosterLoadingMore] = useState(false);
  const [rosterShowTop, setRosterShowTop] = useState(false);
  const rosterScrollRef = useRef(null);
  const rosterSearchRef = useRef(null);
  const rosterTimerRef = useRef(null);
  const prevViewRef = useRef(s.myView);

  function clearRosterTimer() {
    if (rosterTimerRef.current !== null) {
      clearTimeout(rosterTimerRef.current);
      rosterTimerRef.current = null;
    }
  }

  useEffect(() => () => clearRosterTimer(), []);

  // 权限保护：未登录去登录，普通账号回「我的」并提示。
  useEffect(() => {
    if (!active || adminPhone) return;
    if (!s.$store.account?.loggedIn) {
      if (typeof location !== "undefined") {
        s.accountRoute("welcome", location.pathname + location.search);
      }
      return;
    }
    backToMyFromTeacher();
    store.notify("当前账号暂无机构管理权限", "warning");
  }, [active, adminPhone]);

  // 页面切换或离开采集管理时重置所有抽屉/查看层状态，避免串页，同时不覆盖初始挂载参数。
  useEffect(() => {
    const viewChanged = prevViewRef.current !== s.myView;
    prevViewRef.current = s.myView;
    if (!viewChanged && active) return;
    clearRosterTimer();
    setOrgSheet(false);
    setQrTaskId("");
    setViewerPhoto("");
    setRecordId("");
    setRosterOpen(false);
    setRosterMode("list");
    setRosterFilter("all");
    setRosterSearch("");
    setRosterLimit(TEACHER_ROSTER_PAGE_SIZE);
    setRosterLoadingMore(false);
    setRosterShowTop(false);
  }, [s.myView, active]);

  // 抽屉条件切换时重置分页与滚动位置。
  useEffect(() => {
    if (!rosterOpen) return;
    clearRosterTimer();
    setRosterLimit(TEACHER_ROSTER_PAGE_SIZE);
    setRosterLoadingMore(false);
    setRosterShowTop(false);
    if (rosterScrollRef.current) rosterScrollRef.current.scrollTop = 0;
  }, [rosterOpen, rosterFilter, rosterSearch, rosterMode]);

  // Escape 关闭大图查看层。
  useEffect(() => {
    if (!viewerPhoto) return undefined;
    const onKey = (event) => {
      if (event.key === "Escape") setViewerPhoto("");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [viewerPhoto]);

  const orgs = identity?.orgs?.length ? identity.orgs : [];
  const org =
    orgs.find((item) => item.id === store.selectedOrgId) || orgs[0] || null;
  const orgIds = org ? visibleOrgIds(org.id) : [];
  const stats = computeOrgStats(org?.id, store.tasks);
  const statusCounts = computeTaskStatusCounts(org?.id, store.tasks);
  const filter = store.statusFilter;
  const tasksInScope = store.tasks.filter((item) => orgIds.includes(item.orgId));
  const visibleTasks = tasksInScope.filter(
    (item) => filter === "all" || item.status === filter,
  );

  const allAllowedOrgIds = orgs.flatMap((item) => visibleOrgIds(item.id));
  const routeTaskId = taskIdProp || readTaskId();
  const task =
    store.tasks.find(
      (item) =>
        item.id === routeTaskId && allAllowedOrgIds.includes(item.orgId),
    ) || null;
  const taskMeta = task ? TEACHER_TASK_STATUS_META[task.status] : null;
  const taskCounts = task?.baseCounts || {};
  const idLabel = task?.idLabel || "证件号";
  const isOpenTask = task?.collectMode === "open";
  const metricItems = isOpenTask ? OPEN_METRICS : LIST_METRICS;
  const rosterStates = isOpenTask ? OPEN_ROSTER_STATES : LIST_ROSTER_STATES;

  const rosterKeyword = rosterSearch.trim();
  const awaitingSearchInput =
    rosterMode === "search" && !rosterKeyword && rosterFilter === "all";
  const rosterItems =
    task && !awaitingSearchInput
      ? filterRosterRecords(store.students, task.id, rosterFilter, rosterSearch)
      : [];
  const rosterVisibleItems = rosterItems.slice(0, rosterLimit);
  const rosterHasMore = rosterVisibleItems.length < rosterItems.length;
  const trendList = Array.isArray(task?.recentTrend) ? task.recentTrend : [];
  const trendTotal = trendList.reduce((sum, item) => sum + (item.count || 0), 0);
  const trendMax = Math.max(1, ...trendList.map((item) => item.count || 0));

  const record = store.students.find((item) => item.id === recordId) || null;
  const recordTask = record
    ? store.tasks.find((item) => item.id === record.taskId) || null
    : null;
  const recordIdLabel = recordTask?.idLabel || "证件号";
  const photoMeta = getRecordPhotoMeta(record);
  const qrTask = store.tasks.find((item) => item.id === qrTaskId) || null;

  function openRosterDrawer(state) {
    setRosterMode("list");
    setRosterFilter(state || "all");
    setRosterSearch("");
    setRosterLimit(TEACHER_ROSTER_PAGE_SIZE);
    setRosterLoadingMore(false);
    setRosterShowTop(false);
    setRosterOpen(true);
  }

  function openSearchDrawer() {
    setRosterMode("search");
    setRosterFilter("all");
    setRosterSearch("");
    setRosterLimit(TEACHER_ROSTER_PAGE_SIZE);
    setRosterLoadingMore(false);
    setRosterShowTop(false);
    setRosterOpen(true);
  }

  function loadMoreRoster() {
    if (!rosterHasMore || rosterLoadingMore) return;
    clearRosterTimer();
    setRosterLoadingMore(true);
    rosterTimerRef.current = setTimeout(() => {
      rosterTimerRef.current = null;
      setRosterLimit((prev) => prev + TEACHER_ROSTER_PAGE_SIZE);
      setRosterLoadingMore(false);
    }, 220);
  }

  function handleRosterScroll(event) {
    const el = event.currentTarget;
    setRosterShowTop(el.scrollTop > 120);
    if (
      rosterHasMore &&
      !rosterLoadingMore &&
      el.scrollTop + el.clientHeight >= el.scrollHeight - 36
    ) {
      loadMoreRoster();
    }
  }

  function scrollRosterToTop() {
    const el = rosterScrollRef.current;
    if (!el) return;
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (typeof el.scrollTo === "function") {
      el.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
    } else {
      el.scrollTop = 0;
    }
    setRosterShowTop(false);
  }

  async function saveQrImage(item) {
    try {
      const response = await fetch(item.qrImage);
      if (!response.ok) throw new Error("download");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${item.title}-采集二维码.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      store.notify("二维码已保存", "success");
    } catch (error) {
      store.notify("保存失败，请检查相册权限后重试", "warning");
    }
  }

  async function shareQrImage(item) {
    try {
      const response = await fetch(item.qrImage);
      if (!response.ok) throw new Error("fetch");
      const blob = await response.blob();
      const file = new File([blob], `${item.title}-采集二维码.png`, {
        type: blob.type || "image/png",
      });
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          title: `${item.title} 采集二维码`,
          files: [file],
        });
        store.notify("已调起转发，请选择发送对象", "success");
        return;
      }
      store.notify(
        "当前浏览器不支持直接转发图片，请先保存二维码图片后发送",
        "info",
      );
    } catch (error) {
      if (error?.name === "AbortError") return;
      store.notify(
        "当前浏览器不支持直接转发图片，请先保存二维码图片后发送",
        "warning",
      );
    }
  }

  function renderRecordRow(item) {
    const meta = TEACHER_STUDENT_STATE_META[item.state];
    const detail = [
      item.studentNo ? `${idLabel} ${item.studentNo}` : "",
      item.phoneMasked,
    ]
      .filter(Boolean)
      .join(" · ");
    return (
      <li key={item.id}>
        <button
          type="button"
          className="teacher-student-row"
          onClick={() => setRecordId(item.id)}
        >
          <span
            className="teacher-student-avatar"
            data-tone={meta?.tone || "muted"}
            aria-hidden="true"
          >
            {(item.name || "人").slice(0, 1)}
          </span>
          <span className="teacher-student-copy">
            <strong data-i18n-dynamic="true">{item.name}</strong>
            <small>{detail}</small>
          </span>
          <StatusPill meta={meta} />
          <Icon name="chevron" className="teacher-row-chevron" />
        </button>
      </li>
    );
  }

  const toast = store?.toast ? (
    <FeedbackToast message={store.toast} tone={store.toastTone} />
  ) : null;

  if (!active || !identity || s.$store.i18n?.isEnglish) return toast;

  return (
    <>
      {s.myView === "teacher" && (
        <section
          className="teacher-page teacher-page--workbench"
          aria-label="采集管理"
        >
          <header
            className="teacher-header teacher-header--sky"
            data-over-content={s.headerOverContent || undefined}
          >
            <button
              type="button"
              className="teacher-back"
              aria-label="返回我的"
              onClick={() => backToMyFromTeacher()}
            >
              <Icon name="chevron-left" />
            </button>
            <h1 className="teacher-title">采集管理</h1>
            {orgs.length > 1 ? (
              <button
                type="button"
                className="teacher-header-pill"
                onClick={() => setOrgSheet(true)}
              >
                切换机构
              </button>
            ) : (
              <span className="teacher-header-slot" aria-hidden="true" />
            )}
          </header>
          <div className="teacher-content">
            <section className="teacher-hero-card" aria-label="机构数据总览">
              <header className="teacher-hero-head">
                <strong>{org?.name}</strong>
                <span className="teacher-hero-role">
                  {org?.parentId === null ? "上级机构 · 含下级" : "本级机构"}
                </span>
              </header>
              <div className="teacher-hero-main">
                <div className="teacher-hero-rate">
                  <span className="teacher-hero-rate-label">整体采集完成率</span>
                  <strong className="teacher-hero-rate-value">
                    {stats.totalsNum > 0 ? `${stats.successRate}%` : "—"}
                  </strong>
                </div>
                <CompletionRing
                  percent={stats.totalsNum > 0 ? stats.successRate : 0}
                />
              </div>
              <dl className="teacher-hero-strip">
                <div>
                  <dt>进行中</dt>
                  <dd>{stats.ongoingNum}</dd>
                </div>
                <div>
                  <dt>总采集量</dt>
                  <dd>{stats.totalsNum}</dd>
                </div>
                <div>
                  <dt>本月新增</dt>
                  <dd>{stats.monthNewNum > 0 ? `+${stats.monthNewNum}` : 0}</dd>
                </div>
              </dl>
            </section>
            <div className="teacher-filters" aria-label="任务状态筛选">
              {TASK_FILTERS.map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className="teacher-filter"
                  data-active={filter === value}
                  aria-pressed={filter === value}
                  onClick={() => store.setStatusFilter(value)}
                >
                  {label}
                  <span className="teacher-filter-count">
                    {statusCounts[value] || 0}
                  </span>
                </button>
              ))}
            </div>
            {tasksInScope.length === 0 ? (
              <p className="teacher-empty">当前机构暂无采集任务</p>
            ) : visibleTasks.length === 0 ? (
              <p className="teacher-empty">当前筛选条件下暂无任务</p>
            ) : (
              <ul className="teacher-task-list">
                {visibleTasks.map((item) => {
                  const meta = TEACHER_TASK_STATUS_META[item.status];
                  const counts = item.baseCounts || {};
                  const percent =
                    counts.total > 0
                      ? Math.round((counts.completed / counts.total) * 1000) / 10
                      : 0;
                  return (
                    <li key={item.id}>
                      <article className="teacher-task-card">
                        <button
                          type="button"
                          className="teacher-task-open"
                          onClick={() => openTeacherTask(item.id)}
                        >
                          <span className="teacher-task-top">
                            <strong data-i18n-dynamic="true">{item.title}</strong>
                            <StatusPill
                              meta={meta}
                              live={item.status === "ongoing"}
                            />
                          </span>
                          <span className="teacher-task-meta">
                            <span className="teacher-type-tag">
                              {item.specialType}
                            </span>
                            <span>
                              {item.collectMode === "list"
                                ? "名单采集"
                                : "开放采集"}{" "}
                              · {item.startDate.slice(5)} 至{" "}
                              {item.endDate.slice(5)}
                            </span>
                          </span>
                          {item.collectMode === "list" ? (
                            <span className="teacher-task-progress">
                              <span className="teacher-progress-track">
                                <span
                                  className="teacher-progress-fill"
                                  style={{ width: `${Math.min(100, percent)}%` }}
                                />
                              </span>
                              <span className="teacher-progress-text">
                                <b>
                                  {counts.completed}/{counts.total}
                                </b>
                                <small>{percent}%</small>
                              </span>
                            </span>
                          ) : (
                            <span className="teacher-task-progress teacher-task-progress--open">
                              已完成 <b>{counts.completed}</b> 人
                            </span>
                          )}
                        </button>
                        <footer className="teacher-task-actions">
                          <button
                            type="button"
                            className="teacher-task-detail-hint"
                            onClick={() => openTeacherTask(item.id)}
                          >
                            查看进度与查询
                            <Icon name="chevron" />
                          </button>
                          <button
                            type="button"
                            className="teacher-task-share"
                            onClick={(event) => {
                              event.stopPropagation();
                              setQrTaskId(item.id);
                            }}
                          >
                            <Icon name="share" />
                            采集二维码
                          </button>
                        </footer>
                      </article>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
      )}

      {s.myView === "teacher-task" && (
        <section
          className="teacher-page teacher-page--detail"
          aria-label="任务进度"
        >
          <header className="teacher-header teacher-header--white">
            <button
              type="button"
              className="teacher-back"
              aria-label="返回采集管理"
              onClick={() => backToTeacherWorkbench()}
            >
              <Icon name="chevron-left" />
            </button>
            <h1 className="teacher-title">任务进度</h1>
            {task ? (
              <button
                type="button"
                className="teacher-header-action"
                onClick={() => setQrTaskId(task.id)}
              >
                二维码
              </button>
            ) : (
              <span className="teacher-header-slot" aria-hidden="true" />
            )}
          </header>
          <div className="teacher-content">
            {!task ? (
              <p className="teacher-empty">任务不存在或已被删除</p>
            ) : (
              <>
                <section
                  className="teacher-overview-card teacher-task-summary"
                  aria-label="任务进度汇总"
                >
                  <header className="teacher-overview-head">
                    <strong data-i18n-dynamic="true">{task.title}</strong>
                    <StatusPill
                      meta={taskMeta}
                      live={task.status === "ongoing"}
                    />
                  </header>
                  <p className="teacher-task-sub">
                    <span data-i18n-dynamic="true">{task.specialType}</span>
                    {" · "}
                    <span>
                      {task.collectMode === "list" ? "名单采集" : "开放采集"}
                    </span>
                    {" · "}
                    <span>{`截止 ${task.endDate}`}</span>
                  </p>
                  {!isOpenTask && taskCounts.total > 0 ? (
                    <div className="teacher-task-progress">
                      <span className="teacher-progress-track">
                        <span
                          className="teacher-progress-fill"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.round(
                                ((taskCounts.completed || 0) / taskCounts.total) *
                                  1000,
                              ) / 10,
                            )}%`,
                          }}
                        />
                      </span>
                      <span className="teacher-progress-text">
                        <b>
                          {taskCounts.completed || 0}/{taskCounts.total}
                        </b>
                        <small>
                          {Math.round(
                            ((taskCounts.completed || 0) / taskCounts.total) *
                              1000,
                          ) / 10}
                          %
                        </small>
                      </span>
                    </div>
                  ) : null}
                  <div className="teacher-metric-grid" aria-label="分状态采集统计">
                    {metricItems.map(([state, label]) => (
                      <button
                        key={state}
                        type="button"
                        className="teacher-metric teacher-metric--clickable"
                        data-tone={
                          TEACHER_STUDENT_STATE_META[state]?.tone || "neutral"
                        }
                        onClick={() => openRosterDrawer(state)}
                      >
                        <span className="teacher-metric-value">
                          {taskCounts[state] || 0}
                        </span>
                        <span className="teacher-metric-label">
                          {label}
                          <Icon name="chevron" className="teacher-metric-chevron" />
                        </span>
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="teacher-share-soft"
                    onClick={() => setQrTaskId(task.id)}
                  >
                    <Icon name="share" />
                    查看采集二维码
                  </button>
                </section>

                <section
                  className="teacher-search-card"
                  aria-label="查询采集人员"
                >
                  <header className="teacher-card-head">
                    <h2>查询采集人员</h2>
                  </header>
                  <button
                    type="button"
                    className="teacher-search-trigger"
                    onClick={openSearchDrawer}
                  >
                    <Icon name="search" className="teacher-search-trigger-icon" />
                    <span>点击输入关键词查询</span>
                  </button>
                  <div className="teacher-search-scopes" aria-label="支持的查询字段">
                    <span>支持：</span>
                    <span className="teacher-scope-chip">姓名</span>
                    <span className="teacher-scope-chip">手机号</span>
                    <span className="teacher-scope-chip">{idLabel}</span>
                  </div>
                </section>

                <section
                  className="teacher-trend-card"
                  aria-label="近 7 日采集趋势"
                >
                  <header className="teacher-card-head">
                    <h2>近 7 日采集趋势</h2>
                    {trendList.length > 0 ? (
                      <span className="teacher-trend-total">
                        新增 {trendTotal} 人
                      </span>
                    ) : null}
                  </header>
                  {trendList.length === 0 ? (
                    <p className="teacher-trend-empty">暂无近期趋势数据</p>
                  ) : (
                    <div
                      className="teacher-trend-chart"
                      role="img"
                      aria-label={`近 7 日共新增 ${trendTotal} 人`}
                    >
                      {trendList.map((point, index) => {
                        const heightPct = Math.max(
                          12,
                          Math.round(((point.count || 0) / trendMax) * 100),
                        );
                        const isHighlight =
                          index === trendList.length - 1 ||
                          point.count === trendMax;
                        return (
                          <div className="teacher-trend-col" key={point.label}>
                            <span className="teacher-trend-num">
                              {point.count}
                            </span>
                            <span className="teacher-trend-bar-track">
                              <span
                                className="teacher-trend-bar"
                                data-peak={isHighlight || undefined}
                                style={{ height: `${heightPct}%` }}
                              />
                            </span>
                            <span className="teacher-trend-day">
                              {point.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                <section className="teacher-info-card" aria-label="任务信息">
                  <header className="teacher-card-head">
                    <h2>任务信息</h2>
                  </header>
                  <dl className="teacher-info-list">
                    {task.taskNo ? (
                      <div>
                        <dt>任务编号</dt>
                        <dd>{task.taskNo}</dd>
                      </div>
                    ) : null}
                    <div>
                      <dt>采集时间</dt>
                      <dd>{`${task.startDate} 至 ${task.endDate}`}</dd>
                    </div>
                    {task.specLabel ? (
                      <div>
                        <dt>照片规格</dt>
                        <dd data-i18n-dynamic="true">{task.specLabel}</dd>
                      </div>
                    ) : null}
                    <div>
                      <dt>采集方式</dt>
                      <dd>
                        {task.collectMode === "list" ? "名单采集" : "开放采集"}
                      </dd>
                    </div>
                    {task.sourceRestrictLabel ? (
                      <div>
                        <dt>拍摄要求</dt>
                        <dd data-i18n-dynamic="true">{task.sourceRestrictLabel}</dd>
                      </div>
                    ) : null}
                    {task.feeLabel ? (
                      <div>
                        <dt>收费设置</dt>
                        <dd data-i18n-dynamic="true">{task.feeLabel}</dd>
                      </div>
                    ) : null}
                  </dl>
                </section>

                <p className="teacher-footnote">
                  批量下载与导出请前往电脑端机构平台
                </p>
              </>
            )}
          </div>
        </section>
      )}

      <SharedSheet
        opened={orgSheet}
        onClose={() => setOrgSheet(false)}
        target="#my-modal-layer"
        id="teacher-org-title"
        title="切换机构"
      >
        <ul className="teacher-org-list">
          {orgs.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                className="teacher-org-row"
                aria-pressed={item.id === store.selectedOrgId}
                onClick={() => {
                  store.selectOrg(item.id);
                  setOrgSheet(false);
                }}
              >
                <span className="teacher-org-copy">
                  <strong data-i18n-dynamic="true">{item.name}</strong>
                  <small>{item.roleLabel}</small>
                </span>
                {item.id === store.selectedOrgId ? (
                  <Icon name="check" className="teacher-org-check" />
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      </SharedSheet>

      <SharedSheet
        opened={!!qrTask}
        onClose={() => setQrTaskId("")}
        target="#my-modal-layer"
        id="teacher-qr-title"
        title="采集二维码"
        footer={
          qrTask ? (
            <>
              <button
                type="button"
                className="my-primary"
                onClick={() => saveQrImage(qrTask)}
              >
                保存二维码图片
              </button>
              <button
                type="button"
                className="my-secondary"
                onClick={() => shareQrImage(qrTask)}
              >
                转发二维码图片
              </button>
            </>
          ) : null
        }
      >
        {qrTask ? (
          <>
            <p className="teacher-qr-task" data-i18n-dynamic="true">{qrTask.title}</p>
            <div className="teacher-qr-card">
              <img
                src={qrTask.qrImage}
                alt={`${qrTask.title} 采集二维码`}
                width="204"
                height="204"
              />
            </div>
            <p className="teacher-qr-tip">
              保存或转发二维码图片，使用知拍 App 扫码即可进入本次采集
            </p>
          </>
        ) : null}
      </SharedSheet>

      <SharedSheet
        opened={rosterOpen && !!task}
        suspended={!!record}
        initialFocusRef={rosterMode === "search" ? rosterSearchRef : undefined}
        onClose={() => {
          clearRosterTimer();
          setRosterOpen(false);
          setRosterSearch("");
          setRosterLoadingMore(false);
          setRosterShowTop(false);
        }}
        target="#my-modal-layer"
        id="teacher-roster-title"
        title={rosterMode === "search" ? "查询采集人员" : "采集名单"}
        className="teacher-roster-sheet"
      >
        {task ? (
          <div className="teacher-roster-body">
            <div className="teacher-roster-controls">
              <div className="teacher-search">
                <Icon name="search" className="teacher-search-icon" />
                <input
                  ref={rosterSearchRef}
                  type="search"
                  className="ui-form-control teacher-search-input teacher-search-input--card"
                  value={rosterSearch}
                  placeholder={`搜索姓名、手机号或${idLabel}`}
                  aria-label={`搜索姓名、手机号或${idLabel}`}
                  onChange={(event) => setRosterSearch(event.target.value)}
                />
                {rosterSearch ? (
                  <button
                    type="button"
                    className="teacher-search-clear"
                    aria-label="清空搜索"
                    onClick={() => setRosterSearch("")}
                  >
                    <Icon name="close" />
                  </button>
                ) : null}
              </div>
              <div
                className="teacher-filters teacher-filters--sheet"
                aria-label="采集状态筛选"
              >
                {rosterStates.map((state) => {
                  const label =
                    state === "all"
                      ? "全部"
                      : TEACHER_STUDENT_STATE_META[state]?.label;
                  return (
                    <button
                      key={state}
                      type="button"
                      className="teacher-filter"
                      data-active={rosterFilter === state}
                      aria-pressed={rosterFilter === state}
                      onClick={() => setRosterFilter(state)}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
              {!awaitingSearchInput ? (
                <div className="teacher-result-head">
                  <span>{`共 ${rosterItems.length} 条记录`}</span>
                  {rosterItems.length > 0 ? (
                    <small>
                      {`已显示 ${rosterVisibleItems.length} / ${rosterItems.length}`}
                    </small>
                  ) : null}
                </div>
              ) : null}
            </div>

            <div
              className="teacher-roster-scroll"
              ref={rosterScrollRef}
              onScroll={handleRosterScroll}
            >
              {awaitingSearchInput ? (
                <div className="teacher-empty teacher-empty--search-wait">
                  <p>{`输入姓名、手机号或${idLabel}开始查询`}</p>
                </div>
              ) : rosterItems.length === 0 ? (
                <div className="teacher-empty teacher-empty--compact">
                  <p>未找到匹配人员</p>
                  {rosterSearch || rosterFilter !== "all" ? (
                    <button
                      type="button"
                      className="teacher-empty-reset"
                      onClick={() => {
                        setRosterSearch("");
                        setRosterFilter("all");
                      }}
                    >
                      清空条件
                    </button>
                  ) : null}
                </div>
              ) : (
                <>
                  <ul className="teacher-student-list teacher-student-list--embedded">
                    {rosterVisibleItems.map(renderRecordRow)}
                  </ul>
                  <div className="teacher-roster-footer" role="status">
                    {rosterLoadingMore ? (
                      <span className="teacher-roster-status">正在加载更多…</span>
                    ) : rosterHasMore ? (
                      <button
                        type="button"
                        className="teacher-roster-more"
                        onClick={loadMoreRoster}
                      >
                        上拉或点击加载更多
                      </button>
                    ) : (
                      <span className="teacher-roster-status">
                        已加载全部 {rosterItems.length} 条
                      </span>
                    )}
                  </div>
                </>
              )}
            </div>

            {rosterShowTop ? (
              <button
                type="button"
                className="teacher-roster-top"
                aria-label="返回顶部"
                onClick={scrollRosterToTop}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 19V5M6 11l6-6 6 6" />
                </svg>
              </button>
            ) : null}
          </div>
        ) : null}
      </SharedSheet>

      <SharedSheet
        opened={!!record}
        onClose={() => setRecordId("")}
        target="#my-modal-layer"
        id="teacher-student-title"
        title="采集详情"
        footer={
          record ? (
            <button
              type="button"
              className="my-secondary"
              onClick={() => setRecordId("")}
            >
              关闭
            </button>
          ) : null
        }
      >
        {record ? (
          <div className="teacher-student-detail">
            <div className="teacher-student-profile">
              {photoMeta.isPlaceholder ? (
                <div
                  className="teacher-photo-thumb teacher-photo-thumb--placeholder"
                  aria-label="暂未拍摄照片"
                >
                  <img
                    src={photoMeta.src}
                    alt={`${record.name} 暂未拍摄占位图`}
                  />
                  <span className="teacher-photo-zoom teacher-photo-zoom--muted">
                    暂未拍摄
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  className="teacher-photo-thumb"
                  aria-label="查看照片大图"
                  onClick={() => setViewerPhoto(photoMeta.src)}
                >
                  <img src={photoMeta.src} alt={`${record.name} 的采集照片`} />
                  <span className="teacher-photo-zoom" aria-hidden="true">
                    查看大图
                  </span>
                </button>
              )}
              <div className="teacher-student-summary">
                <header className="teacher-student-head">
                  <strong>{record.name}</strong>
                  <StatusPill meta={TEACHER_STUDENT_STATE_META[record.state]} />
                </header>
                <dl className="teacher-info-compact">
                  <div>
                    <dt>{recordIdLabel}</dt>
                    <dd>{record.studentNo}</dd>
                  </div>
                  <div>
                    <dt>手机号</dt>
                    <dd>{record.phoneMasked}</dd>
                  </div>
                  {record.submitTime ? (
                    <div>
                      <dt>提交时间</dt>
                      <dd>{record.submitTime}</dd>
                    </div>
                  ) : null}
                  {recordTask?.paymentEnable && record.paymentLabel ? (
                    <div>
                      <dt>支付状态</dt>
                      <dd>{record.paymentLabel}</dd>
                    </div>
                  ) : null}
                </dl>
              </div>
            </div>

            {record.state === "completed" ? (
              <p className="teacher-photo-note">
                <Icon name="check" />
                已通过知拍审核，下载成片或退回重拍请前往电脑端机构平台
              </p>
            ) : record.state === "collecting" || record.state === "reviewing" ? (
              <p className="teacher-state-note" data-tone="info">
                照片正在知拍平台处理与审核，通过后可在机构平台下载
              </p>
            ) : record.state === "retake" ? (
              <div className="teacher-state-card" data-tone="warning">
                <strong>退回原因</strong>
                <p>{record.reason || "需本人重新拍摄并提交"}</p>
              </div>
            ) : record.state === "failed" ? (
              <div className="teacher-state-card" data-tone="danger">
                <strong>失败原因</strong>
                <p data-i18n-dynamic={record.reason ? "true" : undefined}>
                  {record.reason || "任务截止前未完成重拍"}
                </p>
              </div>
            ) : (
              <div className="teacher-state-card" data-tone="muted">
                <p>该人员尚未进入本次采集，可将采集二维码转发给本人</p>
              </div>
            )}
          </div>
        ) : null}
      </SharedSheet>

      {viewerPhoto ? (
        <Portal target="#my-modal-layer">
          <div
            className="teacher-viewer"
            role="dialog"
            aria-modal="true"
            aria-label="照片大图预览"
          >
            <button
              type="button"
              className="teacher-viewer-close"
              aria-label="关闭预览"
              onClick={() => setViewerPhoto("")}
            >
              <Icon name="close" />
            </button>
            <img src={viewerPhoto} alt="采集照片大图" />
          </div>
        </Portal>
      ) : null}

      {toast}
    </>
  );
}
