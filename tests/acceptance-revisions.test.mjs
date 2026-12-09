// Targeted state/asset checks. No browser, screenshot or automated UI interaction.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import crypto from "node:crypto";
import { createController, getStore } from "../src/runtime/state.js";
let current = new URL("http://localhost:4180/?page=home"),
  root,
  stack,
  index,
  backCalls,
  focuses;
Object.defineProperty(globalThis, "location", {
  configurable: true,
  get: () => current,
});
Object.defineProperty(globalThis, "navigator", {
  configurable: true,
  value: { onLine: true },
});
globalThis.window = new EventTarget();
globalThis.document = { activeElement: null };
await import("../src/domain/index.js");
const { collectionHistoryState, returnCollectionHistory, universityPath, universityProjectPath } =
  await import("../src/domain/collection-history.js");
const { PRINT_LAYOUTS, printDraftSeed } =
  await import("../src/domain/print.js");
const { OUTFITS } = await import("../src/domain/outfit-catalogue.js");
const { normalizeOrders } = await import("../src/domain/orders.js");
const settle = () => new Promise((r) => setTimeout(r, 8));
function historyAt(path) {
  current = new URL(path, "http://localhost:4180");
  window = new EventTarget();
  stack = [{ path: current.href, state: {} }];
  index = 0;
  backCalls = 0;
  focuses = 0;
  root = createController("phoneDemo");
  root.scope.page = current.searchParams.get("page");
  function move() {
    current = new URL(stack[index].path);
    root.scope.page = current.searchParams.get("page");
  }
  globalThis.history = {
    get state() {
      return stack[index].state;
    },
    get length() {
      return stack.length;
    },
    pushState(state, _title, path) {
      stack.splice(++index);
      stack.push({ state, path: new URL(path, current).href });
      move();
    },
    replaceState(state, _title, path) {
      stack[index] = { state, path: new URL(path, current).href };
      move();
    },
    go(delta) {
      assert.ok(index + delta >= 0 && index + delta < stack.length);
      index += delta;
      move();
      window.dispatchEvent(new Event("popstate"));
    },
    back() {
      backCalls++;
      if (index > 0) {
        index--;
        move();
        window.dispatchEvent(new Event("popstate"));
      }
    },
  };
}
function collection(path) {
  historyAt(path);
  const records = getStore("collectionRecords");
  records.items = [];
  records.ready = true;
  records.busy = false;
  getStore("account").session = null;
  const c = createController("collectionFlow", [], root.scope);
  for (const name of [
    "collectionScroll",
    "collectionProjectList",
    "collectionCategoryList",
    "collectionProjectSearchScroll",
  ])
    c.refs[name] = { scrollTop: 0 };
  c.start();
  return c;
}
test("home → category → project returns through the exact history and restores category position", async () => {
  const c = collection("/?page=home"),
    s = c.scope;
  try {
    const target =
      "/?page=collection&view=projects&category=enrollment&from=home&section=home";
    history.pushState(collectionHistoryState(target), "", target);
    window.dispatchEvent(new Event("zhipai-route"));
    await settle();
    s.scrollHost.scrollTop = 137;
    s.openProject("enrollment");
    assert.equal(s.view, "project");
    s.back();
    await settle();
    assert.equal(s.view, "projects");
    assert.equal(s.scrollHost.scrollTop, 137);
    assert.equal(backCalls, 1);
    s.back();
    assert.equal(location.search, "?page=home");
    assert.equal(root.scope.page, "home");
    assert.equal(backCalls, 2);
  } finally {
    c.stop();
  }
});
test("association search, scanner, records and layout printing return to the home-linked category and rail position", async () => {
  const flow = collection("/?page=home");
  const s = flow.scope;
  const landing = "/?page=collection&view=projects&category=association&from=home&section=home";
  try {
    history.pushState(collectionHistoryState(landing), "", landing);
    window.dispatchEvent(new Event("zhipai-route"));
    await settle();
    s.$refs.associationRail = { scrollLeft: 208 };
    s.scrollHost.scrollTop = 24;

    function checkReturn() {
      assert.equal(location.pathname + location.search, landing);
      assert.equal(s.isAssociationLanding, true);
      assert.equal(history.state.associationRailOffset, 208);
      assert.equal(s.scrollHost.scrollTop, 24);
    }

    s.enterProjectSearch();
    assert.equal(location.searchParams.get("search"), "1");
    assert.equal(s.projectCategory, "association");
    s.back();
    await settle();
    checkReturn();

    s.openCategoryScanner();
    assert.equal(location.search, "?page=scan");
    createController("collectionScanner", [], root.scope).scope.back();
    await settle();
    checkReturn();

    s.openCategoryRecords();
    assert.equal(s.recordCategory, "association");
    assert.equal(s.view, "records");
    s.back();
    await settle();
    checkReturn();

    s.openAssociationPrint();
    assert.equal(location.search, "?page=print&preset=layout");
    const studio = createController("printStudio");
    studio.setElement({ querySelectorAll: () => [] });
    studio.scope.syncLocation();
    assert.equal(studio.scope.view, "layouts");
    studio.scope.back();
    await settle();
    checkReturn();

    s.back();
    assert.equal(location.search, "?page=home");
  } finally {
    flow.stop();
  }
});

