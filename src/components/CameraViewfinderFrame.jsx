import React from "react";
import { specificationDimensions } from "../domain/photo-specifications.js";
import "../styles/camera-confirmation.css";

export default function CameraViewfinderFrame({
  spec,
  cameraReady = false,
  hasBottomColors = true,
  liveStatus,
  inline = false,
  showBadge = true,
}) {
  if (!spec || !spec.width || !spec.height) return null;
  const ratio = Number((spec.width / spec.height).toFixed(4));
  const dimText = specificationDimensions(spec);
  return (
    <div
      className={"capture-frame-stage" + (inline ? " is-inline" : "")}
      data-ready={cameraReady || undefined}
      data-with-colors={hasBottomColors || undefined}
      data-live-status={liveStatus || undefined}
      aria-hidden="true"
    >
      <div
        className="capture-frame-box"
        data-spec-id={spec.id}
        style={{ "--frame-ratio": String(ratio) }}
      >
        <span className="capture-frame-corner is-tl" />
        <span className="capture-frame-corner is-tr" />
        <span className="capture-frame-corner is-bl" />
        <span className="capture-frame-corner is-br" />
        <svg
          className="capture-frame-guides"
          viewBox="0 0 100 140"
          preserveAspectRatio="xMidYMid meet"
        >
          {inline ? (
            <>
              {/* Top headroom reference line & center axis */}
              <line className="capture-frame-axis" x1="50" y1="8" x2="50" y2="15" />
              <line
                className="capture-frame-headroom"
                x1="34"
                y1="16"
                x2="66"
                y2="16"
              />
              {/* Eye-level horizontal alignment ticks */}
              <line className="capture-frame-tick" x1="12" y1="45" x2="20" y2="45" />
              <line className="capture-frame-tick" x1="80" y1="45" x2="88" y2="45" />
              {/* Clean head-only positioning oval (no neck or shoulders) */}
              <path
                className="capture-frame-contour"
                d="M50 18 C37.5 18 30.5 28.5 30.5 45.5 C30.5 62.5 38.5 75 50 75 C61.5 75 69.5 62.5 69.5 45.5 C69.5 28.5 62.5 18 50 18 Z"
              />
            </>
          ) : (
            <>
              <line className="capture-frame-axis" x1="50" y1="6" x2="50" y2="14" />
              <line
                className="capture-frame-headroom"
                x1="14"
                y1="15"
                x2="86"
                y2="15"
              />
              <line className="capture-frame-tick" x1="10" y1="53" x2="18" y2="53" />
              <line className="capture-frame-tick" x1="82" y1="53" x2="90" y2="53" />
              <path
                className="capture-frame-contour"
                d="M50 22 C36 22 29 33 29 48 C29 63 37 74 50 74 C63 74 71 63 71 48 C71 33 64 22 50 22 Z"
              />
              <path
                className="capture-frame-contour"
                d="M12 118 C15 95 29 86 50 86 C71 86 85 95 88 118"
              />
            </>
          )}
        </svg>
        {showBadge && (
          <span className="capture-frame-badge">
            <strong data-i18n-dynamic="true">{spec.name}</strong>
            <span>{dimText}</span>
          </span>
        )}
      </div>
    </div>
  );
}
