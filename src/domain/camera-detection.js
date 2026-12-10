// Prototype policy adapter. Replace configuration and observations with backend responses later.
export const CAMERA_DETECTION_WARNING_HINT = "照片效果可能不好，建议更换";

const VALID_CHECK_IDS = new Set([
  "face_detected",
  "single_person",
  "face_in_frame",
  "background_clean",
]);

const CHECK_COPY = Object.freeze({
  face_detected: Object.freeze({
    label: "清晰正面人脸",
    checkingNote: "正在确认照片中是否包含清晰正面人脸",
    failNote: "未检测到清晰正面人脸，请更换正面照片后重试",
  }),
  single_person: Object.freeze({
    label: "画面仅有一人",
    checkingNote: "正在确认画面中是否仅有一位拍摄对象",
    failNote: "画面中包含多人，请使用单人照片后重试",
  }),
  face_in_frame: Object.freeze({
    label: "人脸完整入框",
    checkingNote: "正在确认头肩与五官是否完整处于画面内",
    failNote: "人脸未完整处于照片范围内，请重新调整构图",
  }),
  background_clean: Object.freeze({
    label: "背景干净简洁",
    checkingNote: "正在检查背景环境是否简洁",
    failNote: "背景过于杂乱，请更换简洁背景照片后重试",
    warnNote: CAMERA_DETECTION_WARNING_HINT,
  }),
});

export const CAMERA_DETECTION_SCENARIOS = Object.freeze([
  Object.freeze({ id: "pass", label: "全部通过" }),
  Object.freeze({ id: "background_cluttered", label: "仅背景较杂乱（可继续）" }),
  Object.freeze({ id: "no_face", label: "第 1 项未通过 · 未检测到人脸" }),
  Object.freeze({ id: "multiple", label: "第 2 项未通过 · 画面包含多人" }),
  Object.freeze({ id: "face_out_of_frame", label: "第 3 项未通过 · 人脸未完整入框" }),
  Object.freeze({ id: "error", label: "检测异常" }),
]);

export const PERSONAL_LIVE_CHECK_SCENARIOS = Object.freeze([
  Object.freeze({ id: "pass", label: "实时检测通过" }),
  Object.freeze({ id: "background_cluttered", label: "背景较杂乱（仍可拍）" }),
  Object.freeze({ id: "no_face", label: "未检测到清晰正面人脸" }),
  Object.freeze({ id: "multiple", label: "画面包含多人" }),
  Object.freeze({ id: "face_out_of_frame", label: "人脸未完整入框" }),
]);

const PERSONAL_LIVE_MESSAGES = Object.freeze({
  pass: Object.freeze({
    title: "实时检测已通过",
    detail: "可按下快门",
    full: "人脸、构图与背景已就绪，可按下快门",
  }),
  background_cluttered: Object.freeze({
    title: "背景较杂乱",
    detail: "照片效果可能不好，建议更换",
    full: "背景较杂乱，照片效果可能不好，建议更换",
  }),
  no_face: Object.freeze({
    title: "未检测到清晰正面人脸",
    detail: "请正对镜头",
    full: "未检测到清晰正面人脸，请正对镜头",
  }),
  multiple: Object.freeze({
    title: "画面仅限一人",
    detail: "请避开旁人",
    full: "画面仅限一人，请避开旁人",
  }),
  face_out_of_frame: Object.freeze({
    title: "人脸未完整入框",
    detail: "请微调距离与位置",
    full: "人脸未完整入框，请微调距离与位置",
  }),
});

export function evaluatePersonalLiveCheck(
  scenario = "pass",
  config = CAMERA_DETECTION_CONFIG,
) {
  const normalized = PERSONAL_LIVE_CHECK_SCENARIOS.some(
    (item) => item.id === scenario,
  )
    ? scenario
    : "pass";
  const evaluated = evaluateCameraDetection(config, normalized);
  const activeCheck = evaluated.checks[evaluated.activeIndex] || null;
  const blocked = evaluated.status === "failed" || evaluated.status === "error";
  const warning = evaluated.status === "warning";
  const copy = PERSONAL_LIVE_MESSAGES[normalized] || PERSONAL_LIVE_MESSAGES.pass;
  return {
    scenario: normalized,
    status: blocked ? "blocked" : warning ? "warning" : "passed",
    canCapture: !blocked,
    activeId: activeCheck?.id || null,
    activeLabel:
      blocked || warning
        ? activeCheck?.label || "实时检测"
        : "实时检测已通过",
    title: copy.title,
    detail: copy.detail,
    message: copy.full,
    checks: evaluated.checks,
  };
}

