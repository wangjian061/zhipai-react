import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  CAMERA_DETECTION_CONFIG,
  CAMERA_DETECTION_WARNING_HINT,
  cameraDetectionItems,
  cameraDetectionSignature,
  evaluateCameraDetection,
  cameraReturnPath,
} from "../src/domain/camera-detection.js";
import {
  COLLECTION_FACE_RULES,
  collectionPromptVideoUrl,
  evaluateCollectionFaceRule,
} from "../src/domain/collection-shooting.js";

test("configured 4 checks execute in order, stop immediately on hard failure, and soft-warn on background", () => {
  const passed = evaluateCameraDetection(CAMERA_DETECTION_CONFIG);
  assert.equal(passed.status, "passed");
  assert.equal(passed.activeIndex, 3);
  assert.equal(passed.checks.length, 4);
  assert.ok(passed.checks.every((item) => item.status === "passed"));

  const warning = evaluateCameraDetection(
    CAMERA_DETECTION_CONFIG,
    "background_cluttered",
  );
  assert.equal(warning.status, "warning");
  assert.equal(warning.activeIndex, 3);
  assert.deepEqual(
    warning.checks.map((item) => [item.id, item.status]),
    [
      ["face_detected", "passed"],
      ["single_person", "passed"],
      ["face_in_frame", "passed"],
      ["background_clean", "warning"],
    ],
  );
  assert.equal(warning.checks[3].note, CAMERA_DETECTION_WARNING_HINT);
  assert.deepEqual(warning.reasons, []);

  // Fail-fast: stopping on step 1 skips steps 2–4.
  const noFace = evaluateCameraDetection(CAMERA_DETECTION_CONFIG, "no_face");
  assert.equal(noFace.status, "failed");
  assert.equal(noFace.activeIndex, 0);
  assert.deepEqual(
    noFace.checks.map((item) => [item.id, item.status]),
    [
      ["face_detected", "failed"],
      ["single_person", "skipped"],
      ["face_in_frame", "skipped"],
      ["background_clean", "skipped"],
    ],
  );
  assert.match(noFace.checks[0].note, /正面人脸/);

  // Fail-fast: stopping on step 2 leaves step 1 passed and skips steps 3–4.
  const multiple = evaluateCameraDetection(CAMERA_DETECTION_CONFIG, "multiple");
  assert.equal(multiple.status, "failed");
  assert.equal(multiple.activeIndex, 1);
  assert.deepEqual(
    multiple.checks.map((item) => [item.id, item.status]),
    [
      ["face_detected", "passed"],
      ["single_person", "failed"],
      ["face_in_frame", "skipped"],
      ["background_clean", "skipped"],
    ],
  );
  assert.match(multiple.checks[1].note, /多人/);

  // Fail-fast: stopping on step 3 leaves steps 1–2 passed and skips step 4.
  const outOfFrame = evaluateCameraDetection(
    CAMERA_DETECTION_CONFIG,
    "face_out_of_frame",
  );
  assert.equal(outOfFrame.status, "failed");
  assert.equal(outOfFrame.activeIndex, 2);
  assert.deepEqual(
    outOfFrame.checks.map((item) => [item.id, item.status]),
    [
      ["face_detected", "passed"],
      ["single_person", "passed"],
      ["face_in_frame", "failed"],
      ["background_clean", "skipped"],
    ],
  );
  assert.match(outOfFrame.checks[2].note, /完整/);

  const error = evaluateCameraDetection(CAMERA_DETECTION_CONFIG, "error");
  assert.equal(error.status, "error");
  assert.ok(error.checks.every((item) => item.status === "unknown"));
  assert.ok(!error.reasons[0].includes("人像不合格"));
});

test("only enabled rules evaluate; missing, unknown and empty policies never pass", () => {
  const policy = {
    version: "three",
    checks: CAMERA_DETECTION_CONFIG.checks.map((item) => ({
      ...item,
      enabled: item.id !== "single_person",
    })),
  };
  assert.equal(cameraDetectionItems(policy).length, 3);
  assert.equal(evaluateCameraDetection(policy, "multiple").status, "passed");
  assert.equal(
    evaluateCameraDetection(policy, "face_out_of_frame").status,
    "failed",
  );
  assert.equal(
    evaluateCameraDetection(policy, "background_cluttered").status,
    "warning",
  );

  const noBgPolicy = {
    version: "no-bg",
    checks: CAMERA_DETECTION_CONFIG.checks.map((item) => ({
      ...item,
      enabled: item.id !== "background_clean",
    })),
  };
  assert.equal(
    evaluateCameraDetection(noBgPolicy, "background_cluttered").status,
    "passed",
  );

  const labeled = {
    version: "renamed",
    checks: [
      { id: "face_detected", label: "后台配置的检查名称", enabled: true },
    ],
  };
  const rejected = evaluateCameraDetection(labeled, "no_face");
  assert.equal(rejected.checks[0].id, "face_detected");
  assert.equal(rejected.checks[0].label, "后台配置的检查名称");
  assert.equal(rejected.checks[0].status, "failed");
  assert.deepEqual(rejected.reasons, []);
  assert.notEqual(
    cameraDetectionSignature(policy),
    cameraDetectionSignature(CAMERA_DETECTION_CONFIG),
  );
  for (const bad of [
    null,
    {},
    { version: "x", checks: [] },
    { version: "x", checks: [{ id: "unknown", enabled: true }] },
  ])
    assert.equal(evaluateCameraDetection(bad).status, "error");
});

