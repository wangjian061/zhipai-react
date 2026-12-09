import React, { useLayoutEffect, useRef, useState } from "react";
import "../styles/camera-confirmation.css";

export const CAMERA_CAPTURE_GUIDE_STEPS = [
  {
    step: 1,
    target: ".camera-spec-capsule",
    placement: "below",
    padding: 6,
    radius: 999,
    title: "选择证件照尺寸",
    description: "点击这里可原地切换一寸、二寸、驾驶证等规格，取景框比例会同步变化。",
    actionLabel: "知道了",
  },
  {
    step: 2,
    target: ".camera-hud-color-pill",
    placement: "above",
    padding: 6,
    radius: 999,
    title: "确定背景底色",
    description: "点选当前规格支持的背景颜色，拍前选定或拍后微调都可以。",
    actionLabel: "知道了",
  },
  {
    step: 3,
    target: ".capture-frame-box",
    placement: "bottom",
    padding: 6,
    radius: 14,
    title: "对齐人像尺寸框",
    description: "拍摄时请让人像头肩落在当前尺寸框比例内，确认后再开始制作。",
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
          <div className="capture-guide-progress" aria-label={`第 ${current.step} 步，共 3 步`}>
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
