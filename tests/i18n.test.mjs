import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import "../src/domain/i18n.js";
import { translateStaticText, LOCALE_STORAGE_KEY } from "../src/domain/i18n.js";
import { getStore, initializeStores } from "../src/runtime/state.js";

test("static UI translator maps exact and interpolated zh-CN UI strings while keeping zh-CN untouched", () => {
  assert.equal(translateStaticText("首页", "zh-CN"), "首页");
  assert.equal(translateStaticText("首页", "en-US"), "Home");
  assert.equal(translateStaticText("我的照片", "en-US"), "My Photos");
  assert.equal(translateStaticText("选择证件照规格", "en-US"), "Photo Size");
  assert.equal(translateStaticText("选择证件照尺寸", "en-US"), "Choose Photo Size");
  assert.equal(translateStaticText("确定背景底色", "en-US"), "Choose Background Color");
  assert.equal(translateStaticText("对齐人像尺寸框", "en-US"), "Align Within the Frame");
  assert.equal(translateStaticText("采集管理", "en-US"), "采集管理");
  assert.equal(translateStaticText("证照采集", "en-US"), "ID Photo");
  assert.equal(translateStaticText("毕业生采集", "en-US"), "Graduates");
  assert.equal(translateStaticText("毕业生图像采集", "en-US"), "Graduates");
  assert.equal(translateStaticText("新生采集", "en-US"), "Freshmen");
  assert.equal(translateStaticText("其它采集", "en-US"), "Others");
  assert.equal(translateStaticText("采集记录", "en-US"), "Records");
  assert.equal(translateStaticText("校园来信", "en-US"), "Campus");
  assert.equal(translateStaticText("日常问候", "en-US"), "Daily");
  assert.equal(translateStaticText("毕业留念", "en-US"), "Grad");
  assert.equal(translateStaticText("混排整版", "en-US"), "Mixed");
  assert.equal(translateStaticText("斜角实拍", "en-US"), "Angle");
  assert.equal(translateStaticText("模切细节", "en-US"), "Detail");
  assert.equal(translateStaticText("采集码指引", "en-US"), "Guide");
  assert.equal(translateStaticText("扫码进机构", "en-US"), "Scan");
  assert.equal(translateStaticText("微信登录", "en-US"), "WeChat");
  assert.equal(translateStaticText("支持透明", "en-US"), "Transparent");
  assert.equal(translateStaticText("制作中", "en-US"), "Making");
  assert.equal(translateStaticText("审核中", "en-US"), "Reviewing");
  assert.equal(translateStaticText("《用户协议》", "en-US"), "Terms of Service");
  assert.equal(translateStaticText("忘记密码", "en-US"), "Forgot Password");
  assert.equal(translateStaticText("验证码登录", "en-US"), "SMS Code");
  assert.equal(translateStaticText("查找录取院校", "en-US"), "Find School");
  assert.equal(translateStaticText("放大对比细节", "en-US"), "Zoom to Compare");
  assert.equal(translateStaticText("请先选择一种背景颜色", "en-US"), "Choose a background color first");
  assert.equal(translateStaticText("查看全部订单", "en-US"), "View All Orders");
  assert.equal(translateStaticText("照片精修 · 浅灰背景", "en-US"), "Retouch · Gray Backdrop");
  assert.equal(translateStaticText("二寸 · 蓝底", "en-US"), "二寸 · Blue");
  assert.equal(translateStaticText("六寸光面相纸 · 共 6 张", "en-US"), '4×6" Glossy · 6 pcs');
  assert.equal(translateStaticText("个项目", "en-US"), "projects");
  assert.equal(translateStaticText("张照片", "en-US"), "photos");
  assert.equal(translateStaticText("推荐", "en-US"), "Top");
  assert.equal(translateStaticText("热印", "en-US"), "Hot");
  assert.equal(translateStaticText("照片冲印", "en-US"), "Prints");
  assert.equal(translateStaticText("照片换装", "en-US"), "Outfits");
  assert.equal(translateStaticText("照片规格", "en-US"), "Sizes");
  assert.equal(translateStaticText("修改尺寸", "en-US"), "Crop");
  assert.equal(translateStaticText("更换背景", "en-US"), "Backdrop");
  assert.equal(translateStaticText("修改大小(kb)", "en-US"), "Compress");
  assert.equal(translateStaticText("文件格式", "en-US"), "Format");
  assert.equal(translateStaticText("文件大小", "en-US"), "File Size");
  assert.equal(translateStaticText("制作时间", "en-US"), "Created");
  assert.equal(translateStaticText("添加日期", "en-US"), "Added");
  assert.equal(translateStaticText("收件人", "en-US"), "Recipient");
  assert.equal(translateStaticText("详细地址", "en-US"), "Address");
  assert.equal(translateStaticText("电子照片", "en-US"), "Digital");
  assert.equal(translateStaticText("邮寄中", "en-US"), "Shipped");
  assert.equal(translateStaticText("正在制作证件照", "en-US"), "Creating ID Photo");
  assert.equal(translateStaticText("正在精修照片", "en-US"), "Retouching Photo…");
  assert.equal(translateStaticText("符合要求 · 通过", "en-US"), "Passed · Continue");
  assert.equal(translateStaticText("中央大图", "en-US"), "Center Photo");
  assert.equal(translateStaticText("确认收货", "en-US"), "Confirm");
  assert.equal(translateStaticText("确认提交审核", "en-US"), "Confirm");
  assert.equal(translateStaticText("确认裁剪并继续", "en-US"), "Confirm");
  assert.equal(translateStaticText("确认付款", "en-US"), "Confirm");
  assert.equal(translateStaticText("切换语言", "en-US"), "Language");

  // Interpolated frontend templates
  assert.equal(translateStaticText("已保存 3 张照片", "en-US"), "3 photos saved");
  assert.equal(translateStaticText("已保存 1 张照片", "en-US"), "1 photo saved");
  assert.equal(translateStaticText("已选择 2 张", "en-US"), "2 selected");
  assert.equal(translateStaticText("3 色可选", "en-US"), "3 colors");
  assert.equal(translateStaticText("仅白色", "en-US"), "White only");
  assert.equal(translateStaticText("第 2 步，共 3 步", "en-US"), "Step 2 of 3");
  assert.equal(translateStaticText("共 12 条记录", "en-US"), "12 records");
  assert.equal(translateStaticText("进行中 2 项", "en-US"), "2 active");
  assert.equal(translateStaticText("还差 3 张起印", "en-US"), "3 more to print");
  assert.equal(translateStaticText("1 版 · 共 8 张照片", "en-US"), "1 sheet · 8 photos");
  assert.equal(translateStaticText("截止 2026-12-31", "en-US"), "Due 2026-12-31");
  assert.equal(translateStaticText("妈妈的相册", "en-US"), "妈妈's Album");
  assert.equal(translateStaticText("不超过 200 KB", "en-US"), "Up to 200 KB");
  assert.equal(translateStaticText("  开始制作  ", "en-US"), "  Create Photo  ");

  // Unknown backend dynamic strings are never mangled
  assert.equal(
    translateStaticText("北京大学 2026届毕业生图像采集", "en-US"),
    "北京大学 2026届毕业生图像采集",
  );
  assert.equal(
    translateStaticText("背景存在杂物，请更换纯色墙面重新拍摄", "en-US"),
    "背景存在杂物，请更换纯色墙面重新拍摄",
  );
});

