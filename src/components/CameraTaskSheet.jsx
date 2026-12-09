import React from "react";
import { View } from "../runtime/components.jsx";
import "../styles/camera-task-sheet.css";

export function CheckItemIcon({ id }) {
  if (id === "face_detected")
    return (
      <svg className="camera-focus-svg" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="8.2" />
        <circle cx="9.2" cy="10.4" r="0.9" fill="currentColor" stroke="none" />
        <circle cx="14.8" cy="10.4" r="0.9" fill="currentColor" stroke="none" />
        <path d="M9.3 14.3c.8 1 1.7 1.4 2.7 1.4s1.9-.4 2.7-1.4" />
      </svg>
    );
  if (id === "single_person")
    return (
      <svg className="camera-focus-svg" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="8.2" r="3.4" />
        <path d="M5.5 19.2c.8-3.2 3.3-5 6.5-5s5.7 1.8 6.5 5" />
      </svg>
    );
  if (id === "face_in_frame")
    return (
      <svg className="camera-focus-svg" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4.5 8.5V6a1.5 1.5 0 0 1 1.5-1.5h2.5M15.5 4.5H18A1.5 1.5 0 0 1 19.5 6v2.5M19.5 15.5V18a1.5 1.5 0 0 1-1.5 1.5h-2.5M8.5 19.5H6A1.5 1.5 0 0 1 4.5 18v-2.5" />
        <circle cx="12" cy="10.5" r="2.6" />
        <path d="M8.4 16.4c.7-1.7 2-2.6 3.6-2.6s2.9.9 3.6 2.6" />
      </svg>
    );
  return (
    <svg className="camera-focus-svg" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="4.5" y="5.5" width="15" height="13" rx="2.5" />
      <path d="M7.5 15.2 10.6 12l2.4 2.3 2.1-2 1.8 1.9" />
      <circle cx="15.2" cy="9.2" r="1.1" fill="currentColor" stroke="none" />
    </svg>
  );
}

function StagePhoto({ scope: s, phase }) {
  const scanning = phase === "checking";
  return (
    <figure className="camera-stage-photo" data-phase={phase}>
      <img src={s.sourceURL || undefined} alt="本次制作的原照片" />
      {scanning && (
        <span className="camera-task-scan-overlay" aria-hidden="true">
          <span className="camera-task-scan-beam" />
        </span>
      )}
    </figure>
  );
}

function FailurePhoto({ scope: s }) {
  return (
    <figure className="camera-task-thumbnail">
      <img src={s.sourceURL || undefined} alt="本次制作的原照片" />
    </figure>
  );
}

function StepTrack({ checks, activeIndex }) {
  if (!checks?.length) return null;
  return (
    <ol className="camera-step-track" aria-label="照片检测进度">
      {checks.map((item, idx) => (
        <li
          key={item.id}
          data-status={item.status}
          data-active={idx === activeIndex ? "true" : undefined}
        />
      ))}
    </ol>
  );
}

export function resolveActiveIndex(detection) {
  const checks = detection?.checks || [];
  if (!checks.length) return 0;
  if (
    Number.isInteger(detection?.activeIndex) &&
    detection.activeIndex >= 0 &&
    detection.activeIndex < checks.length
  )
    return detection.activeIndex;
  const checkingIdx = checks.findIndex((item) => item.status === "checking");
  if (checkingIdx >= 0) return checkingIdx;
  const issueIdx = checks.findIndex((item) =>
    ["failed", "warning"].includes(item.status),
  );
  if (issueIdx >= 0) return issueIdx;
  return checks.length - 1;
}

