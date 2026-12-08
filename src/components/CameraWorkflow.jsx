import React from "react";
import ConfirmationDialog from "./ConfirmationDialog.jsx";
import { PaymentRecovery } from "./PaymentHandoff.jsx";
import { View } from "../runtime/components.jsx";
import { FAMILY_PORTRAIT_DEMO_MESSAGE } from "../domain/album-portrait.js";
import { specificationDimensions } from "../domain/photo-specifications.js";
import CameraConfirmationSettings from "./CameraConfirmationSettings.jsx";
import CameraResultVersions from "./CameraResultVersions.jsx";
import ToolNavigation from "./ToolNavigation.jsx";
import "../styles/camera-dual-results.css";
import "../styles/camera-workflow.css";

function Header({ scope: s }) {
  const isResult = s.step === "editor";
  const resultHeading = isResult && s.dualResults && !s.unlocked;
  const focusRef = resultHeading ? "cameraResultTitle" : isResult ? undefined : "cameraConfirmTitle";
  const title = s.familyCamera ? "确认照片" : isResult && !s.unlocked ? "解锁照片" : "证件照制作";
  const backLabel = s.familyCamera || isResult ? "返回" : s.confirmationBackLabel;
  return (
    <ToolNavigation
      title={title}
      appearance={s.collectionCapture ? "overlay" : "task"}
      backLabel={backLabel}
      disabled={s.busy}
      onBack={() => s.back()}
      renderTitle={(props) => (
        <View
          {...props}
          as="h1"
          scope={s}
          refName={focusRef}
          className={resultHeading ? props.className + " camera-result-focus" : props.className}
          tabIndex={focusRef ? -1 : undefined}
        >
          {title}
        </View>
      )}
    />
  );
}

