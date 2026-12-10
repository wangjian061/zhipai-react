// Static React state presentation; no browser automation or pixel-accuracy claim.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { parse } from "@babel/parser";
import generateModule from "@babel/generator";
import { transformWithOxc } from "vite";
import { CAMERA_DETECTION_SCENARIOS } from "../src/domain/camera-detection.js";
import {
  CAMERA_DETECTION_CONFIG,
  cameraDetectionItems,
} from "../src/domain/camera-detection.js";
import {
  PHOTO_BACKGROUNDS,
  PHOTO_SPECIFICATIONS,
  specificationBackgrounds,
  specificationDimensions,
} from "../src/domain/photo-specifications.js";
import { observable } from "../src/runtime/state.js";
import { FAMILY_PORTRAIT_DEMO_MESSAGE } from "../src/domain/album-portrait.js";
const generate = generateModule.default || generateModule;
async function compile(file, names, deps = {}) {
  const ast = parse(fs.readFileSync(file, "utf8"), {
    sourceType: "module",
    plugins: ["jsx"],
  });
  ast.program.body = ast.program.body
    .filter((n) => n.type !== "ImportDeclaration")
    .map((n) =>
      ["ExportDefaultDeclaration", "ExportNamedDeclaration"].includes(n.type)
        ? n.declaration
        : n,
    )
    .filter(Boolean);
  const out = await transformWithOxc(generate(ast).code, file, {
    jsx: { runtime: "classic" },
  });
  return new Function(
    "React",
    ...Object.keys(deps),
    out.code + ";return {" + names.join(",") + "};",
  )(React, ...Object.values(deps));
}
const { CameraConfirmationSettings } = await compile(
  "src/components/CameraConfirmationSettings.jsx",
  ["CameraConfirmationSettings"],
);
const View = ({ as = "div", scope, refName, children, ...props }) =>
  React.createElement(as, props, children);
const { CameraResultVersions } = await compile(
  "src/components/CameraResultVersions.jsx",
  ["CameraResultVersions"],
);
const { ConfirmationDialog } = await compile("src/components/ConfirmationDialog.jsx", ["ConfirmationDialog"], {
  useRef: React.useRef, useId: React.useId, useEffect: React.useEffect,
  Portal: ({ children }) => children,
});
const { ToolNavigation } = await compile("src/components/ToolNavigation.jsx", ["ToolNavigation"]);
const sheetComponents = await compile(
  "src/components/CameraTaskSheet.jsx",
  ["CameraTaskSheet", "CheckItemIcon", "resolveActiveIndex"],
  {
    View,
    PhotoProcessingEffect: ({ active }) =>
      active ? React.createElement("span", { "data-photo-scan": true }) : null,
  },
);
const components = await compile(
  "src/components/CameraWorkflow.jsx",
  ["CameraConfirmationPage", "CameraResultPage", "CameraWorkflowModal"],
  {
    View,
    ToolNavigation,
    CameraConfirmationSettings,
    CameraResultVersions,
    ConfirmationDialog,
    CheckItemIcon: sheetComponents.CheckItemIcon,
    resolveActiveIndex: sheetComponents.resolveActiveIndex,
    FAMILY_PORTRAIT_DEMO_MESSAGE,
    specificationDimensions,
    PhotoProcessingEffect: ({ active }) =>
      active ? React.createElement("span", { "data-photo-scan": true }) : null,
    PaymentRecovery: () => null,
  },
);
Object.assign(components, sheetComponents);
const { SharedSheet } = await compile(
  "src/components/SharedSheet.jsx",
  ["SharedSheet"],
  {
    useRef: React.useRef,
    useEffect: React.useEffect,
    Portal: ({ children }) => children,
    FeedbackToast: () => null,
  },
);
const { CameraSpecSheet } = await compile(
  "src/components/CameraSpecSheet.jsx",
  ["CameraSpecSheet"],
  {
    SharedSheet,
    CameraConfirmationSettings,
    specificationBackgrounds,
    specificationDimensions,
  },
);
const { CameraViewfinderFrame } = await compile(
  "src/components/CameraViewfinderFrame.jsx",
  ["CameraViewfinderFrame"],
  { specificationDimensions },
);
const { CameraCaptureGuide, CAMERA_CAPTURE_GUIDE_STEPS } = await compile(
  "src/components/CameraCaptureGuide.jsx",
  ["CameraCaptureGuide", "CAMERA_CAPTURE_GUIDE_STEPS"],
  {
    useLayoutEffect: React.useLayoutEffect,
    useRef: React.useRef,
    useState: React.useState,
  },
);
Object.assign(
  components,
  await compile(
    "src/components/CameraVersionComparison.jsx",
    ["CameraVersionComparison", "comparisonPan", "comparisonZoom"],
    {
      useEffect: React.useEffect,
      useRef: React.useRef,
      useState: React.useState,
    },
  ),
);
function state(extra = {}) {
  return {
    page: "camera",
    step: "confirm",
    panel: null,
    workflowModal: false,
    taskSheet: false,
    detection: null,
    detectionScenarios: CAMERA_DETECTION_SCENARIOS,
    busy: false,
    processing: false,
    unlocked: false,
    sourceURL: "/original.jpg",
    previewURL: "/made.jpg",
    sourcePhoto: { blob: true },
    outputBlob: true,
    canSave: false,
    confirmationBackLabel: "返回拍摄",
    confirmationReplaceLabel: "重新拍摄",
    canConfigureConfirmation: true,
    canStartCreation: true,
    confirmationBackgroundState: {
      colors: [{ name: "白色", value: "#ffffff" }],
      background: "#ffffff",
      message: "",
    },
    spec: { name: "二寸", mm: "35 × 49 mm" },
    quickSpecs: [
      { id: "one", name: "一寸" },
      { id: "two", name: "二寸" },
      { id: "small-two", name: "小二寸" },
    ],
    colors: [{ name: "白色", value: "#ffffff" }],
    draft: {
      status: "queued",
      specId: "two",
      background: "#ffffff",
      failureReason: "",
    },
    confirmationSizeLabel: "35 × 49 mm",
    primaryLabel: "解锁并保存",
    $store: { photoLibrary: { error: "", load() {} } },
    ...extra,
  };
}
const render = (name, s) =>
  renderToStaticMarkup(React.createElement(components[name], { scope: s }));
test("confirmation shows the original, preset settings and two fixed footer actions", () => {
  const html = render("CameraConfirmationPage", state());
  assert.ok(html.includes("证件照制作"));
  assert.ok(html.includes("/original.jpg"));
  assert.ok(html.includes("更多规格"));
  assert.ok(html.includes("capture-selection-bar"));
  assert.ok(html.includes("白底"));
  assert.ok(html.indexOf("重新拍摄") > html.indexOf("<footer"));
  assert.ok(html.includes("camera-outline-button"));
  assert.ok(html.includes("开始制作"));
  assert.ok(!html.includes("制作成功"));
  assert.ok(!html.includes("正在制作"));
  const album = render(
    "CameraConfirmationPage",
    state({ confirmationReplaceLabel: "重新选择" }),
  );
  assert.ok(album.includes("重新选择"));
  assert.ok(!album.includes("重新拍摄"));
});
test("project-controlled confirmation does not expose personal size and color controls", () => {
  const html = render(
    "CameraConfirmationPage",
    state({ collectionCapture: true, canConfigureConfirmation: false }),
  );
  assert.ok(html.includes("采集规格由项目统一设置"));
  assert.ok(!html.includes("更多规格"));
  assert.ok(!html.includes("背景颜色"));
});