export default function CameraTaskSheet({ scope: s }) {
  if (s.page !== "camera" || !s.taskSheet || s.inlineConfirmationProgress)
    return null;
  const makingFailed = s.panel === "makingFailure";
  const knownMakingFailure = ["photo", "service"].includes(
    s.draft?.failureKind,
  );
  const serviceUnavailable = makingFailed && s.draft?.failureKind !== "photo";
  const checking = !makingFailed && s.detection?.status === "checking";
  const passed = !makingFailed && s.detection?.status === "passed";
  const warning = !makingFailed && s.detection?.status === "warning";
  const error = !makingFailed && s.detection?.status === "error";
  const checkFailed = !makingFailed && s.detection?.status === "failed";
  const failure = makingFailed || checkFailed;
  const phase = makingFailed
    ? "making-failure"
    : checking
      ? "checking"
      : passed
        ? "passed"
        : warning
          ? "warning"
          : error
            ? "error"
            : "failed";
  const title = makingFailed
    ? serviceUnavailable
      ? "暂时无法制作"
      : "制作失败"
    : checking
      ? "正在检测照片"
      : passed
        ? "检测通过"
        : warning
          ? "背景较杂乱"
          : error
            ? "检测暂未完成"
            : "检测未通过";
  const reasons = makingFailed
    ? [
        (!knownMakingFailure
          ? "本次制作未完成，请稍后再试。"
          : s.draft?.failureReason) ||
          (serviceUnavailable
            ? "制作服务暂时不可用，请稍后再试。"
            : "本次制作未完成，请返回后调整照片。"),
      ]
    : error
      ? s.detection?.reasons || []
      : [];
  const retainedInReason = reasons.some((reason) =>
    reason.includes("原照片和设置已保留"),
  );

  const checks = s.detection?.checks || [];
  const activeIndex = resolveActiveIndex(s.detection);
  const activeCheck = checks[activeIndex] || null;
  const activeStatus = error
    ? "unknown"
    : activeCheck?.status || (passed ? "passed" : checking ? "checking" : "failed");
  const statusBadgeText =
    activeStatus === "passed"
      ? "通过"
      : activeStatus === "failed"
        ? "未通过"
        : activeStatus === "warning"
          ? "背景较杂乱"
          : activeStatus === "checking"
            ? "检测中"
            : "未完成";
  const replaceLabel = s.confirmationReplaceLabel || "重新选择";
  const focusNote = error
    ? reasons[0] || "本地检测出现异常，请重新检测。"
    : passed
      ? "全部检测已通过，即将开始制作"
      : activeStatus === "passed"
        ? "已通过，继续检测下一项"
        : warning
          ? activeCheck?.note || "照片效果可能不好，建议更换"
          : checkFailed
            ? activeCheck?.note || "当前照片不符合制作要求，请更换照片后重试"
            : activeCheck?.checkingNote || "正在检测当前项目";

  return (
    <div
      className="camera-task-overlay"
      onKeyDown={(event) => s.trapFocus(event)}
      onClick={(event) => {
        if (event.target === event.currentTarget && !checking && !passed)
          s.closeTaskSheet();
      }}
    >
      <View
        as="section"
        scope={s}
        refName="cameraTaskDialog"
        className="camera-task-sheet ui-sheet"
        data-phase={phase}
        data-failure={failure ? "true" : undefined}
        data-warning={warning ? "true" : undefined}
        role={checking || passed ? "dialog" : "alertdialog"}
        aria-modal="true"
        aria-labelledby="camera-task-title"
        aria-describedby={
          makingFailed
            ? "camera-task-description camera-task-failure-reasons"
            : "camera-task-description"
        }
        tabIndex={-1}
      >
        <span className="sheet-handle" aria-hidden="true" />
        <header className="ui-sheet-header">
          {makingFailed && (
            <svg
              className="camera-task-status-icon"
              aria-hidden="true"
              viewBox="0 0 24 24"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="m9 9 6 6m0-6-6 6" />
            </svg>
          )}
          <h2 id="camera-task-title">{title}</h2>
          {!checking && !passed && (
            <button
              type="button"
              aria-label="关闭提示"
              onClick={() => s.closeTaskSheet()}
            >
              <svg aria-hidden="true" viewBox="0 0 24 24">
                <path d="m6 6 12 12M18 6 6 18" />
              </svg>
            </button>
          )}
        </header>
        <div className="ui-sheet-body">
          {makingFailed ? (
            <>
              <div className="camera-task-failure-result">
                <p id="camera-task-description">
                  {serviceUnavailable
                    ? "请稍后重新开始，无需更换照片。"
                    : "本次未能完成证件照制作。"}
                </p>
                <div id="camera-task-failure-reasons" data-i18n-dynamic="true">
                  {reasons.map((reason, index) => (
                    <p key={index}>{reason}</p>
                  ))}
                </div>
              </div>
              <div className="camera-task-failure-support">
                <div className="camera-task-overview">
                  <FailurePhoto scope={s} />
                  <div>
                    <h3>本次照片</h3>
                    <p>
                      {retainedInReason
                        ? serviceUnavailable
                          ? "返回后可重新开始。"
                          : "返回后可调整或重新开始。"
                        : "原照片和设置已保留。"}
                    </p>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="camera-step-body">
              <StagePhoto scope={s} phase={phase} />
              <StepTrack checks={checks} activeIndex={activeIndex} />
              <section
                key={activeCheck?.id || phase}
                className="camera-focus-card"
                data-status={activeStatus}
                aria-label="当前照片检测项"
              >
                <span
                  className="camera-focus-icon"
                  data-status={activeStatus}
                  aria-hidden="true"
                >
                  <CheckItemIcon id={activeCheck?.id || "face_detected"} />
                </span>
                <div className="camera-focus-main">
                  <div className="camera-focus-head">
                    <strong data-i18n-dynamic={error ? undefined : "true"}>
                      {error
                        ? "本地照片检测"
                        : activeCheck?.label || "照片检测"}
                    </strong>
                    <span
                      className="camera-focus-status"
                      data-status={activeStatus}
                    >
                      {statusBadgeText}
                    </span>
                  </div>
                  <p
                    id="camera-task-description"
                    className="camera-focus-note"
                    role={checking ? "status" : undefined}
                    data-i18n-dynamic={error ? "true" : undefined}
                  >
                    {focusNote}
                  </p>
                </div>
              </section>
            </div>
          )}
        </div>
        {!checking && !passed && (
          <footer className="ui-sheet-footer camera-task-actions">
            {warning ? (
              <div className="camera-task-actions-pair">
                <button
                  type="button"
                  className="camera-task-secondary"
                  onClick={() => s.continueAfterDetectionWarning()}
                >
                  仍继续制作
                </button>
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => s.replacePhotoFromDetection()}
                >
                  {replaceLabel}
                </button>
              </div>
            ) : error ? (
              <div className="camera-task-actions-pair">
                <button
                  type="button"
                  className="camera-task-secondary"
                  onClick={() => s.closeTaskSheet()}
                >
                  返回调整
                </button>
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => s.processDraft()}
                >
                  重新检测
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="primary-button"
                onClick={() => s.closeTaskSheet()}
              >
                {serviceUnavailable ? "返回" : "返回调整"}
              </button>
            )}
          </footer>
        )}
      </View>
    </div>
  );
}
