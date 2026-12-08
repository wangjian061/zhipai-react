import React from "react";
import { specificationDimensions } from "../domain/photo-specifications.js";
import "../styles/camera-confirmation.css";

export default function CameraViewfinderFrame({
  spec,
  cameraReady = false,
  hasBottomColors = true,
}) {
  if (!spec || !spec.width || !spec.height) return null;
  const ratio = Number((spec.width / spec.height).toFixed(4));
  const dimText = specificationDimensions(spec);
  return (
    <div
      className="capture-frame-stage"
      data-ready={cameraReady || undefined}
      data-with-colors={hasBottomColors || undefined}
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
        </svg>
        <span className="capture-frame-badge">
          <strong data-i18n-dynamic="true">{spec.name}</strong>
          <span>{dimText}</span>
        </span>
      </div>
    </div>
  );
}
