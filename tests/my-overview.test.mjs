// Source render and action checks only; no browser or UI automation.
import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
const server = await createServer({
  server: { middlewareMode: true },
  appType: "custom",
});
after(() => server.close());
const { default: MyOverview } = await server.ssrLoadModule(
  "/src/components/MyOverview.jsx",
);
const { PHOTO_SHOWCASE_COPIES, pickRandomCopyIndex } = await server.ssrLoadModule(
  "/src/components/MyPhotoShowcase.jsx",
);
const { APP_CURRENT_VERSION, APP_RELEASE_NOTES } = await server.ssrLoadModule(
  "/src/domain/my.js",
);
function makePhoto(id, spec = "一寸证件照", createdAt = Date.now()) {
  return {
    id,
    spec,
    name: `${spec}.jpg`,
    createdAt,
    captureDate: "2026-12-03",
    blob: new Blob(["photo"], { type: "image/jpeg" }),
  };
}
function setup(loggedIn, finished = []) {
  const calls = [];
  const s = {
    myView: "overview",
    $store: {
      account: { loggedIn, masked: "138****8000" },
      photoLibrary: { finished, ready: true },
      photoActions: {
        show: (photo) => calls.push(["photoActions.show", photo.id]),
      },
    },
  };
  for (const name of [
    "accountRoute",
    "go",
    "openCamera",
    "openOrders",
    "showPanel",
    "openShare",
    "openPrint",
    "openPhotoTool",
  ])
    s[name] = (...args) => calls.push([name, ...args]);
  return { s, calls };
}
function nodes(tree) {
  return React.Children.toArray(tree).flatMap((n) =>
    React.isValidElement(n) ? [n, ...nodes(n.props.children)] : [],
  );
}
test("personal hub retains all account, order, help and settings destinations with merged order list", () => {
  const { s, calls } = setup(true);
  const tree = MyOverview({ scope: s });
  for (const n of nodes(tree).filter((n) => n.type === "button"))
    n.props.onClick();
  assert.deepEqual(calls, [
    ["accountRoute", "security", "/?page=my"],
    ["openOrders"],
    ["showPanel", "support"],
    ["showPanel", "feedback"],
    ["showPanel", "language"],
    ["accountRoute", "security", "/?page=my"],
    ["accountRoute", "privacy", "/?page=my"],
    ["openShare"],
    ["showPanel", "version"],
  ]);
});
test("signed-out security requires login while privacy stays public; empty and loading photo states are distinct", () => {
  const { s, calls } = setup(false);
  const elements = nodes(MyOverview({ scope: s }));
  const buttons = elements.filter((n) => n.type === "button");
  buttons[0].props.onClick();
  buttons[5].props.onClick();
  buttons[6].props.onClick();
  assert.deepEqual(calls, [
    ["accountRoute", "welcome", "/?page=my"],
    ["accountRoute", "welcome", "/?page=my"],
    ["accountRoute", "privacy", "/?page=my"],
  ]);
  const html = renderToStaticMarkup(
    React.createElement(MyOverview, { scope: s }),
  );
  assert.ok(html.includes("登录 / 注册"));
  assert.ok(!html.includes("138****8000"));
  assert.ok(html.includes("登录后管理个人服务"));
  assert.ok(html.includes("拍张好看的证件照吧"));
  assert.ok(html.includes("马上拍一张"));
  assert.ok(html.includes("手机选图冲印"));
  assert.ok(html.includes("my-photo-viewport--empty"));
  s.$store.photoLibrary.ready = false;
  const loading = renderToStaticMarkup(React.createElement(MyOverview, { scope: s }));
  assert.ok(loading.includes("正在读取照片"));
  assert.ok(!loading.includes("拍张好看的证件照吧"));
  for (const img of elements.filter((n) => n.type === "img"))
    assert.ok(fs.existsSync("public/" + img.props.src));
});
test("Visual 1 showcase pairs 3 lively copy variants randomly without consecutive repeats and renders one photo at a time", () => {
  assert.equal(PHOTO_SHOWCASE_COPIES.length, 3);
  for (let current = 0; current < PHOTO_SHOWCASE_COPIES.length; current += 1) {
    for (const roll of [0, 0.49, 0.99]) {
      const next = pickRandomCopyIndex(current, () => roll);
      assert.notEqual(next, current);
      assert.ok(next >= 0 && next < PHOTO_SHOWCASE_COPIES.length);
    }
  }

  const one = setup(true, [makePhoto("p1", "照片精修-d0826479")]);
  const singleHtml = renderToStaticMarkup(
    React.createElement(MyOverview, { scope: one.s }),
  );
  assert.ok(singleHtml.includes(PHOTO_SHOWCASE_COPIES[0].title));
  assert.ok(singleHtml.includes(PHOTO_SHOWCASE_COPIES[0].hint));
  assert.ok(!singleHtml.includes("d0826479"));
  assert.ok(singleHtml.includes("冲印这张"));
  assert.ok(singleHtml.includes("换装"));
  assert.ok(singleHtml.includes("更多"));
  assert.ok(!singleHtml.includes("my-photo-dots"));

  const multi = setup(true, [
    makePhoto("p1", "一寸蓝底", 300),
    makePhoto("p2", "二寸白底", 200),
    makePhoto("p3", "护照签证", 100),
  ]);
  const multiHtml = renderToStaticMarkup(
    React.createElement(MyOverview, { scope: multi.s }),
  );
  assert.ok(multiHtml.includes(PHOTO_SHOWCASE_COPIES[0].title));
  assert.equal((multiHtml.match(/class="my-photo-slide"/g) || []).length, 1);
  assert.ok(multiHtml.includes("my-photo-dots"));
  assert.equal((multiHtml.match(/class="my-photo-dot"/g) || []).length, 3);
});
test("authenticated hub merges orders into the list and keeps standalone teacher card above the list", () => {
  const { s } = setup(true);
  s.$store.account.session = { phone: "13800001234" };
  const html = renderToStaticMarkup(
    React.createElement(MyOverview, { scope: s }),
  );
  assert.ok(html.includes("138****8000"));
  assert.ok(!html.includes("笔待付款"));
  assert.ok(html.includes("采集管理"));
  assert.ok(html.includes("我的订单"));
  assert.ok(html.indexOf("my-photo-card") < html.indexOf("my-teacher-entry"));
  assert.ok(html.indexOf("my-teacher-entry") < html.indexOf("我的订单"));
  assert.ok(html.includes("bear-personal-center.png"));
  assert.ok(html.includes("版本信息"));
  assert.ok(html.includes("V1.6.0"));
  s.myView = "share";
  assert.equal(MyOverview({ scope: s }), null);
});
test("version info only lists released versions and drops unpublished plans", () => {
  assert.equal(APP_CURRENT_VERSION, "V1.6.0");
  assert.equal(APP_RELEASE_NOTES[0].version, "V1.6.0");
  assert.equal(APP_RELEASE_NOTES[0].current, true);
  const serialized = JSON.stringify(APP_RELEASE_NOTES);
  assert.ok(!serialized.includes("V1.7.0"));
  assert.ok(!serialized.includes("计划"));
});
