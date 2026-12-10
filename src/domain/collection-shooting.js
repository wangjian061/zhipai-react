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

// Mirrors zhipai-ios FaceCheckRuleEngine + CurrentCameraInspectionDemo promptVideoResourceName.
export const COLLECTION_FACE_RULES = Object.freeze({
  no_face: Object.freeze({
    ruleCode: "no_face",
    label: "未检测到人脸",
    displayText: "请将正脸置于画面中央",
    voiceText: "请将正脸置于画面中央",
    detail: "面向镜头，露出完整五官",
    videoName: null,
    tone: "warning",
  }),
  faceCount: Object.freeze({
    ruleCode: "faceCount",
    label: "人脸数量",
    displayText: "画面检测到多人，请仅保留本人入镜",
    voiceText: "画面检测到多人，请仅保留本人入镜",
    detail: "请确保画面中只有您一人",
    videoName: "multiple_faces",
    tone: "danger",
  }),
  faceSizeSmall: Object.freeze({
    ruleCode: "faceSizeSmall",
    label: "人脸过小",
    displayText: "请靠近一点，让脸部更清晰",
    voiceText: "请靠近一点，让脸部更清晰",
    detail: "将头部对齐白色虚线框内",
    videoName: "move_closer",
    tone: "warning",
  }),
  faceSizeLarge: Object.freeze({
    ruleCode: "faceSizeLarge",
    label: "人脸过大",
    displayText: "请后退一点，让头部完整进入画面",
    voiceText: "请后退一点，让头部完整进入画面",
    detail: "请勿超出左右耳青色参考线",
    videoName: "move_farther",
    tone: "warning",
  }),
  headTopMargin: Object.freeze({
    ruleCode: "headTopMargin",
    label: "头顶留白不足",
    displayText: "请给头顶保留一些空间",
    voiceText: "请给头顶保留一些空间",
    detail: "微微下移或调整镜头高度",
    videoName: "add_headroom",
    tone: "warning",
  }),
  pitch_up: Object.freeze({
    ruleCode: "pitch_up",
    label: "抬头过度",
    displayText: "请稍微低头",
    voiceText: "请稍微低头",
    detail: "保持平视镜头",
    videoName: "lower_head",
    tone: "warning",
  }),
  pitch_down: Object.freeze({
    ruleCode: "pitch_down",
    label: "低头过度",
    displayText: "请稍微抬头",
    voiceText: "请稍微抬头",
    detail: "保持平视镜头",
    videoName: "raise_head",
    tone: "warning",
  }),
  yaw_left: Object.freeze({
    ruleCode: "yaw_left",
    label: "头部向左偏转",
    displayText: "请将脸向右转一点",
    voiceText: "请将脸向右转一点",
    detail: "正对镜头，勿侧脸",
    videoName: "turn_head_right",
    tone: "warning",
  }),
  yaw_right: Object.freeze({
    ruleCode: "yaw_right",
    label: "头部向右偏转",
    displayText: "请将脸向左转一点",
    voiceText: "请将脸向左转一点",
    detail: "正对镜头，勿侧脸",
    videoName: "turn_head_left",
    tone: "warning",
  }),
  roll_left: Object.freeze({
    ruleCode: "roll_left",
    label: "头向左歪",
    displayText: "请将头部向右摆正",
    voiceText: "请将头部向右摆正",
    detail: "保持双眼水平",
    videoName: "head_straight",
    tone: "warning",
  }),
  roll_right: Object.freeze({
    ruleCode: "roll_right",
    label: "头向右歪",
    displayText: "请将头部向左摆正",
    voiceText: "请将头部向左摆正",
    detail: "保持双眼水平",
    videoName: "head_straight",
    tone: "warning",
  }),
  mouthClosed: Object.freeze({
    ruleCode: "mouthClosed",
    label: "自然闭嘴",
    displayText: "请自然闭合嘴巴",
    voiceText: "请自然闭合嘴巴",
    detail: "表情自然，勿张嘴",
    videoName: "close_mouth",
    tone: "warning",
  }),
  leftEyeOpen: Object.freeze({
    ruleCode: "leftEyeOpen",
    label: "双眼睁开",
    displayText: "请睁开双眼",
    voiceText: "请睁开双眼",
    detail: "自然平视镜头",
    videoName: "open_both_eyes",
    tone: "warning",
  }),
  exposureAnchor: Object.freeze({
    ruleCode: "exposureAnchor",
    label: "曝光不足",
    displayText: "环境过暗，请补充光线",
    voiceText: "环境过暗，请补充光线",
    detail: "请面向柔和均匀的光源",
    videoName: null,
    tone: "warning",
  }),
  backgroundClutter: Object.freeze({
    ruleCode: "backgroundClutter",
    label: "背景杂乱",
    displayText: "请更换简洁背景",
    voiceText: "请更换简洁背景",
    detail: "选择纯色、无杂物的背景墙",
    videoName: null,
    tone: "warning",
  }),
  shoulderFraming: Object.freeze({
    ruleCode: "shoulderFraming",
    label: "肩部构图",
    displayText: "请让双肩完整入镜",
    voiceText: "请让双肩完整入镜",
    detail: "适当调整距离露出双肩",
    videoName: "shoulders_in_frame",
    tone: "warning",
  }),
  shoulderTilt: Object.freeze({
    ruleCode: "shoulderTilt",
    label: "双肩不平",
    displayText: "请放平双肩",
    voiceText: "请放平双肩",
    detail: "放松肩膀，保持左右齐平",
    videoName: "shoulders_level",
    tone: "warning",
  }),
});