test("open-project filtering keeps closed projects discoverable through scoped search and the all view", async () => {
  const c = collection("/?page=collection&view=projects&category=association");
  const s = c.scope;
  try {
    assert.ok(s.projectsShown.some((project) => project.id === "association-talent"));
    s.setProjectFilter("open");
    assert.ok(s.projectsShown.length > 0);
    assert.ok(s.projectsShown.every((project) => project.status === "ongoing" && s.entryEnabled(project.type)));
    s.enterProjectSearch("行业人才");
    await settle();
    assert.ok(s.isProjectSearch);
    assert.deepEqual(s.projectsShown.map(({ id }) => id), ["association-talent"]);
    s.back();
    await settle();
    assert.equal(s.projectFilter, "open");
    assert.ok(s.projectsShown.every((project) => project.status === "ongoing"));
    s.setProjectFilter("all");
    assert.ok(s.projectsShown.some((project) => project.id === "association-talent"));
  } finally {
    c.stop();
  }
});

test("identity validation reports only affected fields and clears errors without discarding input", async () => {
  const c = collection("/?page=collection&view=project&project=enrollment");
  const s = c.scope;
  try {
    getStore("account").session = { phone: "13800008000" };
    await settle();
    s.panel = "alternate";
    s.method = "student";
    await s.matchIdentity();
    assert.deepEqual(Object.keys(s.identityErrors), ["name", "number"]);
    s.identity.name = "测试学生";
    s.clearIdentityError("name");
    assert.deepEqual(Object.keys(s.identityErrors), ["number"]);
    assert.equal(s.identity.name, "测试学生");
    s.identity.number = "0000";
    s.clearIdentityError("number");
    await s.matchIdentity();
    assert.match(s.identityErrors.number, /未匹配到采集名单/);
    assert.equal(s.identity.name, "测试学生");
    assert.equal(getStore("collectionRecords").items.length, 0);
  } finally {
    c.stop();
  }
});