test("confirmation shows only configured swatches in its sheet and explains why creation is disabled", () => {
  const missingBgScope = state({
    page: "camera",
    step: "confirm",
    panel: "spec",
    specs: PHOTO_SPECIFICATIONS,
    colors: PHOTO_BACKGROUNDS,
    $refs: {},
    canStartCreation: false,
    confirmationBackgroundState: {
      colors: [{ id: "red", name: "红色", value: "#d6383d" }],
      background: null,
      message: "请为当前规格选择背景颜色。",
    },
  });
  const html = render("CameraConfirmationPage", missingBgScope);
  assert.match(html, /class="primary-button" disabled=""/);
  assert.ok(html.includes("请为当前规格选择背景颜色。"));
  const sheetHtml = renderToStaticMarkup(
    React.createElement(CameraSpecSheet, { scope: missingBgScope }),
  );
  const colorSection = sheetHtml.slice(
    sheetHtml.indexOf("camera-spec-sheet-colors"),
    sheetHtml.indexOf("camera-spec-sheet-grid"),
  );
  assert.ok(colorSection.includes("红色"));
  assert.ok(!colorSection.includes("白色"));
  assert.ok(colorSection.includes('class="camera-confirm-color-note" role="status"'));
  assert.ok(
    colorSection.indexOf("请为当前规格选择") > colorSection.indexOf("camera-confirm-colors"),
  );
  const empty = render(
    "CameraConfirmationPage",
    state({
      canStartCreation: false,
      confirmationBackgroundState: {
        colors: [],
        background: null,
        message: "当前规格的背景颜色暂不可用，请选择其他规格或稍后再试。",
      },
    }),
  );
  assert.ok(empty.includes("暂不可用"));
  assert.match(empty, /class="primary-button" disabled=""/);
});
test("detection scenarios are chosen in a cancellable modal before checking", () => {
  const choices = [];
  let cancelled = 0;
  const s = state({
    panel: "detectionScenario",
    workflowModal: true,
    chooseDetectionScenario(value) {
      choices.push(value);
    },
    closePanel() {
      cancelled++;
    },
  });
  const html = render("CameraWorkflowModal", s);
  assert.ok(html.includes("选择演示场景"));
  assert.ok(html.includes("原型演示"));
  assert.ok(html.includes('role="dialog"'));
  assert.equal(
    (html.match(/<button/g) || []).length,
    CAMERA_DETECTION_SCENARIOS.length + 1,
  );
  for (const scenario of CAMERA_DETECTION_SCENARIOS)
    assert.ok(html.includes(scenario.label));
  assert.ok(html.includes("取消"));
  assert.ok(!html.includes("正在制作"));
  const tree = components.CameraWorkflowModal({ scope: s });
  const section = React.Children.only(tree.props.children);
  const message = React.Children.toArray(section.props.children)[0];
  const options = React.Children.toArray(message.props.children).find(
    (node) => node.props?.className === "camera-scenario-options",
  );
  for (const button of React.Children.toArray(options.props.children))
    button.props.onClick();
  assert.deepEqual(
    choices,
    CAMERA_DETECTION_SCENARIOS.map((item) => item.id),
  );
  tree.props.onClick({ target: "backdrop", currentTarget: "backdrop" });
  tree.props.onClick({ target: "option", currentTarget: "backdrop" });
  assert.equal(cancelled, 1);
});
test("scenario modal renders and configured checks run through the real reactive state", () => {
  const s = observable(
    state({
      panel: "detectionScenario",
      workflowModal: true,
      detectionConfig: CAMERA_DETECTION_CONFIG,
    }),
  );
  const html = render("CameraWorkflowModal", s);
  assert.ok(html.includes("选择演示场景"));
  for (const scenario of CAMERA_DETECTION_SCENARIOS)
    assert.ok(html.includes(scenario.label));
  assert.equal(cameraDetectionItems(s.detectionConfig).length, 4);
});
test("making is a single modal status without any cancel control or result chooser", () => {
  const html = render(
    "CameraWorkflowModal",
    state({
      panel: "making",
      workflowModal: true,
      processing: true,
      busy: true,
    }),
  );
  assert.ok(html.includes("正在制作"));
  assert.ok(html.includes('aria-modal="true"'));
  assert.ok(html.includes('role="status"'));
  assert.ok(!html.includes("<button"));
  assert.ok(!html.includes("模拟"));
  assert.ok(!html.includes("制作失败"));
});
test("personal production offers two successes, each partial success, photo rejection and service failure", () => {
  const choices = [];
  const s = state({
    panel: "makingResult",
    workflowModal: true,
    busy: true,
    chooseMakingResult(value) {
      choices.push(value);
    },
  });
  const html = render("CameraWorkflowModal", s);
  assert.ok(html.includes("选择制作结果"));
  assert.ok(html.includes("原型演示"));
  assert.ok(html.includes('role="dialog"'));
  assert.equal((html.match(/<button/g) || []).length, 5);
  assert.ok(html.includes("两版均成功"));
  assert.ok(html.includes("仅普通版成功"));
  assert.ok(html.includes("仅精修版成功"));
  assert.ok(html.includes("照片制作失败"));
  assert.ok(html.includes("服务不可用"));
  assert.ok(html.includes("is-result-choice"));
  assert.ok(!html.includes("取消"));
  assert.ok(!html.includes("disabled"));
  const tree = components.CameraWorkflowModal({ scope: s }),
    section = React.Children.only(tree.props.children),
    footer = React.Children.toArray(section.props.children).find(
      (n) => n.type === "footer",
    ),
    fragment = React.Children.only(footer.props.children);
  function choose(node) {
    if (!React.isValidElement(node)) return;
    if (node.type === "button") node.props.onClick();
    else React.Children.forEach(node.props.children, choose);
  }
  choose(fragment);
  assert.deepEqual(choices, [
    "success",
    "ordinary_only",
    "retouched_only",
    "failure",
    "service_unavailable",
  ]);
});
test("making failure uses the shared bottom sheet with direct reason and return", () => {
  let returned = 0;
  const s = observable(
    state({
      panel: "makingFailure",
      taskSheet: true,
      draft: {
        failureKind: "photo",
        failureReason: "照片清晰度不足，请重新拍摄。",
      },
      closeTaskSheet() {
        returned++;
      },
    }),
  );
  const html = render("CameraTaskSheet", s);
  assert.ok(html.includes('id="camera-task-title">制作失败</h2>'));
  assert.ok(html.includes("照片清晰度不足"));
  assert.ok(html.includes('role="alertdialog"'));
  assert.equal((html.match(/<button/g) || []).length, 2);
  assert.ok(html.includes("返回调整"));
  assert.ok(html.includes("camera-task-sheet ui-sheet"));
  assert.ok(html.includes('data-failure="true"'));
  assert.ok(
    html.includes(
      'aria-describedby="camera-task-description camera-task-failure-reasons"',
    ),
  );
  // React SSR may hoist an image preload; compare the actual image element.
  assert.ok(html.indexOf("照片清晰度不足") < html.indexOf("<img"));
  assert.ok(!html.includes("检测明细"));
  assert.ok(!html.includes("data-photo-scan"));
  assert.ok(!html.includes("查看失败原因"));
  const section = React.Children.only(
    components.CameraTaskSheet({ scope: s }).props.children,
  );
  const footer = React.Children.toArray(section.props.children).find(
    (node) => node.type === "footer",
  );
  const returnButton = React.Children.only(footer.props.children);
  returnButton.props.onClick();
  assert.equal(returned, 1);
});
test("making service failure and legacy unknown failures never blame the photo", () => {
  for (const failureKind of ["service", undefined]) {
    const html = render(
      "CameraTaskSheet",
      observable(
        state({
          panel: "makingFailure",
          taskSheet: true,
          draft: {
            failureKind,
            failureReason: "制作服务暂时不可用，请稍后再试。",
          },
        }),
      ),
    );
    assert.ok(html.includes('id="camera-task-title">暂时无法制作</h2>'));
    assert.ok(html.includes("无需更换照片"));
    const reason =
      failureKind === "service"
        ? "制作服务暂时不可用"
        : "本次制作未完成，请稍后再试。";
    assert.ok(html.includes(reason));
    assert.ok(html.includes(">返回</button>"));
    assert.ok(!html.includes("返回调整"));
    assert.ok(!html.includes("检测明细"));
    assert.ok(html.includes("原照片和设置已保留"));
    assert.ok(html.indexOf(reason) < html.indexOf("<img"));
  }
  const legacy = render(
    "CameraTaskSheet",
    state({
      panel: "makingFailure",
      taskSheet: true,
      draft: {
        failureKind: "old-unknown",
        failureReason: "请重新制作或更换照片。",
      },
    }),
  );
  assert.ok(!legacy.includes("请重新制作或更换照片"));
  assert.ok(legacy.includes("本次制作未完成，请稍后再试。"));
});
test("checking, soft warning, fail-fast rejection and service error morph in place within one focused sheet", () => {
  const checks = [
    {
      id: "face_detected",
      label: "清晰正面人脸",
      status: "checking",
      checkingNote: "正在确认照片中是否包含清晰正面人脸",
    },
    { id: "single_person", label: "画面仅有一人", status: "pending" },
    { id: "face_in_frame", label: "人脸完整入框", status: "pending" },
    { id: "background_clean", label: "背景干净简洁", status: "pending" },
  ];
  const checking = render(
    "CameraTaskSheet",
    state({
      panel: "photoCheck",
      taskSheet: true,
      detection: { status: "checking", activeIndex: 0, checks },
    }),
  );
  assert.ok(checking.includes("正在检测照片"));
  assert.ok(checking.includes("清晰正面人脸"));
  assert.ok(checking.includes("检测中"));
  assert.ok(!checking.includes("取消检测"));
  assert.ok(!checking.includes("关闭提示"));
  assert.ok(checking.includes("camera-task-scan-beam"));
  assert.ok(checking.includes("camera-step-track"));
  assert.ok(!checking.includes('data-failure="true"'));
  assert.ok(!checking.includes("开始制作</button>"));

  const passed = render(
    "CameraTaskSheet",
    state({
      panel: "photoCheck",
      taskSheet: true,
      detection: {
        status: "passed",
        activeIndex: 3,
        checks: checks.map((item) => ({ ...item, status: "passed" })),
      },
    }),
  );
  assert.ok(!passed.includes("无法开始制作"));
  assert.ok(passed.includes("检测通过"));
  assert.ok(passed.includes("全部检测已通过，即将开始制作"));
  assert.ok(passed.includes(">通过<"));
  assert.ok(!passed.includes('data-failure="true"'));

  let continued = 0;
  let replaced = 0;
  const warningScope = state({
    panel: "photoCheck",
    taskSheet: true,
    detection: {
      status: "warning",
      activeIndex: 3,
      checks: [
        { id: "face_detected", label: "清晰正面人脸", status: "passed" },
        { id: "single_person", label: "画面仅有一人", status: "passed" },
        { id: "face_in_frame", label: "人脸完整入框", status: "passed" },
        {
          id: "background_clean",
          label: "背景干净简洁",
          status: "warning",
          note: "照片效果可能不好，建议更换",
        },
      ],
      reasons: [],
    },
    continueAfterDetectionWarning() {
      continued++;
    },
    replacePhotoFromDetection() {
      replaced++;
    },
  });
  const warning = render("CameraTaskSheet", warningScope);
  assert.ok(warning.includes('data-warning="true"'));
  assert.ok(warning.includes('id="camera-task-title">背景较杂乱</h2>'));
  assert.ok(warning.includes("背景干净简洁"));
  assert.ok(warning.includes("照片效果可能不好，建议更换"));
  assert.ok(warning.indexOf("仍继续制作") < warning.indexOf("重新拍摄"));
  assert.ok(!warning.includes('data-failure="true"'));
  const warnSection = React.Children.only(
    components.CameraTaskSheet({ scope: warningScope }).props.children,
  );
  const warnFooter = React.Children.toArray(warnSection.props.children).find(
    (node) => node.type === "footer",
  );
  const warnPair = React.Children.only(warnFooter.props.children);
  const [continueBtn, replaceBtn] = React.Children.toArray(
    warnPair.props.children,
  );
  continueBtn.props.onClick();
  replaceBtn.props.onClick();
  assert.equal(continued, 1);
  assert.equal(replaced, 1);

  const rejected = render(
    "CameraTaskSheet",
    observable(
      state({
        panel: "photoCheck",
        taskSheet: true,
        detection: {
          status: "failed",
          activeIndex: 1,
          checks: Object.freeze([
            Object.freeze({
              id: "face_detected",
              label: "清晰正面人脸",
              status: "passed",
            }),
            Object.freeze({
              id: "single_person",
              label: "画面仅有一人",
              status: "failed",
              note: "画面中包含多人，请使用单人照片后重试",
            }),
            Object.freeze({
              id: "face_in_frame",
              label: "人脸完整入框",
              status: "skipped",
            }),
            Object.freeze({
              id: "background_clean",
              label: "背景干净简洁",
              status: "skipped",
            }),
          ]),
          reasons: [],
        },
      }),
    ),
  );
  assert.ok(rejected.includes('id="camera-task-title">检测未通过</h2>'));
  assert.ok(rejected.includes("画面仅有一人"));
  assert.ok(rejected.includes(">未通过<"));
  assert.ok(rejected.includes("画面中包含多人，请使用单人照片后重试"));
  assert.ok(rejected.includes('data-failure="true"'));
  assert.ok(!rejected.includes("camera-task-failure-reasons"));
  assert.ok(rejected.includes('aria-describedby="camera-task-description"'));
  assert.ok(!rejected.includes("camera-task-scan-beam"));
  assert.ok(!rejected.includes("重新检测</button>"));
  assert.ok(!rejected.includes("仍继续制作"));

  const error = render(
    "CameraTaskSheet",
    state({
      panel: "photoCheck",
      taskSheet: true,
      detection: { status: "error", activeIndex: 0, checks: [], reasons: ["网络异常"] },
    }),
  );
  assert.ok(error.includes('id="camera-task-title">检测暂未完成</h2>'));
  assert.ok(error.includes("网络异常"));
  assert.ok(error.includes("重新检测"));
  assert.ok(error.includes("返回调整"));
  assert.ok(!error.includes('data-failure="true"'));
});
test("making retains complete reasons while check failure displays only the stopped item note", () => {
  const reason = "照片制作服务暂时不可用，请稍后重新开始。原照片和设置已保留。";
  const making = render(
    "CameraTaskSheet",
    observable(
      state({
        panel: "makingFailure",
        taskSheet: true,
        draft: { failureKind: "service", failureReason: reason },
      }),
    ),
  );
  assert.ok(making.includes(reason));
  assert.equal((making.match(/原照片和设置已保留/g) || []).length, 1);
  const longReason = "照片中包含多人，请使用本人单人正面照片。".repeat(20);
  const rejected = render(
    "CameraTaskSheet",
    observable(
      state({
        panel: "photoCheck",
        taskSheet: true,
        detection: {
          status: "failed",
          activeIndex: 0,
          checks: [],
          reasons: ["照片不符合要求", longReason],
        },
      }),
    ),
  );
  assert.ok(!rejected.includes(longReason));
  assert.ok(!rejected.includes("camera-task-failure-reasons"));
  const longMaking = render(
    "CameraTaskSheet",
    state({
      panel: "makingFailure",
      taskSheet: true,
      draft: { failureKind: "photo", failureReason: longReason },
    }),
  );
  assert.ok(longMaking.includes(longReason));
  assert.ok(longMaking.indexOf(longReason) < longMaking.indexOf("<img"));
  const noReason = render(
    "CameraTaskSheet",
    state({
      panel: "photoCheck",
      taskSheet: true,
      detection: { status: "failed", activeIndex: 0, checks: [], reasons: [] },
    }),
  );
  assert.ok(!noReason.includes("暂未获取具体原因"));
  assert.ok(noReason.includes("当前照片不符合制作要求，请更换照片后重试"));
  assert.ok(!noReason.includes("camera-task-failure-reasons"));
});
test("success result is read-only with watermark and a single unlock action", () => {
  const html = render(
    "CameraResultPage",
    state({ step: "editor", draft: { status: "ready" } }),
  );
  assert.ok(html.includes("制作成功"));
  assert.ok(html.includes("/made.jpg"));
  assert.ok(html.includes("photo-watermark"));
  assert.ok(html.includes("解锁并保存"));
  assert.equal((html.match(/<button/g) || []).length, 2);
  for (const unwanted of [
    "选择规格",
    "选择背景色",
    "重新生成预览",
    "丢弃照片",
    "调整裁剪",
  ])
    assert.ok(!html.includes(unwanted), unwanted);
  const paid = render(
    "CameraResultPage",
    state({
      step: "editor",
      unlocked: true,
      canSave: true,
      primaryLabel: "保存到知拍相册",
      draft: { status: "ready" },
    }),
  );
  assert.ok(!paid.includes("photo-watermark"));
  assert.ok(paid.includes("保存到知拍相册"));
});
test("discard confirmation describes its scope and invokes result discard rather than whole-source deletion", () => {
  let discarded = 0,
    cancelled = 0;
  const s = state({
    panel: "discardResult",
    workflowModal: true,
    discardResult() {
      discarded++;
    },
    closePanel() {
      cancelled++;
    },
  });
  const html = render("CameraWorkflowModal", s);
  assert.ok(html.includes("原照片和设置会保留"));
  assert.ok(html.includes("继续查看"));
  assert.ok(html.includes("丢弃并返回"));
  const dialog = components.CameraWorkflowModal({ scope: s });
  dialog.props.onClose();
  dialog.props.onConfirm();
  assert.equal(cancelled, 1);
  assert.equal(discarded, 1);
});
test("workflow components only render on their assigned stages", () => {
  assert.equal(render("CameraConfirmationPage", state({ step: "editor" })), "");
  assert.equal(render("CameraResultPage", state()), "");
  assert.equal(render("CameraWorkflowModal", state()), "");
  assert.equal(render("CameraTaskSheet", state()), "");
  assert.equal(
    render(
      "CameraWorkflowModal",
      state({ page: "home", panel: "making", workflowModal: true }),
    ),
    "",
  );
});