export function collectionPromptVideoUrl(ruleCode) {
  const rule = COLLECTION_FACE_RULES[ruleCode];
  if (!rule?.videoName) return null;
  return `assets/collection-guides/${rule.videoName}.mp4`;
}

export function evaluateCollectionFaceRule(
  faces,
  width,
  height,
  { lightingPoor = false, backgroundCluttered = false, mirrored = false } = {},
) {
  if (!Array.isArray(faces) || faces.length === 0 || !width || !height) {
    return { passed: false, rule: COLLECTION_FACE_RULES.no_face };
  }
  if (faces.length > 1) {
    return { passed: false, rule: COLLECTION_FACE_RULES.faceCount };
  }
  const face = faces[0];
  const b = face?.boundingBox;
  if (!b || !b.width || !b.height) {
    return { passed: false, rule: COLLECTION_FACE_RULES.no_face };
  }
  const widthRatio = b.width / width;
  const topRatio = b.y / height;
  const cx = (b.x + b.width / 2) / width;

  if (widthRatio < 0.22) {
    return { passed: false, rule: COLLECTION_FACE_RULES.faceSizeSmall };
  }
  if (widthRatio > 0.56) {
    return { passed: false, rule: COLLECTION_FACE_RULES.faceSizeLarge };
  }
  if (topRatio < 0.05) {
    return { passed: false, rule: COLLECTION_FACE_RULES.headTopMargin };
  }
  if (cx < 0.25 || cx > 0.75 || b.y + b.height > height * 0.86) {
    return { passed: false, rule: COLLECTION_FACE_RULES.no_face };
  }

  if (typeof face.rollDegrees === "number" && Math.abs(face.rollDegrees) > 8) {
    const signedRoll = mirrored ? -face.rollDegrees : face.rollDegrees;
    return {
      passed: false,
      rule:
        signedRoll < 0
          ? COLLECTION_FACE_RULES.roll_left
          : COLLECTION_FACE_RULES.roll_right,
    };
  }
  if (typeof face.yawRatio === "number" && Math.abs(face.yawRatio) > 0.26) {
    const signedYaw = mirrored ? -face.yawRatio : face.yawRatio;
    return {
      passed: false,
      rule:
        signedYaw < 0
          ? COLLECTION_FACE_RULES.yaw_left
          : COLLECTION_FACE_RULES.yaw_right,
    };
  }
  if (typeof face.pitchRatio === "number") {
    if (face.pitchRatio < 0.32) {
      return { passed: false, rule: COLLECTION_FACE_RULES.pitch_up };
    }
    if (face.pitchRatio > 0.72) {
      return { passed: false, rule: COLLECTION_FACE_RULES.pitch_down };
    }
  }
  if (lightingPoor) {
    return { passed: false, rule: COLLECTION_FACE_RULES.exposureAnchor };
  }
  if (backgroundCluttered) {
    return { passed: false, rule: COLLECTION_FACE_RULES.backgroundClutter };
  }
  return {
    passed: true,
    rule: {
      ruleCode: "passed",
      label: "检测通过",
      displayText: "检测通过",
      voiceText: "检测通过，请保持不动",
      detail: "保持正视前方，放松肩膀",
      videoName: null,
      tone: "passed",
    },
  };
}