test("project tasks return to the same project, then category, while filtering out other owners", async () => {
  for (const [category,project] of [["graduate","graduate-degree"],["enrollment","enrollment-vocational"],["association","association-engineering"]]) {
    const c=collection("/?page=collection&view=projects&category="+category),s=c.scope;
    try {
      const owner="13800008000";
      getStore("account").session={phone:owner};
      getStore("collectionRecords").items=[
        {id:"task",owner,projectId:project,status:"reviewing"},
        {id:"foreign",owner:"other",projectId:project,status:"pending"},
        {id:"different",owner,projectId:"enrollment",status:"complete"},
      ];
      s.openProject(project);
      const projectURL=location.href;
      assert.ok(s.projectRecords.every(item=>item.projectId===project && item.owner===owner));
      s.openRecord(getStore("collectionRecords").items[1]);
      assert.equal(location.href,projectURL);
      s.openRecord(s.projectRecords.find(item=>item.id==="task"));
      assert.equal(s.current.id,"task");
      assert.equal(location.searchParams.get("from"),"project");
      assert.equal(s.primaryLabel,"返回项目");
      s.primary();
      await settle();
      assert.equal(location.href,projectURL);
      s.back();
      assert.equal(s.view,"projects");
      assert.equal(s.projectCategory,category);
      assert.equal(backCalls,2);
    } finally {c.stop();}
  }
});
test("category record lists stay accessible and legacy task links recover the project category", () => {
  for (const category of ["graduate","enrollment","association"]) {
    const c=collection("/?page=collection&view=records&category="+category);
    try {
      assert.equal(location.searchParams.get("view"),"records");
      assert.equal(location.searchParams.get("category"),category);
      assert.equal(history.length,1);
      c.scope.back();
      assert.equal(location.searchParams.get("view"),category==="graduate"?"university":"projects");
      assert.equal(location.searchParams.get("category"),category);
      c.scope.back();
      assert.equal(location.search,"?page=home");
    } finally {c.stop();}
  }
  const c=collection("/?page=collection&view=detail&from=records&category=graduate&project=association&record=missing");
  try {
    c.scope.back();
    assert.equal(location.searchParams.get("view"),"records");
    assert.equal(location.searchParams.get("category"),"association");
    c.scope.back();
    assert.equal(location.searchParams.get("category"),"association");
    assert.equal(location.searchParams.get("view"),"projects");
    assert.equal(history.length,1);
  } finally {c.stop();}
});
test("legacy aggregate collection URLs return to the app home", () => {
  for (const path of ["/?page=collection","/?page=collection&view=home","/?page=collection&view=records"]) {
    const c=collection(path);
    try {assert.equal(location.search,"?page=home"); assert.equal(history.length,1);}
    finally {c.stop();}
  }
});
test("home opens the standalone university view and its back action restores the exact home entry", () => {
  const home = "/?page=home";
  const c = collection(home);
  try {
    history.pushState(collectionHistoryState(universityPath), "", universityPath);
    window.dispatchEvent(new Event("zhipai-route"));
    assert.equal(c.scope.view, "university");
    assert.equal(c.scope.projectCategory, "graduate");
    assert.equal(returnCollectionHistory("category"), true);
    assert.equal(location.pathname + location.search, home);
    assert.equal(backCalls, 1);
  } finally {
    c.stop();
  }
});
test("university school links use the original project detail and return to the originating list", () => {
  for (const source of [universityPath, universityPath + "&mode=all", universityPath + "&mode=search&q=" + encodeURIComponent("示例")]) {
    const c = collection(source);
    try {
      const target = universityProjectPath("graduate", source);
      history.pushState(collectionHistoryState(target), "", target);
      window.dispatchEvent(new Event("zhipai-route"));
      assert.equal(c.scope.view, "project");
      assert.equal(c.scope.project.id, "graduate");
      assert.equal(c.scope.panel, null);
      c.scope.back();
      assert.equal(location.pathname + location.search, source);
      assert.equal(c.scope.view, "university");
      assert.equal(backCalls, 1);
    } finally {
      c.stop();
    }
  }
});
test("old university school URLs resolve to the existing detail and preserve the search fallback", () => {
  const query = encodeURIComponent("示例学院");
  const c = collection(universityPath + "&mode=school&school=graduate&from=search&q=" + query);
  try {
    assert.equal(c.scope.view, "project");
    assert.equal(location.searchParams.get("project"), "graduate");
    assert.equal(history.length, 1);
    c.scope.back();
    assert.equal(location.pathname + location.search, universityPath + "&mode=search&q=" + query);
    assert.equal(c.scope.view, "university");
  } finally {
    c.stop();
  }
});
test("starting collection from a university link keeps that detail as the login return", () => {
  const target = universityProjectPath("graduate", universityPath + "&mode=all");
  const c = collection(target);
  try {
    c.scope.begin();
    assert.equal(location.searchParams.get("page"), "account");
    assert.equal(location.searchParams.get("back"), target);
  } finally {
    c.stop();
  }
});
test("direct or untrusted category history falls back by replacing the entry without leaving the app", () => {
  const c = collection("/?page=collection&view=projects&category=association");
  try {
    stack[0].state = {
      collectionCategoryBack: {
        source: "https://external.example/",
        target: location.pathname + location.search,
      },
    };
    c.scope.back();
    assert.equal(location.search, "?page=home");
    assert.equal(history.length, 1);
    assert.equal(backCalls, 0);
  } finally {
    c.stop();
  }
});
test("notification center keeps personal home as its return destination through a detail visit", () => {
  const c = collection("/?page=home");
  try {
    root.scope.openHomeNotifications();
    assert.equal(c.scope.view, "notifications");
    assert.equal(location.searchParams.get("section"), "app-home");
    assert.equal(history.state.homeNotificationDepth, 1);
    c.scope.route("announcement", "", "", {
      section: "app-home",
      message: "example",
    });
    c.scope.back();
    assert.equal(c.scope.view, "notifications");
    c.scope.back();
    assert.equal(index, 0);
    assert.equal(location.search, "?page=home");
  } finally {
    c.stop();
  }
});
test("a direct personal-home notification link returns home without leaving the app", () => {
  const c = collection("/?page=collection&view=notifications&section=app-home");
  try {
    c.scope.back();
    assert.equal(location.search, "?page=home");
    assert.equal(history.length, 1);
  } finally {
    c.stop();
  }
});
function print() {
  historyAt("/?page=print&print=layouts");
  Object.assign(getStore("printLibrary"), {
    ready: true,
    busy: false,
    orders: [],
    addresses: [],
    draft: printDraftSeed(),
  });
  const c = createController("printStudio", [], root.scope),
    s = c.scope;
  s.layoutOptions = PRINT_LAYOUTS.map((x) => ({ ...x }));
  s.view = "layouts";
  s.$refs.printDialog = {
    querySelector: () => ({
      focus() {
        focuses++;
      },
    }),
  };
  s.$nextTick = (fn) => Promise.resolve().then(fn);
  const handler = (e) => s.syncLocation(e);
  window.addEventListener("popstate", handler);
  return {
    s,
    close() {
      window.removeEventListener("popstate", handler);
    },
  };
}
test("print examples never become the input, and both layouts swap to the actual selected photo", () => {
  const f = print(),
    s = f.s;
  try {
    for (const layout of PRINT_LAYOUTS) {
      const demo = s.workspaceSheet(layout.id);
      assert.equal((demo.match(/<image /g) || []).length, layout.count);
      assert.ok(demo.includes("print-portrait-blue.webp"));
      assert.match(demo, /免剪裁 · 自带胶 · 背胶模切/);
    }
    assert.equal(s.draft.photo, null);
    const photo = {
      id: "real-cropped-photo",
      width: 300,
      height: 420,
      blob: new Blob(["real cropped input"], { type: "image/jpeg" }),
    };
    s.draft.photo = photo;
    s.draft.kind = "phone";
    for (const layout of PRINT_LAYOUTS) {
      const actual = s.workspaceSheet(layout.id);
      assert.doesNotMatch(actual, /placeholder/);
      assert.ok(actual.includes("blob:"));
      assert.equal((actual.match(/<image /g) || []).length, layout.count);
    }
    assert.equal(s.draft.photo.blob, photo.blob);
  } finally {
    f.close();
  }
});
test("preview is independent of selection; button, Escape and system Back only close the layer and restore focus", async () => {
  const f = print(),
    s = f.s;
  try {
    const original = (s.draft.layout = PRINT_LAYOUTS[0].id);
    document.activeElement = {
      isConnected: true,
      focus() {
        focuses++;
      },
    };
    s.openLayoutPreview("missing");
    assert.equal(s.modal, null);
    for (const mode of ["button", "escape", "system"]) {
      s.openLayoutPreview(PRINT_LAYOUTS[1].id);
      assert.equal(s.modal, "layoutPreview");
      assert.equal(s.draft.layout, original);
      assert.equal(getStore("printUi").preview, true);
      if (mode === "system") history.back();
      else if (mode === "escape")
        s.trap({ key: "Escape", preventDefault() {} });
      else s.closeModal();
      await Promise.resolve();
      assert.equal(s.modal, null);
      assert.equal(s.draft.layout, original);
      assert.equal(getStore("printUi").opened, false);
      assert.equal(getStore("printUi").preview, false);
      assert.equal(location.search, "?page=print&print=layouts");
      assert.equal(s.previewClosing, false);
    }
    assert.ok(focuses >= 3);
  } finally {
    f.close();
  }
});
test("all 51 provided clothes have unique IDs and intact local files in the right category", () => {
  assert.equal(OUTFITS.length, 51);
  assert.equal(new Set(OUTFITS.map((x) => x.id)).size, 51);
  const manifest = JSON.parse(
    fs.readFileSync(
      new URL("../docs/assets/outfit-catalogue-20261105.json", import.meta.url),
    ),
  );
  for (const [category, count] of Object.entries({
    men: 14,
    women: 20,
    children: 17,
  }))
    assert.equal(OUTFITS.filter((x) => x.category === category).length, count);
  for (const item of OUTFITS) {
    const bytes = fs.readFileSync(
      new URL("../public" + item.image, import.meta.url),
    );
    assert.equal(bytes.toString("ascii", 0, 4), "RIFF");
    assert.equal(
      crypto.createHash("sha256").update(bytes).digest("hex"),
      manifest.items.find((x) => x.id === item.id).assetSha256,
    );
    assert.ok(item.name && !/^\d/.test(item.name));
  }
});
test("new categories select real supplied garments; paid historical choices and receipt snapshots stay meaningful", () => {
  historyAt("/?page=tool&tool=outfit&view=work");
  const owner = "13800008000";
  getStore("account").session = { phone: owner };
  Object.assign(getStore("toolOrders"), {
    ready: true,
    busy: false,
    items: [],
  });
  const s = createController("toolStudio", [], root.scope).scope;
  s.action = "outfit";
  for (const category of ["women", "children", "men"]) {
    s.selectOutfitCategory(category);
    assert.equal(s.outfitCategory, category);
    assert.equal(
      s.chosenOutfit.id,
      OUTFITS.find((x) => x.category === category).id,
    );
    assert.ok(s.chosenOutfit.image.endsWith(".webp"));
  }
  const selected = OUTFITS.find((x) => x.category === "women");
  getStore("toolOrders").items = [
    {
      id: "paid",
      owner,
      action: "outfit",
      status: "paid",
      outfit: selected.id,
      amount: 200,
      outfitSnapshot: { ...selected, name: "原单服装" },
      purchaseSnapshot: { outfitName: "女装 · 原单服装" },
    },
  ];
  s.orderId = "paid";
  assert.equal(s.chosenOutfit.name, "原单服装");
  const rows = normalizeOrders({ owner, tools: getStore("toolOrders").items });
  assert.ok(
    rows[0].details.some(
      ([k, v]) => k === "所选服装" && v === "女装 · 原单服装",
    ),
  );
  getStore("toolOrders").items[0].outfit = "men-suit";
  delete getStore("toolOrders").items[0].outfitSnapshot;
  s.outfit = "men-suit";
  assert.equal(s.chosenOutfit.image, "assets/outfit-men-suit.svg");
});

