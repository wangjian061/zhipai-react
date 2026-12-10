import React from "react";
import SharedSheet from "./SharedSheet.jsx";
import CameraConfirmationSettings from "./CameraConfirmationSettings.jsx";
import {
  specificationBackgrounds,
  specificationDimensions,
} from "../domain/photo-specifications.js";
import "../styles/camera-confirmation.css";

function isPaleSwatch(value) {
  return value === "#ffffff" || value === "transparent" || value === "#d5d9e0";
}

export default function CameraSpecSheet({ scope: s }) {
  if (s.page !== "camera" || s.panel !== "spec") return null;
  const isCapture = s.step === "capture";
  const activeId = isCapture ? s.captureSpec.id : s.spec.id;
  const bgState = isCapture
    ? s.captureBackgroundState
    : s.confirmationBackgroundState;
  const canConfigure = isCapture
    ? s.canConfigureCapture
    : s.canConfigureConfirmation;
  const onBackground = (value) =>
    isCapture
      ? s.setCaptureBackground(value)
      : s.setConfirmationBackground(value);
  return (
    <SharedSheet
      opened
      target={null}
      id="camera-spec-sheet-title"
      title="选择规格与底色"
      subtitle="切换后同步更新取景尺寸框与背景底色"
      closeLabel="关闭规格选择"
      className="camera-spec-sheet"
      dialogRef={(node) => {
        s.$refs.cameraDialog = node;
      }}
      busy={s.busy}
      onClose={() => s.closePanel()}
      footer={
        <button
          type="button"
          className="primary-button camera-spec-sheet-done"
          disabled={s.busy}
          onClick={() => s.closePanel()}
        >
          完成
        </button>
      }
    >
      {bgState && (
        <div className="camera-spec-sheet-colors">
          <CameraConfirmationSettings
            colors={bgState.colors}
            background={bgState.background}
            backgroundMessage={bgState.message}
            disabled={!canConfigure}
            surface="task"
            onBackground={onBackground}
          />
        </div>
      )}
      <div
        className="camera-spec-sheet-grid"
        role="listbox"
        aria-label="证件照规格列表"
      >
        {s.specs.map((item) => {
          const selected = item.id === activeId;
          const colors = specificationBackgrounds(item.id, s.specs, s.colors);
          const dimText = specificationDimensions(item);
          return (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={selected}
              className="camera-spec-tile"
              data-selected={selected || undefined}
              disabled={s.busy}
              onClick={() => s.selectSpecFromSheet(item.id)}
            >
              <span className="camera-spec-tile-head">
                <strong data-i18n-dynamic="true">{item.name}</strong>
                {selected ? (
                  <span className="camera-spec-tile-check" aria-hidden="true">
                    <svg viewBox="0 0 16 16">
                      <path d="M3.5 8.5 6.5 11.5 12.5 5" />
                    </svg>
                  </span>
                ) : (
                  <span
                    className="camera-spec-ratio-glyph"
                    style={{ aspectRatio: `${item.width} / ${item.height}` }}
                    aria-hidden="true"
                  />
                )}
              </span>
              <span className="camera-spec-tile-dim">{dimText}</span>
              <span className="camera-spec-tile-colors">
                <span className="camera-spec-tile-dots" aria-hidden="true">
                  {colors.map((color) => (
                    <i
                      key={color.id}
                      data-pale={isPaleSwatch(color.value) || undefined}
                      style={{
                        backgroundColor:
                          color.value === "transparent"
                            ? "transparent"
                            : color.value,
                      }}
                    />
                  ))}
                </span>
                <span className="camera-spec-tile-color-text">
                  {colors.length === 1
                    ? `仅${colors[0].name}`
                    : `${colors.length} 色可选`}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      {s.error && (
        <p className="camera-error" role="alert">
          {s.error}
        </p>
      )}
    </SharedSheet>
  );
}
