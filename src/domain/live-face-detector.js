let mediaPipePromise = null;
let lastVideoTimestamp = -1;

async function loadMediaPipeDetector() {
  if (!mediaPipePromise) {
    mediaPipePromise = (async () => {
      const { FilesetResolver, FaceDetector } = await import(
        "@mediapipe/tasks-vision"
      );
      const base = (import.meta.env?.BASE_URL || "/").replace(/\/?$/, "/");
      const vision = await FilesetResolver.forVisionTasks(
        base + "vendor/mediapipe/wasm",
      );
      const modelAssetPath =
        base + "vendor/mediapipe/blaze_face_short_range.tflite";
      try {
        return await FaceDetector.createFromOptions(vision, {
          baseOptions: { modelAssetPath, delegate: "GPU" },
          runningMode: "VIDEO",
          minDetectionConfidence: 0.52,
        });
      } catch (_) {
        return await FaceDetector.createFromOptions(vision, {
          baseOptions: { modelAssetPath, delegate: "CPU" },
          runningMode: "VIDEO",
          minDetectionConfidence: 0.52,
        });
      }
    })().catch((err) => {
      mediaPipePromise = null;
      throw err;
    });
  }
  return mediaPipePromise;
}

function poseFromKeypoints(keypoints, videoWidth, videoHeight) {
  const empty = {
    tiltDegrees: null,
    rollDegrees: null,
    yawRatio: null,
    pitchRatio: null,
  };
  if (!Array.isArray(keypoints) || keypoints.length < 2) return empty;
  const rightEye = keypoints[0];
  const leftEye = keypoints[1];
  if (
    typeof rightEye?.x !== "number" ||
    typeof rightEye?.y !== "number" ||
    typeof leftEye?.x !== "number" ||
    typeof leftEye?.y !== "number"
  )
    return empty;
  const rx = rightEye.x * videoWidth;
  const ry = rightEye.y * videoHeight;
  const lx = leftEye.x * videoWidth;
  const ly = leftEye.y * videoHeight;
  const dx = lx - rx;
  const dy = ly - ry;
  const eyeDist = Math.hypot(dx, dy);
  if (eyeDist < 8) return empty;
  const rollDegrees = (Math.atan2(dy, dx) * 180) / Math.PI;
  let yawRatio = null;
  let pitchRatio = null;
  const nose = keypoints[2];
  const mouth = keypoints[3];
  const eyeMidX = (rx + lx) / 2;
  const eyeMidY = (ry + ly) / 2;
  if (typeof nose?.x === "number" && typeof nose?.y === "number") {
    const nx = nose.x * videoWidth;
    const ny = nose.y * videoHeight;
    yawRatio = (nx - eyeMidX) / eyeDist;
    if (typeof mouth?.y === "number") {
      const my = mouth.y * videoHeight;
      const eyeToMouth = my - eyeMidY;
      if (eyeToMouth > 8) {
        pitchRatio = (ny - eyeMidY) / eyeToMouth;
      }
    }
  }
  return {
    tiltDegrees: Math.abs(rollDegrees),
    rollDegrees,
    yawRatio,
    pitchRatio,
  };
}

export async function createLiveFaceDetector() {
  try {
    const detector = await loadMediaPipeDetector();
    return {
      engine: "mediapipe",
      async detect(video) {
        if (!video?.videoWidth || !video.videoHeight) return [];
        const now = Math.max(performance.now(), lastVideoTimestamp + 1);
        lastVideoTimestamp = now;
        const result = detector.detectForVideo(video, now);
        const detections = result?.detections || [];
        return detections
          .filter((item) => item?.boundingBox)
          .map((item) => {
            const pose = poseFromKeypoints(
              item.keypoints,
              video.videoWidth,
              video.videoHeight,
            );
            return {
              boundingBox: {
                x: item.boundingBox.originX,
                y: item.boundingBox.originY,
                width: item.boundingBox.width,
                height: item.boundingBox.height,
              },
              ...pose,
            };
          });
      },
    };
  } catch (_) {
    if (typeof window !== "undefined" && typeof window.FaceDetector === "function") {
      const nativeDetector = new window.FaceDetector({ maxDetectedFaces: 4 });
      return {
        engine: "native",
        async detect(video) {
          const faces = await nativeDetector.detect(video);
          return (faces || []).map((face) => ({
            boundingBox: face.boundingBox,
            tiltDegrees: null,
            rollDegrees: null,
            yawRatio: null,
            pitchRatio: null,
          }));
        },
      };
    }
    return null;
  }
}