test("category search gets a real history entry, keeps query and scroll on detail return, then restores the category",async()=>{
  const c=collection("/?page=collection&view=projects&category=association"),s=c.scope;
  try {
    s.scrollHost.scrollTop=82;
    s.enterProjectSearch();await settle();
    assert.equal(s.isProjectSearch,true);
    assert.equal(s.searchTerm,"");
    s.keyword="协会";s.searchProjects();await settle();
    assert.equal(history.length,2);
    assert.ok(s.projectsShown.every(p=>p.type==="association"));
    s.scrollHost.scrollTop=164;
    s.openProject(s.projectsShown[0].id);s.back();await settle();
    assert.equal(s.searchTerm,"协会");assert.equal(s.scrollHost.scrollTop,164);
    s.clearSearch();s.back();await settle();
    assert.equal(s.isProjectSearch,false);assert.equal(s.scrollHost.scrollTop,82);
  } finally {c.stop();}
});

test("help search keeps the chosen FAQ category, submits in place, clears and returns to its own entry",()=>{
  historyAt("/?page=support");
  const c=createController("supportCenter",[],root.scope),s=c.scope;c.start();
  try {
    s.category="照片工具";s.enterSearch();
    assert.equal(s.searching,true);s.submitSearch("  尺寸 ");
    assert.equal(s.filtered.length,1);assert.equal(s.filtered[0].id,"resize");
    s.submitSearch("不存在");assert.equal(s.filtered.length,0);
    s.submitSearch("");assert.equal(location.searchParams.has("q"),false);
    s.leaveSearch();assert.equal(s.searching,false);assert.equal(s.category,"照片工具");
  } finally {c.stop();}
});

