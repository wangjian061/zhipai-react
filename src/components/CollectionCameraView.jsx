import React from "react";
import { View } from "../runtime/components.jsx";
import "../styles/collection-camera.css";

function GuidanceStatusIcon({ tone }) {
  if (tone === "passed") {
    return (
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <path d="M4.5 10.4 8.2 14l7.3-7.6" />
      </svg>
    );
  }
  if (tone === "danger") {
    return (
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <circle cx="10" cy="10" r="7.5" />
        <path d="M10 6.5v4.2" />
        <circle cx="10" cy="13.8" r="0.9" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path d="M10 3.2 17.4 16H2.6L10 3.2Z" />
      <path d="M10 8v3.6" />
      <circle cx="10" cy="13.8" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  );
}

export default function CollectionCameraView({ scope: s }) {
  const isFrontAuto = s.guidedLens === "front";
  const rule = s.collectionRule;
  const passed = s.framingState === "ready" || rule?.ruleCode === "passed";
  const tone = !s.cameraReady
    ? "idle"
    : passed
      ? "passed"
      : rule?.tone || "warning";
  const bannerTitle = !s.cameraReady
    ? "等待开启相机"
    : s.framingState === "demo"
      ? "当前设备未提供人脸检测"
      : rule?.displayText || "请将正脸置于画面中央";
  const bannerDetail = !s.cameraReady
    ? "开启相机后自动实时检测并语音引导"
    : s.framingState === "demo"
      ? "可直接点击演示通过继续流程"
      : rule?.detail || "面向镜头，露出完整五官";
  const promptVideo = s.collectionPromptVideo;
  const countdown = s.collectionCountdown;
  const automaticTitle =
    countdown !== null
      ? `${countdown}秒后自动拍摄`
      : s.captureBusy
        ? "请保持不动"
        : passed
          ? "检测通过"
          : "等待检测通过";
  const manualTitle = passed ? "拍摄当前通过帧" : "等待检测通过";

  return (
    <div className="collection-ios-camera" data-ready={s.cameraReady || undefined}>
      <View
        as="video"
        scope={s}
        refName="liveVideo"
        className="live-camera-video"
        dynamicClass={{
          "front-lens": s.lens === "front",
        }}
        autoPlay={true}
        muted={true}
        playsInline={true}
        show={s.cameraReady}
        aria-label="相机取景"
      ></View>

      {s.cameraReady && (
        <>
          <div className="collection-ios-gradients" aria-hidden="true">
            <span className="collection-ios-grad-top" />
            <span className="collection-ios-grad-bottom" />
          </div>

          {/* Matches zhipai-ios DeliveryThresholdMaskOverlay + DeliveryCenterCrosshairOverlay */}
          <div className="collection-ios-guides" aria-hidden="true">
            <svg
              className="collection-ios-guide-svg"
              viewBox="0 0 390 844"
              preserveAspectRatio="xMidYMid slice"
            >
              {/* Center crosshair dashed lines + center dot */}
              <line
                className="collection-ios-crosshair"
                x1="195"
                y1="0"
                x2="195"
                y2="844"
              />
              <line
                className="collection-ios-crosshair"
                x1="0"
                y1="422"
                x2="390"
                y2="422"
              />
              <circle className="collection-ios-crosshair-dot" cx="195" cy="422" r="2.5" />

              {/* Head oval aligned to iOS faceWidthMaximum (~0.45) & headTopMargin (~0.05..0.16) */}
              <ellipse
                className="collection-ios-head-oval"
                cx="195"
                cy="296"
                rx="88"
                ry="121"
              />

              {/* Cyan left/right ear boundary vertical lines */}
              <line
                className="collection-ios-ear-line"
                x1="107"
                y1="175"
                x2="107"
                y2="417"
              />
              <line
                className="collection-ios-ear-line"
                x1="283"
                y1="175"
                x2="283"
                y2="417"
              />
              <text className="collection-ios-ear-label" x="112" y="189">
                左耳线
              </text>
              <text
                className="collection-ios-ear-label"
                x="278"
                y="189"
                textAnchor="end"
              >
                右耳线
              </text>
            </svg>
          </div>
        </>
      )}

      <header className="camera-hud-top collection-ios-header">
        <View
          as="button"
          scope={s}
          className="camera-hud-back camera-floating-back"
          refName="captureBack"
          aria-label="返回"
          events={[
            {
              type: "click",
              prevent: false,
              stop: false,
              self: false,
              passive: false,
              run: function (scope) {
                scope.back();
              },
            },
          ]}
        >
          <View as="svg" scope={s} aria-hidden="true" viewBox="0 0 24 24">
            <View as="use" scope={s} href="#i-chevron-left"></View>
          </View>
        </View>
        <span className="camera-hud-title-pill">项目采集</span>
        <div className="camera-hud-right">
          <button
            type="button"
            className="camera-hud-help collection-ios-voice-btn"
            aria-label={s.collectionVoiceEnabled ? "关闭语音引导" : "开启语音引导"}
            aria-pressed={s.collectionVoiceEnabled}
            onClick={() => s.toggleCollectionVoice()}
          >
            {s.collectionVoiceEnabled ? (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M11 5 6.5 9H3.5v6h3L11 19V5Z" />
                <path d="M15.5 8.8a4.5 4.5 0 0 1 0 6.4" />
                <path d="M18.4 6a8.2 8.2 0 0 1 0 12" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M11 5 6.5 9H3.5v6h3L11 19V5Z" />
                <path d="m16 9 5 6M21 9l-5 6" />
              </svg>
            )}
          </button>
        </div>
      </header>

      <View as="div" scope={s} className="camera-access" show={!s.cameraReady}>
        <View as="svg" scope={s} aria-hidden="true">
          <View as="use" scope={s} href="#i-camera"></View>
        </View>
        <View
          as="h1"
          scope={s}
          text={s.cameraStarting ? "正在开启相机" : "拍摄证件照"}
        ></View>
        <View
          as="p"
          scope={s}
          text={s.cameraError || "面向镜头，保持头部与肩部完整。"}
        ></View>
        <View
          as="button"
          scope={s}
          className="primary-button"
          disabled={s.cameraStarting}
          text={s.cameraStarting ? "等待相机权限…" : "开启相机"}
          events={[
            {
              type: "click",
              prevent: false,
              stop: false,
              self: false,
              passive: false,
              run: function (scope) {
                scope.startCamera();
              },
            },
          ]}
        ></View>
      </View>

      {s.cameraReady && (
        <div className="collection-ios-bottom">
          {/* Matches iOS DeliveryPromptVideoOverlay: 250×140.625 16:9 directly above guidance banner */}
          {promptVideo && (
            <div
              key={promptVideo.id}
              className="collection-ios-video-card"
              aria-label="动作示范视频"
            >
              <video
                src={promptVideo.url}
                autoPlay
                muted
                playsInline
                onEnded={() => s.finishCollectionPromptVideo(promptVideo.id)}
                onError={() => s.finishCollectionPromptVideo(promptVideo.id)}
              />
            </div>
          )}

          {/* Matches iOS DeliveryGuidanceBanner */}
          <div
            className="collection-ios-guidance"
            data-tone={tone}
            role="status"
            aria-live="polite"
          >
            <span className="collection-ios-guidance-icon" data-tone={tone}>
              <GuidanceStatusIcon tone={tone} />
            </span>
            <div className="collection-ios-guidance-copy">
              <strong>{bannerTitle}</strong>
              <span>{bannerDetail}</span>
            </div>
            {s.framingState === "demo" ? (
              <button
                type="button"
                className="collection-ios-demo-pill"
                onClick={() => s.demoFramingPass()}
              >
                演示通过
              </button>
            ) : s.canShowCollectionPromptVideo ? (
              <button
                type="button"
                className="collection-ios-demo-pill"
                onClick={() => s.showCollectionPromptVideo()}
              >
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M4.2 3.2 12.6 8l-8.4 4.8V3.2Z" fill="currentColor" />
                </svg>
                <span>看示范</span>
              </button>
            ) : (
              <span className="collection-ios-status-dot" data-tone={tone} aria-hidden="true" />
            )}
          </div>

          {/* Matches iOS DeliveryCaptureControl (automatic vs manual) */}
          {countdown === null &&
            (isFrontAuto ? (
              <div
                className="collection-ios-auto-bar"
                data-ready={passed || undefined}
              >
                <span className="collection-ios-auto-icon" aria-hidden="true">
                  {s.captureBusy ? (
                    <span className="collection-ios-spinner" />
                  ) : (
                    <svg viewBox="0 0 20 20">
                      <circle cx="10" cy="11" r="6.2" />
                      <path d="M10 8v3.2l2.1 1.4M7.8 2.8h4.4" />
                    </svg>
                  )}
                </span>
                <strong className="collection-ios-auto-title">{automaticTitle}</strong>
                <span className="collection-ios-auto-count">
                  {s.captureBusy ? "1/1" : "0/1"}
                </span>
              </div>
            ) : (
              <button
                type="button"
                className="collection-ios-manual-btn"
                data-ready={passed || undefined}
                disabled={!passed || s.busy || s.cameraStarting}
                onClick={() => s.capture()}
              >
                <svg className="collection-ios-manual-cam" viewBox="0 0 20 20" aria-hidden="true">
                  <path d="M3.2 6.8A1.8 1.8 0 0 1 5 5h1.6l1-1.5h4.8l1 1.5H15a1.8 1.8 0 0 1 1.8 1.8v7.4A1.8 1.8 0 0 1 15 16H5a1.8 1.8 0 0 1-1.8-1.8V6.8Z" />
                  <circle cx="10" cy="10.4" r="2.7" />
                </svg>
                <span>{manualTitle}</span>
                <svg className="collection-ios-manual-arrow" viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M3.5 8h9M9 4.5 12.5 8 9 11.5" />
                </svg>
              </button>
            ))}
        </div>
      )}

      {/* Matches iOS DeliveryCaptureCountdownOverlay */}
      {countdown !== null && (
        <div
          className="collection-ios-countdown"
          role="status"
          aria-live="assertive"
        >
          <span className="collection-ios-countdown-head">即将拍摄</span>
          <strong className="collection-ios-countdown-num">{countdown}</strong>
          <div className="collection-ios-countdown-bars" aria-hidden="true">
            {[0, 1, 2].map((index) => (
              <i
                key={index}
                data-active={index < 4 - countdown ? "true" : undefined}
              />
            ))}
          </div>
          <span className="collection-ios-countdown-sub">
            保持正视前方，放松肩膀
          </span>
        </div>
      )}
    </div>
  );
}
