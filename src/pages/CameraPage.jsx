import ToolNavigation from "../components/ToolNavigation.jsx";
import React from "react";
import { FeedbackToast } from "../components/Feedback.jsx";
import PriceText from "../components/PriceText.jsx";
import SharedSheet from "../components/SharedSheet.jsx";
import { PaymentChoices, PaymentRecovery } from "../components/PaymentHandoff.jsx";
import { checkoutLabel } from "../domain/payment-handoff.js";
import {
  CameraConfirmationPage,
  CameraResultPage,
  CameraWorkflowModal,
} from "../components/CameraWorkflow.jsx";
import CameraConfirmationSettings from "../components/CameraConfirmationSettings.jsx";
import CameraCaptureGuide from "../components/CameraCaptureGuide.jsx";
import CameraSpecSheet from "../components/CameraSpecSheet.jsx";
import CameraViewfinderFrame from "../components/CameraViewfinderFrame.jsx";
import CameraTaskSheet from "../components/CameraTaskSheet.jsx";
import CameraVersionComparison from "../components/CameraVersionComparison.jsx";
import { Controller, View, Portal } from "../runtime/components.jsx";
export default function CameraPage({ scope, args = [] }) {
  return (
    <Controller name="cameraStudio" args={args}>
      {(s) => (
        <View
          as="section"
          scope={s}
          scopeRoot
          className={["editor", "saved"].includes(s.step) && !s.collectionCapture ? "page camera-page ui-task-page" : "page camera-page"}
          id="camera-page"
          show={s.page === "camera"}
          data-step={s.step}
          data-guided-lens={s.guidedLens || undefined}
          data-task-tone={s.draft?.status === "failed" ? "red" : "blue"}
          aria-label={s.familyCamera ? "为成员拍照" : "证件照制作"}
        >
          <View
            as="input"
            scope={s}
            refName="sourceInput"
            className="sr-only"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            tabIndex="-1"
            aria-label="选择照片"
            events={[
              {
                type: "change",
                prevent: false,
                stop: false,
                self: false,
                passive: false,
                run: function (scope, $event, $el) {
                  scope.phoneSelected($event);
                },
              },
            ]}
          ></View>
          <View
            as="input"
            scope={s}
            refName="captureInput"
            className="sr-only"
            type="file"
            accept="image/*"
            capture={s.lens === "front" ? "user" : "environment"}
            tabIndex="-1"
            aria-label="使用设备拍照"
            events={[
              {
                type: "change",
                prevent: false,
                stop: false,
                self: false,
                passive: false,
                run: function (scope, $event, $el) {
                  scope.phoneSelected($event);
                },
              },
            ]}
          ></View>
          <View
            as="div"
            scope={s}
            className="camera-body"
            inert={
              (!!s.panel && !s.inlineConfirmationProgress) ||
              !!s.showCaptureGuide
            }
          >
            <View
              as="div"
              scope={s}
              className="capture-layout"
              show={s.step === "capture"}
            >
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
              {!s.familyCamera && (
                <CameraViewfinderFrame
                  spec={s.captureSpec}
                  cameraReady={s.cameraReady}
                  hasBottomColors={
                    !s.collectionCapture && !s.familyCamera && !s.guidedLens
                  }
                />
              )}
              <header className="camera-hud-top">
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
                      run: function (scope, $event, $el) {
                        scope.back();
                      },
                    },
                  ]}
                >
                  <View as="svg" scope={s} aria-hidden="true" viewBox="0 0 24 24">
                    <View as="use" scope={s} href="#i-chevron-left"></View>
                  </View>
                </View>
                {!s.collectionCapture && !s.familyCamera ? (
                  <button
                    type="button"
                    className="camera-spec-capsule"
                    disabled={!s.canConfigureCapture}
                    aria-label="切换照片规格，更多规格"
                    onClick={() => s.openPanel("spec")}
                  >
                    <span data-i18n-dynamic="true">{s.captureSizeLabel}</span>
                    <svg
                      className="camera-spec-caret"
                      aria-hidden="true"
                      viewBox="0 0 16 16"
                    >
                      <path d="M4.5 6.25 8 9.75l3.5-3.5" />
                    </svg>
                  </button>
                ) : s.collectionCapture ? (
                  <span className="camera-hud-title-pill">项目采集</span>
                ) : (
                  <span className="camera-hud-title-pill">为成员拍照</span>
                )}
                <div className="camera-hud-right">
                  {s.draft && !s.draft.savedId && (
                    <View
                      as="button"
                      scope={s}
                      className="resume-draft"
                      events={[
                        {
                          type: "click",
                          prevent: false,
                          stop: false,
                          self: false,
                          passive: false,
                          run: function (scope, $event, $el) {
                            scope.continueEditing();
                          },
                        },
                      ]}
                    >
                      {"继续制作"}
                      <View as="svg" scope={s} aria-hidden="true">
                        <View as="use" scope={s} href="#i-chevron"></View>
                      </View>
                    </View>
                  )}
                  {!s.collectionCapture && !s.familyCamera && !s.guidedLens ? (
                    <button
                      type="button"
                      className="camera-hud-help"
                      disabled={!s.canReplayCaptureGuide}
                      aria-label="查看拍摄指引"
                      title="拍摄指引"
                      onClick={() => s.openCaptureGuide()}
                    >
                      <svg aria-hidden="true" viewBox="0 0 24 24">
                        <path d="M9.6 9.2a2.5 2.5 0 0 1 4.7 1.1c0 1.5-2.3 2-2.3 3.4" />
                        <circle cx="12" cy="17.2" r="1" fill="currentColor" stroke="none" />
                      </svg>
                    </button>
                  ) : (
                    !(s.draft && !s.draft.savedId) && (
                      <span className="camera-hud-spacer" aria-hidden="true" />
                    )
                  )}
                </div>
              </header>
              <View
                as="div"
                scope={s}
                className="camera-access"
                show={!s.cameraReady}
              >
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
                      run: function (scope, $event, $el) {
                        scope.startCamera();
                      },
                    },
                  ]}
                ></View>
                <View
                  as="button"
                  scope={s}
                  className="device-camera-button"
                  show={!s.guidedLens}
                  events={[
                    {
                      type: "click",
                      prevent: false,
                      stop: false,
                      self: false,
                      passive: false,
                      run: function (scope, $event, $el) {
                        scope.deviceCapture();
                      },
                    },
                  ]}
                >
                  {"使用设备拍照"}
                </View>
              </View>
              {s.guidedLens && s.cameraReady && <div className="collection-framing-hint" role="status">
                {s.framingState === "demo" ? <>当前设备未提供人脸检测。<button type="button" onClick={()=>s.demoFramingPass()}>演示检测通过</button></> :
                  s.framingState === "ready" ? (s.guidedLens==="front" ? "请保持不动，正在拍摄" : "构图合适，可以按下快门") : "请正对镜头，让头和双肩完整入框"}
              </div>}
              {!s.collectionCapture && !s.familyCamera && !s.guidedLens && (
                <div className="capture-hud-colors-wrap">
                  <CameraConfirmationSettings
                    colors={s.captureBackgroundState.colors}
                    background={s.captureBackgroundState.background}
                    backgroundMessage={s.captureBackgroundState.message}
                    disabled={!s.canConfigureCapture}
                    onBackground={(value) => s.setCaptureBackground(value)}
                  />
                </div>
              )}
              <View as="div" scope={s} className="capture-toolbar">
                <View
                  as="button"
                  scope={s}
                  className="capture-side"
                  disabled={s.cameraStarting || s.captureBusy}
                  show={!s.guidedLens}
                  aria-label="翻转相机"
                  events={[
                    {
                      type: "click",
                      prevent: false,
                      stop: false,
                      self: false,
                      passive: false,
                      run: function (scope, $event, $el) {
                        scope.switchLens();
                      },
                    },
                  ]}
                >
                  <View as="svg" scope={s} aria-hidden="true">
                    <View as="use" scope={s} href="#i-camera-flip"></View>
                  </View>
                  <View as="span" scope={s}>
                    {"翻转"}
                  </View>
                </View>
                <View
                  as="button"
                  scope={s}
                  className="shutter"
                  show={s.guidedLens!=="front"}
                  disabled={!s.cameraReady || s.busy || s.cameraStarting || (s.guidedLens==="rear" && s.framingState!=="ready")}
                  aria-label="拍摄照片"
                  events={[
                    {
                      type: "click",
                      prevent: false,
                      stop: false,
                      self: false,
                      passive: false,
                      run: function (scope, $event, $el) {
                        scope.capture();
                      },
                    },
                  ]}
                >
                  <View as="span" scope={s}></View>
                </View>
                <View
                  as="button"
                  scope={s}
                  className="capture-side"
                  disabled={s.captureBusy}
                  show={!s.guidedLens}
                  aria-label="打开手机相册"
                  events={[
                    {
                      type: "click",
                      prevent: false,
                      stop: false,
                      self: false,
                      passive: false,
                      run: function (scope, $event, $el) {
                        scope.openPicker();
                      },
                    },
                  ]}
                >
                  <View as="svg" scope={s} aria-hidden="true">
                    <View as="use" scope={s} href="#i-album"></View>
                  </View>
                  <View as="span" scope={s}>
                    {"相册"}
                  </View>
                </View>
              </View>
              <CameraCaptureGuide scope={s} />
            </View>
            <CameraConfirmationPage scope={s} />
            <CameraResultPage scope={s} />
            <View
              as="div"
              scope={s}
              className="camera-saved"
              show={s.step === "saved"}
            >
              <ToolNavigation title="保存照片" appearance={s.collectionCapture ? "overlay" : "task"} onBack={() => s.finish()} />
              <View as="div" scope={s} className="camera-stage-scroll">
                <View as="div" scope={s} className="camera-saved-status">
                  <View as="svg" scope={s} aria-hidden="true">
                    <View as="use" scope={s} href="#i-check"></View>
                  </View>
                  <View as="h2" scope={s}>
                    {"保存成功"}
                  </View>
                  <View as="p" scope={s}>
                    {"照片已保存到知拍相册"}
                  </View>
                </View>
                <View
                  as="img"
                  scope={s}
                  className="camera-saved-photo"
                  src={s.previewURL || undefined}
                  alt="已保存的无水印照片"
                ></View>
                {s.draft?.order?.versionName && (
                  <p className="camera-stage-hint">
                    {s.draft.order.versionName} · {s.spec.name}
                  </p>
                )}
                <View
                  as="button"
                  scope={s}
                  className="camera-text-action"
                  events={[
                    {
                      type: "click",
                      prevent: false,
                      stop: false,
                      self: false,
                      passive: false,
                      run: function (scope, $event, $el) {
                        scope.download();
                      },
                    },
                  ]}
                >
                  {"保存到设备"}
                </View>
              </View>
              <View as="footer" scope={s} className="camera-stage-actions">
                <View
                  as="button"
                  scope={s}
                  className="camera-secondary"
                  events={[
                    {
                      type: "click",
                      prevent: false,
                      stop: false,
                      self: false,
                      passive: false,
                      run: function (scope, $event, $el) {
                        scope.viewSaved();
                      },
                    },
                  ]}
                >
                  {"查看照片"}
                </View>
                <View
                  as="button"
                  scope={s}
                  className="primary-button"
                  text={
                    ["print", "tool-create", "keepsake"].includes(s.editingFrom)
                      ? "继续使用"
                      : "返回相册"
                  }
                  events={[
                    {
                      type: "click",
                      prevent: false,
                      stop: false,
                      self: false,
                      passive: false,
                      run: function (scope, $event, $el) {
                        scope.finish();
                      },
                    },
                  ]}
                ></View>
              </View>
            </View>
            <View
              as="div"
              scope={s}
              className="camera-restoring"
              show={s.restoring}
              role="status"
            >
              {"正在恢复照片…"}
            </View>
          </View>
          <FeedbackToast message={s.page === "camera" && !s.panel && s.notice} />
          <Portal target="#camera-modal-layer">
            <CameraSpecSheet scope={s} />
            <CameraWorkflowModal scope={s} />
            <CameraTaskSheet scope={s} />
            <CameraVersionComparison scope={s} />
            {s.page === "camera" && s.panel === "payment" && !s.workflowModal && !s.taskSheet && (
              <SharedSheet
                opened
                target={null}
                id="camera-drawer-title"
                title="解锁电子照片"
                closeLabel="关闭弹窗"
                dialogRef={(node) => { s.$refs.cameraDialog = node; }}
                busy={s.paying || s.saving}
                onClose={() => s.closePanel()}
                footer={
                  <button
                    type="button"
                    className="primary-button camera-pay-button"
                    disabled={s.paying}
                    onClick={() => s.draft?.order?.status === "verifying"
                      ? s.queryPayment()
                      : s.pay({ handoff: true })}
                  >
                    {s.paying ? "正在确认…" : checkoutLabel("electronic", s.paymentMethod, s.draft?.order)}
                  </button>
                }
              >
                <div className="camera-payment-summary">
                  <img src={s.previewURL || undefined} alt="本次电子照片" />
                  <div>
                    <strong>{s.purchasedVersionName}</strong>
                    <span>{s.spec.name + " · " + s.spec.mm}</span>
                  </div>
                  <PriceText value={"¥" + s.electronicPrice} />
                </div>
                {s.draft?.order?.status === "verifying" ? (
                  <PaymentRecovery order={s.draft.order} busy={s.paying}
                    resolution={s.checkoutResolution} setResolution={(value) => { s.checkoutResolution = value; }}
                  />
                ) : (
                  <PaymentChoices kind="electronic" method={s.paymentMethod}
                    setMethod={(value) => { s.paymentMethod = value; }}
                    outcome={s.paymentOutcome} setOutcome={(value) => { s.paymentOutcome = value; }}
                    disabled={s.paying}
                  />
                )}
                {s.error && <p className="camera-error" role="alert">{s.error}</p>}
              </SharedSheet>
            )}
          </Portal>
        </View>
      )}
    </Controller>
  );
}