test("paid capture guide honors existing opt-outs per lens, Back restores the picker, and album bypasses the guide",async()=>{
  const c=collection("/?page=collection&view=detail&project=enrollment&record=test"),s=c.scope;
  const records=getStore("collectionRecords"), account=getStore("account");
  const {skipShootingGuide}=await import("../src/domain/collection-shooting.js");
  account.session={phone:"13800000001"};records.items=[{id:"test",owner:account.session.phone,projectId:"enrollment",status:"pending",payment:{status:"paid"}}];
  await settle();
  const modes=[];window.addEventListener("zhipai-camera-intent",e=>modes.push(e.detail.captureMode));
  root.scope.go=()=>{};
  const storage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const preferences = new Map();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem: (key) => preferences.get(key) ?? null },
  });
  try {
    await s.capture();s.chooseShootingMode("front");s.closePanel();
    assert.equal(s.panel,"captureMethod");assert.equal(skipShootingGuide("front"),false);
    s.chooseShootingMode("front");s.acceptShootingGuide();
    await s.capture();s.chooseShootingMode("front");assert.equal(s.panel,"shootingGuide");
    s.closePanel();
    preferences.set("zhipai.collection.shooting-guide.v1.front","1");
    s.chooseShootingMode("front");assert.equal(s.panel,null);
    await s.capture();s.chooseShootingMode("rear");assert.equal(s.panel,"shootingGuide");
    history.back();assert.equal(s.panel,"captureMethod");
    await s.useCaptureFile(new File(["bad"],"bad.txt",{type:"text/plain"}));
    assert.equal(s.panel,"captureMethod");assert.match(s.error,/照片无法读取/);
    globalThis.Image=class {naturalWidth=80;naturalHeight=100;async decode(){}};
    await s.useCaptureFile(new File(["mock pixels"],"test.jpg",{type:"image/jpeg"}));
    assert.deepEqual(modes,["front","front","album"]);assert.equal(skipShootingGuide("rear"),false);
  } finally {
    if (storage) Object.defineProperty(globalThis, "localStorage", storage);
    else delete globalThis.localStorage;
    c.stop();
  }
});

