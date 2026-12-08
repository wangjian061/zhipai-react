import React, { useEffect, useRef } from "react";
import SegmentedControl from "./SegmentedControl.jsx";

function Icon({ name }) {
  return (
    <svg aria-hidden="true">
      <use href={`#i-${name}`} />
    </svg>
  );
}

const POSTER_META = {
  zh: {
    label: "中文",
    ariaLabel: "中文分享海报，包含可扫描的访问二维码",
  },
  en: {
    label: "English",
    ariaLabel: "English share poster with scannable QR code",
  },
};

export default function SharePage({ scope: s }) {
  const railRef = useRef(null);
  const slideRefs = useRef({});
  const scrollFrame = useRef(0);
  const order = s.posterOrder || ["zh", "en"];
  const activeLang = s.activePosterLang || order[0];
  const variants = s.posterVariants || {};
  const hasPosters = Boolean(variants.zh?.markup || variants.en?.markup);

  const scrollToLang = (lang, smooth = true) => {
    const rail = railRef.current;
    const slide = slideRefs.current[lang];
    if (!rail || !slide) return;
    const targetLeft =
      slide.offsetLeft - (rail.clientWidth - slide.clientWidth) / 2;
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    rail.scrollTo({
      left: Math.max(0, targetLeft),
      behavior: smooth && !reduced ? "smooth" : "auto",
    });
  };

  useEffect(() => {
    if (s.myView !== "share" || !hasPosters) return;
    scrollToLang(activeLang, false);
  }, [s.myView, hasPosters, order.join(",")]);

  useEffect(
    () => () => {
      if (scrollFrame.current) cancelAnimationFrame(scrollFrame.current);
    },
    [],
  );

  if (s.myView !== "share") return null;

  const busy = s.posterLoading || !s.posterBlob || s.saving || s.sharing;
  const switchOptions = order.map((lang) => ({
    value: lang,
    label: POSTER_META[lang].label,
  }));

  const handleSelect = (lang) => {
    s.selectPosterLang(lang);
    scrollToLang(lang, true);
  };

  const handleRailScroll = () => {
    if (scrollFrame.current) cancelAnimationFrame(scrollFrame.current);
    scrollFrame.current = requestAnimationFrame(() => {
      const rail = railRef.current;
      if (!rail) return;
      const center = rail.scrollLeft + rail.clientWidth / 2;
      let closestLang = activeLang;
      let closestDist = Infinity;
      for (const lang of order) {
        const slide = slideRefs.current[lang];
        if (!slide) continue;
        const slideCenter = slide.offsetLeft + slide.clientWidth / 2;
        const dist = Math.abs(slideCenter - center);
        if (dist < closestDist) {
          closestDist = dist;
          closestLang = lang;
        }
      }
      if (closestLang !== activeLang) {
        s.selectPosterLang(closestLang);
      }
    });
  };

  return (
    <div className="share-page">
      <header className="share-header">
        <button onClick={() => s.backToMy()} aria-label="返回上一页">
          <Icon name="chevron-left" />
        </button>
        <h1>{s.shareEntry ? `分享${s.shareEntry.title}` : "分享知拍"}</h1>
      </header>
      <main className="share-preview-area">
        {hasPosters && !s.posterError && (
          <div className="share-poster-switch" data-i18n-dynamic="true">
            <SegmentedControl
              label="分享海报语言"
              options={switchOptions}
              value={activeLang}
              onChange={handleSelect}
            />
          </div>
        )}
        {hasPosters && !s.posterError && (
          <div className="share-poster-stage" data-i18n-dynamic="true">
            <div
              ref={railRef}
              className="share-poster-carousel"
              onScroll={handleRailScroll}
            >
              {order.map((lang) => {
                const markup = variants[lang]?.markup || "";
                const isActive = activeLang === lang;
                return (
                  <div
                    key={lang}
                    ref={(node) => {
                      slideRefs.current[lang] = node;
                    }}
                    className="share-poster-slide"
                    data-active={isActive}
                    onClick={() => {
                      if (!isActive) handleSelect(lang);
                    }}
                  >
                    <div
                      className="share-poster"
                      role="img"
                      aria-label={POSTER_META[lang].ariaLabel}
                      dangerouslySetInnerHTML={{ __html: markup }}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}
        {hasPosters && !s.posterError && (
          <div
            className="share-poster-dots"
            role="tablist"
            aria-label="切换分享海报"
            data-i18n-dynamic="true"
          >
            {order.map((lang) => (
              <button
                key={lang}
                type="button"
                role="tab"
                aria-selected={activeLang === lang}
                aria-label={POSTER_META[lang].label}
                className="share-poster-dot"
                onClick={() => handleSelect(lang)}
              >
                <span aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
        {s.posterLoading && (
          <p className="share-loading" role="status">
            正在准备分享图片…
          </p>
        )}
        {s.posterError && (
          <div className="share-poster-state" role="alert">
            <p>{s.posterError}</p>
            <button onClick={() => s.loadShareContext()}>重新加载</button>
          </div>
        )}
        {!s.posterError && !s.posterLoading && (
          <p className="share-caption">把知拍分享给朋友，扫码即可体验</p>
        )}
      </main>
      <footer className="share-actions">
        <button
          className="share-save"
          disabled={busy}
          onClick={() => s.savePoster()}
        >
          <Icon name="download" />
          {s.saving ? "正在保存…" : "保存分享图片"}
        </button>
        <div className="share-secondary-actions">
          <button disabled={busy} onClick={() => s.systemShare()}>
            <Icon name="share" />
            {s.sharing ? "正在分享…" : "更多分享"}
          </button>
          <button onClick={() => s.copyLink()}>
            <Icon name="link" />
            复制链接
          </button>
        </div>
        {s.notice && (
          <p className="share-message" role="status">
            {s.notice}
          </p>
        )}
        {s.copyManual && (
          <input
            className="share-manual-link"
            aria-label="手动复制分享链接"
            readOnly
            value={s.shareUrl}
            onClick={(e) => e.target.select()}
          />
        )}
      </footer>
    </div>
  );
}
