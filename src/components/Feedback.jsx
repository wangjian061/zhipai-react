import React, { useLayoutEffect, useRef } from "react";
import { Portal } from "../runtime/components.jsx";

const actionBars = [
  ".tabbar",
  ".camera-stage-actions",
  ".collection-scan-actions",
  ".print-footer",
  ".tool-footer",
  ".album-actions.manage-actions",
  ".document-viewer-actions",
  ".archive-holder-actions",
  ".ui-sheet-footer",
  ".collection-support-actions",
  ".archive-holder-fab",
].join(",");

function ToastMessage({ message, sheet, tone = "neutral" }) {
  const toast = useRef(null);
  useLayoutEffect(() => {
    const node = toast.current;
    const frame = node.offsetParent;
    if (!frame) return;
    const viewport = window.visualViewport;
    const scope = sheet
      ? node.closest(".ui-sheet") || frame
      : frame.closest(".app-viewport") || frame;
    const anchors = [...scope.querySelectorAll(actionBars)];
    const update = () => {
      const bounds = frame.getBoundingClientRect();
      const scale =
        (frame.offsetHeight && bounds.height / frame.offsetHeight) || 1;
      const viewportEnd = viewport
        ? viewport.offsetTop + viewport.height
        : window.innerHeight;
      let end = Math.min(bounds.bottom, viewportEnd);
      for (const bar of anchors) {
        if (!bar.getClientRects().length || bar.closest("[inert],[hidden]"))
          continue;
        const rect = bar.getBoundingClientRect();
        if (rect.top >= bounds.top && rect.bottom <= bounds.bottom + 1)
          end = Math.min(end, rect.top);
      }
      node.style.setProperty(
        "--toast-reserved",
        Math.max(0, (bounds.bottom - end) / scale) + "px",
      );
    };
    node.hidden = false;
    update();
    const textEl =
      node.querySelector(".feedback-toast-text") || node.firstElementChild;
    const isMulti = textEl ? textEl.offsetHeight > 24 : false;
    node.dataset.multiline = isMulti ? "true" : "false";
    const observer =
      typeof ResizeObserver === "function" ? new ResizeObserver(update) : null;
    observer?.observe(frame);
    for (const anchor of anchors) observer?.observe(anchor);
    viewport?.addEventListener("resize", update);
    viewport?.addEventListener("scroll", update);
    const duration = isMulti ? 3000 : 2000;
    const timeout = setTimeout(() => {
      node.hidden = true;
    }, duration);
    return () => {
      clearTimeout(timeout);
      observer?.disconnect();
      viewport?.removeEventListener("resize", update);
      viewport?.removeEventListener("scroll", update);
    };
  }, [message, sheet, tone]);
  return (
    <div
      className="feedback-toast"
      data-tone={tone}
      ref={toast}
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      {tone === "success" && (
        <span
          className="feedback-toast-icon"
          data-tone="success"
          aria-hidden="true"
        >
          <svg
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M2.6 8.4 6 11.8 13.4 4.2" />
          </svg>
        </span>
      )}
      {tone === "warning" && (
        <span
          className="feedback-toast-icon"
          data-tone="warning"
          aria-hidden="true"
        >
          <svg
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <path d="M8 2.6v6.6" />
            <circle cx="8" cy="13" r="1" fill="currentColor" stroke="none" />
          </svg>
        </span>
      )}
      <span className="feedback-toast-text">{message}</span>
    </div>
  );
}

export function FeedbackToast({ message, sheet = false, tone = "neutral" }) {
  if (!message) return null;
  if (sheet) return <ToastMessage message={message} sheet tone={tone} />;
  return (
    <Portal target="#toast-layer">
      <ToastMessage message={message} tone={tone} />
    </Portal>
  );
}

export function ModuleFeedback({ title, children, tone = "info" }) {
  return (
    <div className="feedback-module" data-tone={tone} role="status">
      <strong>{title}</strong>
      {children && <p>{children}</p>}
    </div>
  );
}
