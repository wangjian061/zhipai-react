import React, { useLayoutEffect, useRef, useState } from "react";
import "../styles/camera-confirmation.css";

export const CAMERA_CAPTURE_GUIDE_STEPS = [
  {
    step: 1,
    target: ".capture-selection-bar",
    placement: "above",
    padding: 6,
    radius: 14,
    title: "选择规格与底色",
    description: "点击下方尺寸与底色栏，可在抽屉内一站切换规格和背景颜色，取景框比例会同步更新。",
    actionLabel: "知道了",
  },
  {
    step: 2,
    target: ".capture-viewport-box",
    placement: "bottom",
    padding: 6,
    radius: 12,
    title: "对齐人像取景框",
    description: "拍摄时请将头肩对齐取景框内，系统会实时检测人脸与构图，无异常提示即可按下快门。",
    actionLabel: "知道了，开始拍摄",
  },
];

export default function CameraCaptureGuide({ scope: s }) {
  const overlayRef = useRef(null);
  const [spot, setSpot] = useState(null);
  const active = !!s.showCaptureGuide;
  const stepIndex = Math.min(
    Math.max(Number(s.captureGuideStep || 1), 1),
    CAMERA_CAPTURE_GUIDE_STEPS.length,
  );
  const current = CAMERA_CAPTURE_GUIDE_STEPS[stepIndex - 1];

  useLayoutEffect(() => {
    if (!active || !current) return;
    const overlay = overlayRef.current;
    const host = overlay?.parentElement;
    if (!host) return;
    const measure = () => {
      const target = host.querySelector(current.target);
      if (!target) {
        setSpot(null);
        return;
      }
      const hostRect = host.getBoundingClientRect();
      const targetRect = target.getBoundingClientRect();
      if (!hostRect.width || !hostRect.height || !targetRect.width || !targetRect.height) {
        setSpot(null);
        return;
      }
      const scaleX = host.offsetWidth ? hostRect.width / host.offsetWidth : 1;
      const scaleY = host.offsetHeight ? hostRect.height / host.offsetHeight : 1;
      const pad = current.padding;
      const left = Math.max(6, (targetRect.left - hostRect.left) / scaleX - pad);
      const top = Math.max(6, (targetRect.top - hostRect.top) / scaleY - pad);
      const width = Math.min(
        host.offsetWidth - left - 6,
        targetRect.width / scaleX + pad * 2,
      );
      const height = Math.min(
        host.offsetHeight - top - 6,
        targetRect.height / scaleY + pad * 2,
      );
      setSpot({
        left: Math.round(left),
        top: Math.round(top),
        width: Math.round(width),
        height: Math.round(height),
        hostHeight: host.offsetHeight,
      });
    };
    measure();
    const observer =
      typeof ResizeObserver === "function" ? new ResizeObserver(measure) : null;
    observer?.observe(host);
    const targetEl = host.querySelector(current.target);
    if (targetEl) observer?.observe(targetEl);
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [active, current?.target, current?.padding, s.captureSpec?.id]);

  React.useEffect(() => {
    if (active) {
      overlayRef.current?.focus({ preventScroll: true });
    }
  }, [active, current?.step]);

  if (!active || !current) return null;

  const popoverStyle = {};
  if (spot) {
    if (current.placement === "below") {
      popoverStyle.top = `${spot.top + spot.height + 14}px`;
    } else if (current.placement === "above") {
      popoverStyle.bottom = `${Math.max(16, spot.hostHeight - spot.top + 14)}px`;
    } else {
      const spaceBelow = spot.hostHeight - (spot.top + spot.height);
      if (spaceBelow >= 228) {
        popoverStyle.top = `${spot.top + spot.height + 14}px`;
      } else {
        popoverStyle.bottom = "24px";
      }
    }
  }

  return (
    <div
      ref={overlayRef}
      className="capture-guide-overlay"
      data-step={current.step}
      role="dialog"
      aria-modal="true"
      aria-labelledby="capture-guide-title"
      aria-describedby="capture-guide-description"
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          s.skipCaptureGuide();
        }
      }}
    >
      {spot ? (
        <div
          className="capture-guide-spotlight"
          aria-hidden="true"
          style={{
            left: `${spot.left}px`,
            top: `${spot.top}px`,
            width: `${spot.width}px`,
            height: `${spot.height}px`,
            borderRadius: `${current.radius}px`,
          }}
        />
      ) : (
        <div className="capture-guide-scrim" aria-hidden="true" />
      )}
      <section
        className="capture-guide-popover"
        data-placement={current.placement}
        style={popoverStyle}
      >
        <div className="capture-guide-head">
          <div
            className="capture-guide-progress"
            aria-label={`第 ${current.step} 步，共 ${CAMERA_CAPTURE_GUIDE_STEPS.length} 步`}
          >
            <span className="capture-guide-dots" aria-hidden="true">
              {CAMERA_CAPTURE_GUIDE_STEPS.map((item) => (
                <i
                  key={item.step}
                  data-active={item.step === current.step || undefined}
                  data-done={item.step < current.step || undefined}
                />
              ))}
            </span>
            <span className="capture-guide-count">
              {current.step} / {CAMERA_CAPTURE_GUIDE_STEPS.length}
            </span>
          </div>
          <button
            type="button"
            className="capture-guide-skip"
            onClick={() => s.skipCaptureGuide()}
          >
            跳过
          </button>
        </div>
        <h2 id="capture-guide-title">{current.title}</h2>
        <p id="capture-guide-description">{current.description}</p>
        <footer className="capture-guide-actions">
          {current.step > 1 ? (
            <button
              type="button"
              className="capture-guide-prev"
              onClick={() => s.prevCaptureGuideStep()}
            >
              上一步
            </button>
          ) : (
            <span aria-hidden="true" />
          )}
          <button
            type="button"
            className="primary-button capture-guide-next"
            onClick={() => s.nextCaptureGuideStep()}
          >
            {current.actionLabel}
          </button>
        </footer>
      </section>
    </div>
  );
}
