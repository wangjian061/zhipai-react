import React from "react";
import "../styles/photo-selection.css";
import "../styles/camera-confirmation.css";

function shortColorLabel(name) {
  if (!name) return "";
  if (name.endsWith("色")) return name.slice(0, -1) + "底";
  return name;
}

export default function CameraConfirmationSettings({
  colors = [],
  background,
  backgroundMessage,
  disabled,
  locked,
  surface = "hud",
  onBackground,
}) {
  if (locked) {
    return (
      <p className="camera-confirm-locked" data-surface={surface}>
        采集规格由项目统一设置
      </p>
    );
  }
  const activeColor = colors.find((color) => color.value === background);
  const isTask = surface === "task";
  return (
    <section
      className={
        "camera-confirm-settings " +
        (isTask ? "camera-task-colors" : "camera-hud-colors")
      }
      data-surface={surface}
      aria-label="背景颜色设置"
    >
      <fieldset disabled={disabled}>
        <legend className="sr-only">背景颜色</legend>
        {colors.length > 0 && (
          <div className={isTask ? "camera-task-color-row" : "camera-hud-color-pill"}>
            {isTask && <span className="camera-confirm-row-label">背景底色</span>}
            <div className="camera-confirm-colors" role="group" aria-label="背景颜色">
              {colors.map((color) => {
                const selected = background === color.value;
                const lightSwatch = ["#ffffff", "#d5d9e0", "transparent"].includes(
                  color.value,
                );
                return (
                  <button
                    key={color.value}
                    type="button"
                    aria-pressed={selected}
                    aria-label={color.name}
                    title={color.name}
                    onClick={() => onBackground?.(color.value)}
                  >
                    <span
                      className={
                        "camera-confirm-swatch" +
                        (color.value === "transparent" ? " transparent-frame" : "")
                      }
                      style={{
                        backgroundColor: color.value,
                        color: lightSwatch ? "var(--brand-blue)" : "#fff",
                        "--swatch-glow":
                          color.value === "transparent"
                            ? "rgb(255 255 255 / 45%)"
                            : color.value,
                      }}
                    >
                      {selected && (
                        <svg viewBox="0 0 16 16" aria-hidden="true">
                          <path d="m4 8 2.5 2.5L12 5" />
                        </svg>
                      )}
                    </span>
                    <span className="sr-only">{color.name}</span>
                  </button>
                );
              })}
            </div>
            {!isTask && <span className="camera-hud-color-sep" aria-hidden="true" />}
            <span className="camera-hud-color-name">
              {activeColor ? shortColorLabel(activeColor.name) : "选底色"}
            </span>
          </div>
        )}
        {backgroundMessage && (
          <p className="camera-confirm-color-note" role="status">
            {backgroundMessage}
          </p>
        )}
      </fieldset>
    </section>
  );
}