function dualState({ selectedVersionId = "retouched", ...extra } = {}) {
  const ordinary = selectedVersionId === "ordinary";
  return state({
    step: "editor",
    dualResults: true,
    unlocked: false,
    backgroundLabel: "蓝色",
    primaryLabel: ordinary ? "解锁普通版" : "解锁精修版",
    electronicPrice: ordinary ? "1.98" : "9.80",
    canPurchaseVersion: true,
    draft: { status: "ready", outputWidth: 295, outputHeight: 413 },
    resultVersions: [
      {
        id: "ordinary",
        name: "普通证件照",
        shortName: "普通版",
        price: "1.98",
        status: "ready",
        url: "/ordinary.jpg",
        selected: ordinary,
      },
      {
        id: "retouched",
        name: "精修证件照",
        shortName: "精修版",
        price: "9.80",
        status: "ready",
        url: "/retouched.jpg",
        selected: !ordinary,
      },
    ],
    ...extra,
  });
}
test("the ready default is visible in the option cards and footer below the shared preview", () => {
  const html = render("CameraResultPage", dualState());
  const [, preview, options] = html.split(/<section class="camera-version-previews"|<fieldset class="camera-version-options"/);
  assert.match(html, /<h1[^>]*>解锁照片<\/h1>/);
  assert.doesNotMatch(html, /选择照片版本/);
  assert.match(preview, /class="camera-result-specs">.*二寸 · 35 × 49 mm<\/span><span>蓝色<\/span><span>295 × 413 px/);
  assert.ok(preview.indexOf("camera-result-specs") < preview.indexOf("camera-version-preview-grid"));
  assert.match(preview, /<img[^>]*ordinary\.jpg.*<img[^>]*retouched\.jpg/);
  assert.equal((preview.match(/class="camera-version-watermark"/g) || []).length, 2);
  assert.doesNotMatch(preview, /camera-version-preview-finish/);
  assert.doesNotMatch(preview, /type="radio"|¥/);
  assert.doesNotMatch(preview, /<figcaption/);
  assert.doesNotMatch(html, /选一版解锁，付款后无水印保存到知拍相册/);
  assert.equal((html.match(/class="camera-compare-entry"/g) || []).length, 1);
  assert.match(preview, /放大对比细节/);
  assert.match(options, /精修证件照.*普通证件照/);
  assert.ok(options.includes("标准尺寸裁切") && options.includes("对比度微调"));
  assert.equal((options.match(/class="camera-version-ribbon"/g) || []).length, 1);
  assert.match(options, /camera-version-ribbon[^>]*><span>98%人选择<\/span><\/span>.*value="retouched"/);
  assert.equal((options.match(/type="radio"/g) || []).length, 2);
  assert.equal((options.match(/class="camera-version-hit"/g) || []).length, 2);
  assert.match(options, /checked=""[^>]*value="retouched"/);
  assert.doesNotMatch(options, /已选方案/);
  assert.match(options, /class="camera-result-price-summary".*?<span class="camera-price-currency">¥<\/span>9\.80<\/strong>/);
  assert.match(html, /class="primary-button">解锁精修版<svg/);
});
test("the result footer uses the selected or protected order amount and leaves protected cards read-only", () => {
  const s = dualState({ selectedVersionId: "ordinary" });
  const selected = render("CameraResultPage", s);
  assert.match(selected, /checked=""[^>]*value="ordinary"/);
  assert.match(selected, /<span class="camera-price-currency">¥<\/span>1\.98<\/strong><button[^>]*>解锁普通版<svg/);

  const verifying = render("CameraResultPage", {
    ...dualState(), versionLocked: true, electronicPrice: "8.80", primaryLabel: "查询解锁状态",
  });
  assert.match(verifying, /精修证件照<\/h3>.*?<p class="camera-version-price"><span class="camera-price-currency">¥<\/span>8\.80/);
  assert.match(verifying, /<span class="camera-price-currency">¥<\/span>8\.80<\/strong><button[^>]*>查询解锁状态/);
  assert.doesNotMatch(verifying, /class="camera-version-hit"/);
});
test("an unavailable dual result never offers an enabled unlock or comparison", () => {
  const s = dualState({ primaryLabel: "暂无可解锁版本", canPurchaseVersion: false, outputBlob: null });
  s.resultVersions = s.resultVersions.map((v) => ({ ...v, selected: false, status: "failed", url: "" }));
  const html = render("CameraResultPage", s);
  assert.match(html, /class="primary-button" disabled="">暂无可解锁版本/);
  assert.match(html, /class="camera-compare-entry" disabled=""/);
  assert.doesNotMatch(html, /type="radio"|camera-result-price-summary/);
});
test("partial result keeps the good photo selectable and directly displays the failed version reason/retry", () => {
  const s = dualState({ selectedVersionId: "ordinary" });
  s.resultVersions[1] = {
    ...s.resultVersions[1],
    status: "failed",
    url: "",
    reason: "精修服务未能完成本版本。",
  };
  const html = render("CameraResultPage", s);
  assert.ok(html.includes("精修服务未能完成本版本。"));
  assert.ok(html.includes("重试精修版"));
  assert.doesNotMatch(html, /camera-version-ribbon/);
  assert.equal((html.match(/type="radio"/g) || []).length, 1);
  assert.ok(html.includes("/ordinary.jpg"));
});
test("paid save-retry state only exposes the purchased version rather than a second purchase", () => {
  const s = dualState({
    unlocked: true,
    versionLocked: true,
    canPurchaseVersion: true,
    primaryLabel: "保存到知拍相册",
    error: "保存未完成，请重试。",
  });
  s.resultVersions[0].selected = false;
  s.resultVersions[1].selected = true;
  const html = render("CameraResultPage", s);
  assert.ok(!html.includes("普通证件照"));
  assert.ok(html.includes("精修证件照") && html.includes("已解锁"));
  assert.doesNotMatch(html, /预览水印|camera-version-preview-finish|camera-version-options|camera-result-price-summary/);
  assert.ok(html.includes("保存到知拍相册"));
});
test("comparison uses an accessible divider and reserves selection for the result page", () => {
  const html = render("CameraVersionComparison", dualState({ panel: "compare" }));
  assert.ok(html.includes('aria-modal="true"'));
  assert.ok(html.includes("关闭成片对比"));
  assert.ok(html.includes("/ordinary.jpg") && html.includes("/retouched.jpg"));
  assert.match(html, /role="slider"[^>]*aria-label="普通版与精修版分割位置"/);
  assert.equal((html.match(/<button\b/g) || []).length, 1);
  assert.doesNotMatch(html, /<footer|camera-compare-controls|左右拖动对比效果|点击还原|选择普通版|选择精修版|¥|确认付款/);
});
test("locked comparison is read-only; a single available version doesn't render a divider", () => {
  const paid = render("CameraVersionComparison", dualState({
    panel: "compare", versionLocked: true, unlocked: true, selectedVersionId: "ordinary",
  }));
  assert.match(paid, /普通证件照/);
  assert.doesNotMatch(paid, /<footer|role="slider"|选择普通版|选择精修版|retouched\.jpg/);
  const verifying = render("CameraVersionComparison", dualState({
    panel: "compare", versionLocked: true,
  }));
  assert.match(verifying, /role="slider"/);
  assert.doesNotMatch(verifying, /<footer|选择普通版|选择精修版/);
});
test("comparison dragging remains in logical photo pixels when the phone preview is scaled", () => {
  const pan = components.comparisonPan(
    {
      x: 100,
      y: 100,
      width: 200,
      height: 280,
      unitScale: 0.5,
      pan: { x: 0, y: 0 },
    },
    { x: 125, y: 80 },
    2,
  );
  assert.deepEqual(pan, { x: 50, y: -40 });
  const edge = components.comparisonPan(
    {
      x: 100,
      y: 100,
      width: 200,
      height: 280,
      unitScale: 0.5,
      pan: { x: 0, y: 0 },
    },
    { x: 400, y: -200 },
    2,
  );
  assert.deepEqual(edge, { x: 100, y: -140 });
});


