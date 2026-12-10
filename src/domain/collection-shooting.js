export const shootingGuides = {
  front: {
    cameraLabel: "前置摄像头",
    captureLabel: "自动拍摄",
    guideTitle: "请固定手机进行拍摄",
    alt: "左侧支架固定竖直手机，右侧被拍者正对屏幕",
    steps: [
      "将手机竖着固定在支架上或者桌面上。",
      "屏幕朝向您，镜头与视线齐平。",
      "正对镜头，让头和双肩入框。",
      "站稳等候，取景到位后会自动拍摄。",
    ],
  },
  rear: {
    cameraLabel: "后置摄像头",
    captureLabel: "他人帮拍",
    guideTitle: "邀请他人帮您拍摄",
    alt: "左侧同伴竖拿手机，后置镜头朝向右侧站立的被拍者",
    steps: [
      "请同伴竖拿手机，使用后置镜头。",
      "请同伴将镜头抬到您的视线高度。",
      "您正对镜头，让头和双肩入框。",
      "取景到位后，请同伴按下快门。",
    ],
  },
};
export function skipShootingGuide(mode) {
  try {
    return localStorage.getItem("zhipai.collection.shooting-guide.v1." + mode) === "1";
  } catch {
    return false;
  }
}

// Lightweight on-device framing, not the institution's server-side compliance check.
export function faceInFrame(faces, width, height) {
  if (faces.length !== 1 || !width || !height) return false;
  const r = faces[0].boundingBox,
    cx = (r.x + r.width / 2) / width,
    cy = (r.y + r.height / 2) / height;
  return (
    cx >= 0.26 &&
    cx <= 0.74 &&
    cy >= 0.16 &&
    cy <= 0.6 &&
    r.width / width >= 0.15 &&
    r.width / width <= 0.66 &&
    r.y > 0 &&
    r.y + r.height < height * 0.84
  );
}

export function evaluateLiveFacesScenario(faces, width, height) {
  if (!Array.isArray(faces) || faces.length === 0) return "no_face";
  if (faces.length > 1) return "multiple";
  if (!faceInFrame(faces, width, height)) return "face_out_of_frame";
  return "pass";
}

export const COLLECTION_LIVE_CHECKS = Object.freeze([
  Object.freeze({
    id: "face_detected",
    shortLabel: "正面人脸",
    label: "清晰正面人脸",
    scenario: "no_face",
    response: "未检测到正面人脸，请正对镜头露出完整五官",
    voiceCue: "请正对镜头，露出完整五官",
  }),
  Object.freeze({
    id: "single_person",
    shortLabel: "仅有一人",
    label: "画面仅有一人",
    scenario: "multiple",
    response: "画面中检测到多人，请保持仅有一人入镜",
    voiceCue: "请避开画面中其他人员",
  }),
  Object.freeze({
    id: "face_in_frame",
    shortLabel: "头肩入框",
    label: "头肩完整入框",
    scenario: "face_out_of_frame",
    response: "请微调距离，让头顶和双肩完整落入框内",
    voiceCue: "请微调距离，让头顶和双肩入框",
  }),
  Object.freeze({
    id: "posture_level",
    shortLabel: "姿态端正",
    label: "姿态与双肩端正",
    scenario: "posture_tilted",
    response: "头部或双肩略有倾斜，请摆正头部并自然放平双肩",
    voiceCue: "请摆正头部，双肩自然放平",
  }),
  Object.freeze({
    id: "lighting_clear",
    shortLabel: "光线清晰",
    label: "光线均匀清晰",
    scenario: "lighting_poor",
    response: "当前光线偏暗或逆光，请面向柔和均匀光源",
    voiceCue: "光线偏暗，请转向明亮处",
  }),
]);

export const COLLECTION_LIVE_SCENARIOS = Object.freeze([
  Object.freeze({ id: "pass", label: "全部通过（可拍摄）" }),
  Object.freeze({ id: "no_face", label: "未检测到正面人脸" }),
  Object.freeze({ id: "multiple", label: "画面检测到多人" }),
  Object.freeze({ id: "face_out_of_frame", label: "头肩未完整入框" }),
  Object.freeze({ id: "posture_tilted", label: "头部或双肩倾斜" }),
  Object.freeze({ id: "lighting_poor", label: "光线偏暗或逆光" }),
]);

export function evaluateCollectionLiveCheck(
  scenario = "face_out_of_frame",
  guidedLens = "front",
) {
  const normalized = COLLECTION_LIVE_SCENARIOS.some(
    (item) => item.id === scenario,
  )
    ? scenario
    : "face_out_of_frame";
  if (normalized === "pass") {
    return {
      scenario: "pass",
      status: "ready",
      canCapture: true,
      activeId: null,
      activeLabel: "实时检测已全部通过",
      response:
        guidedLens === "front"
          ? "请保持不动，正在自动拍摄"
          : "构图与光线均已达标，请按下快门",
      voiceCue:
        guidedLens === "front"
          ? "检测通过，请保持不动"
          : "检测通过，可以按下快门",
      checks: COLLECTION_LIVE_CHECKS.map((item) => ({
        ...item,
        status: "passed",
      })),
    };
  }
  const failIndex = Math.max(
    0,
    COLLECTION_LIVE_CHECKS.findIndex((item) => item.scenario === normalized),
  );
  const failedItem = COLLECTION_LIVE_CHECKS[failIndex];
  return {
    scenario: normalized,
    status: "adjusting",
    canCapture: false,
    activeId: failedItem.id,
    activeLabel: failedItem.label,
    response: failedItem.response,
    voiceCue: failedItem.voiceCue,
    checks: COLLECTION_LIVE_CHECKS.map((item, idx) => ({
      ...item,
      status:
        idx < failIndex
          ? "passed"
          : idx === failIndex
            ? "failed"
            : "pending",
    })),
  };
}