test("entry return targets cannot resolve to an external site or the camera journey itself", () => {
  const origin = "http://127.0.0.1:4180";
  assert.equal(cameraReturnPath("/?page=album", null, origin), "/?page=album");
  assert.equal(
    cameraReturnPath(
      "/?page=camera&camera=confirm",
      "/?page=tool&tool=repair",
      origin,
    ),
    "/?page=tool&tool=repair",
  );
  assert.equal(
    cameraReturnPath("https://other.example", "/?page=camera", origin),
    "/?page=home",
  );
});

test("special collection face rules mirror iOS guidance videos and detect pose/distance/headroom", () => {
  const videoRules = Object.values(COLLECTION_FACE_RULES).filter(
    (rule) => rule.videoName,
  );
  assert.ok(videoRules.length >= 13);
  for (const rule of videoRules) {
    const url = collectionPromptVideoUrl(rule.ruleCode);
    assert.ok(url?.endsWith(`/${rule.videoName}.mp4`), rule.ruleCode);
    const file = path.join(
      process.cwd(),
      "public/assets/collection-guides",
      `${rule.videoName}.mp4`,
    );
    assert.ok(fs.existsSync(file), `missing guidance mp4: ${file}`);
    assert.ok(fs.statSync(file).size > 100_000, `empty guidance mp4: ${file}`);
  }

  const W = 400;
  const H = 600;
  assert.equal(
    evaluateCollectionFaceRule([], W, H).rule.ruleCode,
    "no_face",
  );
  assert.equal(
    evaluateCollectionFaceRule(
      [
        { boundingBox: { x: 100, y: 120, width: 140, height: 180 } },
        { boundingBox: { x: 240, y: 120, width: 120, height: 160 } },
      ],
      W,
      H,
    ).rule.ruleCode,
    "faceCount",
  );
  assert.equal(
    evaluateCollectionFaceRule(
      [{ boundingBox: { x: 170, y: 150, width: 60, height: 80 } }],
      W,
      H,
    ).rule.ruleCode,
    "faceSizeSmall",
  );
  assert.equal(
    evaluateCollectionFaceRule(
      [{ boundingBox: { x: 70, y: 100, width: 260, height: 300 } }],
      W,
      H,
    ).rule.ruleCode,
    "faceSizeLarge",
  );
  assert.equal(
    evaluateCollectionFaceRule(
      [{ boundingBox: { x: 130, y: 12, width: 140, height: 180 } }],
      W,
      H,
    ).rule.ruleCode,
    "headTopMargin",
  );
  assert.equal(
    evaluateCollectionFaceRule(
      [
        {
          boundingBox: { x: 130, y: 110, width: 140, height: 180 },
          rollDegrees: -12,
        },
      ],
      W,
      H,
    ).rule.ruleCode,
    "roll_left",
  );
  assert.equal(
    evaluateCollectionFaceRule(
      [
        {
          boundingBox: { x: 130, y: 110, width: 140, height: 180 },
          rollDegrees: 0,
          yawRatio: 0.35,
        },
      ],
      W,
      H,
    ).rule.ruleCode,
    "yaw_right",
  );
  assert.equal(
    evaluateCollectionFaceRule(
      [
        {
          boundingBox: { x: 130, y: 110, width: 140, height: 180 },
          rollDegrees: 0,
          yawRatio: 0,
          pitchRatio: 0.8,
        },
      ],
      W,
      H,
    ).rule.ruleCode,
    "pitch_down",
  );
  const ok = evaluateCollectionFaceRule(
    [
      {
        boundingBox: { x: 130, y: 110, width: 140, height: 180 },
        rollDegrees: 1,
        yawRatio: 0.02,
        pitchRatio: 0.52,
      },
    ],
    W,
    H,
  );
  assert.equal(ok.passed, true);
  assert.equal(ok.rule.ruleCode, "passed");
});