test("pinch keeps the same image detail under its moving midpoint and clamps zoom and pan", () => {
  const frame = { width: 200, height: 280 };
  const initial = { zoom: 2, pan: { x: 25, y: -20 } };
  const anchor = { x: 70, y: 35 }, midpoint = { x: 78, y: 28 };
  const next = components.comparisonZoom(initial, 2.5, frame, anchor, midpoint);
  assert.equal(next.zoom, 2.5);
  assert.equal((midpoint.x - next.pan.x) / next.zoom, (anchor.x - initial.pan.x) / initial.zoom);
  assert.equal((midpoint.y - next.pan.y) / next.zoom, (anchor.y - initial.pan.y) / initial.zoom);
  assert.deepEqual(components.comparisonZoom(initial, 4, frame, { x: 0, y: 0 }), {
    zoom: 3, pan: { x: 37.5, y: -30 },
  });
  assert.deepEqual(components.comparisonZoom(initial, 0.5, frame, anchor), {
    zoom: 1, pan: { x: 0, y: 0 },
  });
});

test("family camera confirmation labels the demo and offers album save rather than photo production", () => {
  const html = renderToStaticMarkup(React.createElement(components.CameraConfirmationPage, {
    scope: state({ familyCamera: true, canSaveFamilyPhoto: true }),
  }));
  assert.match(html, /单人检测通过（演示）/);
  assert.match(html, /<button[^>]*class="primary-button">使用这张照片/);
  assert.doesNotMatch(html, /开始制作|当前无法完成单人检测/);
  assert.doesNotMatch(html, /camera-spec-capsule|camera-hud-color-pill/);
});