export const CAMERA_DETECTION_CONFIG = Object.freeze({
  version: "prototype-3",
  checks: Object.freeze([
    Object.freeze({
      id: "face_detected",
      label: CHECK_COPY.face_detected.label,
      severity: "block",
      enabled: true,
    }),
    Object.freeze({
      id: "single_person",
      label: CHECK_COPY.single_person.label,
      severity: "block",
      enabled: true,
    }),
    Object.freeze({
      id: "face_in_frame",
      label: CHECK_COPY.face_in_frame.label,
      severity: "block",
      enabled: true,
    }),
    Object.freeze({
      id: "background_clean",
      label: CHECK_COPY.background_clean.label,
      severity: "warn",
      enabled: true,
    }),
  ]),
});

export function cameraDetectionItems(config) {
  if (!config?.version || !Array.isArray(config.checks)) return null;
  const items = config.checks.filter((item) => item?.enabled === true);
  if (
    !items.length ||
    new Set(items.map((item) => item.id)).size !== items.length ||
    items.some((item) => !VALID_CHECK_IDS.has(item.id))
  )
    return null;
  return items.map(({ id, label, severity }) => {
    const defaults = CHECK_COPY[id] || {};
    return {
      id,
      label: label || defaults.label || id,
      severity:
        severity === "warn" || (!severity && id === "background_clean")
          ? "warn"
          : "block",
      checkingNote: defaults.checkingNote || "正在检测当前项目",
    };
  });
}

export function cameraDetectionSignature(config) {
  const items = cameraDetectionItems(config);
  return items
    ? config.version +
        ":" +
        items
          .map((item) => `${item.id}:${item.severity}`)
          .sort()
          .join(",")
    : null;
}

export function evaluateCameraDetection(config, scenario = "pass") {
  const items = cameraDetectionItems(config);
  if (
    !items ||
    !CAMERA_DETECTION_SCENARIOS.some((item) => item.id === scenario)
  )
    return {
      status: "error",
      activeIndex: 0,
      checks: [],
      reasons: ["本地照片检测暂不可用，请重新检测。"],
    };
  if (scenario === "error")
    return {
      status: "error",
      activeIndex: 0,
      checks: items.map((item) => ({ ...item, status: "unknown" })),
      reasons: ["本地检测出现异常，请重新检测。"],
    };

  const checks = [];
  let stoppedIndex = items.length - 1;
  let overallStatus = "passed";
  let halted = false;

  for (let index = 0; index < items.length; index++) {
    const item = items[index];
    const defaults = CHECK_COPY[item.id] || {};
    if (halted) {
      checks.push({ ...item, status: "skipped" });
      continue;
    }
    if (item.id === "face_detected" && scenario === "no_face") {
      checks.push({
        ...item,
        status: "failed",
        note: defaults.failNote,
      });
      overallStatus = "failed";
      stoppedIndex = index;
      halted = true;
      continue;
    }
    if (item.id === "single_person" && scenario === "multiple") {
      checks.push({
        ...item,
        status: "failed",
        note: defaults.failNote,
      });
      overallStatus = "failed";
      stoppedIndex = index;
      halted = true;
      continue;
    }
    if (item.id === "face_in_frame" && scenario === "face_out_of_frame") {
      checks.push({
        ...item,
        status: "failed",
        note: defaults.failNote,
      });
      overallStatus = "failed";
      stoppedIndex = index;
      halted = true;
      continue;
    }
    if (item.id === "background_clean" && scenario === "background_cluttered") {
      if (item.severity === "block") {
        checks.push({
          ...item,
          status: "failed",
          note: defaults.failNote,
        });
        overallStatus = "failed";
      } else {
        checks.push({
          ...item,
          status: "warning",
          note: defaults.warnNote || CAMERA_DETECTION_WARNING_HINT,
        });
        overallStatus = "warning";
      }
      stoppedIndex = index;
      halted = true;
      continue;
    }
    checks.push({ ...item, status: "passed" });
  }

  return {
    status: overallStatus,
    activeIndex: stoppedIndex,
    checks,
    reasons: [],
  };
}

export function cameraReturnPath(
  value,
  fallback = "/?page=home",
  origin = location.origin,
) {
  for (const candidate of [value, fallback]) {
    if (!candidate) continue;
    try {
      const url = new URL(candidate, origin);
      if (url.origin === origin && url.searchParams.get("page") !== "camera")
        return url.pathname + url.search + url.hash;
    } catch (_) {
      /* Invalid entry targets fall back to the home page. */
    }
  }
  return "/?page=home";
}
