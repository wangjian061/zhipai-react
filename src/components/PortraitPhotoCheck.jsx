import React, { useState } from "react";
import "../styles/portrait-photo-check.css";

export default function PortraitCheckStatus({
  check,
  repair = false,
  onReasons,
  onRetry,
  onReplace,
}) {
  if (check.status === "passed") return null;
  const title = {
    idle: "待检查照片",
    checking: "正在检查照片",
    awaiting: "待确认检查结果",
    warning: "背景较杂乱",
    rejected: repair ? "照片不符合精修要求" : "照片不符合证件照要求",
    error: "照片检查未完成",
  }[check.status];
  const subtitle =
    check.status === "warning"
      ? check.reasons?.[0]?.message || "照片效果可能不好，建议更换"
      : check.status === "error"
        ? check.reasons?.[0]?.message || "照片检查未完成，请重试"
        : repair
          ? "请选择清晰的单人正面人像"
          : "仅支持单人正面、人脸完整的人像照片";
  return (
    <section
      className={"portrait-check-status " + check.status}
      role="status"
      aria-live="polite"
    >
      <span className="portrait-check-mark" aria-hidden="true">
        !
      </span>
      <div>
        <strong>{title}</strong>
        <p>{subtitle}</p>
      </div>
      {check.status === "warning" && onReplace && (
        <button type="button" onClick={onReplace}>
          更换照片
        </button>
      )}
      {check.status === "rejected" && (
        <button type="button" onClick={onReasons}>
          查看原因
        </button>
      )}
      {check.status === "error" && (
        <button type="button" onClick={onRetry}>
          重新检查
        </button>
      )}
    </section>
  );
}

export function PortraitCheckPanel({
  panel,
  check,
  repair = false,
  onChoose,
  onClose,
  closeLabel = "返回选照片",
}) {
  const [reason, setReason] = useState("no_face");
  if (panel === "portraitOutcome")
    return (
      <div
        className="ui-sheet-panel portrait-check-panel"
        data-i18n-dynamic="true"
      >
        <div className="ui-sheet-body">
          <span className="portrait-demo-label">原型演示</span>
          <h3>选择照片检查结果</h3>
          <p>本原型不执行真实识别，请选择一种结果预览后续流程。</p>
          <div className="portrait-demo-choices">
            <button type="button" onClick={() => onChoose("passed")}>
              <strong>全部通过</strong>
              <span>
                {repair
                  ? "清晰的单人正面人像，可继续精修"
                  : "4 项检测均符合要求，可继续当前操作"}
              </span>
            </button>
            {!repair && (
              <button
                type="button"
                onClick={() => onChoose("warning", "background")}
              >
                <strong>仅背景杂乱（可继续）</strong>
                <span>仅提示照片效果可能不好，不阻断当前操作</span>
              </button>
            )}
            <label>
              硬驳回原因（前 3 项不满足直接驳回）
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              >
                <option value="no_face">1. 未检测到人脸</option>
                <option value="multiple_faces">2. 画面中包含多人</option>
                <option value="face_out_of_frame">
                  3. 人脸未完整处于照片范围内
                </option>
              </select>
            </label>
            <button
              type="button"
              onClick={() => onChoose("rejected", reason)}
            >
              <strong>不符合要求 · 直接驳回</strong>
              <span>停止当前操作，可查看原因并重新选图</span>
            </button>
          </div>
          <button
            type="button"
            className="portrait-demo-error"
            onClick={() => onChoose("error")}
          >
            模拟检查异常
          </button>
        </div>
      </div>
    );
  if (panel !== "portrait") return null;
  return (
    <div className="ui-sheet-panel portrait-check-panel">
      <div className="ui-sheet-body">
        <h3>{repair ? "请重新选择人像照片" : "请重新选择人像证件照"}</h3>
        <ul>
          {check.reasons.map((r) => (
            <li key={r.code}>{r.message}</li>
          ))}
        </ul>
        <p>
          {repair
            ? "请选择单人、正面、人脸完整清晰的照片。"
            : "请选择单人、正面且人脸完整的照片，通过检查后继续操作。"}
        </p>
      </div>
      <footer className="ui-sheet-footer">
        <button type="button" className="tool-primary" onClick={onClose}>
          {closeLabel}
        </button>
      </footer>
    </div>
  );
}

export { PortraitCheckStatus };