test("personal confirmation uses standard Zhipai light task page with ToolNavigation, white settings card and docked footer", () => {
  let openedPanel = null;
  let pickedBg = null;
  const s = state({
    confirmationSizeLabel: "二寸 · 35 × 49 mm",
    confirmationBackgroundState: {
      colors: [
        { value: "#438bc6", name: "蓝底", color: "#438bc6" },
        { value: "#ffffff", name: "白底", color: "#ffffff" },
        { value: "#d93025", name: "红底", color: "#d93025" },
      ],
      background: "#d93025",
      message: "",
    },
    openPanel(name) {
      openedPanel = name;
    },
    setConfirmationBackground(value) {
      pickedBg = value;
    },
  });
  const html = renderToStaticMarkup(
    React.createElement(components.CameraConfirmationPage, { scope: s }),
  );
  assert.match(html, /class="camera-confirm camera-confirm--task"/);
  assert.match(html, /class="tool-navigation"[^>]*data-appearance="task"/);
  assert.match(html, /class="camera-spec-capsule capture-selection-bar"/);
  assert.match(html, /二寸 · 35 × 49 mm/);
  assert.match(html, /class="capture-selection-color"/);
  assert.match(html, />红底<\/span>/);
  assert.match(html, /class="camera-stage-actions camera-confirm-actions"/);
  assert.match(html, /class="camera-outline-button"[^>]*>重新拍摄<\/button>/);
  assert.match(html, /class="primary-button"[^>]*>开始制作<\/button>/);

  const lockedHtml = renderToStaticMarkup(
    React.createElement(components.CameraConfirmationPage, {
      scope: state({ collectionCapture: true }),
    }),
  );
  assert.doesNotMatch(lockedHtml, /camera-spec-capsule|capture-selection-bar/);
  assert.match(lockedHtml, /采集规格由项目统一设置/);

  const tree = components.CameraConfirmationPage({ scope: s });
  function findNode(node, predicate) {
    if (!React.isValidElement(node)) return null;
    if (predicate(node)) return node;
    for (const child of React.Children.toArray(node.props?.children)) {
      const found = findNode(child, predicate);
      if (found) return found;
    }
    return null;
  }
  const specRow = findNode(
    tree,
    (node) =>
      typeof node.props?.className === "string" &&
      node.props.className.includes("capture-selection-bar"),
  );
  specRow.props.onClick();
  assert.equal(openedPanel, "spec");

  const confirmSheet = CameraSpecSheet({
    scope: state({
      ...s,
      page: "camera",
      step: "confirm",
      panel: "spec",
      specs: PHOTO_SPECIFICATIONS,
      colors: PHOTO_BACKGROUNDS,
      $refs: {},
    }),
  });
  const settingsNode = findNode(
    confirmSheet,
    (node) => node.type === CameraConfirmationSettings,
  );
  settingsNode.props.onBackground("white");
  assert.equal(pickedBg, "white");

  const workflowCss = fs.readFileSync("src/styles/camera-workflow.css", "utf8");
  assert.match(
    workflowCss,
    /\.camera-confirm--task\s+\.camera-confirm-dock\s+\.camera-stage-actions\.camera-confirm-actions\s*\{[^}]*background:\s*transparent/s,
  );
});