export function CameraConfirmationPage({ scope: s }) {
  if (s.step !== "confirm") return null;
  const configurable = !s.collectionCapture && !s.familyCamera;
  const title = s.familyCamera ? "确认照片" : "证件照制作";
  const backLabel = s.familyCamera ? "返回" : s.confirmationBackLabel;
  const sized = !s.familyCamera && !!s.spec?.width && !!s.spec?.height;
  const ratio = sized
    ? Number((s.spec.width / s.spec.height).toFixed(4))
    : null;
  const dimText = sized ? specificationDimensions(s.spec) : "";
  const inlineChecking =
    !!s.inlineConfirmationProgress && s.panel === "photoCheck";
  const inlineMaking = !!s.inlineConfirmationProgress && s.panel === "making";
  const inProgress = inlineChecking || inlineMaking;
  const checkPassed = inlineChecking && s.detection?.status === "passed";
  const activeColor = s.confirmationBackgroundState?.colors?.find(
    (item) => item.value === s.confirmationBackgroundState?.background,
  );
  const makeAura =
    inlineMaking &&
    activeColor?.value &&
    activeColor.value !== "transparent"
      ? activeColor.value
      : null;
  const frameStyle = {
    ...(ratio ? { "--frame-ratio": String(ratio) } : {}),
    ...(makeAura ? { "--make-aura": makeAura } : {}),
  };
  return (
    <div
      className="camera-confirm camera-confirm--immersive"
      data-configurable={configurable}
      data-progress={
        inlineChecking ? "checking" : inlineMaking ? "making" : undefined
      }
      aria-busy={s.processing || s.checking || (s.familyCamera && s.selectionSaving)}
    >
      <View
        as="h1"
        scope={s}
        refName="cameraConfirmTitle"
        className="sr-only"
        tabIndex={-1}
      >
        {title}
      </View>
      <header className="camera-hud-top">
        <button
          type="button"
          className="camera-hud-back"
          aria-label={backLabel}
          disabled={s.busy}
          onClick={() => s.back()}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <use href="#i-chevron-left" />
          </svg>
        </button>
        {configurable ? (
          <button
            type="button"
            className="camera-spec-capsule"
            disabled={!s.canConfigureConfirmation}
            aria-label="切换照片规格，更多规格"
            onClick={() => s.openPanel("spec")}
          >
            <span data-i18n-dynamic="true">{s.confirmationSizeLabel}</span>
            <svg
              className="camera-spec-caret"
              aria-hidden="true"
              viewBox="0 0 16 16"
            >
              <path d="M4.5 6.25 8 9.75l3.5-3.5" />
            </svg>
          </button>
        ) : (
          <span className="camera-hud-title-pill">{title}</span>
        )}
        <span className="camera-hud-spacer" aria-hidden="true" />
      </header>
      <div className="camera-confirm-stage" data-sized={sized || undefined}>
        <figure
          className="capture-confirm-photo"
          data-sized={sized || undefined}
          data-spec-id={sized ? s.spec.id : undefined}
          data-progress={
            inlineChecking ? "checking" : inlineMaking ? "making" : undefined
          }
          style={Object.keys(frameStyle).length ? frameStyle : undefined}
          aria-label="照片预览区域"
        >
          <img
            src={s.sourceURL || undefined}
            alt={s.familyCamera ? "本次选择的照片" : "待制作的原照片"}
          />
          {sized && (
            <>
              <span className="capture-frame-corner is-tl" aria-hidden="true" />
              <span className="capture-frame-corner is-tr" aria-hidden="true" />
              <span className="capture-frame-corner is-bl" aria-hidden="true" />
              <span className="capture-frame-corner is-br" aria-hidden="true" />
            </>
          )}
          {inProgress && (
            <div className="camera-confirm-fx-clip" aria-hidden="true">
              {inlineChecking && <span className="camera-confirm-scan-beam" />}
              {inlineMaking && <span className="camera-confirm-make-sheen" />}
            </div>
          )}
          {inProgress ? (
            <span className="camera-confirm-phase-pill" aria-hidden="true">
              <i className={checkPassed ? "is-passed" : undefined} />
              <span>
                {inlineMaking
                  ? "智能抠图与精修中"
                  : checkPassed
                    ? "检测通过"
                    : "照片检测中"}
              </span>
            </span>
          ) : (
            sized && (
              <span className="capture-frame-badge" aria-hidden="true">
                <strong data-i18n-dynamic="true">{s.spec.name}</strong>
                <span>{dimText}</span>
              </span>
            )
          )}
        </figure>
      </div>
      <div className="camera-confirm-dock">
        {inlineChecking ? (
          <section
            className="camera-confirm-progress-card"
            data-phase="checking"
            role="status"
            aria-live="polite"
          >
            <div className="camera-confirm-progress-head">
              <span className="camera-confirm-progress-title">
                <i
                  className={
                    checkPassed
                      ? "camera-confirm-dot is-passed"
                      : "camera-confirm-dot"
                  }
                  aria-hidden="true"
                />
                <strong>
                  {checkPassed ? "检测通过，正在开始制作" : "正在检测照片…"}
                </strong>
              </span>
              {!checkPassed && (
                <button
                  type="button"
                  className="camera-confirm-cancel-pill"
                  onClick={() => s.closeTaskSheet()}
                >
                  取消检测
                </button>
              )}
            </div>
            {!!s.detection?.checks?.length && (
              <ul className="camera-confirm-check-pills" aria-label="照片检测项">
                {s.detection.checks.map((item) => (
                  <li key={item.id} data-status={item.status}>
                    <span data-i18n-dynamic="true">{item.label}</span>
                    <em>
                      {item.status === "passed"
                        ? "符合要求"
                        : item.status === "failed"
                          ? "未通过"
                          : "检测中"}
                    </em>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : inlineMaking ? (
          <section
            className="camera-confirm-progress-card is-making"
            data-phase="making"
            role="status"
            aria-live="polite"
          >
            <div className="camera-confirm-progress-head">
              <span className="camera-confirm-progress-title">
                <span className="camera-confirm-spinner" aria-hidden="true" />
                <strong>正在制作证件照</strong>
              </span>
              <span className="camera-confirm-target-tag">
                {s.spec?.name}
                {activeColor?.name ? ` · ${activeColor.name}` : ""}
              </span>
            </div>
            <p className="camera-confirm-progress-sub">
              智能抠图、换底与精修处理中，请稍候…
            </p>
            <div className="camera-confirm-progress-track" aria-hidden="true">
              <span />
            </div>
          </section>
        ) : (
          <>
            {s.familyCamera ? (
              <p className="camera-stage-hint" role="status">
                {FAMILY_PORTRAIT_DEMO_MESSAGE}
              </p>
            ) : (
              <p className="camera-stage-hint">请确认人像清晰、正面无遮挡</p>
            )}
            {s.error && !s.workflowModal && !s.taskSheet && (
              <p className="camera-error" role="alert">
                {s.error}
              </p>
            )}
            {!s.familyCamera && (
              <CameraConfirmationSettings
                colors={s.confirmationBackgroundState.colors}
                background={s.confirmationBackgroundState.background}
                backgroundMessage={s.confirmationBackgroundState.message}
                disabled={!s.canConfigureConfirmation}
                locked={s.collectionCapture}
                onBackground={(value) => s.setConfirmationBackground(value)}
              />
            )}
            <footer className="camera-stage-actions camera-confirm-actions">
              <button
                type="button"
                className="camera-outline-button"
                disabled={s.busy}
                onClick={() =>
                  s.familyCamera
                    ? s.retakeFamilyPhoto()
                    : s.replaceConfirmationPhoto()
                }
              >
                {s.familyCamera ? "重拍" : s.confirmationReplaceLabel}
              </button>
              <button
                type="button"
                className="primary-button"
                disabled={
                  s.familyCamera ? !s.canSaveFamilyPhoto : !s.canStartCreation
                }
                onClick={() =>
                  s.familyCamera ? s.saveFamilyPhoto() : s.processDraft()
                }
              >
                {s.familyCamera
                  ? s.selectionSaving
                    ? "正在保存…"
                    : "使用这张照片"
                  : "开始制作"}
              </button>
            </footer>
          </>
        )}
      </div>
    </div>
  );
}

export function CameraResultPage({ scope: s }) {
  if (s.step !== "editor") return null;
  const showSelectedPrice =
    s.dualResults &&
    !s.unlocked &&
    s.canPurchaseVersion &&
    s.outputBlob &&
    s.draft?.status === "ready";
  const showUnlockArrow = showSelectedPrice && !s.busy && !s.versionLocked;
  return (
    <div
      className={
        "camera-editor camera-readonly-result" +
        (s.dualResults ? " camera-dual-results" : "")
      }
    >
      <Header scope={s} />
      <div className="camera-stage-scroll">
        {(!s.dualResults || s.unlocked) && (
          <div className="camera-result-heading">
            <View as="h2" scope={s} refName="cameraResultTitle" className="camera-result-focus" tabIndex={-1}>
              {s.dualResults ? "照片已解锁" : "制作成功"}
            </View>
            {!s.dualResults && <p>{s.spec.name} · {s.spec.mm}</p>}
          </div>
        )}
        {s.dualResults ? (
          <CameraResultVersions scope={s} />
        ) : (
          <figure className="camera-result-photo">
            <img
              src={s.previewURL || undefined}
              alt="已制作的证件照"
              draggable="false"
            />
            {!s.unlocked && (
              <div
                className="photo-watermark"
                aria-label="预览水印：知拍证件照"
              >
                <span>知拍证件照</span>
                <span>知拍证件照</span>
                <span>知拍证件照</span>
              </div>
            )}
          </figure>
        )}
        {!s.panel && (
          <PaymentRecovery order={s.draft?.order} busy={s.paying}
            resolution={s.checkoutResolution} setResolution={(value) => { s.checkoutResolution = value; }}
          />
        )}
        {s.error && !s.workflowModal && !s.taskSheet && (
          <p className="camera-error" role="alert">
            {s.error}
          </p>
        )}
        {s.$store.photoLibrary.error && (
          <div className="camera-result-storage-error">
            <p className="camera-error" role="alert">
              {s.$store.photoLibrary.error}
            </p>
            <button
              type="button"
              className="camera-text-action"
              disabled={s.busy}
              onClick={() => s.$store.photoLibrary.load()}
            >
              重新加载相册
            </button>
          </div>
        )}
      </div>
      <footer className="camera-stage-actions camera-result-actions">
        {showSelectedPrice && (
          <strong className="camera-result-price-summary">
            <span className="sr-only">已选金额</span>
            <span className="camera-price-currency">¥</span>
            {s.electronicPrice}
          </strong>
        )}
        <button
          type="button"
          className="primary-button"
          disabled={
            s.busy ||
            !s.outputBlob ||
            !s.canPurchaseVersion ||
            s.draft?.status !== "ready" ||
            (s.unlocked && !s.canSave && !s.draft?.savedId)
          }
          onClick={() => s.primary()}
        >
          {s.primaryLabel}
          {showUnlockArrow && (
            <svg className="camera-result-unlock-arrow" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 12h15m-6-6 6 6-6 6" />
            </svg>
          )}
        </button>
      </footer>
    </div>
  );
}

export function CameraWorkflowModal({ scope: s }) {
  if (s.page !== "camera" || !s.workflowModal) return null;
  if (s.panel === "making" && s.inlineConfirmationProgress) return null;
  if (s.panel === "discardResult") {
    return <ConfirmationDialog
      target="#camera-modal-layer"
      title="返回并重新制作？"
      description="返回后将丢弃本次制作结果，原照片和设置会保留。"
      dismissLabel="继续查看" confirmLabel="丢弃并返回" busyLabel="正在返回…"
      busy={s.saving} error={s.error} danger hideClose
      onClose={() => s.closePanel()} onConfirm={() => s.discardResult()}
    />;
  }
  const making = s.panel === "making",
    choosing = s.panel === "makingResult",
    selecting = s.panel === "detectionScenario";
  return (
    <div
      className="camera-workflow-overlay"
      data-blocking={making || choosing || undefined}
      onKeyDown={(e) => s.trapFocus(e)}
      onClick={(event) => {
        if (selecting && event.target === event.currentTarget) s.closePanel();
      }}
    >
      <View
        as="section"
        scope={s}
        refName="cameraWorkflowDialog"
        className={"camera-workflow-dialog" + (making ? " is-making" : "")}
        data-i18n-dynamic={!making ? "true" : undefined}
        role="dialog"
        aria-modal="true"
        aria-labelledby="camera-workflow-title"
        aria-describedby="camera-workflow-description"
        tabIndex={-1}
      >
        <div className="camera-workflow-message">
          {making && (
            <span className="camera-making-indicator" aria-hidden="true" />
          )}
          <h2 id="camera-workflow-title">
            {selecting
              ? "选择演示场景"
              : making
                ? "正在制作"
                : "选择制作结果"}
          </h2>
          <div
            id="camera-workflow-description"
            className="camera-workflow-description"
          >
            {selecting ? (
              <p>原型演示，请选择本次照片检测情况。</p>
            ) : making ? (
              <p role="status">请稍候，正在制作证件照</p>
            ) : (
              <p>原型演示，请选择本次制作结果。</p>
            )}
          </div>
          {selecting && (
            <div
              className="camera-scenario-options"
              aria-label="照片检测演示场景"
            >
              {s.detectionScenarios.map((scenario) => (
                <button
                  type="button"
                  key={scenario.id}
                  onClick={() => s.chooseDetectionScenario(scenario.id)}
                >
                  {scenario.label}
                </button>
              ))}
            </div>
          )}
        </div>
        {!making && (
          <footer
            className={
              "camera-workflow-dialog-actions" +
              (choosing ? " is-result-choice" : "")
            }
          >
            {selecting ? (
              <button
                type="button"
                className="camera-scenario-cancel"
                onClick={() => s.closePanel()}
              >
                取消
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => s.chooseMakingResult("success")}
                >
                  {s.draft?.retryVersionId
                    ? "重试成功"
                    : s.collectionCapture
                      ? "制作成功"
                      : "两版均成功"}
                </button>
                {!s.collectionCapture && !s.draft?.retryVersionId && (
                  <>
                    <button
                      type="button"
                      onClick={() => s.chooseMakingResult("ordinary_only")}
                    >
                      仅普通版成功
                    </button>
                    <button
                      type="button"
                      onClick={() => s.chooseMakingResult("retouched_only")}
                    >
                      仅精修版成功
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="camera-destructive-action"
                  onClick={() => s.chooseMakingResult("failure")}
                >
                  {s.draft?.retryVersionId ? "重试失败" : "照片制作失败"}
                </button>
                <button
                  type="button"
                  className="camera-service-action"
                  onClick={() => s.chooseMakingResult("service_unavailable")}
                >
                  服务不可用
                </button>
              </>
            )}
          </footer>
        )}
      </View>
    </div>
  );
}