test("configured capture methods filter the picker and a single lens opens only the guide", async () => {
  const c = collection("/?page=collection&view=detail&project=enrollment&record=test");
  const s = c.scope;
  const account = getStore("account");
  const records = getStore("collectionRecords");
  account.session = { phone: "13800000001" };
  records.items = [{ id: "test", owner: account.session.phone, projectId: "enrollment", status: "pending", payment: { status: "paid" } }];
  const configure = (captureMethods) => {
    s.projects = s.projects.map((project) => project.id === "enrollment"
      ? { ...project, captureMethods } : project);
  };
  try {
    await settle();
    assert.deepEqual([...s.captureMethods], ["front", "rear", "album"]);
    configure(["album", "front", "front", "unknown"]);
    assert.deepEqual([...s.captureMethods], ["front", "album"]);
    await s.capture();
    assert.equal(s.panel, "captureMethod");
    s.chooseShootingMode("rear");
    assert.equal(s.panel, "captureMethod");
    s.chooseShootingMode("front");
    assert.equal(s.panel, "shootingGuide");
    history.back();
    assert.equal(s.panel, "captureMethod");
    assert.equal(s.shootingMode, "front");
    history.back();
    assert.equal(s.panel, null);

    configure(["rear"]);
    const taskIndex = index;
    await s.capture();
    assert.equal(s.panel, "shootingGuide");
    assert.equal(s.shootingMode, "rear");
    assert.equal(index, taskIndex + 1);
    s.closePanel();
    assert.equal(index, taskIndex);
    assert.equal(s.panel, null);

    configure([]);
    await s.capture();
    assert.equal(s.panel, null);
    assert.equal(s.error, "当前项目暂无可用采集方式。");
  } finally {
    c.stop();
  }
});