test("i18n store switches cleanly between zh-CN and en-US and persists selection", () => {
  const storage = new Map();
  globalThis.localStorage = {
    getItem: (key) => (storage.has(key) ? storage.get(key) : null),
    setItem: (key, value) => storage.set(key, String(value)),
  };
  initializeStores();
  const store = getStore("i18n");
  assert.equal(store.locale, "zh-CN");
  assert.equal(store.isEnglish, false);
  assert.equal(store.label, "简体中文");

  store.setLocale("en-US");
  assert.equal(store.locale, "en-US");
  assert.equal(store.isEnglish, true);
  assert.equal(store.label, "English");
  assert.equal(storage.get(LOCALE_STORAGE_KEY), "en-US");

  store.setLocale("zh-CN");
  assert.equal(store.locale, "zh-CN");
  assert.equal(store.label, "简体中文");
  assert.equal(storage.get(LOCALE_STORAGE_KEY), "zh-CN");
});

test("My language drawer enables English switching and backend-returned containers declare data-i18n-dynamic", () => {
  const myPage = fs.readFileSync("src/pages/MyPage.jsx", "utf8");
  assert.match(myPage, /chooseLanguage\("zh-CN"\)/);
  assert.match(myPage, /chooseLanguage\("en-US"\)/);
  assert.doesNotMatch(myPage, /暂不可选/);

  const appShell = fs.readFileSync("src/components/AppShell.jsx", "utf8");
  assert.match(appShell, /createPhoneLocaleTranslator/);
  assert.match(appShell, /data-locale=\{locale\}/);

  const dynamicBoundaryFiles = [
    "src/components/CollectionNotifications.jsx",
    "src/components/CollectionAnnouncement.jsx",
    "src/components/CollectionRecordCard.jsx",
    "src/components/CollectionProjectRows.jsx",
    "src/components/CollectionTaskDrawer.jsx",
    "src/components/CameraTaskSheet.jsx",
    "src/components/CameraSpecSheet.jsx",
    "src/components/CameraViewfinderFrame.jsx",
    "src/components/CameraWorkflow.jsx",
    "src/components/TeacherWorkbench.jsx",
    "src/pages/SpecificationsPage.jsx",
    "src/pages/MyPage.jsx",
    "src/pages/SupportPage.jsx",
  ];
  for (const file of dynamicBoundaryFiles) {
    const content = fs.readFileSync(file, "utf8");
    assert.match(
      content,
      /data-i18n-dynamic=/,
      `${file} should mark backend-returned dynamic data with data-i18n-dynamic`,
    );
  }
});

