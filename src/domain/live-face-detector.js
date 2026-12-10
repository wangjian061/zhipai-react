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

function tiltFromKeypoints(keypoints, videoWidth, videoHeight) {
  if (!Array.isArray(keypoints) || keypoints.length < 2) return null;
  const rightEye = keypoints[0];
  const leftEye = keypoints[1];
  if (
    typeof rightEye?.x !== "number" ||
    typeof rightEye?.y !== "number" ||
    typeof leftEye?.x !== "number" ||
    typeof leftEye?.y !== "number"
  )
    return null;
  const dx = (leftEye.x - rightEye.x) * videoWidth;
  const dy = (leftEye.y - rightEye.y) * videoHeight;
  if (Math.hypot(dx, dy) < 8) return null;
  return Math.abs((Math.atan2(dy, dx) * 180) / Math.PI);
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
          .map((item) => ({
            boundingBox: {
              x: item.boundingBox.originX,
              y: item.boundingBox.originY,
              width: item.boundingBox.width,
              height: item.boundingBox.height,
            },
            tiltDegrees: tiltFromKeypoints(
              item.keypoints,
              video.videoWidth,
              video.videoHeight,
            ),
          }));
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
          }));
        },
      };
    }
    return null;
  }
}