test("album-only capture uses the system picker directly and ignores a stale file read", async () => {
  const c = collection("/?page=collection&view=detail&project=enrollment&record=test");
  const s = c.scope;
  const account = getStore("account");
  account.session = { phone: "13800000001" };
  getStore("collectionRecords").items = [{ id: "test", owner: account.session.phone, projectId: "enrollment", status: "pending", payment: { status: "paid" } }];
  s.projects = s.projects.map((project) => project.id === "enrollment"
    ? { ...project, captureMethods: ["album"] } : project);
  let opens = 0;
  c.refs.collectionCaptureFile = { click() { opens++; } };
  const modes = [];
  window.addEventListener("zhipai-camera-intent", (event) => modes.push(event.detail.captureMode));
  const originalImage = globalThis.Image;
  const photo = new File(["mock pixels"], "test.jpg", { type: "image/jpeg" });
  try {
    await settle();
    await s.capture();
    assert.equal(opens, 1);
    assert.equal(s.panel, null);
    assert.equal(history.length, 1);
    await s.useCaptureFile(new File(["bad"], "bad.txt", { type: "text/plain" }));
    assert.match(s.error, /照片无法读取/);

    await s.capture();
    assert.equal(s.error, "");
    let finishRead;
    globalThis.Image = class {
      naturalWidth = 80;
      naturalHeight = 100;
      decode() { return new Promise((resolve) => { finishRead = resolve; }); }
    };
    const stale = s.useCaptureFile(photo);
    await s.capture();
    finishRead();
    await stale;
    assert.equal(opens, 3);
    assert.deepEqual(modes, []);

    globalThis.Image = class { naturalWidth = 80; naturalHeight = 100; async decode() {} };
    await s.useCaptureFile(photo);
    assert.deepEqual(modes, ["album"]);
    assert.equal(s.panel, null);
  } finally {
    if (originalImage) globalThis.Image = originalImage;
    else delete globalThis.Image;
    c.stop();
  }
});

test("camera framing only passes a single in-frame subject; front captures when eligible and rear waits for its shutter",async()=>{
  const {faceInFrame}=await import("../src/domain/collection-shooting.js");
  const box={boundingBox:{x:35,y:20,width:25,height:36}};
  assert.equal(faceInFrame([box],100,100),true);
  for(const faces of [[],[box,box],[{boundingBox:{x:0,y:3,width:5,height:6}}]]) assert.equal(faceInFrame(faces,100,100),false);
  const c=createController("cameraStudio",[],root.scope),s=c.scope;
  let captures=0;s.capture=()=>captures++;s.cameraReady=true;
  s.creationContext={intent:"collectionCapture",captureMode:"rear"};s.framingState="demo";s.demoFramingPass();assert.equal(captures,0);
  s.creationContext.captureMode="front";s.framingState="demo";s.demoFramingPass();assert.equal(captures,1);
});

test("an old album photo detail URL opens as a sheet and closes to its grid",async()=>{
  historyAt("/?page=album&album=finished&photo=missing&from=library");
  const c=createController("albumCenter",[],root.scope);c.start();
  try {
    assert.equal(c.scope.view,"detail");
    c.scope.closeDetail();
    assert.equal(location.search,"?page=album");
    c.scope.openPhoto("finished","one");assert.equal(c.scope.photoId,"one");
    c.scope.closeDetail();assert.equal(index,0);assert.equal(c.scope.view,"library");
  } finally {c.stop();}
});

test("replacing a deep-linked task with its categorized records never invents a Back history mark", () => {
  const c=collection("/?page=my");
  try {
    history.pushState({},"","/?page=collection&view=detail&project=graduate&from=records&record=missing");
    window.dispatchEvent(new Event("zhipai-route"));
    c.scope.back();
    assert.equal(location.searchParams.get("view"),"records");
    c.scope.back();
    assert.equal(location.searchParams.get("category"),"graduate");
    assert.equal(history.state?.collectionCategoryBack,undefined);
    c.scope.back();
    assert.equal(location.search,"?page=home");
    assert.equal(backCalls,0);
  } finally {c.stop();}
});