test("in-camera spec picker opens as an in-place SharedSheet without leaving the camera", () => {
  const picked = [];
  const s = state({
    page: "camera",
    step: "capture",
    panel: "spec",
    canConfigureCapture: true,
    specs: PHOTO_SPECIFICATIONS,
    colors: PHOTO_BACKGROUNDS,
    captureSpec: PHOTO_SPECIFICATIONS[0],
    captureBackgroundState: {
      colors: PHOTO_BACKGROUNDS.slice(0, 3),
      background: "#438bc6",
      message: "",
    },
    spec: PHOTO_SPECIFICATIONS[0],
    $refs: {},
    selectSpecFromSheet(id) {
      picked.push(id);
    },
  });
  const html = renderToStaticMarkup(React.createElement(CameraSpecSheet, { scope: s }));
  assert.match(html, /class="ui-sheet shared-sheet camera-spec-sheet"/);
  assert.match(html, /选择规格与底色/);
  assert.match(html, /背景底色/);
  assert.match(html, />完成<\/button>/);
  assert.match(html, /role="listbox"/);
  assert.equal((html.match(/role="option"/g) || []).length, PHOTO_SPECIFICATIONS.length);
  assert.match(html, /aria-selected="true"[^>]*class="camera-spec-tile"[^>]*data-selected="true"/);
  assert.match(html, /仅白色/);
  assert.match(html, /仅蓝色/);
  assert.doesNotMatch(html, /specifications-hero|去拍照或选图/);

  const pageSource = fs.readFileSync("src/pages/CameraPage.jsx", "utf8");
  assert.match(pageSource, /<CameraSpecSheet scope=\{s\} \/>/);
  assert.match(pageSource, /capture-selection-bar/);
  assert.match(pageSource, /capture-center-warning/);
  assert.doesNotMatch(pageSource, /模拟相机取景|演示逐项回应/);
  assert.doesNotMatch(pageSource, /CameraSpecificationDirectory/);

  const tree = CameraSpecSheet({ scope: s });
  function clickAllOptions(node) {
    if (!React.isValidElement(node)) return;
    if (node.props?.role === "option") node.props.onClick();
    else React.Children.forEach(node.props?.children, clickAllOptions);
  }
  clickAllOptions(tree);
  assert.equal(picked[0], "one");
  assert.ok(picked.includes("driver"));
  assert.ok(picked.includes("identity"));
});

test("camera viewfinder framing box adapts its exact aspect ratio to the active specification", () => {
  const oneInch = renderToStaticMarkup(
    React.createElement(CameraViewfinderFrame, {
      spec: PHOTO_SPECIFICATIONS.find((item) => item.id === "one"),
      cameraReady: false,
      hasBottomColors: true,
    }),
  );
  assert.match(oneInch, /data-spec-id="one"/);
  assert.match(oneInch, /--frame-ratio:0\.7143/);
  assert.match(oneInch, /25 × 35 mm/);
  assert.equal((oneInch.match(/capture-frame-corner/g) || []).length, 4);

  const idCard = renderToStaticMarkup(
    React.createElement(CameraViewfinderFrame, {
      spec: PHOTO_SPECIFICATIONS.find((item) => item.id === "identity"),
      cameraReady: true,
      hasBottomColors: true,
    }),
  );
  assert.match(idCard, /data-ready="true"/);
  assert.match(idCard, /data-spec-id="identity"/);
  assert.match(idCard, /--frame-ratio:0\.8118/);
  assert.match(idCard, /26 × 32 mm/);
});