test("HomeBrandHeader switches to outlined Caveat English tagline SVG in en-US", () => {
  const header = fs.readFileSync("src/components/HomeBrandHeader.jsx", "utf8");
  assert.match(header, /\/assets\/home-brand-tagline-en\.svg/);
  assert.match(header, /Snap it with Zpai!/);

  const svg = fs.readFileSync("public/assets/home-brand-tagline-en.svg", "utf8");
  assert.match(svg, /<title>Snap it with Zpai!<\/title>/);
  assert.match(svg, /fill="#203858"/);
  assert.match(svg, /<path /);
  assert.equal(
    fs.existsSync("docs/assets/licenses/caveat-OFL-1.1.txt"),
    true,
    "Caveat SIL OFL 1.1 license should be preserved in docs/assets/licenses/",
  );
  assert.equal(translateStaticText("拍照片，用知拍！", "en-US"), "Snap it with Zpai!");
  assert.equal(translateStaticText("知拍证件照", "en-US"), "Zpai");
  assert.equal(translateStaticText("知拍", "en-US"), "Zpai");
  const i18nSource = fs.readFileSync("src/domain/i18n.js", "utf8");
  assert.doesNotMatch(i18nSource, /Zhipai/, "English UI copy should consistently use Zpai");
  assert.doesNotMatch(i18nSource, /Photo Admin/, "采集管理 should not be translated to Photo Admin");
  const myOverview = fs.readFileSync("src/components/MyOverview.jsx", "utf8");
  assert.match(myOverview, /isEnglish[\s\S]*resolveTeacherIdentity/, "MyOverview should hide 采集管理 in English mode");
  const teacherDomain = fs.readFileSync("src/domain/teacher.js", "utf8");
  assert.match(teacherDomain, /openTeacherWorkbench\(\)[\s\S]*isEnglish/, "openTeacherWorkbench should be blocked in English mode");
  const sharePage = fs.readFileSync("src/components/SharePage.jsx", "utf8");
  assert.match(sharePage, /share-poster-stage" data-i18n-dynamic="true"/, "Dual share posters should preserve their own language");
  assert.match(sharePage, /SegmentedControl/, "SharePage should reuse shared SegmentedControl for zh/en poster switch");
  assert.equal(translateStaticText("复制链接", "en-US"), "Copy Link");
  const cameraWorkflow = fs.readFileSync("src/components/CameraWorkflow.jsx", "utf8");
  assert.match(cameraWorkflow, /data-i18n-dynamic=\{!making \? "true" : undefined\}/, "Prototype camera demo dialog should stay untranslated");
});
