import {
  COLLECTION_FACE_RULES,
  COLLECTION_LIVE_SCENARIOS,
  collectionPromptVideoUrl,
  evaluateCollectionFaceRule,
  evaluateCollectionLiveCheck,
  evaluateLiveFacesScenario,
  faceInFrame,
} from "./collection-shooting.js";
import { collectionVoice } from "./collection-voice.js";
import { appendFamilyPhotos, archivePath, backInArchive, updateArchive } from "./album-spaces.js";
import { captureDayAt, photoCaptureDate } from "./photo-date.js";
import {
  CAMERA_DETECTION_CONFIG,
  CAMERA_DETECTION_SCENARIOS,
  PERSONAL_LIVE_CHECK_SCENARIOS,
  cameraDetectionItems,
  cameraDetectionSignature,
  evaluateCameraDetection,
  evaluatePersonalLiveCheck,
  cameraReturnPath,
} from "./camera-detection.js";
import { requireOrderAccount, returnToOrderCenter } from "./order-routing.js";
import {
  PHOTO_SPECIFICATIONS,
  PHOTO_BACKGROUNDS,
  specificationSelection,
  specificationBackgroundState,
} from "./photo-specifications.js";
import {
  PHOTO_VERSIONS,
  photoVersion,
  versionPrice,
  defaultPhotoVersion,
  versionIsProtected,
  failedVersion,
  makePhotoVersions,
} from "./photo-versions.js";
import {
  registerController,
  registerStore,
  getStore,
  storageValue,
} from "../runtime/state.js";
import {
  uploadedPhoto,
  albumPhotoId,
  renderPhotoBlob,
  downloadAlbumBlob,
} from "./album.js";
import {
  cameraAwait,
  makeCameraPhotoStep,
  renderCameraPhoto,
} from "./photo-making.js";
// Personal photo production owns its stream and durable unlock session.
import { paymentResult } from "./order-status.js";
import {
  checkoutLabel, createHandoff, finishHandoff, handoffStatus, lockPayment,
  paymentReturnBlocked, presentHandoff,
} from "./payment-handoff.js";
// These pages share the file picker but own their own selected photo and navigation.
const externalPhotoIntents = new Set(["print", "toolStudio", "keepsake"]);
// Capture a still matching the visible viewfinder crop when provided, or native ratio by default.
export async function captureCameraPhoto(video, { viewport, mirrored = false } = {}) {
  if (!video?.videoWidth || !video.videoHeight) throw Error("相机尚未就绪。");
  const shutterTime = Date.now();
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  const hasCrop =
    viewport &&
    viewport.width > 0 &&
    viewport.height > 0 &&
    (viewport.width < vw - 0.5 ||
      viewport.height < vh - 0.5 ||
      viewport.x > 0.5 ||
      viewport.y > 0.5);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (hasCrop) {
    const sw = Math.min(vw, Math.max(1, viewport.width));
    const sh = Math.min(vh, Math.max(1, viewport.height));
    const sx = Math.max(
      0,
      Math.min(vw - sw, mirrored ? vw - viewport.x - sw : viewport.x),
    );
    const sy = Math.max(0, Math.min(vh - sh, viewport.y));
    canvas.width = Math.max(1, Math.round(sw));
    canvas.height = Math.max(1, Math.round(sh));
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  } else {
    canvas.width = vw;
    canvas.height = vh;
    ctx.drawImage(video, 0, 0);
  }
  const blob = await new Promise((resolve, reject) =>
    canvas.toBlob(image => image ? resolve(image) : reject(Error("拍摄未完成，请重试。")), "image/jpeg", 0.95)
  );
  return {
    id: "capture-" + albumPhotoId(), name: "拍摄照片.jpg", width: canvas.width, height: canvas.height,
    type: blob.type, size: blob.size, blob, origin: "camera",
    createdAt: shutterTime, captureDate: captureDayAt(shutterTime),
  };
}
function visibleVideoViewport(video, boxEl) {
  const vw = video?.videoWidth || 0;
  const vh = video?.videoHeight || 0;
  if (!vw || !vh) return { x: 0, y: 0, width: vw, height: vh };
  const vr = video.getBoundingClientRect?.();
  if (!vr?.width || !vr?.height) return { x: 0, y: 0, width: vw, height: vh };
  const scale = Math.max(vr.width / vw, vr.height / vh);
  const renderedW = vw * scale;
  const renderedH = vh * scale;
  const offsetX = vr.left - (renderedW - vr.width) / 2;
  const offsetY = vr.top - (renderedH - vr.height) / 2;
  const br = boxEl?.getBoundingClientRect?.();
  const target = br?.width && br?.height ? br : vr;
  const x = Math.max(0, (target.left - offsetX) / scale);
  const y = Math.max(0, (target.top - offsetY) / scale);
  const width = Math.min(vw - x, target.width / scale);
  const height = Math.min(vh - y, target.height / scale);
  return { x, y, width, height };
}
function projectFacesToViewport(faces, view) {
  if (!Array.isArray(faces) || !view.width || !view.height) return [];
  return faces
    .map((face) => {
      const b = face?.boundingBox;
      if (!b) return null;
      const x = b.x - view.x;
      const y = b.y - view.y;
      if (x + b.width <= 0 || x >= view.width || y + b.height <= 0 || y >= view.height)
        return null;
      return {
        boundingBox: { x, y, width: b.width, height: b.height },
        tiltDegrees: face.tiltDegrees ?? null,
        rollDegrees: face.rollDegrees ?? null,
        yawRatio: face.yawRatio ?? null,
        pitchRatio: face.pitchRatio ?? null,
      };
    })
    .filter(Boolean);
}
let liveAnalysisCanvas = null;
function sampleLiveFrame(video, view) {
  if (!video?.videoWidth || !video.videoHeight || typeof document === "undefined")
    return null;
  if (!liveAnalysisCanvas) {
    liveAnalysisCanvas = document.createElement("canvas");
    liveAnalysisCanvas.width = 72;
    liveAnalysisCanvas.height = 96;
  }
  const ctx = liveAnalysisCanvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  try {
    const sx = view?.x || 0;
    const sy = view?.y || 0;
    const sw = view?.width || video.videoWidth;
    const sh = view?.height || video.videoHeight;
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, 72, 96);
    return ctx.getImageData(0, 0, 72, 96);
  } catch (_) {
    return null;
  }
}
function isVideoBackgroundCluttered(video, view) {
  const frame = sampleLiveFrame(video, view);
  if (!frame?.data) return false;
  const { data, width, height } = frame;
  const luma = (x, y) => {
    const i = (y * width + x) * 4;
    return 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  };
  let diffSum = 0;
  let count = 0;
  for (let y = 2; y < height - 2; y += 2) {
    for (let x = 2; x < width - 2; x += 2) {
      const inCenterPortrait =
        x > width * 0.24 && x < width * 0.76 && y > height * 0.14;
      if (inCenterPortrait) continue;
      diffSum +=
        Math.abs(luma(x, y) - luma(x + 2, y)) +
        Math.abs(luma(x, y) - luma(x, y + 2));
      count += 2;
    }
  }
  return count > 0 && diffSum / count > 26;
}
function isVideoLightingPoor(video, view) {
  const frame = sampleLiveFrame(video, view);
  if (!frame?.data) return false;
  const { data, width, height } = frame;
  let sum = 0;
  let count = 0;
  for (let y = Math.floor(height * 0.2); y < Math.floor(height * 0.68); y += 2) {
    for (let x = Math.floor(width * 0.28); x < Math.floor(width * 0.72); x += 2) {
      const i = (y * width + x) * 4;
      sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      count++;
    }
  }
  return count > 0 && sum / count < 52;
}
let liveCameraStream = null;
let cameraDatabase;
function openCameraDatabase() {
  if (!cameraDatabase)
    cameraDatabase = new Promise((resolve, reject) => {
      const r = indexedDB.open("zhipai-electronic-photos", 2);
      r.onupgradeneeded = () => {
        if (!r.result.objectStoreNames.contains("sessions"))
          r.result.createObjectStore("sessions", { keyPath: "id" });
        if (!r.result.objectStoreNames.contains("orders"))
          r.result.createObjectStore("orders", { keyPath: "id" });
      };
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
      r.onblocked = () => reject(Error("database blocked"));
    }).catch((e) => {
      cameraDatabase = null;
      throw e;
    });
  return cameraDatabase;
}
async function readCameraSession(id) {
  const db = await openCameraDatabase();
  return new Promise((resolve, reject) => {
    const r = db
      .transaction("sessions", "readonly")
      .objectStore("sessions")
      .get(id);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function deleteCameraSession(id) {
  const db = await openCameraDatabase();
  return new Promise((resolve, reject) => {
    const t = db.transaction(["sessions", "orders"], "readwrite");
    const request = t.objectStore("sessions").get(id);
    request.onsuccess = () => {
      const order = request.result?.draft?.order;
      if (order?.owner) {
        const receipt = t.objectStore("orders").get(order.id);
        receipt.onsuccess = () => {
          if (receipt.result)
            t.objectStore("orders").put({
              ...receipt.result,
              sessionAvailable: false,
              status: order.status === "pending" ? "cancelled" : order.status,
            });
        };
      }
      t.objectStore("sessions").delete(id);
    };
    t.oncomplete = () => {
      window.dispatchEvent(new Event("zhipai-orders-updated"));
      resolve();
    };
    t.onerror = () => reject(t.error);
  });
}
async function writeCameraSession(record, retiredOrder = null) {
  const db = await openCameraDatabase();
  return new Promise((resolve, reject) => {
    const t = db.transaction(["sessions", "orders"], "readwrite");
    t.objectStore("sessions").put(storageValue(record));
    if (retiredOrder?.owner)
      t.objectStore("orders").put(storageValue(retiredOrder));
    if (record.draft.order?.owner)
      t.objectStore("orders").put(
        storageValue({
          ...record.draft.order,
          sessionId: record.id,
          sessionAvailable: true,
          savedId: record.draft.savedId || null,
          specification:
            record.draft.outputWidth +
            " × " +
            record.draft.outputHeight +
            " px",
          photo: {
            blob: record.output || record.photo?.blob,
            captureDate: record.photo?.captureDate,
          },
        }),
      );
    t.oncomplete = () => {
      window.dispatchEvent(new Event("zhipai-orders-updated"));
      resolve();
    };
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}
async function readElectronicOrders() {
  const db = await openCameraDatabase();
  return new Promise((resolve, reject) => {
    const r = db
      .transaction("orders", "readonly")
      .objectStore("orders")
      .getAll();
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
// Update the receipt and matching draft atomically. Orders never own photo processing.
export async function updateElectronicReceipt(
  id,
  owner,
  expectedStatus,
  patch,
) {
  const db = await openCameraDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["sessions", "orders"], "readwrite");
    let updated, failure;
    const fail = (message) => {
      failure = Error(message);
      tx.abort();
    };
    const request = tx.objectStore("orders").get(id);
    request.onsuccess = () => {
      const receipt = request.result;
      if (
        !owner ||
        !receipt ||
        receipt.owner !== owner ||
        receipt.status !== expectedStatus
      )
        return fail("订单状态已变化，请刷新后重试。");
      updated = { ...receipt, ...patch };
      // Limit writes to payment / delivery bookkeeping, preserving the purchased version.
      if (
        Object.keys(patch).some(
          (k) =>
            ![
              "status",
              "method",
              "paidAt",
              "savedId",
              "paymentResult",
            ].includes(k),
        )
      )
        return fail("订单更新内容无效。");
      tx.objectStore("orders").put(storageValue(updated));
      if (!receipt.sessionId) return;
      const sessionRequest = tx.objectStore("sessions").get(receipt.sessionId);
      sessionRequest.onsuccess = () => {
        const session = sessionRequest.result;
        if (!session || session.draft?.order?.id !== id) return;
        if (session.draft.order.owner !== owner)
          return fail("订单归属不一致。");
        const { savedId, ...payment } = patch;
        session.draft.order = { ...session.draft.order, ...payment };
        if (savedId) session.draft.savedId = savedId;
        tx.objectStore("sessions").put(storageValue(session));
      };
    };
    tx.oncomplete = () => {
      window.dispatchEvent(new Event("zhipai-orders-updated"));
      resolve(updated);
    };
    tx.onerror = tx.onabort = () =>
      reject(failure || tx.error || Error("订单保存失败。"));
  });
}
// Local payment adapter; a production adapter must replace both pay and query.
async function cameraPaymentResult(order, outcome = "success") {
  await new Promise((resolve) => setTimeout(resolve, 450));
  return outcome === "unknown"
    ? "verifying"
    : outcome === "success"
      ? "paid"
      : "pending";
}
const CAMERA_CAPTURE_GUIDE_STORAGE_KEY = "zhipai.camera.captureGuideSeen.v1";

function readCaptureGuideSeen() {
  try {
    return (
      typeof localStorage !== "undefined" &&
      localStorage.getItem(CAMERA_CAPTURE_GUIDE_STORAGE_KEY) === "1"
    );
  } catch (_) {
    return false;
  }
}

function writeCaptureGuideSeen() {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(CAMERA_CAPTURE_GUIDE_STORAGE_KEY, "1");
    }
  } catch (_) {
    /* Ignore storage write failures in private contexts. */
  }
}

registerController("cameraStudio", () => ({
  step: "capture",
  lens: "front",
  cameraAllowed: false,
  cameraReady: false,
  cameraStarting: false,
  cameraError: "",
  cameraGeneration: 0,
  framingTimer: null,
  framingState: "waiting",
  liveCheckReady: false,
  personalLiveScenario: "no_face",
  collectionLiveScenario: "no_face",
  collectionRule: COLLECTION_FACE_RULES.no_face,
  collectionPromptVideo: null,
  collectionVoiceEnabled: true,
  collectionCountdown: null,
  collectionGuidanceGate: null,
  collectionLastVideoRule: null,
  collectionLastVideoAt: 0,
  collectionCountdownTimer: null,
  captureBusy: false,
  sourcePhoto: null,
  sourceURL: "",
  previewURL: "",
  standardURL: "",
  standardBlob: null,
  standardWidth: 0,
  standardHeight: 0,
  outputBlob: null,
  versions: {},
  versionURLs: {},
  versionPreviewErrors: {},
  selectionSaving: false,
  draft: null,
  previewing: false,
  renderTask: 0,
  editRevision: 0,
  cropPointers: {},
  cropGesture: null,
  fields: {},
  restoring: false,
  restoreId: null,
  task: 0,
  returnTo: "/?page=home",
  editingFrom: "camera",
  creationContext: null,
  captureSpecId: null,
  captureBackground: null,
  captureGuideStep: 0,
  phoneContext: null,
  replacingPhoto: false,
  detection: null,
  detectionConfig: CAMERA_DETECTION_CONFIG,
  detectionScenarios: CAMERA_DETECTION_SCENARIOS,
  confirmationWrite: null,
  confirmationRevision: 0,
  panel: null,
  previousFocus: null,
  paymentMethod: "wechat",
  paymentOutcome: "success",
  checkoutResolution: "unknown",
  paying: false,
  saving: false,
  error: "",
  notice: "",
  noticeTimer: null,
  routeHandler: null,
  openHandler: null,
  chosenHandler: null,
  phoneHandler: null,
  intentHandler: null,
  visibilityHandler: null,
  specs: PHOTO_SPECIFICATIONS,
  colors: PHOTO_BACKGROUNDS,
  init() {
    this.routeHandler = () => this.syncLocation();
    this.openHandler = (e) => {
      this.reset();
      this.returnTo = cameraReturnPath(e.detail.returnTo);
      const selection = this.entrySpecification(e.detail.specification);
      if (selection) {
        this.creationContext = { intent: "specification", ...selection };
        this.captureSpecId = selection.specId;
        this.captureBackground = selection.background;
      } else {
        this.captureSpecId = null;
        this.captureBackground = null;
      }
      this.cameraAllowed = true;
      if (selection)
        this.$nextTick(() => {
          if (this.active && this.step === "capture")
            this.$refs.captureBack?.focus();
        });
    };
    this.intentHandler = (e) => {
      if (e.detail.intent === "collectionCapture" && ["front","rear"].includes(e.detail.captureMode))
        this.lens = e.detail.captureMode === "rear" ? "back" : "front";
      this.editingFrom =
        e.detail.intent === "toolStudio"
          ? "tool-create"
          : e.detail.intent || "camera";
      this.creationContext = {
        ...e.detail,
      };
      if (this.collectionCapture || this.familyCamera || this.guidedLens)
        this.captureGuideStep = 0;
      if (this.familyCamera) this.focusCameraBack();
    };
    this.chosenHandler = (e) => {
      if (this.familyCamera) return;
      const { context, photo, kind } = e.detail;
      if (externalPhotoIntents.has(context.intent)) return;
      if (
        context.replaceSession &&
        (context.replaceSession !== this.draft?.id ||
          (this.step !== "confirm" &&
            !(this.step === "capture" && this.replacingPhoto)) ||
          this.busy)
      )
        return;
      this.returnTo = cameraReturnPath(
        context.exitTo || context.returnTo,
        this.returnTo || "/?page=album",
      );
      this.editingFrom = context.cameraCaller || context.intent || "camera";
      if (context.cameraCreationContext) {
        this.creationContext = {
          ...context.cameraCreationContext,
        };
        if (context.cameraCreationContext.intent === "specification") {
          this.captureSpecId = context.cameraCreationContext.specId || null;
          this.captureBackground =
            context.cameraCreationContext.background ?? null;
        }
      }
      return this.newDraft(kind, photo, !!context.replaceSession);
    };
    this.phoneHandler = (e) => {
      this.phoneContext = {
        ...e.detail,
      };
      this.$refs.sourceInput.click();
    };
    this.visibilityHandler = () => {
      if (document.hidden) this.stopCamera();
      else if (this.active && this.step === "capture" && this.cameraAllowed)
        this.startCamera();
    };
    window.addEventListener("zhipai-route", this.routeHandler);
    window.addEventListener("popstate", this.routeHandler);
    window.addEventListener("zhipai-camera-open", this.openHandler);
    window.addEventListener("zhipai-camera-intent", this.intentHandler);
    window.addEventListener("zhipai-photo-chosen", this.chosenHandler);
    window.addEventListener("zhipai-phone-picker", this.phoneHandler);
    document.addEventListener("visibilitychange", this.visibilityHandler);
    this.syncLocation();
  },
  destroy() {
    window.removeEventListener("zhipai-route", this.routeHandler);
    window.removeEventListener("popstate", this.routeHandler);
    window.removeEventListener("zhipai-camera-open", this.openHandler);
    window.removeEventListener("zhipai-camera-intent", this.intentHandler);
    window.removeEventListener("zhipai-photo-chosen", this.chosenHandler);
    window.removeEventListener("zhipai-phone-picker", this.phoneHandler);
    document.removeEventListener("visibilitychange", this.visibilityHandler);
    this.task++;
    this.stopCamera();
    this.releaseURLs();
    clearTimeout(this.noticeTimer);
  },
  get active() {
    return new URLSearchParams(location.search).get("page") === "camera";
  },
  get confirmationFromCamera() {
    return this.draft?.source === "camera";
  },
  get confirmationReplaceLabel() {
    return this.confirmationFromCamera ? "重新拍摄" : "重新选择";
  },
  get confirmationBackLabel() {
    return "退出证件照制作";
  },
  get familyCamera() {
    return this.creationContext?.intent === "familyAlbum";
  },
  get canSaveFamilyPhoto() {
    return this.familyCamera && this.step === "confirm" &&
      !!this.sourcePhoto?.blob && !this.busy;
  },
  get collectionCapture() {
    return this.creationContext?.intent === "collectionCapture";
  },
  get personalLiveCamera() {
    return !this.collectionCapture && !this.familyCamera;
  },
  get personalLiveCheck() {
    return evaluatePersonalLiveCheck(
      this.personalLiveScenario,
      this.detectionConfig,
    );
  },
  get collectionLiveCheck() {
    return evaluateCollectionLiveCheck(
      this.collectionLiveScenario,
      this.guidedLens || "front",
    );
  },
  get canCaptureShutter() {
    if (!this.cameraReady || this.busy || this.cameraStarting) return false;
    if (this.guidedLens === "rear") return this.framingState === "ready";
    if (this.personalLiveCamera) {
      return this.liveCheckReady ? this.personalLiveCheck.canCapture : false;
    }
    return true;
  },
  get requiresPostPhotoCheck() {
    return !!this.draft && this.draft.source !== "camera";
  },
  get canConfigureConfirmation() {
    return (
      this.step === "confirm" &&
      !!this.draft &&
      !!this.sourcePhoto?.blob &&
      !this.collectionCapture &&
      !versionIsProtected(this.draft) &&
      this.panel !== "photoCheck" &&
      !this.busy
    );
  },
  get canConfigureCapture() {
    return (
      this.step === "capture" &&
      !this.collectionCapture &&
      !this.familyCamera &&
      !this.busy
    );
  },
  get canReplayCaptureGuide() {
    return (
      this.step === "capture" &&
      !this.collectionCapture &&
      !this.familyCamera &&
      !this.guidedLens &&
      !this.busy
    );
  },
  get showCaptureGuide() {
    return (
      this.page === "camera" &&
      this.step === "capture" &&
      !this.collectionCapture &&
      !this.familyCamera &&
      !this.guidedLens &&
      !this.panel &&
      this.captureGuideStep >= 1 &&
      this.captureGuideStep <= 2
    );
  },
  get captureSpec() {
    return this.specFor({
      specId: this.captureSpecId || this.creationContext?.specId || "two",
    });
  },
  get captureSizeLabel() {
    const spec = this.captureSpec;
    return spec.name + " · " + spec.mm;
  },
  get captureBackgroundState() {
    const preferred =
      this.captureBackground !== null && this.captureBackground !== undefined
        ? this.captureBackground
        : this.creationContext?.intent === "specification"
          ? this.creationContext.background
          : "#438bc6";
    return specificationBackgroundState(
      this.captureSpec.id,
      preferred,
      this.specs,
      this.colors,
    );
  },
  get quickSpecs() {
    return this.specs.filter((spec) =>
      ["one", "two", "small-two"].includes(spec.id),
    );
  },
  get confirmationBackgroundState() {
    return specificationBackgroundState(
      this.draft?.specId,
      this.draft?.background,
      this.specs,
      this.colors,
    );
  },
  get canStartCreation() {
    return (
      this.step === "confirm" &&
      !!this.sourcePhoto?.blob &&
      !this.busy &&
      !versionIsProtected(this.draft) &&
      (this.collectionCapture || !!this.confirmationBackgroundState.background)
    );
  },
  entrySpecification(value) {
    if (!this.specs.some((spec) => spec.id === value?.specId)) return null;
    const state = specificationBackgroundState(
      value.specId,
      value.background,
      this.specs,
      this.colors,
    );
    return { specId: value.specId, background: state.background };
  },
  get confirmationSizeLabel() {
    const spec = this.spec;
    return spec.name + " · " + spec.mm;
  },
  get sizePanelError() {
    return this.specs.some((spec) => spec.id === this.fields.specId)
      ? ""
      : "请选择预设规格。";
  },
  get panelPreviewURL() {
    return this.step === "confirm" ? this.sourceURL : this.standardURL;
  },
  get workflowModal() {
    return [
      "detectionScenario",
      "making",
      "makingResult",
      "discardResult",
    ].includes(this.panel);
  },
  get taskSheet() {
    return ["photoCheck", "makingFailure"].includes(this.panel);
  },
  get inlineConfirmationProgress() {
    return (
      this.step === "confirm" &&
      (this.panel === "photoCheck" || this.panel === "making")
    );
  },
  get checking() {
    return this.draft?.status === "checking";
  },
  get validDetection() {
    const signature = cameraDetectionSignature(this.detectionConfig);
    const proof = this.draft?.detectionProof;
    return !!(
      signature &&
      proof?.signature === signature &&
      proof.sessionId === this.draft?.id &&
      proof.sourceId === (this.sourcePhoto?.id || this.draft?.id)
    );
  },
  get processing() {
    return (
      ["making", "makingResult"].includes(this.panel) ||
      ["processing", "awaiting_result"].includes(this.draft?.status)
    );
  },
  get busy() {
    return (
      this.processing ||
      this.checking ||
      this.previewing ||
      Object.keys(this.cropPointers).length > 0 ||
      this.paying ||
      this.saving ||
      this.selectionSaving ||
      this.restoring ||
      this.captureBusy
    );
  },
  get spec() {
    if (
      (versionIsProtected(this.draft) || this.processing) &&
      this.draft?.specificationSnapshot
    )
      return this.draft.specificationSnapshot;
    if (
      this.outputBlob &&
      ["paid", "verifying"].includes(this.draft?.order?.status) &&
      !this.specs.some((spec) => spec.id === this.draft?.specId)
    )
      return {
        id: "legacy-result",
        name: "证件照",
        mm: this.draft.outputWidth + " × " + this.draft.outputHeight + " px",
        width: this.draft.outputWidth,
        height: this.draft.outputHeight,
      };
    return this.specFor(this.draft);
  },
  specFor(settings) {
    return (
      this.specs.find((s) => s.id === settings?.specId) ||
      (settings?.specId
        ? {
            id: settings.specId,
            name: "规格不可用",
            mm: "请选择其他规格",
            width: settings.outputWidth,
            height: settings.outputHeight,
          }
        : this.specs.find((s) => s.id === "two") || {
            id: "two",
            name: "规格不可用",
            mm: "请选择其他规格",
            width: null,
            height: null,
          })
    );
  },
  get panelSpec() {
    return this.specFor(this.fields);
  },
  get photoStyle() {
    return this.placementStyle(this.draft);
  },
  get panelPhotoStyle() {
    return this.placementStyle(this.fields);
  },
  placementStyle(settings) {
    return `transform:translate(${Number(settings?.offsetX) || 0}%,${Number(settings?.offsetY) || 0}%) scale(${Number(settings?.scale) || 1});`;
  },
  get unlocked() {
    return (
      this.draft?.order?.status === "paid" &&
      !!this.draft.order.owner &&
      this.draft.order.owner === getStore("account")?.session?.phone
    );
  },
  get canSave() {
    return !!(
      this.active &&
      this.outputBlob &&
      this.draft?.status === "ready" &&
      this.unlocked &&
      !this.busy &&
      this.draft.renderRevision === this.editRevision &&
      (!this.dualResults ||
        (!!this.selectedVersion &&
          this.draft.order?.versionId === this.selectedVersion.id &&
          this.versions[this.selectedVersion.id]?.blob === this.outputBlob)) &&
      !this.draft.savedId &&
      this.$store.photoLibrary.ready &&
      !this.$store.photoLibrary.busy
    );
  },
  get dualResults() {
    return this.draft?.resultMode === "dual";
  },
  get versionLocked() {
    return versionIsProtected(this.draft);
  },
  get selectedVersion() {
    return photoVersion(
      this.draft?.order?.versionId || this.draft?.selectedVersionId,
    );
  },
  get purchasedVersionName() {
    return this.selectedVersion?.name || "无水印电子照片";
  },
  get hasResults() {
    return (
      !!this.outputBlob ||
      Object.values(this.versions).some((v) => v.status === "ready" && v.blob)
    );
  },
  get resultVersions() {
    return PHOTO_VERSIONS.map((version) => ({
      ...version,
      ...this.versions[version.id],
      price: versionPrice(version.id),
      url: this.versionURLs[version.id] || "",
      previewError: !!this.versionPreviewErrors[version.id],
      selected: this.selectedVersion?.id === version.id,
    }));
  },
  get canPurchaseVersion() {
    return (
      !this.dualResults ||
      !!(
        this.selectedVersion &&
        this.versions[this.selectedVersion.id]?.status === "ready" &&
        (this.versionLocked ||
          !this.versionPreviewErrors[this.selectedVersion.id])
      )
    );
  },
  get backgroundLabel() {
    return (
      this.draft?.backgroundSnapshot?.name ||
      this.draft?.order?.purchaseSnapshot?.backgroundName ||
      this.colors.find((color) => color.value === this.draft?.background)
        ?.name ||
      this.colors.find((color) => color.value === this.draft?.background)
        ?.label ||
      "已选底色"
    );
  },
  clearVersions() {
    for (const url of Object.values(this.versionURLs))
      if (url) URL.revokeObjectURL(url);
    this.versions = {};
    this.versionURLs = {};
    this.versionPreviewErrors = {};
  },
  setVersionResults(results) {
    this.clearVersions();
    this.versions = results || {};
    this.versionURLs = Object.fromEntries(
      Object.entries(this.versions)
        .filter(([, result]) => result.status === "ready" && result.blob)
        .map(([id, result]) => [id, URL.createObjectURL(result.blob)]),
    );
  },
  setVersionPreviewError(id, failed) {
    if (!!this.versionPreviewErrors[id] === failed) return;
    this.versionPreviewErrors = { ...this.versionPreviewErrors, [id]: failed };
    if (
      failed && this.draft?.versionSelection === "default" &&
      this.draft.selectedVersionId === id && !this.draft.order && !this.busy
    ) {
      const available = defaultPhotoVersion(this.versions, this.versionPreviewErrors);
      if (available)
        this.selectVersion(available.id, { automatic: true });
    }
  },
  reloadVersionPreview(id) {
    const result = this.versions[id];
    if (!result?.blob) return;
    if (this.versionURLs[id]) URL.revokeObjectURL(this.versionURLs[id]);
    this.versionURLs = {
      ...this.versionURLs,
      [id]: URL.createObjectURL(result.blob),
    };
    this.setVersionPreviewError(id, false);
  },
  openComparison(trigger) {
    if (this.busy || this.panel || !this.hasResults) return;
    this.error = "";
    this.previousFocus = trigger || document.activeElement;
    this.panel = "compare";
  },
  async selectVersion(id, { automatic = false } = {}) {
    const version = photoVersion(id),
      result = this.versions[id];
    if (
      !this.dualResults ||
      !version ||
      result?.status !== "ready" ||
      !result.blob ||
      this.busy ||
      (this.panel && !(automatic && this.panel === "compare")) ||
      this.versionLocked ||
      (automatic && this.draft.order) ||
      this.versionPreviewErrors[id]
    )
      return false;
    if (
      this.draft.order?.owner &&
      this.draft.order.owner !== getStore("account")?.session?.phone
    ) {
      this.error = "请使用原付款账号处理这次制作结果。";
      return false;
    }
    if (id === this.selectedVersion?.id) {
      // An explicit confirmation of the default is still a user's choice.
      if (automatic || this.draft.versionSelection !== "default") return true;
    }
    const token = this.task;
    const keepOrder = id === this.draft.order?.versionId;
    const draft = {
      ...this.draft, selectedVersionId: id,
      versionSelection: automatic ? "default" : "explicit",
      order: keepOrder ? this.draft.order : null,
    };
    const retired = !keepOrder && this.draft.order?.owner
      ? {
          ...this.draft.order,
          sessionId: this.draft.id,
          sessionAvailable: false,
          status: "cancelled",
          photo: { blob: this.outputBlob },
          savedId: null,
        }
      : null;
    this.selectionSaving = true;
    this.error = "";
    try {
      await writeCameraSession(this.snapshot(draft, result.blob), retired);
      if (token !== this.task || !this.active) return false;
      this.draft = draft;
      this.outputBlob = result.blob;
      if (this.previewURL) URL.revokeObjectURL(this.previewURL);
      this.previewURL = URL.createObjectURL(result.blob);
      return true;
    } catch (_) {
      if (token === this.task) this.error = "选择暂未保存，请重新选择。";
      return false;
    } finally {
      this.selectionSaving = false;
    }
  },
  get electronicAmount() {
    const order = this.draft?.order;
    return order && ["paid", "verifying"].includes(order.status)
      ? order.amount
      : this.dualResults
        ? this.selectedVersion?.amount || 0
        : 980;
  },
  get electronicPrice() {
    return (this.electronicAmount / 100).toFixed(2);
  },
  get paymentLabel() {
    return this.paying
      ? "正在确认…"
      : this.draft?.order?.status === "verifying"
        ? "查询支付结果"
        : "确认付款 ¥" + this.electronicPrice;
  },
  get primaryLabel() {
    if (this.processing) return "正在制作…";
    if (this.saving) return "保存中…";
    if (this.selectionSaving) return "正在选择…";
    if (this.draft?.savedId) return "查看照片";
    if (this.unlocked) return this.error ? "重试保存" : "保存到知拍相册";
    const order = this.draft?.order;
    if (order?.handoff || order?.status === "verifying")
      return checkoutLabel("electronic", this.paymentMethod, order);
    if (!this.dualResults) return "解锁并保存";
    return this.canPurchaseVersion && this.selectedVersion
      ? "解锁" + this.selectedVersion.shortName
      : this.resultVersions.some(v => v.status === "ready" && !v.previewError)
        ? "请选择可查看的版本"
        : "暂无可解锁版本";
  },
  reset() {
    this.task++;
    this.stopCamera();
    this.releaseURLs();
    this.draft = null;
    this.replacingPhoto = false;
    this.detection = null;
    this.confirmationWrite = null;
    this.confirmationRevision = 0;
    this.phoneContext = null;
    this.sourcePhoto = null;
    this.standardBlob = null;
    this.standardWidth = 0;
    this.standardHeight = 0;
    this.outputBlob = null;
    this.selectionSaving = false;
    this.previewing = false;
    this.renderTask++;
    this.editRevision = 0;
    this.fields = {};
    this.cropPointers = {};
    this.panel = null;
    this.error = "";
    this.cameraError = "";
    this.liveCheckReady = false;
    this.personalLiveScenario = "no_face";
    this.collectionLiveScenario = "no_face";
    this.editingFrom = "camera";
    this.creationContext = null;
    this.captureSpecId = null;
    this.captureBackground = null;
    this.step = "capture";
    this.restoring = false;
    this.restoreId = null;
  },
  releaseURLs() {
    this.clearVersions();
    for (const key of ["sourceURL", "previewURL", "standardURL"]) {
      if (this[key]) URL.revokeObjectURL(this[key]);
      this[key] = "";
    }
  },
  snapshot(draft = this.draft, output = this.outputBlob) {
    return {
      id: draft.id,
      draft: {
        ...draft,
        order: draft.order
          ? {
              ...draft.order,
            }
          : null,
      },
      photo: {
        ...this.sourcePhoto,
      },
      standard: this.standardBlob,
      standardWidth: this.standardWidth,
      standardHeight: this.standardHeight,
      output,
      versions: Object.fromEntries(
        Object.entries(this.versions).map(([id, value]) => [id, { ...value }]),
      ),
      returnTo: cameraReturnPath(this.returnTo, this.creationContext?.returnTo),
      editingFrom: this.editingFrom,
      creationContext: this.creationContext
        ? {
            ...this.creationContext,
          }
        : null,
    };
  },
  async syncLocation() {
    if (paymentReturnBlocked()) return;
    const q = new URLSearchParams(location.search);
    const familyReturn = q.get("page") === "camera" && history.state?.familyCameraReturn;
    if (this.familyCamera) {
      const context = this.creationContext;
      if (familyReturn !== context.returnTo || context.owner !== getStore("account")?.session?.phone) {
        this.reset();
      } else {
        const next = q.get("camera") === "confirm" && this.sourcePhoto ? "confirm" : "capture";
        if (q.get("camera") !== next) this.route(next, true);
        else if (next === "confirm") this.stopCamera();
        else if (this.cameraAllowed && !liveCameraStream && !this.cameraStarting)
          this.$nextTick(() => this.startCamera());
        return;
      }
    }
    // A refresh or browser Forward must not turn a family photo into a personal order.
    if (familyReturn) {
      backInArchive(cameraReturnPath(familyReturn, archivePath("family")));
      return;
    }
    if (
      this.draft &&
      !this.restoring &&
      !this.processing &&
      !this.paying &&
      !this.saving &&
      !this.selectionSaving
    ) {
      const moved =
        q.get("page") !== "camera" ||
        q.get("camera") !== this.step ||
        (this.step !== "capture" && q.get("session") !== this.draft.id);
      if (
        moved &&
        (this.taskSheet ||
          this.panel === "detectionScenario" ||
          this.panel === "spec")
      ) {
        this.closePanel();
        this.route(this.step === "capture" ? "capture" : "confirm", true);
        return;
      }
      if (moved && this.step === "capture" && this.replacingPhoto) {
        this.replacingPhoto = false;
        this.route("confirm", true);
        return;
      }
      if (
        moved &&
        (this.step === "confirm" ||
          (this.step === "capture" &&
            q.get("page") === "camera" &&
            q.get("camera") === "confirm"))
      ) {
        this.exit(true);
        return;
      }
    }
    if (
      this.draft &&
      !this.restoring &&
      (this.processing || this.paying || this.saving || this.selectionSaving)
    ) {
      const lockedStep =
        this.processing && !this.draft.retryVersionId ? "confirm" : this.step;
      if (
        q.get("page") !== "camera" ||
        q.get("camera") !== lockedStep ||
        q.get("session") !== this.draft.id
      )
        this.route(lockedStep, true);
      return;
    }
    if (
      !this.restoring &&
      this.step === "editor" &&
      this.hasResults &&
      (q.get("page") !== "camera" ||
        q.get("camera") !== "editor" ||
        q.get("session") !== this.draft?.id)
    ) {
      this.route("editor", true);
      this.back();
      return;
    }
    if (q.get("page") !== "camera") {
      this.task++;
      this.renderTask++;
      this.previewing = false;
      this.restoring = false;
      this.restoreId = null;
      this.stopCamera();
      this.panel = null;
      this.captureGuideStep = 0;
      return;
    }
    const requested = q.get("camera") || "capture";
    if (requested === "capture" && !this.draft) {
      const selection = this.entrySpecification({
        specId: q.get("spec"),
        background: q.get("background"),
      });
      if (selection) {
        this.creationContext = { intent: "specification", ...selection };
        this.captureSpecId = selection.specId;
        this.captureBackground = selection.background;
        this.returnTo = cameraReturnPath(
          q.get("back"),
          "/?page=specifications",
        );
      }
    }
    let next = ["capture", "confirm", "editor", "saved"].includes(requested)
      ? requested
      : "confirm";
    const id = q.get("session");
    if (
      id &&
      (id !== this.draft?.id ||
        (this.draft?.order &&
          getStore("orderCenter")?.electronic.some(
            (receipt) =>
              receipt.id === this.draft.order.id &&
              (receipt.status !== this.draft.order.status ||
                receipt.savedId !== (this.draft.savedId || null)),
          )) ||
        (this.draft?.order &&
          this.draft.order.owner !== getStore("account")?.session?.phone))
    ) {
      await this.restore(id, next);
      return;
    }
    if (["editor", "saved"].includes(next) && !this.hasResults)
      next = "confirm";
    if (next === "editor" && this.draft?.savedId && this.unlocked)
      next = "saved";
    this.step = next !== "capture" && !this.draft ? "capture" : next;
    this.cameraStep = this.step;
    if (requested !== this.step) this.route(this.step, true);
    if (this.step !== "capture") {
      this.stopCamera();
      this.captureGuideStep = 0;
    } else {
      this.maybeStartCaptureGuide();
      if (this.cameraAllowed && !liveCameraStream && !this.cameraStarting)
        this.$nextTick(() => this.startCamera());
    }
  },
  async restore(id, next) {
    if (this.restoring && this.restoreId === id) return;
    const token = ++this.task;
    this.restoring = true;
    this.restoreId = id;
    this.panel = null;
    this.renderTask++;
    this.stopCamera();
    this.error = "";
    try {
      const record = await readCameraSession(id);
      if (
        token !== this.task ||
        !this.active ||
        new URLSearchParams(location.search).get("session") !== id
      )
        return;
      if (!record?.photo?.blob) throw Error("missing");
      if (
        record.draft?.order &&
        record.draft.order.owner !== getStore("account")?.session?.phone
      )
        throw Error("owner");
      this.releaseURLs();
      this.draft = {
        background: null,
        ...record.draft,
        order: record.draft.order
          ? {
              ...record.draft.order,
            }
          : null,
      };
      const protectedResult = versionIsProtected(this.draft);
      let settingsChanged = false;
      let selectionDefaulted = false;
      let retiredOrder = null;
      if (
        !protectedResult &&
        record.creationContext?.intent !== "collectionCapture"
      ) {
        const state = specificationBackgroundState(
          this.draft.specId,
          this.draft.background,
          this.specs,
          this.colors,
        );
        if (this.draft.background !== state.background || !state.background) {
          if (this.draft.order?.owner) {
            retiredOrder = {
              ...this.draft.order,
              status: "cancelled",
              sessionAvailable: false,
              sessionId: this.draft.id,
              photo: { blob: record.output },
            };
            this.draft.order = null;
          }
          this.draft.background = state.background;
          this.draft.format =
            state.background === "transparent" ? "png" : "jpeg";
          this.draft.status = "queued";
          this.draft.failureReason = "";
          this.draft.failureKind = this.draft.failureStage = null;
          this.draft.detectionProof = this.draft.detectionResult = null;
          this.draft.resultMode =
            this.draft.selectedVersionId =
            this.draft.retryVersionId =
              null;
          record.output = record.standard = null;
          record.standardWidth = record.standardHeight = 0;
          record.versions = {};
          settingsChanged = true;
        }
        this.draft.specificationSnapshot = { ...this.specFor(this.draft) };
        const color = state.colors.find(
          (item) => item.value === state.background,
        );
        this.draft.backgroundSnapshot = color ? { ...color } : null;
      }
      for (const key of [
        "customWidth",
        "customHeight",
        "ratioWidth",
        "ratioHeight",
      ])
        delete this.draft[key];
      this.sourcePhoto = record.photo;
      this.outputBlob = record.output || null;
      this.standardBlob = record.standard || record.output || null;
      this.standardWidth = record.standardWidth || record.draft.outputWidth;
      this.standardHeight = record.standardHeight || record.draft.outputHeight;
      this.editRevision = record.draft.renderRevision || 0;
      this.draft.renderRevision = this.editRevision;
      if (this.standardBlob)
        this.standardURL = URL.createObjectURL(this.standardBlob);
      this.sourceURL = URL.createObjectURL(record.photo.blob);
      if (this.outputBlob)
        this.previewURL = URL.createObjectURL(this.outputBlob);
      this.setVersionResults(record.versions);
      if (this.dualResults) {
        for (const id of Object.keys(this.versions))
          if (
            ["processing", "awaiting_result"].includes(this.versions[id].status)
          )
            this.versions[id] = failedVersion(
              "本版本重试已中断，已完成的照片仍然保留，请重试。",
            );
        this.draft.retryVersionId = null;
        if (!this.draft.order && !this.draft.selectedVersionId && !protectedResult) {
          const available = defaultPhotoVersion(this.versions);
          if (available) {
            this.draft.selectedVersionId = available.id;
            this.draft.versionSelection = "default";
            selectionDefaulted = true;
          }
        }
        const protectedId = this.draft.order?.versionId;
        const chosen =
          this.versions[protectedId || this.draft.selectedVersionId];
        if (chosen?.status === "ready" && chosen.blob) {
          this.outputBlob = chosen.blob;
          if (this.previewURL) URL.revokeObjectURL(this.previewURL);
          this.previewURL = URL.createObjectURL(chosen.blob);
        }
      }
      this.returnTo = cameraReturnPath(
        record.returnTo,
        record.creationContext?.returnTo,
      );
      this.detection = this.draft.detectionResult || null;
      this.editingFrom = record.editingFrom;
      this.creationContext = record.creationContext;
      if (settingsChanged || selectionDefaulted) {
        await this.persistConfirmationSettings(retiredOrder);
        if (token !== this.task || !this.active) return;
      }
      // Pair old unpaid previews without replacing their already rendered ordinary output.
      // Financially protected legacy records retain their original single-result contract.
      if (
        !this.dualResults &&
        this.outputBlob &&
        this.draft.status === "ready" &&
        !this.draft.order &&
        !versionIsProtected(this.draft) &&
        !this.collectionCapture
      ) {
        const original = this.outputBlob;
        const paired = await makePhotoVersions(
          this.standardBlob || original,
          this.draft,
          (blob, settings) =>
            cameraAwait(renderCameraPhoto(blob, settings), 15000),
        );
        if (token !== this.task || !this.active) return;
        paired.ordinary = {
          status: "ready",
          blob: original,
          reason: "",
          width: this.draft.outputWidth,
          height: this.draft.outputHeight,
        };
        const pairedDraft = {
          ...this.draft,
          resultMode: "dual",
          selectedVersionId: "ordinary",
          versionSelection: "default",
        };
        try {
          await writeCameraSession(
            { ...this.snapshot(pairedDraft, original), versions: paired },
          );
          if (token !== this.task || !this.active) return;
          this.setVersionResults(paired);
          this.draft = pairedDraft;
        } catch (_) {
          this.error = "双版本预览暂未恢复，原成片已保留，请重新加载。";
        }
      }
      this.error = this.draft.failureReason || "";
      if (
        this.draft.status === "failed" &&
        !["photo", "service"].includes(this.draft.failureKind)
      ) {
        this.draft.failureKind = "service";
        this.draft.failureReason = "本次制作未完成，请稍后再试。";
        this.error = this.draft.failureReason;
      }
      if (this.draft.status === "processing") {
        this.draft.status = "failed";
        this.draft.failureKind = "service";
        this.draft.failureReason =
          "本次制作已中断，原照片和设置已保留，请重新开始。";
        this.error = this.draft.failureReason;
        await this.persistConfirmationSettings();
        if (token !== this.task || !this.active) return;
      }
      if (this.draft.status === "checking") {
        this.draft.status = "check_error";
        this.draft.failureStage = "detection";
        this.detection = {
          status: "error",
          checks: [],
          reasons: ["照片检测已中断，请重新检测。原照片和设置已保留。"],
        };
        this.draft.detectionResult = this.detection;
        this.draft.detectionProof = null;
        await this.persistConfirmationSettings();
        if (token !== this.task || !this.active) return;
      }
      if (this.draft.status === "awaiting_result" && !this.validDetection) {
        this.draft.status = "queued";
        this.draft.detectionProof = null;
        this.error = "请先检测当前照片，再开始制作。";
      }
      this.step = [
        "failed",
        "awaiting_result",
        "check_warning",
        "check_failed",
        "check_error",
      ].includes(this.draft.status)
        ? "confirm"
        : this.outputBlob
          ? this.draft.savedId
            ? "saved"
            : "editor"
          : "confirm";
      this.cameraStep = this.step;
      if (
        ["check_warning", "check_failed", "check_error"].includes(
          this.draft.status,
        )
      ) {
        this.panel = "photoCheck";
        if (!this.detection)
          this.detection = {
            status: "error",
            checks: [],
            reasons: ["照片检测未完成，请重新检测。"],
          };
        this.focusCameraDialog();
      } else if (this.draft.status === "awaiting_result") {
        this.panel = "makingResult";
        this.focusCameraDialog();
      } else if (this.draft.status === "failed") {
        this.panel = "makingFailure";
        this.focusCameraDialog();
      }
      this.route(this.step, true);
    } catch (_) {
      if (
        token === this.task &&
        this.active &&
        new URLSearchParams(location.search).get("session") === id
      ) {
        this.reset();
        this.step = "capture";
        this.error = "照片未能恢复，请重新选择照片。";
        this.route("capture", true);
      }
    } finally {
      if (token === this.task) {
        this.restoring = false;
        this.restoreId = null;
      }
    }
  },
  route(next, replace = false) {
    const u = new URL(location.href);
    const orderBack = u.searchParams.get("orderBack");
    u.search = "";
    if (orderBack) u.searchParams.set("orderBack", orderBack);
    u.searchParams.set("page", "camera");
    u.searchParams.set("camera", next);
    if (
      next === "capture" &&
      this.creationContext?.intent === "specification"
    ) {
      const selected = this.draft || this.creationContext;
      u.searchParams.set("spec", selected.specId);
      if (selected.background)
        u.searchParams.set("background", selected.background);
      u.searchParams.set("back", this.returnTo);
    }
    if (next !== "capture" && this.draft)
      u.searchParams.set("session", this.draft.id);
    this.step = this.cameraStep = next;
    if (this.familyCamera)
      history.replaceState(history.state, "", u);
    else
      history[replace ? "replaceState" : "pushState"]({}, "", u);
    window.dispatchEvent(new Event("zhipai-route"));
  },
  exit(replace = false) {
    if (this.processing || this.paying || this.saving || this.selectionSaving)
      return;
    if (this.taskSheet || this.panel === "detectionScenario") {
      this.closePanel();
      return;
    }
    this.stopCamera();
    this.step = this.cameraStep = "capture";
    this.replacingPhoto = false;
    if (
      this.editingFrom === "print" &&
      this.$store.photoChoice.printReturnContext
    ) {
      this.$store.photoChoice.resumePrint();
      return;
    }
    const target = cameraReturnPath(
      this.returnTo,
      this.creationContext?.returnTo,
    );
    history[replace ? "replaceState" : "pushState"]({}, "", target);
    window.dispatchEvent(new Event("zhipai-route"));
  },
  back() {
    if (
      this.processing ||
      this.checking ||
      (this.panel === "photoCheck" && this.detection?.status === "passed") ||
      this.paying ||
      this.saving ||
      this.selectionSaving ||
      this.restoring
    )
      return;
    if (this.panel) {
      this.closePanel();
      return;
    }
    if (this.familyCamera) return this.finishFamilyCamera();
    if (this.step === "editor") {
      if (
        this.draft?.order?.owner &&
        this.draft.order.owner !== getStore("account")?.session?.phone
      ) {
        this.error = "请使用原付款账号查看并保存这张照片。";
        return;
      }
      if (this.draft?.order?.status === "verifying") {
        this.openPayment();
        return;
      }
      if (this.unlocked) return this.leavePaidResult();
      this.error = "";
      this.previousFocus = document.activeElement;
      this.panel = "discardResult";
      this.focusCameraDialog();
      return;
    }
    if (this.step === "capture" && this.replacingPhoto && this.draft) {
      this.replacingPhoto = false;
      this.route("confirm");
      return;
    }
    if (!this.busy && returnToOrderCenter()) return;
    this.exit();
  },
  async leavePaidResult() {
    if (!this.unlocked || this.busy) return;
    if (!this.draft.savedId) await this.saveFinished();
    if (this.draft?.savedId) {
      this.step = this.cameraStep = "saved";
      this.finish();
    }
  },
  replaceConfirmationPhoto() {
    if (this.busy || this.step !== "confirm") return;
    if (this.confirmationFromCamera) {
      this.retake();
      return;
    }
    if (this.draft?.source === "phone") {
      this.openPicker();
      return;
    }
    this.$store.photoChoice.show({
      intent: "camera",
      sources: ["finished", "phone"],
      exitTo: this.returnTo,
      returnTo: location.pathname + location.search,
      cameraCaller: this.editingFrom,
      cameraCreationContext: this.creationContext
        ? { ...this.creationContext }
        : null,
      replaceSession: this.draft?.id,
    });
  },
  openPicker() {
    if (this.busy) return;
    this.phoneContext = {
      exitTo: this.returnTo,
      intent: "camera",
      cameraCaller: this.editingFrom,
      cameraCreationContext: this.creationContext
        ? {
            ...this.creationContext,
          }
        : null,
      returnTo: location.pathname + location.search,
      replaceSession:
        this.step === "confirm" || this.replacingPhoto ? this.draft?.id : null,
    };
    this.$refs.sourceInput.value = "";
    this.$refs.sourceInput.click();
  },
  async phoneSelected(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    const sourceRoute = location.pathname + location.search,
      task = this.task,
      context = this.phoneContext || {
        intent: this.editingFrom,
        returnTo: this.returnTo,
      };
    this.phoneContext = null;
    if (!file) return;
    try {
      if (
        !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
        file.size > 30 * 1048576
      )
        throw Error("file");
      const photo = await uploadedPhoto(file);
      if (sourceRoute !== location.pathname + location.search || task !== this.task) return;
      if (this.familyCamera) {
        this.prepareFamilyPhoto(photo);
        return;
      }
      if (
        context.replaceSession &&
        (context.replaceSession !== this.draft?.id ||
          (this.step !== "confirm" &&
            !(this.step === "capture" && this.replacingPhoto)) ||
          this.busy)
      )
        return;
      if (externalPhotoIntents.has(context.intent)) {
        window.dispatchEvent(
          new CustomEvent("zhipai-photo-chosen", {
            detail: {
              context,
              kind: "phone",
              photo,
            },
          }),
        );
        return;
      }
      this.returnTo = cameraReturnPath(
        context.exitTo || context.returnTo,
        this.returnTo,
      );
      this.editingFrom = context.cameraCaller || context.intent || "camera";
      if (context.cameraCreationContext) {
        this.creationContext = {
          ...context.cameraCreationContext,
        };
        if (context.cameraCreationContext.intent === "specification") {
          this.captureSpecId = context.cameraCreationContext.specId || null;
          this.captureBackground =
            context.cameraCreationContext.background ?? null;
        }
      }
      await this.newDraft(
        context.photoSource === "camera" ? "camera" : "phone",
        photo,
        !!context.replaceSession,
      );
    } catch (_) {
      if (sourceRoute !== location.pathname + location.search || task !== this.task) return;
      const message = "照片无法读取，请选择30 MB以内的 JPG、PNG 或 WebP。";
      if (externalPhotoIntents.has(context.intent))
        window.dispatchEvent(
          new CustomEvent("zhipai-phone-error", {
            detail: {
              context,
              message,
            },
          }),
        );
      else this.toast(message);
    }
  },
  get guidedLens() {
    const mode=this.creationContext?.captureMode;
    return this.collectionCapture && ["front","rear"].includes(mode) ? mode : null;
  },
  get canShowCollectionPromptVideo() {
    return (
      !!this.guidedLens &&
      this.cameraReady &&
      !this.collectionPromptVideo &&
      this.collectionCountdown === null &&
      !!collectionPromptVideoUrl(this.collectionRule?.ruleCode)
    );
  },
  toggleCollectionVoice() {
    this.collectionVoiceEnabled = !this.collectionVoiceEnabled;
    collectionVoice.setEnabled(this.collectionVoiceEnabled);
    if (!this.collectionVoiceEnabled && this.collectionGuidanceGate?.voicePending) {
      this.finishCollectionGuidanceMedia(this.collectionGuidanceGate.id, "voice");
    }
  },
  cancelCollectionCountdown() {
    if (this.collectionCountdownTimer) {
      clearTimeout(this.collectionCountdownTimer);
      this.collectionCountdownTimer = null;
    }
    this.collectionCountdown = null;
  },
  cancelCollectionGuidance() {
    this.cancelCollectionCountdown();
    this.collectionGuidanceGate = null;
    this.collectionPromptVideo = null;
    collectionVoice.cancel();
  },
  finishCollectionGuidanceMedia(id, channel) {
    const gate = this.collectionGuidanceGate;
    if (!gate || gate.id !== id) return;
    if (channel === "video") {
      gate.videoPending = false;
      if (this.collectionPromptVideo?.id === id) {
        this.collectionPromptVideo = null;
      }
    } else if (channel === "voice") {
      gate.voicePending = false;
    }
    if (!gate.videoPending && !gate.voicePending) {
      this.collectionGuidanceGate = null;
    }
  },
  finishCollectionPromptVideo(id) {
    this.finishCollectionGuidanceMedia(id, "video");
  },
  beginCollectionPromptGuidance(rule, { showVideo = true, force = false } = {}) {
    if (!rule || !this.guidedLens || !this.cameraReady) return;
    if (!force && this.collectionGuidanceGate) return;
    const videoUrl = showVideo ? collectionPromptVideoUrl(rule.ruleCode) : null;
    const now = Date.now();
    const shouldPlayVideo =
      !!videoUrl &&
      (force ||
        rule.ruleCode !== this.collectionLastVideoRule ||
        now - this.collectionLastVideoAt >= 7500);
    const id = Date.now() + Math.random();
    const gate = {
      id,
      videoPending: shouldPlayVideo,
      voicePending: false,
    };
    if (shouldPlayVideo) {
      this.collectionLastVideoRule = rule.ruleCode;
      this.collectionLastVideoAt = now;
      this.collectionPromptVideo = {
        id,
        ruleCode: rule.ruleCode,
        url: videoUrl,
        instruction: rule.displayText,
      };
    }
    const spoke = collectionVoice.speak(rule.voiceText || rule.displayText, {
      ruleCode: rule.ruleCode,
      force,
      onFinished: () => this.finishCollectionGuidanceMedia(id, "voice"),
    });
    gate.voicePending = Boolean(spoke);
    if (gate.videoPending || gate.voicePending) {
      this.collectionGuidanceGate = gate;
    }
  },
  showCollectionPromptVideo() {
    if (!this.canShowCollectionPromptVideo) return;
    this.beginCollectionPromptGuidance(this.collectionRule, {
      showVideo: true,
      force: true,
    });
  },
  startCollectionCountdown(generation) {
    if (
      this.collectionCountdown !== null ||
      this.collectionCountdownTimer ||
      !this.cameraReady ||
      this.captureBusy
    )
      return;
    this.cancelCollectionGuidance();
    let remaining = 3;
    this.collectionCountdown = remaining;
    collectionVoice.announceCountdown(remaining);
    const tick = async () => {
      if (
        this.cameraGeneration !== generation ||
        !this.cameraReady ||
        this.step !== "capture" ||
        this.captureBusy
      ) {
        this.cancelCollectionCountdown();
        return;
      }
      remaining -= 1;
      if (remaining > 0) {
        this.collectionCountdown = remaining;
        collectionVoice.announceCountdown(remaining);
        this.collectionCountdownTimer = setTimeout(tick, 1000);
        return;
      }
      this.collectionCountdownTimer = null;
      this.collectionCountdown = null;
      collectionVoice.speak("拍摄完成", { force: true });
      await this.capture();
    };
    this.collectionCountdownTimer = setTimeout(tick, 1000);
  },
  async startFraming(video, generation) {
    if (!this.guidedLens && !this.personalLiveCamera) return;
    this.liveCheckReady = false;
    if (this.guidedLens) {
      this.framingState = "waiting";
      this.collectionLiveScenario = "no_face";
      this.collectionRule = COLLECTION_FACE_RULES.no_face;
      this.collectionLastVideoRule = null;
      this.collectionLastVideoAt = 0;
      this.cancelCollectionGuidance();
      collectionVoice.reset();
      collectionVoice.setEnabled(this.collectionVoiceEnabled);
    } else {
      this.personalLiveScenario = "no_face";
    }
    let detector = null;
    try {
      const mod = await import("./live-face-detector.js");
      detector = await mod.createLiveFaceDetector();
    } catch (_) {
      detector = null;
    }
    if (this.cameraGeneration !== generation || !this.cameraReady) return;
    if (!detector) {
      if (this.guidedLens) this.framingState = "demo";
      else {
        this.personalLiveScenario = "pass";
        this.liveCheckReady = true;
      }
      return;
    }
    let consecutive = 0;
    let lastFailedRuleCode = null;
    let failedStreak = 0;
    const check = async () => {
      if (
        this.cameraGeneration !== generation ||
        !this.cameraReady ||
        this.captureBusy
      )
        return;
      try {
        if (!video.videoWidth || !video.videoHeight) {
          this.framingTimer = setTimeout(check, 250);
          return;
        }
        const view = visibleVideoViewport(
          video,
          this.collectionCapture ? null : this.$refs?.viewfinderBox,
        );
        const rawFaces = await detector.detect(video);
        if (this.cameraGeneration !== generation || !this.cameraReady) return;
        const visibleFaces = projectFacesToViewport(rawFaces, view);
        const faceScenario = evaluateLiveFacesScenario(
          visibleFaces,
          view.width,
          view.height,
        );
        if (this.guidedLens) {
          const lightingPoor = isVideoLightingPoor(video, view);
          const backgroundCluttered = isVideoBackgroundCluttered(video, view);
          const evaluation = evaluateCollectionFaceRule(
            visibleFaces,
            view.width,
            view.height,
            {
              lightingPoor,
              backgroundCluttered,
              mirrored: this.lens === "front",
            },
          );
          this.liveCheckReady = true;
          // While a guidance video or voice cue is playing, keep current guidance locked (iOS FaceCheckGuidancePlaybackGate).
          if (!this.collectionGuidanceGate) {
            this.collectionRule = evaluation.rule;
            this.collectionLiveScenario = evaluation.passed
              ? "pass"
              : evaluation.rule.ruleCode === "faceCount"
                ? "multiple"
                : evaluation.rule.ruleCode === "no_face"
                  ? "no_face"
                  : evaluation.rule.ruleCode === "exposureAnchor"
                    ? "lighting_poor"
                    : ["roll_left", "roll_right", "yaw_left", "yaw_right", "pitch_up", "pitch_down"].includes(
                          evaluation.rule.ruleCode,
                        )
                      ? "posture_tilted"
                      : "face_out_of_frame";
            if (evaluation.passed) {
              failedStreak = 0;
              lastFailedRuleCode = null;
              consecutive += 1;
              this.framingState = consecutive >= 2 ? "ready" : "waiting";
              if (this.framingState === "ready" && this.guidedLens === "front") {
                this.startCollectionCountdown(generation);
              }
            } else {
              consecutive = 0;
              this.framingState = "waiting";
              if (this.collectionCountdown !== null) {
                this.cancelCollectionCountdown();
              }
              if (evaluation.rule.ruleCode === lastFailedRuleCode) {
                failedStreak += 1;
              } else {
                lastFailedRuleCode = evaluation.rule.ruleCode;
                failedStreak = 1;
              }
              // Trigger paired guidance video + voice once a failure holds steady (~600ms).
              if (failedStreak >= 2) {
                this.beginCollectionPromptGuidance(evaluation.rule, {
                  showVideo: true,
                  force: false,
                });
              }
            }
          }
        } else if (this.personalLiveCamera) {
          let scenario = faceScenario;
          if (scenario === "pass" && isVideoBackgroundCluttered(video, view)) {
            scenario = "background_cluttered";
          }
          this.personalLiveScenario = scenario;
          this.liveCheckReady = true;
        }
        this.framingTimer = setTimeout(check, 320);
      } catch (_) {
        if (this.cameraGeneration === generation) {
          this.framingTimer = setTimeout(check, 500);
        }
      }
    };
    check();
  },
  demoFramingPass() {
    if(!this.guidedLens || !this.cameraReady || this.framingState!=="demo") return;
    this.collectionLiveScenario="pass";
    this.framingState="ready";
    if(this.guidedLens==="front") this.capture();
  },
  async startCamera() {
    if (
      this.cameraStarting ||
      !this.active ||
      this.step !== "capture" ||
      document.hidden
    )
      return;
    this.cameraAllowed = true;
    this.cameraStarting = true;
    this.cameraError = "";
    const generation = ++this.cameraGeneration;
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw Error("unsupported");
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: {
            ideal: this.lens === "front" ? "user" : "environment",
          },
          width: {
            ideal: 1920,
          },
          height: {
            ideal: 1440,
          },
        },
      });
      if (
        generation !== this.cameraGeneration ||
        !this.active ||
        this.step !== "capture"
      ) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      liveCameraStream = stream;
      const video = this.$refs.liveVideo;
      video.srcObject = stream;
      await video.play();
      if (generation === this.cameraGeneration) {
        this.cameraReady = true;
        this.startFraming(video,generation);
      }
    } catch (e) {
      if (generation === this.cameraGeneration) {
        this.stopCamera();
        this.cameraError =
          e.name === "NotAllowedError"
            ? "请在浏览器设置中允许使用相机。"
            : "相机暂时无法开启，可以使用设备拍照。";
      }
    } finally {
      if (generation === this.cameraGeneration) this.cameraStarting = false;
    }
  },
  stopCamera() {
    clearTimeout(this.framingTimer);
    this.cancelCollectionGuidance();
    this.framingState = "waiting";
    this.liveCheckReady = false;
    this.collectionRule = COLLECTION_FACE_RULES.no_face;
    this.cameraGeneration++;
    liveCameraStream?.getTracks().forEach((t) => t.stop());
    liveCameraStream = null;
    if (this.$refs.liveVideo) this.$refs.liveVideo.srcObject = null;
    this.cameraReady = false;
    this.cameraStarting = false;
  },
  switchLens() {
    if (this.cameraStarting || this.captureBusy) return;
    this.lens = this.lens === "front" ? "back" : "front";
    this.stopCamera();
    this.startCamera();
  },
  deviceCapture() {
    this.phoneContext = {
      intent: "camera",
      photoSource: "camera",
      cameraCaller: this.editingFrom,
      cameraCreationContext: this.creationContext
        ? {
            ...this.creationContext,
          }
        : null,
      returnTo: this.returnTo,
      replaceSession: this.replacingPhoto ? this.draft?.id : null,
    };
    this.$refs.captureInput.click();
  },
  async capture() {
    if (
      !this.cameraReady ||
      this.busy ||
      (this.guidedLens && this.framingState !== "ready") ||
      (this.personalLiveCamera &&
        (!this.liveCheckReady || !this.personalLiveCheck.canCapture))
    )
      return;
    const video = this.$refs.liveVideo;
    if (!video?.videoWidth || !video?.videoHeight) return;
    this.captureBusy = true;
    const generation = this.cameraGeneration;
    try {
      const viewport = visibleVideoViewport(
        video,
        this.collectionCapture ? null : this.$refs?.viewfinderBox,
      );
      const photo = await captureCameraPhoto(video, {
        viewport,
        mirrored: this.lens === "front",
      });
      if (generation !== this.cameraGeneration || !this.active) return;
      await this.newDraft("camera", photo);
    } catch (_) {
      this.toast("拍摄未完成，请再试一次。");
    } finally {
      this.captureBusy = false;
    }
  },
  focusCameraBack() {
    this.$nextTick(() => {
      if (this.active && this.familyCamera && this.step === "capture")
        this.$refs.captureBack?.focus({ preventScroll: true });
    });
  },
  finishFamilyCamera() {
    const { returnTo } = this.creationContext;
    this.reset();
    backInArchive(returnTo);
  },
  prepareFamilyPhoto(photo) {
    if (!this.familyCamera || !this.active || this.step !== "capture" || !photo?.blob) return;
    let url;
    try {
      url = URL.createObjectURL(photo.blob);
    } catch {
      this.toast("照片未能读取，请重试。");
      return;
    }
    this.task++;
    this.releaseURLs();
    this.sourcePhoto = photo;
    this.sourceURL = url;
    this.error = "";
    this.route("confirm", true);
    this.focusStageTitle();
  },
  retakeFamilyPhoto() {
    if (!this.familyCamera || this.step !== "confirm" || this.busy) return;
    this.task++;
    this.releaseURLs();
    this.sourcePhoto = null;
    this.error = "";
    this.cameraAllowed = true;
    this.route("capture", true);
    this.focusCameraBack();
  },
  async saveFamilyPhoto() {
    if (!this.canSaveFamilyPhoto || !this.active) return;
    const task = this.task;
    const { owner, memberId } = this.creationContext;
    const photo = { ...this.sourcePhoto, addedAt: Date.now() };
    this.selectionSaving = true;
    this.error = "";
    try {
      await updateArchive(owner, (state) => {
        if (task !== this.task || !this.active) throw new Error("已退出拍摄。");
        appendFamilyPhotos(state, memberId, [photo]);
      });
      if (task === this.task && this.active) this.finishFamilyCamera();
    } catch (error) {
      if (task === this.task && this.active)
        this.error = /已不存在|请登录/.test(error.message || "")
          ? error.message
          : "照片未能保存，请重试。";
    } finally {
      if (task === this.task) this.selectionSaving = false;
    }
  },
  async newDraft(source, photo, preserveSettings = false) {
    if (this.familyCamera) return this.prepareFamilyPhoto(photo);
    if (!photo?.blob) {
      this.toast("照片文件不可用，请重新选图。");
      return;
    }
    const selected =
      preserveSettings && !this.collectionCapture && this.draft
        ? { specId: this.draft.specId, background: this.draft.background }
        : this.replacingPhoto && !this.collectionCapture && this.draft
          ? {
              specId: this.captureSpecId || this.draft.specId,
              background:
                this.captureBackground !== null &&
                this.captureBackground !== undefined
                  ? this.captureBackground
                  : this.draft.background,
            }
          : !this.collectionCapture &&
              this.creationContext?.intent === "specification"
            ? {
                specId: this.captureSpecId || this.creationContext.specId,
                background:
                  this.captureBackground !== null &&
                  this.captureBackground !== undefined
                    ? this.captureBackground
                    : this.creationContext.background,
              }
            : !this.collectionCapture &&
                (this.captureSpecId || this.captureBackground !== null)
              ? {
                  specId: this.captureSpecId || "two",
                  background:
                    this.captureBackground !== null
                      ? this.captureBackground
                      : "#438bc6",
                }
              : null;
    this.captureSpecId = null;
    this.captureBackground = null;
    const preset = this.specFor(selected);
    const background = this.collectionCapture
      ? "#438bc6"
      : specificationBackgroundState(
          preset.id,
          selected ? selected.background : "#438bc6",
          this.specs,
          this.colors,
        ).background;
    this.replacingPhoto = false;
    this.detection = null;
    this.panel = null;
    this.task++;
    this.releaseURLs();
    this.sourcePhoto = photo;
    this.sourceURL = URL.createObjectURL(photo.blob);
    this.outputBlob = null;
    this.standardBlob = null;
    this.standardWidth = 0;
    this.standardHeight = 0;
    this.previewing = false;
    this.renderTask++;
    this.editRevision = 0;
    this.error = "";
    const draftId = albumPhotoId();
    const realtimeVerified = source === "camera";
    const realtimeBackgroundWarning = !!(
      realtimeVerified &&
      this.personalLiveCamera &&
      this.personalLiveCheck.status === "warning"
    );
    const realtimeSignature = cameraDetectionSignature(this.detectionConfig);
    this.draft = {
      id: draftId,
      source,
      status: "queued",
      specId: preset.id,
      outputWidth: preset.width,
      outputHeight: preset.height,
      format: background === "transparent" ? "png" : "jpeg",
      background,
      backgroundSnapshot: this.colors.find(
        (color) => color.value === background,
      )
        ? { ...this.colors.find((color) => color.value === background) }
        : null,
      specificationSnapshot: { ...preset },
      scale: 1,
      offsetX: 0,
      offsetY: 0,
      renderRevision: 0,
      savedId: null,
      order: null,
      ...(realtimeVerified
        ? {
            realtimeBackgroundWarning,
            detectionProof: realtimeSignature
              ? {
                  mode: "realtime",
                  sessionId: draftId,
                  sourceId: photo.id || draftId,
                  signature: realtimeSignature,
                  ...(realtimeBackgroundWarning
                    ? { warningAcknowledged: true }
                    : {}),
                }
              : null,
          }
        : {}),
    };
    this.route("confirm");
    try {
      await writeCameraSession(this.snapshot());
    } catch (_) {
      this.error = "照片暂未能备份，请保持当前页面并继续。";
    }
  },
  async persistConfirmationSettings(retiredOrder = null) {
    const record = this.snapshot(),
      task = this.task,
      revision = ++this.confirmationRevision;
    const write = (this.confirmationWrite || Promise.resolve())
      .catch(() => {})
      .then(() => {
        if (task !== this.task || record.id !== this.draft?.id) return;
        return cameraAwait(writeCameraSession(record, retiredOrder), 15000);
      });
    this.confirmationWrite = write;
    try {
      await write;
    } catch (_) {
      if (task === this.task && revision === this.confirmationRevision)
        this.error = "照片设置暂未能备份，请保持当前页面并继续。";
    }
  },
  async commitConfirmationSettings(values) {
    if (!this.canConfigureConfirmation) return;
    const specId = values.specId || this.draft.specId;
    if (!this.specs.some((spec) => spec.id === specId)) return;
    const specChanged = specId !== this.draft.specId;
    // A spec change reconciles the previous color, including the more-spec drawer.
    // A direct color update must be a permitted explicit choice.
    if (
      !specChanged &&
      Object.hasOwn(values, "background") &&
      values.background !== null &&
      !specificationSelection(
        specId,
        values.background,
        this.specs,
        this.colors,
      )
    )
      return;
    const state = specificationBackgroundState(
      specId,
      specChanged
        ? this.draft.background
        : Object.hasOwn(values, "background")
          ? values.background
          : this.draft.background,
      this.specs,
      this.colors,
    );
    values = { ...values, background: state.background };
    const keys = ["specId", "scale", "offsetX", "offsetY", "background"];
    if (
      !keys.some(
        (key) => Object.hasOwn(values, key) && values[key] !== this.draft[key],
      )
    )
      return;
    if (
      Object.hasOwn(values, "specId") &&
      !this.specs.some((spec) => spec.id === values.specId)
    )
      return;
    if (this.draft.status !== "failed") this.error = "";
    for (const key of keys)
      if (Object.hasOwn(values, key)) this.draft[key] = values[key];
    this.captureSpecId = this.draft.specId;
    this.captureBackground = this.draft.background;
    const spec = this.spec;
    this.draft.specificationSnapshot = { ...spec };
    this.draft.backgroundSnapshot = state.colors.find(
      (color) => color.value === state.background,
    )
      ? { ...state.colors.find((color) => color.value === state.background) }
      : null;
    this.draft.outputWidth = spec.width;
    this.draft.outputHeight = spec.height;
    this.draft.format =
      this.draft.background === "transparent" ? "png" : "jpeg";
    if (this.draft.status === "ready") this.draft.status = "queued";
    this.draft.savedId = null;
    this.clearVersions();
    this.draft.resultMode =
      this.draft.selectedVersionId =
      this.draft.retryVersionId =
        null;
    this.outputBlob = null;
    this.standardBlob = null;
    this.standardWidth = 0;
    this.standardHeight = 0;
    for (const key of ["previewURL", "standardURL"]) {
      if (this[key]) URL.revokeObjectURL(this[key]);
      this[key] = "";
    }
    await this.persistConfirmationSettings();
  },
  maybeStartCaptureGuide() {
    if (
      this.page !== "camera" ||
      this.step !== "capture" ||
      this.collectionCapture ||
      this.familyCamera ||
      this.guidedLens ||
      this.panel
    ) {
      this.captureGuideStep = 0;
      return;
    }
    if (!readCaptureGuideSeen() && this.captureGuideStep === 0) {
      this.captureGuideStep = 1;
    }
  },
  openCaptureGuide() {
    if (!this.canReplayCaptureGuide || this.panel) return;
    this.captureGuideStep = 1;
  },
  nextCaptureGuideStep() {
    if (!this.showCaptureGuide) return;
    if (this.captureGuideStep < 2) {
      this.captureGuideStep += 1;
      return;
    }
    this.completeCaptureGuide();
  },
  prevCaptureGuideStep() {
    if (!this.showCaptureGuide) return;
    if (this.captureGuideStep > 1) this.captureGuideStep -= 1;
  },
  skipCaptureGuide() {
    this.completeCaptureGuide();
  },
  completeCaptureGuide() {
    this.captureGuideStep = 0;
    writeCaptureGuideSeen();
  },
  setCaptureBackground(value) {
    if (!this.canConfigureCapture) return;
    if (
      value === this.captureBackground ||
      !specificationSelection(
        this.captureSpec.id,
        value,
        this.specs,
        this.colors,
      )
    )
      return;
    this.captureBackground = value;
  },
  async setConfirmationSpec(id) {
    if (id === this.draft?.specId || !this.specs.some((spec) => spec.id === id))
      return;
    await this.commitConfirmationSettings({
      specId: id,
      scale: 1,
      offsetX: 0,
      offsetY: 0,
    });
  },
  async setConfirmationBackground(value) {
    if (
      value === this.draft?.background ||
      !specificationSelection(
        this.draft?.specId,
        value,
        this.specs,
        this.colors,
      )
    )
      return;
    await this.commitConfirmationSettings({ background: value });
  },
  chooseSpec(id) {
    if (!this.draft || this.busy || !this.specs.some((spec) => spec.id === id))
      return;
    this.openPanel("spec");
    this.fields.specId = id;
    this.fields.scale = 1;
    this.fields.offsetX = 0;
    this.fields.offsetY = 0;
  },
  async processDraft() {
    if (!this.sourcePhoto?.blob || this.busy || this.step !== "confirm") return;
    if (
      this.panel &&
      !(this.panel === "photoCheck" && this.detection?.status === "error")
    )
      return;
    if (!this.specs.some((spec) => spec.id === this.draft.specId)) {
      this.error = "请选择预设规格。";
      return;
    }
    if (["paid", "verifying"].includes(this.draft.order?.status)) {
      this.error = "请先查看当前照片的解锁与保存结果。";
      return;
    }
    if (!this.validateCreationSettings()) return;
    this.task++;
    this.previousFocus = document.activeElement;
    this.error = "";
    this.draft.status = "queued";
    this.draft.failureReason = "";
    this.draft.failureStage = null;
    this.draft.failureKind = null;
    if (!this.requiresPostPhotoCheck) {
      const signature = cameraDetectionSignature(this.detectionConfig);
      this.draft.detectionProof = signature
        ? {
            mode: "realtime",
            sessionId: this.draft.id,
            sourceId: this.sourcePhoto.id || this.draft.id,
            signature,
            ...(this.draft.realtimeBackgroundWarning
              ? { warningAcknowledged: true }
              : {}),
          }
        : null;
      this.draft.detectionResult = null;
      this.detection = null;
      this.panel = null;
      await this.beginMaking();
      return;
    }
    this.draft.detectionProof = null;
    this.draft.detectionResult = null;
    this.detection = null;
    this.panel = "detectionScenario";
    this.persistConfirmationSettings();
    this.focusCameraDialog();
  },
  clearDetectionStepTimers() {
    if (!Array.isArray(this.detectionStepTimers)) {
      this.detectionStepTimers = [];
      return;
    }
    for (const id of this.detectionStepTimers) clearTimeout(id);
    this.detectionStepTimers = [];
  },
  async chooseDetectionScenario(scenario) {
    if (
      this.panel !== "detectionScenario" ||
      !CAMERA_DETECTION_SCENARIOS.some((item) => item.id === scenario) ||
      !this.active ||
      !this.sourcePhoto?.blob ||
      this.busy ||
      this.step !== "confirm" ||
      !this.specs.some((spec) => spec.id === this.draft?.specId) ||
      ["paid", "verifying"].includes(this.draft?.order?.status)
    )
      return;
    if (!this.validateCreationSettings()) return;
    const token = ++this.task;
    this.clearDetectionStepTimers();
    this.error = "";
    this.draft.status = "checking";
    this.draft.failureReason = "";
    this.draft.failureStage = "detection";
    this.draft.failureKind = null;
    this.draft.detectionProof = null;
    const configured = cameraDetectionItems(this.detectionConfig) || [];
    const resolvedPreview = evaluateCameraDetection(
      this.detectionConfig,
      scenario,
    );
    const stopIndex = Math.max(
      0,
      Math.min(
        Number.isInteger(resolvedPreview.activeIndex)
          ? resolvedPreview.activeIndex
          : configured.length - 1,
        Math.max(0, configured.length - 1),
      ),
    );
    this.detection = {
      status: "checking",
      activeIndex: 0,
      checks: configured.map((item, idx) => ({
        ...item,
        status: idx === 0 ? "checking" : "pending",
      })),
      reasons: [],
    };
    this.draft.detectionResult = this.detection;
    this.panel = "photoCheck";
    this.focusCameraDialog();
    const stepsToRun = stopIndex + 1;
    const stepMs = 360;
    const totalCheckMs =
      scenario === "error" ? 420 : Math.max(420, stepsToRun * stepMs + 60);
    if (configured.length > 0 && scenario !== "error") {
      const timers = [];
      for (let stepIdx = 0; stepIdx < stepsToRun; stepIdx++) {
        const isLastStep = stepIdx === stopIndex;
        if (!isLastStep) {
          const passDelay = stepIdx * stepMs + 230;
          const nextDelay = (stepIdx + 1) * stepMs;
          timers.push(
            setTimeout(() => {
              if (
                token !== this.task ||
                !this.active ||
                this.panel !== "photoCheck" ||
                this.detection?.status !== "checking"
              )
                return;
              this.detection = {
                status: "checking",
                activeIndex: stepIdx,
                checks: configured.map((item, idx) => ({
                  ...item,
                  status: idx <= stepIdx ? "passed" : "pending",
                })),
                reasons: [],
              };
              this.draft.detectionResult = this.detection;
            }, passDelay),
          );
          timers.push(
            setTimeout(() => {
              if (
                token !== this.task ||
                !this.active ||
                this.panel !== "photoCheck" ||
                this.detection?.status !== "checking"
              )
                return;
              this.detection = {
                status: "checking",
                activeIndex: stepIdx + 1,
                checks: configured.map((item, idx) => ({
                  ...item,
                  status:
                    idx <= stepIdx
                      ? "passed"
                      : idx === stepIdx + 1
                        ? "checking"
                        : "pending",
                })),
                reasons: [],
              };
              this.draft.detectionResult = this.detection;
            }, nextDelay),
          );
        }
      }
      this.detectionStepTimers = timers;
    }
    try {
      await this.persistConfirmationSettings();
      if (token !== this.task || !this.active) return;
      await cameraAwait(
        new Promise((resolve) => setTimeout(resolve, totalCheckMs)),
        10000,
      );
      if (token !== this.task || !this.active) return;
      this.clearDetectionStepTimers();
      this.detection = evaluateCameraDetection(this.detectionConfig, scenario);
      this.draft.detectionResult = this.detection;
      if (this.detection.status !== "passed") {
        this.draft.status =
          this.detection.status === "error"
            ? "check_error"
            : this.detection.status === "warning"
              ? "check_warning"
              : "check_failed";
        await this.persistConfirmationSettings();
        if (token === this.task && this.active) this.focusCameraDialog();
        return;
      }
      this.draft.detectionProof = {
        sessionId: this.draft.id,
        sourceId: this.sourcePhoto.id || this.draft.id,
        signature: cameraDetectionSignature(this.detectionConfig),
      };
      this.draft.status = "queued";
      this.draft.failureStage = null;
      await this.persistConfirmationSettings();
      if (token !== this.task || !this.active) return;
      await cameraAwait(
        new Promise((resolve) => setTimeout(resolve, 450)),
        2000,
      );
      if (token !== this.task || !this.active) return;
      await this.beginMaking();
    } catch (_) {
      this.clearDetectionStepTimers();
      if (token !== this.task || !this.active) return;
      this.detection = {
        status: "error",
        checks: [],
        reasons: ["本地检测未能完成，请重新检测。"],
      };
      this.draft.status = "check_error";
      this.draft.detectionResult = this.detection;
      this.draft.detectionProof = null;
      await this.persistConfirmationSettings();
      this.focusCameraDialog();
    }
  },
  async continueAfterDetectionWarning() {
    if (
      this.panel !== "photoCheck" ||
      this.detection?.status !== "warning" ||
      !this.active ||
      !this.sourcePhoto?.blob ||
      this.busy ||
      this.step !== "confirm"
    )
      return;
    if (!this.validateCreationSettings()) return;
    this.clearDetectionStepTimers();
    this.draft.detectionProof = {
      sessionId: this.draft.id,
      sourceId: this.sourcePhoto.id || this.draft.id,
      signature: cameraDetectionSignature(this.detectionConfig),
      warningAcknowledged: true,
    };
    this.draft.status = "queued";
    this.draft.failureStage = null;
    await this.persistConfirmationSettings();
    await this.beginMaking();
  },
  replacePhotoFromDetection() {
    if (!this.taskSheet) return;
    this.clearDetectionStepTimers();
    this.task++;
    this.panel = null;
    this.draft.status = "queued";
    this.draft.failureReason = "";
    this.draft.failureStage = null;
    this.draft.failureKind = null;
    this.draft.detectionProof = null;
    this.draft.detectionResult = null;
    this.detection = null;
    this.error = "";
    this.persistConfirmationSettings();
    this.replaceConfirmationPhoto();
  },
  closeTaskSheet() {
    if (
      !this.taskSheet ||
      this.checking ||
      (this.panel === "photoCheck" &&
        ["checking", "passed"].includes(this.detection?.status))
    )
      return;
    this.clearDetectionStepTimers();
    this.task++;
    this.panel = null;
    this.draft.status = "queued";
    this.draft.failureReason = "";
    this.draft.failureStage = null;
    this.draft.failureKind = null;
    this.draft.detectionProof = null;
    this.draft.detectionResult = null;
    this.detection = null;
    this.error = "";
    this.persistConfirmationSettings();
    this.$nextTick(() => {
      if (this.previousFocus?.isConnected)
        this.previousFocus.focus({ preventScroll: true });
      else this.focusStageTitle();
    });
  },
  async beginMaking() {
    const allowedFromPhotoCheck =
      this.panel === "photoCheck" &&
      ["passed", "warning"].includes(this.detection?.status);
    const allowedDirectFromRealtime =
      !this.requiresPostPhotoCheck &&
      (!this.panel || this.panel === "makingFailure");
    if (
      !this.validDetection ||
      (!allowedFromPhotoCheck && !allowedDirectFromRealtime) ||
      this.draft.status !== "queued"
    )
      return;
    if (!this.sourcePhoto?.blob || this.busy || this.step !== "confirm") return;
    if (!this.specs.some((spec) => spec.id === this.draft.specId)) {
      this.error = "请选择预设规格。";
      return;
    }
    if (["paid", "verifying"].includes(this.draft.order?.status)) {
      this.error = "请先查看当前照片的解锁与保存结果。";
      return;
    }
    if (!this.validateCreationSettings()) return;
    this.draft.specificationSnapshot = { ...this.specFor(this.draft) };
    this.draft.backgroundSnapshot = this.colors.find(
      (color) => color.value === this.draft.background,
    )
      ? {
          ...this.colors.find((color) => color.value === this.draft.background),
        }
      : null;
    const token = ++this.task;
    this.renderTask++;
    this.draft.status = "processing";
    this.draft.failureReason = "";
    this.draft.failureKind = null;
    this.error = "";
    this.previousFocus = document.activeElement;
    this.panel = "making";
    this.outputBlob = this.standardBlob = null;
    this.clearVersions();
    this.draft.resultMode = null;
    this.draft.selectedVersionId = null;
    this.draft.retryVersionId = null;
    for (const key of ["previewURL", "standardURL"]) {
      if (this[key]) URL.revokeObjectURL(this[key]);
      this[key] = "";
    }
    this.draft.savedId = null;
    this.route("confirm", true);
    this.focusCameraDialog();
    try {
      await this.persistConfirmationSettings();
      if (token !== this.task || !this.active) return;
      await cameraAwait(
        new Promise((resolve) => setTimeout(resolve, 5000)),
        10000,
      );
      if (token !== this.task || !this.active) return;
      this.draft.status = "awaiting_result";
      await this.persistConfirmationSettings();
      if (token !== this.task || !this.active) return;
      this.panel = "makingResult";
      this.focusCameraDialog();
    } catch (error) {
      await this.showMakingFailure(error, token);
    }
  },
  validateCreationSettings() {
    if (this.collectionCapture) return true;
    if (versionIsProtected(this.draft)) return false;
    const state = this.confirmationBackgroundState;
    const changed = state.background !== this.draft.background;
    if (changed)
      this.commitConfirmationSettings({ background: state.background });
    if (!state.background) {
      this.panel = null;
      this.focusStageTitle();
      return false;
    }
    return !!specificationSelection(
      this.draft.specId,
      this.draft.background,
      this.specs,
      this.colors,
    );
  },
  async chooseMakingResult(outcome) {
    if (this.draft?.retryVersionId && this.step === "editor") {
      await this.chooseVersionRetryResult(outcome);
      return;
    }
    if (
      this.panel !== "makingResult" ||
      this.draft?.status !== "awaiting_result" ||
      this.step !== "confirm" ||
      !this.active ||
      ![
        "success",
        "ordinary_only",
        "retouched_only",
        "failure",
        "service_unavailable",
      ].includes(outcome) ||
      (this.collectionCapture &&
        ["ordinary_only", "retouched_only"].includes(outcome))
    )
      return;
    if (!this.validDetection) {
      this.draft.status = "queued";
      this.panel = null;
      await this.processDraft();
      return;
    }
    const token = ++this.task;
    this.draft.status = "processing";
    this.panel = "making";
    this.focusCameraDialog();
    try {
      await this.persistConfirmationSettings();
      if (token !== this.task || !this.active) return;
      const result = await cameraAwait(
        makeCameraPhotoStep(this.sourcePhoto, {
          outcome: ["ordinary_only", "retouched_only"].includes(outcome)
            ? "success"
            : outcome,
        }),
        25000,
      );
      if (token !== this.task || !this.active) return;
      this.standardBlob = result.blob;
      this.standardWidth = result.width;
      this.standardHeight = result.height;
      this.standardURL = URL.createObjectURL(result.blob);
      if (this.collectionCapture) {
        const context = { ...this.creationContext };
        const blob = await cameraAwait(
          renderPhotoBlob(result.blob, {
            outputWidth: 295,
            outputHeight: 413,
            scale: 1,
            format: "jpeg",
          }),
          15000,
        );
        if (token !== this.task || !this.active) return;
        const photo = {
          id: "collection-" + this.draft.id,
          name: "采集照片.jpg",
          width: 295,
          height: 413,
          type: blob.type,
          size: blob.size,
          blob,
          createdAt: Date.now(),
        };
        this.draft.status = "ready";
        this.panel = null;
        this.step = this.cameraStep = "capture";
        const u = new URL(context.returnTo, location.origin);
        history.pushState(
          {},
          "",
          u.origin === location.origin ? u : "/?page=collection",
        );
        window.dispatchEvent(new Event("zhipai-route"));
        window.dispatchEvent(
          new CustomEvent("zhipai-collection-photo", {
            detail: { recordId: context.recordId, photo },
          }),
        );
        return;
      }
      await this.renderResult(outcome);
      if (token !== this.task || !this.active) return;
      if (this.error)
        throw Object.assign(Error(this.error), { code: "RENDER_FAILED" });
      this.panel = null;
      this.route("editor", true);
      this.focusStageTitle();
    } catch (error) {
      await this.showMakingFailure(error, token);
    }
  },
  async showMakingFailure(error, token) {
    if (token !== this.task || !this.active) return;
    this.draft.status = "failed";
    this.draft.failureStage = "making";
    this.draft.detectionProof = null;
    this.draft.failureKind =
      error?.code === "PHOTO_MAKING_FAILED" ? "photo" : "service";
    this.draft.failureReason =
      error?.code === "PROCESS_TIMEOUT"
        ? "制作等待超时，请稍后再试。"
        : ["PHOTO_MAKING_FAILED", "MAKING_SERVICE_UNAVAILABLE"].includes(
              error?.code,
            )
          ? error.message ||
            (this.draft.failureKind === "photo"
              ? "当前照片未能完成制作，请调整照片后重新开始。"
              : "制作服务暂时不可用，请稍后再试。")
          : "制作服务暂时不可用，请稍后再试。";
    this.error = "";
    this.panel = "makingFailure";
    await this.persistConfirmationSettings();
    this.focusCameraDialog();
  },
  focusCameraDialog() {
    this.$nextTick(() => {
      const dialog = this.workflowModal
        ? this.$refs.cameraWorkflowDialog
        : this.taskSheet
          ? this.$refs.cameraTaskDialog
          : this.$refs.cameraDialog;
      (dialog?.querySelector("button:not([disabled])") || dialog)?.focus({
        preventScroll: true,
      });
    });
  },
  focusStageTitle() {
    this.$nextTick(() => {
      const title =
        this.step === "editor"
          ? this.$refs.cameraResultTitle
          : this.$refs.cameraConfirmTitle;
      title?.focus({ preventScroll: true });
    });
  },
  async renderResult(outcome = "success") {
    if (
      !this.standardBlob ||
      !this.draft ||
      this.paying ||
      this.saving ||
      this.panel !== "making"
    )
      return;
    const token = ++this.renderTask,
      sessionId = this.draft.id,
      revision = ++this.editRevision,
      spec = {
        ...this.spec,
      },
      draft = {
        ...this.draft,
        order: this.draft.order
          ? {
              ...this.draft.order,
            }
          : null,
      };
    draft.outputWidth = spec.width;
    draft.outputHeight = spec.height;
    draft.format = draft.background === "transparent" ? "png" : "jpeg";
    draft.renderRevision = revision;
    draft.status = "ready";
    this.previewing = true;
    this.error = "";
    try {
      const versions = await makePhotoVersions(
        this.standardBlob,
        draft,
        (blob, settings) =>
          cameraAwait(renderCameraPhoto(blob, settings), 15000),
        outcome,
      );
      const preferredId = draft.order?.versionId || draft.selectedVersionId;
      const preferred = versions[preferredId];
      const chosenId = preferred?.status === "ready" && preferred.blob?.size
        ? preferredId : defaultPhotoVersion(versions)?.id;
      const blob = versions[chosenId]?.blob;
      if (!blob) throw Error("no completed version");
      draft.resultMode = "dual";
      draft.selectedVersionId = chosenId;
      draft.versionSelection = chosenId === preferredId
        ? draft.versionSelection || "explicit" : "default";
      draft.retryVersionId = null;
      if (
        token !== this.renderTask ||
        sessionId !== this.draft?.id ||
        !this.active
      )
        return;
      const record = { ...this.snapshot(draft, blob), versions };
      await cameraAwait(writeCameraSession(record), 15000);
      if (
        token !== this.renderTask ||
        sessionId !== this.draft?.id ||
        !this.active
      )
        return;
      this.outputBlob = blob;
      this.setVersionResults(versions);
      if (this.previewURL) URL.revokeObjectURL(this.previewURL);
      this.previewURL = URL.createObjectURL(blob);
      this.draft = draft;
    } catch (_) {
      if (token === this.renderTask) this.error = "照片预览未能更新，请重试。";
    } finally {
      if (token === this.renderTask) this.previewing = false;
    }
  },
  async retryVersion(id) {
    if (
      !this.dualResults ||
      !photoVersion(id) ||
      this.versions[id]?.status !== "failed" ||
      this.busy ||
      this.panel ||
      this.versionLocked ||
      !this.standardBlob
    )
      return;
    if (
      this.draft.order?.owner &&
      this.draft.order.owner !== getStore("account")?.session?.phone
    ) {
      this.error = "请使用原付款账号处理这次制作结果。";
      return;
    }
    if (!this.validDetection) {
      this.error = "检测规则已更新，请返回重新制作；当前成片已保留。";
      return;
    }
    const token = ++this.task;
    this.draft.retryVersionId = id;
    this.versions = {
      ...this.versions,
      [id]: { status: "processing", blob: null, reason: "" },
    };
    this.previousFocus = document.activeElement;
    this.panel = "making";
    this.error = "";
    this.focusCameraDialog();
    try {
      await writeCameraSession(this.snapshot());
      await cameraAwait(
        new Promise((resolve) => setTimeout(resolve, 5000)),
        10000,
      );
      if (token !== this.task || !this.active) return;
      this.versions = {
        ...this.versions,
        [id]: { status: "awaiting_result", blob: null, reason: "" },
      };
      await writeCameraSession(this.snapshot());
      if (token !== this.task || !this.active) return;
      this.panel = "makingResult";
      this.focusCameraDialog();
    } catch (_) {
      if (token !== this.task || !this.active) return;
      await this.finishVersionRetry(
        id,
        failedVersion("重试暂未完成，已完成的照片已保留，请重试。"),
      );
    }
  },
  async chooseVersionRetryResult(outcome) {
    const id = this.draft.retryVersionId;
    if (
      this.panel !== "makingResult" ||
      !this.active ||
      this.versionLocked ||
      this.versions[id]?.status !== "awaiting_result" ||
      !["success", "failure", "service_unavailable"].includes(outcome)
    )
      return;
    const token = ++this.task;
    this.panel = "making";
    this.focusCameraDialog();
    let result;
    try {
      if (outcome !== "success")
        throw Error(
          outcome === "failure"
            ? "本版本未能完成制作，可再次重试或选择已完成的版本。"
            : "制作服务暂时不可用，已完成的照片已保留。请稍后重试。",
        );
      const blob = await cameraAwait(
        renderCameraPhoto(this.standardBlob, {
          ...this.draft,
          finish: id,
        }),
        15000,
      );
      if (!blob?.size) throw Error("本版本暂未完成，请重试。");
      result = {
        status: "ready",
        blob,
        reason: "",
        width: this.draft.outputWidth,
        height: this.draft.outputHeight,
      };
    } catch (error) {
      result = failedVersion(error.message);
    }
    if (token !== this.task || !this.active) return;
    await this.finishVersionRetry(id, result);
  },
  async finishVersionRetry(id, result) {
    const versions = { ...this.versions, [id]: result };
    const draft = { ...this.draft, retryVersionId: null };
    try {
      await writeCameraSession({ ...this.snapshot(draft), versions });
      this.setVersionResults(versions);
      this.draft = draft;
    } catch (_) {
      this.versions = {
        ...this.versions,
        [id]: failedVersion("本版本重试结果暂未保存，请重试。"),
      };
      this.draft.retryVersionId = null;
      this.error = "已完成的照片已保留，重试结果暂未保存。";
    }
    this.panel = null;
    this.focusStageTitle();
  },
  openPanel(name) {
    if (this.busy) return;
    if (name === "spec") {
      if (!this.canConfigureConfirmation && !this.canConfigureCapture) return;
    } else if (
      !this.draft ||
      name !== "payment" ||
      this.step !== "editor" ||
      this.draft.status !== "ready" ||
      !this.outputBlob ||
      !this.canPurchaseVersion
    )
      return;
    this.error = "";
    this.previousFocus = document.activeElement;
    this.fields =
      name === "spec" && this.step === "capture"
        ? {
            specId: this.captureSpec.id,
            background: this.captureBackgroundState.background,
          }
        : { ...this.draft };
    this.panel = name;
    this.focusCameraDialog();
  },
  closePanel() {
    if (this.taskSheet) {
      this.closeTaskSheet();
      return;
    }
    if (this.processing || this.paying || this.saving || this.selectionSaving) return;
    const failed = this.panel === "makingFailure";
    if (this.panel === "spec" || failed) this.error = "";
    this.panel = null;
    if (failed) {
      this.draft.status = "queued";
      this.draft.failureReason = "";
      this.persistConfirmationSettings();
    }
    this.$nextTick(() => {
      if (this.previousFocus?.isConnected)
        this.previousFocus.focus({ preventScroll: true });
      else this.focusStageTitle();
    });
  },
  async applyPanel() {
    if (
      this.busy ||
      this.panel !== "spec" ||
      (!this.canConfigureConfirmation && !this.canConfigureCapture)
    )
      return;
    if (this.sizePanelError) {
      this.error = this.sizePanelError;
      return;
    }
    if (this.step === "capture") {
      const nextSpecId = this.fields.specId || "one";
      const nextBg = specificationBackgroundState(
        nextSpecId,
        this.fields.background,
        this.specs,
        this.colors,
      ).background;
      this.captureSpecId = nextSpecId;
      this.captureBackground = nextBg;
      this.closePanel();
      return;
    }
    const values = { ...this.fields, scale: 1, offsetX: 0, offsetY: 0 };
    this.closePanel();
    await this.commitConfirmationSettings(values);
  },
  setPanelSpec(id) {
    if (!this.specs.some((spec) => spec.id === id)) return;
    this.error = "";
    this.fields.specId = id;
    this.fields.scale = 1;
    this.fields.offsetX = 0;
    this.fields.offsetY = 0;
    this.cropPointers = {};
  },
  async selectSpecFromSheet(id) {
    if (
      this.busy ||
      this.panel !== "spec" ||
      !this.specs.some((spec) => spec.id === id) ||
      (!this.canConfigureCapture && !this.canConfigureConfirmation)
    )
      return;
    const currentBg =
      this.step === "capture"
        ? this.captureBackgroundState.background
        : this.draft?.background;
    const nextState = specificationBackgroundState(
      id,
      currentBg,
      this.specs,
      this.colors,
    );
    this.error = "";
    this.fields.specId = id;
    this.fields.background = nextState.background;
    this.fields.scale = 1;
    this.fields.offsetX = 0;
    this.fields.offsetY = 0;
    this.cropPointers = {};
    if (this.step === "capture") {
      this.captureSpecId = id;
      this.captureBackground = nextState.background;
      return;
    }
    await this.setConfirmationSpec(id);
  },
  async discardResult() {
    if (this.busy || this.step !== "editor" || this.panel !== "discardResult")
      return;
    if (
      this.draft?.order?.owner &&
      this.draft.order.owner !== getStore("account")?.session?.phone
    ) {
      this.error = "请使用原付款账号处理这张照片。";
      return;
    }
    if (["paid", "verifying"].includes(this.draft?.order?.status)) {
      this.panel = null;
      this.back();
      return;
    }
    const token = ++this.task;
    const draft = {
      ...this.draft,
      status: "queued",
      failureReason: "",
      failureKind: null,
      savedId: null,
      order: null,
      renderRevision: 0,
      resultMode: null,
      selectedVersionId: null,
      retryVersionId: null,
      scale: 1,
      offsetX: 0,
      offsetY: 0,
    };
    const retiredOrder = this.draft.order?.owner
      ? {
          ...this.draft.order,
          status: "cancelled",
          sessionId: this.draft.id,
          sessionAvailable: false,
          specification:
            this.draft.outputWidth + " × " + this.draft.outputHeight + " px",
          photo: { blob: this.outputBlob },
          savedId: null,
        }
      : null;
    const record = {
      ...this.snapshot(draft, null),
      standard: null,
      standardWidth: 0,
      standardHeight: 0,
      versions: {},
    };
    this.saving = true;
    this.error = "";
    try {
      await (this.confirmationWrite || Promise.resolve()).catch(() => {});
      await cameraAwait(writeCameraSession(record, retiredOrder), 15000);
      if (token !== this.task || !this.active) return;
      this.draft = draft;
      this.outputBlob = this.standardBlob = null;
      this.clearVersions();
      this.standardWidth = this.standardHeight = this.editRevision = 0;
      this.renderTask++;
      for (const key of ["previewURL", "standardURL"]) {
        if (this[key]) URL.revokeObjectURL(this[key]);
        this[key] = "";
      }
      this.panel = null;
      this.saving = false;
      this.route("confirm", true);
      this.focusStageTitle();
    } catch (_) {
      if (token === this.task)
        this.error = "暂时无法返回，制作结果已保留，请重试。";
    } finally {
      if (token === this.task) this.saving = false;
    }
  },
  retake() {
    if (this.busy) return;
    if (this.step === "confirm" && this.draft) {
      this.replacingPhoto = true;
      if (!this.collectionCapture) {
        this.captureSpecId = this.draft.specId || null;
        this.captureBackground = this.draft.background ?? null;
      }
      this.cameraAllowed = true;
      this.route("capture");
      return;
    }
    const from = this.editingFrom,
      context = this.creationContext;
    this.reset();
    this.editingFrom = from;
    this.creationContext = context;
    this.cameraAllowed = true;
    this.route("capture");
  },
  continueEditing() {
    if (!this.draft) return;
    this.route(
      this.draft.savedId && this.unlocked
        ? "saved"
        : this.draft.status === "failed" || this.processing
          ? "confirm"
          : this.outputBlob
            ? "editor"
            : "confirm",
    );
  },
  toast(message) {
    this.notice = message;
    clearTimeout(this.noticeTimer);
    this.noticeTimer = setTimeout(() => {
      this.notice = "";
    }, 3200);
  },
  openPayment() {
    if (!requireOrderAccount()) return;
    if (
      this.busy ||
      !this.outputBlob ||
      !this.canPurchaseVersion ||
      this.draft?.status !== "ready" ||
      this.draft.renderRevision !== this.editRevision
    )
      return;
    this.openPanel("payment");
  },
  closePayment() {
    this.closePanel();
  },
  trapFocus(e) {
    if (e.key === "Escape") {
      e.preventDefault();
      this.closePayment();
      return;
    }
    if (e.key !== "Tab") return;
    const list = [
      ...(this.workflowModal
        ? this.$refs.cameraWorkflowDialog
        : this.taskSheet
          ? this.$refs.cameraTaskDialog
          : this.$refs.cameraDialog
      ).querySelectorAll(
        "button:not([disabled]),input:not([disabled]),select:not([disabled])",
      ),
    ].filter((x) => x.getClientRects().length);
    const first = list[0],
      last = list.at(-1);
    if (!first) {
      e.preventDefault();
      return;
    }
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  },
  async pay({ handoff = false } = {}) {
    const owner = requireOrderAccount();
    if (!owner || (this.draft?.order && this.draft.order.owner !== owner))
      return;
    if (this.draft?.order?.status === "verifying") {
      await this.queryPayment();
      return;
    }
    if (
      this.busy ||
      !this.outputBlob ||
      this.unlocked ||
      !this.canPurchaseVersion ||
      this.draft?.status !== "ready"
    )
      return;
    if (handoff && navigator.onLine === false) {
      this.error = "网络不可用，请恢复连接后重试。";
      return;
    }
    this.paying = true;
    this.error = "";
    const token = this.task,
      session = this.snapshot();
    let unlock;
    try {
      if (!session.draft.order)
        session.draft.order = {
          id: "electronic-" + albumPhotoId(),
          owner,
          amount: this.electronicAmount,
          purchaseSnapshot: {
            specName: this.spec.name,
            mm: this.spec.mm,
            pixels: `${session.draft.outputWidth} × ${session.draft.outputHeight} px`,
            backgroundName:
              session.draft.backgroundSnapshot?.name ||
              this.colors.find(
                (item) => item.value === session.draft.background,
              )?.name ||
              "未记录",
          },
          ...(this.dualResults
            ? {
                versionId: this.selectedVersion.id,
                versionName: this.selectedVersion.name,
              }
            : {}),
          status: "pending",
          method: this.paymentMethod,
          createdAt: Date.now(),
        };
      if (
        session.draft.order.status === "pending" &&
        this.dualResults &&
        (session.draft.order.versionId !== this.selectedVersion?.id ||
          session.draft.order.amount !== this.selectedVersion?.amount)
      )
        throw Error("version mismatch");
      const order = session.draft.order;
      const outcome = this.paymentOutcome;
      const attempt = handoff ? createHandoff("electronic", this.paymentMethod, outcome) : null;
      if (attempt) unlock = lockPayment("electronic:" + order.id);
      this.checkoutResolution = "unknown";
      order.status = "verifying";
      order.paymentResult = paymentResult("verifying");
      order.method = attempt?.method || this.paymentMethod;
      if (attempt) order.handoff = attempt;
      // Persist the same order before contacting payment; retries never create a second order.
      await writeCameraSession(session);
      if (token === this.task)
        this.draft.order = {
          ...order,
        };
      const status = attempt
        ? token === this.task && this.active ? await presentHandoff(attempt, order) : "verifying"
        : await cameraPaymentResult(order, outcome);
      if (attempt && status === "verifying") {
        if (token === this.task) this.panel = null;
        return;
      }
      if (attempt && owner !== getStore("account")?.session?.phone) return;
      order.status = status;
      order.paymentResult = paymentResult(status, outcome);
      if (status === "paid") order.paidAt = Date.now();
      await writeCameraSession(session);
      if (status !== "verifying") finishHandoff(order.id, attempt);
      if (
        token !== this.task ||
        !this.active ||
        order.owner !== getStore("account")?.session?.phone
      )
        return;
      this.draft.order = {
        ...order,
      };
      if (status === "paid" || attempt) {
        this.panel = null;
      } else {
        this.error =
          status === "verifying"
            ? "付款结果待确认，请查询解锁状态。"
            : outcome === "cancel"
              ? "已取消付款，照片已保留。"
              : "付款未完成，请重试。";
      }
    } catch (_) {
      if (token === this.task) {
        if (this.draft.order) this.draft.order.status = "verifying";
        this.error = "付款状态未能确认，请查询解锁状态。";
      }
    } finally {
      unlock?.();
      this.paying = false;
    }
    if (token === this.task && this.active && this.unlocked)
      await this.saveFinished();
  },
  async queryPayment({ automatic = false } = {}) {
    if (
      !this.draft?.order?.owner ||
      this.draft.order.owner !== getStore("account")?.session?.phone
    )
      return;
    if (this.busy || this.draft?.order?.status !== "verifying") return;
    if (this.draft.order.handoff && navigator.onLine === false) {
      if (!automatic) this.error = "网络不可用，请恢复连接后查询。";
      return;
    }
    this.paying = true;
    this.error = "";
    const token = this.task,
      session = this.snapshot();
    let unlock;
    try {
      const order = session.draft.order;
      if (order.handoff) unlock = lockPayment("electronic:" + order.id);
      const status = order.handoff
        ? handoffStatus(order.handoff, { query: true, resolution: automatic ? "unknown" : this.checkoutResolution })
        : await cameraPaymentResult(order, "success");
      if (status === "verifying") return;
      if (order.owner !== getStore("account")?.session?.phone) return;
      order.status = status;
      order.paymentResult = paymentResult(status, order.handoff?.outcome || "success");
      if (status === "paid") order.paidAt = Date.now();
      if (order.handoff) {
        await updateElectronicReceipt(order.id, order.owner, "verifying", {
          status, paymentResult: order.paymentResult, paidAt: order.paidAt,
        });
        finishHandoff(order.id, order.handoff);
      } else await writeCameraSession(session);
      if (
        token === this.task &&
        this.active &&
        session.draft.order.owner === getStore("account")?.session?.phone
      ) {
        this.draft.order = {
          ...session.draft.order,
        };
        this.panel = null;
      }
    } catch (_) {
      if (token === this.task) this.error = "暂时无法查询付款结果，请重试。";
    } finally {
      unlock?.();
      this.paying = false;
    }
    if (token === this.task && this.active && this.unlocked)
      await this.saveFinished();
  },
  primary() {
    if (this.draft?.savedId) {
      this.viewSaved();
      return;
    }
    if (this.canSave) {
      this.saveFinished();
      return;
    }
    if (this.draft?.order?.status === "verifying" && this.draft.order.handoff) {
      this.queryPayment();
      return;
    }
    this.openPayment();
  },
  async saveFinished() {
    if (
      !this.canSave ||
      this.draft?.order?.owner !== getStore("account")?.session?.phone
    )
      return;
    this.saving = true;
    this.error = "";
    const token = this.task,
      draft = {
        ...this.draft,
        order: {
          ...this.draft.order,
        },
      },
      spec = {
        ...this.spec,
      },
      session = this.snapshot(),
      store = this.$store.photoLibrary;
    try {
      const record = {
        id: "made-" + draft.id,
        name: `知拍-${spec.name}-${draft.id.slice(0, 8)}.${draft.format === "png" ? "png" : "jpg"}`,
        width: draft.outputWidth,
        height: draft.outputHeight,
        type: this.outputBlob.type,
        size: this.outputBlob.size,
        spec: spec.name + " · " + spec.mm,
        blob: this.outputBlob,
        rawBlob: this.sourcePhoto.blob,
        sourceId: this.sourcePhoto.id,
        captureDate: await photoCaptureDate(this.sourcePhoto),
        origin: "made",
        ...(draft.order?.versionId
          ? {
              versionId: draft.order.versionId,
              versionName: draft.order.versionName,
              orderId: draft.order.id,
            }
          : {}),
        createdAt: Date.now(),
      };
      const next = store.snapshot();
      if (!next.finished.some((p) => p.id === record.id))
        next.finished.unshift(record);
      await store.commit(next);
      session.draft.savedId = record.id;
      await writeCameraSession(session);
      if (token !== this.task || !this.active) return;
      this.draft.savedId = record.id;
      this.route("saved");
    } catch (_) {
      if (token === this.task)
        this.error = "保存未完成，已解锁的照片已保留，请重试。";
    } finally {
      this.saving = false;
    }
  },
  download() {
    if (!this.unlocked || !this.outputBlob || this.busy) return;
    downloadAlbumBlob(
      this.outputBlob,
      "知拍-" +
        this.spec.name +
        (this.outputBlob.type === "image/png" ? ".png" : ".jpg"),
    );
    this.toast("已发起照片下载");
  },
  viewSaved() {
    if (!this.draft?.savedId) return;
    const u = new URL(location.href);
    u.search = "";
    u.searchParams.set("page", "album");
    u.searchParams.set("photo", this.draft.savedId);
    u.searchParams.set("from", "library");
    history.pushState({}, "", u);
    window.dispatchEvent(new Event("zhipai-route"));
  },
  finish() {
    const keepsake = this.editingFrom === "keepsake";
    if (
      (keepsake || this.editingFrom === "tool-create") &&
      this.creationContext
    ) {
      const context = {
          ...this.creationContext,
        },
        photo = this.$store.photoLibrary.finished.find(
          (p) => p.id === this.draft.savedId,
        ),
        u = new URL(context.returnTo, location.origin);
      history.pushState(
        {},
        "",
        u.origin === location.origin ? u : "/?page=home",
      );
      window.dispatchEvent(new Event("zhipai-route"));
      if (photo || keepsake)
        window.dispatchEvent(
          new CustomEvent(
            keepsake ? "zhipai-keepsake-created" : "zhipai-photo-chosen",
            {
              detail: { context, kind: "finished", photo },
            },
          ),
        );
      return;
    }
    if (this.editingFrom === "print") {
      this.$store.photoChoice.resumePrint();
      return;
    }
    this.go("album");
  },
}));
export {
  readElectronicOrders,
  liveCameraStream,
  cameraDatabase,
  openCameraDatabase,
  readCameraSession,
  deleteCameraSession,
  writeCameraSession,
  cameraPaymentResult,
};