test("confirmation page keeps spec-ratio frame filled like capture framing and runs inline animations", () => {
  const idSpec = PHOTO_SPECIFICATIONS.find((item) => item.id === "identity");
  const idleHtml = renderToStaticMarkup(
    React.createElement(components.CameraConfirmationPage, {
      scope: state({
        spec: idSpec,
        sourcePhoto: { width: 1600, height: 900 },
      }),
    }),
  );
  assert.match(idleHtml, /data-sized="true"[^>]*data-spec-id="identity"/);
  assert.match(idleHtml, /--frame-ratio:0\.8118/);
  assert.doesNotMatch(idleHtml, /capture-frame-badge/);
  assert.doesNotMatch(idleHtml, /capture-frame-corner/);
  assert.doesNotMatch(idleHtml, /data-photo-scan/);

  const workflowCss = fs.readFileSync("src/styles/camera-workflow.css", "utf8");
  assert.match(
    workflowCss,
    /\.camera-confirm--task\s+\.capture-confirm-photo\[data-sized\]\s+img\s*\{[^}]*object-fit:\s*cover/s,
  );

  let cancelled = 0;
  let continued = 0;
  let replaced = 0;
  const checkingScope = state({
    spec: idSpec,
    sourcePhoto: { width: 900, height: 1200 },
    panel: "photoCheck",
    taskSheet: true,
    inlineConfirmationProgress: true,
    checking: true,
    busy: true,
    detection: {
      status: "checking",
      activeIndex: 0,
      checks: [
        {
          id: "face_detected",
          label: "清晰正面人脸",
          status: "checking",
          checkingNote: "正在确认照片中是否包含清晰正面人脸",
        },
        { id: "single_person", label: "画面仅有一人", status: "pending" },
        { id: "face_in_frame", label: "人脸完整入框", status: "pending" },
        { id: "background_clean", label: "背景干净简洁", status: "pending" },
      ],
    },
    closeTaskSheet() {
      cancelled++;
    },
  });
  const inlineCheckingHtml = renderToStaticMarkup(
    React.createElement(components.CameraConfirmationPage, {
      scope: checkingScope,
    }),
  );
  assert.match(inlineCheckingHtml, /camera-confirm-scan-beam/);
  assert.match(inlineCheckingHtml, /camera-inline-step-track/);
  assert.match(inlineCheckingHtml, /清晰正面人脸/);
  assert.match(inlineCheckingHtml, /检测中/);
  assert.doesNotMatch(inlineCheckingHtml, /取消检测/);
  assert.doesNotMatch(inlineCheckingHtml, /camera-inline-check-actions/);
  assert.equal(render("CameraTaskSheet", checkingScope), "");

  const stepPassedScope = state({
    spec: idSpec,
    sourcePhoto: { width: 900, height: 1200 },
    panel: "photoCheck",
    taskSheet: true,
    inlineConfirmationProgress: true,
    checking: true,
    busy: true,
    detection: {
      status: "checking",
      activeIndex: 0,
      checks: [
        {
          id: "face_detected",
          label: "清晰正面人脸",
          status: "passed",
          checkingNote: "正在确认照片中是否包含清晰正面人脸",
        },
        { id: "single_person", label: "画面仅有一人", status: "pending" },
        { id: "face_in_frame", label: "人脸完整入框", status: "pending" },
        { id: "background_clean", label: "背景干净简洁", status: "pending" },
      ],
    },
  });
  const stepPassedHtml = renderToStaticMarkup(
    React.createElement(components.CameraConfirmationPage, {
      scope: stepPassedScope,
    }),
  );
  assert.match(stepPassedHtml, />通过</);
  assert.match(stepPassedHtml, /已通过，继续检测下一项/);
  assert.doesNotMatch(stepPassedHtml, /正在确认照片中是否包含清晰正面人脸/);

  const inlineWarnScope = state({
    spec: idSpec,
    sourcePhoto: { width: 900, height: 1200 },
    panel: "photoCheck",
    taskSheet: true,
    inlineConfirmationProgress: true,
    confirmationReplaceLabel: "重新拍摄",
    canConfigureConfirmation: false,
    detection: {
      status: "warning",
      activeIndex: 3,
      checks: [
        { id: "face_detected", label: "清晰正面人脸", status: "passed" },
        { id: "single_person", label: "画面仅有一人", status: "passed" },
        { id: "face_in_frame", label: "人脸完整入框", status: "passed" },
        {
          id: "background_clean",
          label: "背景干净简洁",
          status: "warning",
          note: "照片效果可能不好，建议更换",
        },
      ],
      reasons: [],
    },
    continueAfterDetectionWarning() {
      continued++;
    },
    replacePhotoFromDetection() {
      replaced++;
    },
  });
  const inlineWarnHtml = renderToStaticMarkup(
    React.createElement(components.CameraConfirmationPage, {
      scope: inlineWarnScope,
    }),
  );
  assert.match(inlineWarnHtml, /背景干净简洁/);
  assert.match(inlineWarnHtml, /背景较杂乱/);
  assert.match(inlineWarnHtml, /照片效果可能不好，建议更换/);
  assert.ok(inlineWarnHtml.indexOf("仍继续制作") < inlineWarnHtml.indexOf("重新拍摄"));
  assert.doesNotMatch(inlineWarnHtml, /camera-confirm-settings-card/);
  assert.equal(render("CameraTaskSheet", inlineWarnScope), "");
  const warnTree = components.CameraConfirmationPage({ scope: inlineWarnScope });
  function clickInlineActions(node) {
    if (!React.isValidElement(node)) return;
    if (node.type === "button" && typeof node.props?.onClick === "function") {
      if (node.props.children === "仍继续制作" || node.props.children === "重新拍摄")
        node.props.onClick();
    } else React.Children.forEach(node.props?.children, clickInlineActions);
  }
  clickInlineActions(warnTree);
  assert.equal(continued, 1);
  assert.equal(replaced, 1);

  const inlineFailedScope = state({
    spec: idSpec,
    sourcePhoto: { width: 900, height: 1200 },
    panel: "photoCheck",
    taskSheet: true,
    inlineConfirmationProgress: true,
    confirmationReplaceLabel: "重新选择",
    canConfigureConfirmation: false,
    detection: {
      status: "failed",
      activeIndex: 1,
      checks: [
        { id: "face_detected", label: "清晰正面人脸", status: "passed" },
        {
          id: "single_person",
          label: "画面仅有一人",
          status: "failed",
          note: "画面中包含多人，请使用单人照片后重试",
        },
        { id: "face_in_frame", label: "人脸完整入框", status: "skipped" },
        { id: "background_clean", label: "背景干净简洁", status: "skipped" },
      ],
      reasons: [],
    },
  });
  const inlineFailedHtml = renderToStaticMarkup(
    React.createElement(components.CameraConfirmationPage, {
      scope: inlineFailedScope,
    }),
  );
  assert.match(inlineFailedHtml, /画面仅有一人/);
  assert.match(inlineFailedHtml, />未通过</);
  assert.match(inlineFailedHtml, /画面中包含多人，请使用单人照片后重试/);
  assert.doesNotMatch(inlineFailedHtml, /返回调整/);
  assert.match(inlineFailedHtml, /camera-inline-full-action[^>]*>重新选择</);
  assert.doesNotMatch(inlineFailedHtml, /仍继续制作/);
  assert.equal(render("CameraTaskSheet", inlineFailedScope), "");

  const inlineErrorScope = state({
    spec: idSpec,
    sourcePhoto: { width: 900, height: 1200 },
    panel: "photoCheck",
    taskSheet: true,
    inlineConfirmationProgress: true,
    canConfigureConfirmation: false,
    detection: {
      status: "error",
      activeIndex: 0,
      checks: [],
      reasons: ["本地检测出现异常，请重新检测。"],
    },
  });
  const inlineErrorHtml = renderToStaticMarkup(
    React.createElement(components.CameraConfirmationPage, {
      scope: inlineErrorScope,
    }),
  );
  assert.match(inlineErrorHtml, /<strong>本地照片检测<\/strong>/);
  assert.match(inlineErrorHtml, /本地检测出现异常，请重新检测。/);
  assert.match(inlineErrorHtml, />返回</);
  assert.match(inlineErrorHtml, />重新检测</);

  const makingScope = state({
    spec: idSpec,
    sourcePhoto: { width: 900, height: 1200 },
    panel: "making",
    workflowModal: true,
    inlineConfirmationProgress: true,
    processing: true,
    busy: true,
    confirmationBackgroundState: {
      colors: [{ value: "#ffffff", name: "白色" }],
      background: "#ffffff",
      message: "",
    },
  });
  const makingHtml = renderToStaticMarkup(
    React.createElement(components.CameraConfirmationPage, {
      scope: makingScope,
    }),
  );
  assert.match(makingHtml, /data-progress="making"/);
  assert.doesNotMatch(makingHtml, /data-photo-scan="true"/);
  assert.match(makingHtml, /camera-confirm-make-sheen/);
  assert.match(makingHtml, /正在制作证件照/);
  assert.match(makingHtml, /请稍候，完成后将自动展示/);
  assert.doesNotMatch(makingHtml, /智能抠图|camera-confirm-phase-pill/);
  assert.match(makingHtml, /身份证<\/span>/);
  assert.match(makingHtml, /class="capture-selection-swatch"[^>]*background-color:#ffffff[^>]*aria-label="白底"/);
  assert.doesNotMatch(makingHtml, /<span>白色<\/span>/);
  assert.doesNotMatch(makingHtml, /取消检测/);
  assert.equal(render("CameraWorkflowModal", makingScope), "");
});

test("first-entry camera capture guide walks through merged size/color and framing steps outside inert body", () => {
  assert.equal(CAMERA_CAPTURE_GUIDE_STEPS.length, 2);
  const hidden = renderToStaticMarkup(
    React.createElement(CameraCaptureGuide, {
      scope: state({ showCaptureGuide: false, captureGuideStep: 0 }),
    }),
  );
  assert.equal(hidden, "");

  const step1 = renderToStaticMarkup(
    React.createElement(CameraCaptureGuide, {
      scope: state({ showCaptureGuide: true, captureGuideStep: 1 }),
    }),
  );
  assert.match(step1, /role="dialog"[^>]*aria-modal="true"/);
  assert.match(step1, /1 \/ 2/);
  assert.match(step1, /选择规格与底色/);
  assert.match(step1, />跳过<\/button>/);
  assert.match(step1, />知道了<\/button>/);
  assert.doesNotMatch(step1, /上一步/);

  const step2 = renderToStaticMarkup(
    React.createElement(CameraCaptureGuide, {
      scope: state({ showCaptureGuide: true, captureGuideStep: 2 }),
    }),
  );
  assert.match(step2, /2 \/ 2/);
  assert.match(step2, /对齐人像取景框/);
  assert.match(step2, /上一步/);
  assert.match(step2, />知道了，开始拍摄<\/button>/);
  assert.match(step2, />跳过<\/button>/);

  const pageSource = fs.readFileSync("src/pages/CameraPage.jsx", "utf8");
  assert.match(pageSource, /className="camera-hud-help"/);
  assert.match(pageSource, /onClick=\{\(\) => s\.openCaptureGuide\(\)\}/);
  assert.match(pageSource, /<CameraCaptureGuide scope=\{s\} \/>/);
  assert.ok(
    pageSource.indexOf("<CameraCaptureGuide scope={s} />") >
      pageSource.indexOf('className="camera-restoring"'),
    "capture guide must sit outside inert .camera-body so Skip/Next stay clickable",
  );
});

test("personal live capture checks 4 rules in viewfinder and skips post-photo check, while collection responds item-by-item", async () => {
  const { evaluatePersonalLiveCheck } = await import(
    "../src/domain/camera-detection.js"
  );
  const { evaluateCollectionLiveCheck, evaluateLiveFacesScenario } =
    await import("../src/domain/collection-shooting.js");

  // Personal real-time check: first 3 items block shutter, 4th warns but allows shutter, pass allows shutter.
  for (const blocked of ["no_face", "multiple", "face_out_of_frame"]) {
    const result = evaluatePersonalLiveCheck(blocked);
    assert.equal(result.status, "blocked");
    assert.equal(result.canCapture, false);
  }
  const cluttered = evaluatePersonalLiveCheck("background_cluttered");
  assert.equal(cluttered.status, "warning");
  assert.equal(cluttered.canCapture, true);
  assert.match(cluttered.message, /背景较杂乱/);

  const passed = evaluatePersonalLiveCheck("pass");
  assert.equal(passed.status, "passed");
  assert.equal(passed.canCapture, true);

  // Special collection real-time check: 5 items with live item-by-item responses.
  const tilted = evaluateCollectionLiveCheck("posture_tilted", "front");
  assert.equal(tilted.status, "adjusting");
  assert.equal(tilted.canCapture, false);
  assert.equal(tilted.checks.length, 5);
  assert.equal(tilted.checks[0].status, "passed");
  assert.equal(tilted.checks[2].status, "passed");
  assert.equal(tilted.checks[3].status, "failed");
  assert.equal(tilted.checks[4].status, "pending");
  assert.match(tilted.response, /倾斜/);

  const frontReady = evaluateCollectionLiveCheck("pass", "front");
  assert.equal(frontReady.status, "ready");
  assert.equal(frontReady.canCapture, true);
  assert.match(frontReady.response, /自动拍摄/);

  const rearReady = evaluateCollectionLiveCheck("pass", "rear");
  assert.equal(rearReady.status, "ready");
  assert.equal(rearReady.canCapture, true);
  assert.match(rearReady.response, /按下快门/);

  const box = { boundingBox: { x: 35, y: 20, width: 25, height: 36 } };
  assert.equal(evaluateLiveFacesScenario([], 100, 100), "no_face");
  assert.equal(evaluateLiveFacesScenario([box, box], 100, 100), "multiple");
  assert.equal(
    evaluateLiveFacesScenario([{ boundingBox: { x: 0, y: 2, width: 5, height: 5 } }], 100, 100),
    "face_out_of_frame",
  );
  assert.equal(evaluateLiveFacesScenario([box], 100, 100), "pass");

  // Confirmation keeps the photo stage clean with no redundant filler copy, showing only actionable background warnings.
  const fromCameraHtml = renderToStaticMarkup(
    React.createElement(components.CameraConfirmationPage, {
      scope: state({ confirmationFromCamera: true }),
    }),
  );
  assert.doesNotMatch(fromCameraHtml, /请确认人像清晰、正面无遮挡|实时检测已通过，确认照片后即可开始制作/);
  assert.doesNotMatch(fromCameraHtml, /capture-frame-badge/);

  const fromCameraWarnHtml = renderToStaticMarkup(
    React.createElement(components.CameraConfirmationPage, {
      scope: state({
        confirmationFromCamera: true,
        draft: { specId: "one", background: "#438bc6", realtimeBackgroundWarning: true },
      }),
    }),
  );
  assert.match(fromCameraWarnHtml, /背景较杂乱，照片效果可能不好，可直接制作或重拍/);

  const fromAlbumHtml = renderToStaticMarkup(
    React.createElement(components.CameraConfirmationPage, {
      scope: state({ confirmationFromCamera: false }),
    }),
  );
  assert.doesNotMatch(fromAlbumHtml, /请确认人像清晰、正面无遮挡/);
});
