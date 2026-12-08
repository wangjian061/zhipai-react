const escape = (text) =>
  String(text).replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&apos;",
      })[c],
  );

const ENGLISH_SERVICE_COPY = {
  print: {
    headline: ["Photo Prints", "Delivered to You"],
    footer: "Prints · Only on Zpai",
  },
  repair: {
    headline: ["Photo Retouch", "Sharp & Natural"],
    footer: "Retouch · Only on Zpai",
  },
  outfit: {
    headline: ["Formal Outfits", "One-Tap Swap"],
    footer: "Outfits · Only on Zpai",
  },
  resize: {
    headline: ["Smart Crop", "Exact ID Sizes"],
    footer: "Crop · Only on Zpai",
  },
  background: {
    headline: ["Backdrop Swap", "Clean Studio Look"],
    footer: "Backdrop · Only on Zpai",
  },
  format: {
    headline: ["Format Convert", "JPG & PNG Ready"],
    footer: "Format · Only on Zpai",
  },
  compress: {
    headline: ["File Compress", "Ready to Upload"],
    footer: "Compress · Only on Zpai",
  },
};

// Brand and supplied QR are embedded unchanged so exported files are self-contained.
export function createSharePoster(entry, { art, logo, qr }, options = {}) {
  const lang = options?.lang === "en" ? "en" : "zh";
  const isEn = lang === "en";
  const paperId = `share-paper-${lang}`;
  const haloId = `share-halo-${lang}`;
  const glassId = `share-glass-${lang}`;

  const enService = entry?.key ? ENGLISH_SERVICE_COPY[entry.key] : null;
  const brand = isEn ? "Zpai" : "知拍证件照";
  const headline = isEn
    ? enService?.headline || ["ID Photos", "Done in One Tap"]
    : entry?.headline || ["证件照制作", "一张就搞定"];
  const tags = isEn
    ? ["Crop", "Backdrop", "Retouch", "Prints"]
    : ["尺寸裁剪", "背景更换", "照片精修", "排版冲印"];
  const qrTitle = isEn ? "Scan to Try Zpai" : "扫码体验知拍";
  const qrSubtitle = isEn ? "Long-press QR · Start now" : "长按识别 · 开始制作";
  const qrFooter = isEn
    ? enService?.footer || "Your pocket ID photo studio"
    : entry
      ? `${entry.title} · 尽在知拍`
      : "你的随身证件照工具";

  const fontStack = isEn
    ? "-apple-system,BlinkMacSystemFont,'SF Pro Display','Helvetica Neue',Arial,sans-serif"
    : "'PingFang SC','Microsoft YaHei',sans-serif";
  const headlineSize = isEn ? 54 : 59;
  const tagSize = isEn ? 18 : 19;
  const qrTitleSize = isEn ? 28 : 29;
  const qrSubtitleSize = isEn ? 19 : 20;
  const qrFooterSize = isEn ? 17 : 18;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="880" viewBox="0 0 640 880" style="font-family:${fontStack}">
    <defs>
      <linearGradient id="${paperId}" x2=".25" y2="1"><stop stop-color="#a8bdfb"/><stop offset=".4" stop-color="#e9f2fc"/><stop offset=".75" stop-color="#e7edff"/><stop offset="1" stop-color="#c4c1fb"/></linearGradient>
      <radialGradient id="${haloId}"><stop stop-color="#fff" stop-opacity=".94"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
      <linearGradient id="${glassId}" x2="1" y2="1"><stop stop-color="#fff" stop-opacity=".8"/><stop offset="1" stop-color="#fff" stop-opacity=".3"/></linearGradient>
    </defs>
    <rect width="640" height="880" rx="28" fill="url(#${paperId})"/>
    <ellipse cx="160" cy="420" rx="470" ry="430" fill="url(#${haloId})"/>
    <image href="${logo}" x="42" y="29" width="36" height="42"/>
    <text x="91" y="58" font-size="25" font-weight="700" fill="#203858">${escape(brand)}</text>
    <text x="42" y="139" font-size="${headlineSize}" font-weight="800" letter-spacing="-1" fill="#102956">${escape(headline[0])}</text>
    <text x="42" y="211" font-size="${headlineSize}" font-weight="800" letter-spacing="-1" fill="#0032ff">${escape(headline[1])}</text>
    <rect x="42" y="238" width="556" height="43" rx="14" fill="url(#${glassId})" stroke="#fff" stroke-opacity=".7"/>
    ${tags.map((tag, i) => `<text x="${111 + i * 139}" y="266" text-anchor="middle" font-size="${tagSize}" fill="#32486b">${escape(tag)}</text>${i < 3 ? `<path d="M${181 + i * 139} 251v17" stroke="#9caed1" stroke-opacity=".45"/>` : ""}`).join("")}
    <image href="${art}" x="94" y="291" width="452" height="383" preserveAspectRatio="xMidYMid meet"/>
    <rect x="26" y="688" width="588" height="166" rx="22" fill="url(#${glassId})" stroke="#fff" stroke-opacity=".75"/>
    <image href="${qr}" x="42" y="691" width="160" height="160" preserveAspectRatio="xMidYMid meet"/>
    <text x="226" y="740" font-size="${qrTitleSize}" font-weight="700" fill="#203858">${escape(qrTitle)}</text>
    <text x="226" y="778" font-size="${qrSubtitleSize}" fill="#526586">${escape(qrSubtitle)}</text>
    <text x="226" y="819" font-size="${qrFooterSize}" fill="#526586">${escape(qrFooter)}</text>
  </svg>`;
}

export async function renderSharePoster(markup) {
  await document.fonts?.ready;
  const url = URL.createObjectURL(
    new Blob([markup], { type: "image/svg+xml;charset=utf-8" }),
  );
  try {
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = reject;
      image.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = 1280;
    canvas.height = 1760;
    const context = canvas.getContext("2d");
    if (!context) throw Error("canvas unavailable");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(Error("image unavailable"))),
        "image/png",
      ),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
