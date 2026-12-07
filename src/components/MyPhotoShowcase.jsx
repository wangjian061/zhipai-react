import React, { useEffect, useRef, useState } from "react";
import { actualPhotoURL } from "../domain/album.js";

const AUTO_SLIDE_MS = 3600;
const TRANSITION_MS = 460;

export const PHOTO_SHOWCASE_COPIES = [
  {
    id: "print-ready",
    title: "这张拍得真精神",
    hint: "洗几张纸质照备着，随时用都方便",
  },
  {
    id: "outfit-fresh",
    title: "试试给它换身新穿搭",
    hint: "不用重拍，一键换正装更显气质",
  },
  {
    id: "keepsake-warm",
    title: "好照片别只留在相册里",
    hint: "冲印出来拿在手里，好状态值得珍藏",
  },
];

function Icon({ name, ...props }) {
  return (
    <svg aria-hidden="true" {...props}>
      <use href={`#i-${name}`} />
    </svg>
  );
}

function photoLabel(photo) {
  const rawSpec = typeof photo?.spec === "string" ? photo.spec.trim() : "";
  const rawName = typeof photo?.name === "string" ? photo.name.trim() : "";
  const source = rawSpec || rawName;
  if (!source) return "最近成片";
  const cleaned = source
    .replace(/\.[a-z0-9]{2,5}$/i, "")
    .replace(/-[0-9a-f]{6,}$/i, "")
    .trim();
  return cleaned || "最近成片";
}

export function pickRandomCopyIndex(excludeIndex = -1, random = Math.random) {
  const count = PHOTO_SHOWCASE_COPIES.length;
  if (count <= 1) return 0;
  const candidates = [];
  for (let i = 0; i < count; i += 1) {
    if (i !== excludeIndex) candidates.push(i);
  }
  const idx = Math.floor(random() * candidates.length) % candidates.length;
  return candidates[idx];
}

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export default function MyPhotoShowcase({
  photos = [],
  ready = true,
  paused = false,
  onOpen,
  onPrint,
  onOutfit,
  onMake,
  onDirectPrint,
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [copyIndex, setCopyIndex] = useState(() =>
    typeof window !== "undefined" ? pickRandomCopyIndex(-1) : 0,
  );
  const [leavingPhoto, setLeavingPhoto] = useState(null);
  const [photoTick, setPhotoTick] = useState(0);
  const [copyTick, setCopyTick] = useState(0);
  const [pressing, setPressing] = useState(false);
  const [docHidden, setDocHidden] = useState(
    () => typeof document !== "undefined" && document.hidden,
  );
  const leaveTimer = useRef(null);
  const photosRef = useRef(photos);
  photosRef.current = photos;

  const photoKey = photos.map((photo) => photo.id).join("|");

  useEffect(() => {
    const onVisibility = () => setDocHidden(document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      clearTimeout(leaveTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!photos.length) {
      setActiveIndex(0);
      setLeavingPhoto(null);
      return;
    }
    setActiveIndex((prev) => (prev >= photos.length ? 0 : prev));
  }, [photoKey, photos.length]);

  function transitionTo(nextIndex) {
    const list = photosRef.current;
    if (list.length <= 1) return;
    const normalized = ((nextIndex % list.length) + list.length) % list.length;
    if (normalized === activeIndex) return;
    const current = list[activeIndex] || list[0];
    setLeavingPhoto(current);
    setActiveIndex(normalized);
    setPhotoTick((tick) => tick + 1);
    setCopyIndex((prev) => pickRandomCopyIndex(prev));
    setCopyTick((tick) => tick + 1);
    clearTimeout(leaveTimer.current);
    leaveTimer.current = setTimeout(() => {
      setLeavingPhoto(null);
    }, TRANSITION_MS);
  }

  useEffect(() => {
    if (
      !photos.length ||
      paused ||
      pressing ||
      docHidden ||
      prefersReducedMotion()
    ) {
      return undefined;
    }
    const timer = setInterval(() => {
      const list = photosRef.current;
      if (!list.length) return;
      if (list.length > 1) {
        setActiveIndex((prev) => {
          const current = list[prev] || list[0];
          const next = (prev + 1) % list.length;
          setLeavingPhoto(current);
          setPhotoTick((tick) => tick + 1);
          clearTimeout(leaveTimer.current);
          leaveTimer.current = setTimeout(() => {
            setLeavingPhoto(null);
          }, TRANSITION_MS);
          return next;
        });
      }
      setCopyIndex((prev) => pickRandomCopyIndex(prev));
      setCopyTick((tick) => tick + 1);
    }, AUTO_SLIDE_MS);
    return () => clearInterval(timer);
  }, [photoKey, photos.length, paused, pressing, docHidden]);

  if (!photos.length) {
    if (!ready) {
      return (
        <section
          className="my-photo-card my-photo-card--loading"
          aria-label="最近成片"
        >
          <p className="my-photo-status">正在读取照片…</p>
        </section>
      );
    }
    return (
      <section
        className="my-photo-card my-photo-card--empty"
        aria-label="最近成片"
      >
        <div className="my-photo-stage-wrap">
          <button
            type="button"
            className="my-photo-frame my-photo-frame--empty"
            aria-label="去拍摄第一张证件照"
            onClick={() => onMake?.()}
          >
            <span className="my-photo-viewport my-photo-viewport--empty">
              <svg
                className="my-photo-empty-art"
                viewBox="0 0 62 82"
                fill="none"
                aria-hidden="true"
              >
                <rect
                  x="4.5"
                  y="4.5"
                  width="53"
                  height="73"
                  rx="6.5"
                  stroke="currentColor"
                  strokeOpacity="0.34"
                  strokeWidth="1.25"
                  strokeDasharray="3.5 3"
                />
                <circle
                  cx="31"
                  cy="31"
                  r="9.5"
                  fill="currentColor"
                  fillOpacity="0.16"
                />
                <path
                  d="M15.5 60.5c1.8-9.2 8-14.5 15.5-14.5s13.7 5.3 15.5 14.5"
                  fill="currentColor"
                  fillOpacity="0.14"
                />
                <path
                  d="M46.5 14l1.1 2.7 2.7 1.1-2.7 1.1-1.1 2.7-1.1-2.7-2.7-1.1 2.7-1.1 1.1-2.7Z"
                  fill="currentColor"
                  fillOpacity="0.52"
                />
              </svg>
            </span>
          </button>
        </div>
        <div className="my-photo-editorial">
          <div className="my-photo-copy">
            <strong className="my-photo-title">拍张好看的证件照吧</strong>
            <span className="my-photo-hint">拍完就能一键冲印、换正装</span>
          </div>
          <div className="my-photo-actions" role="group" aria-label="快捷入口">
            <button
              type="button"
              className="my-photo-cta"
              onClick={() => onMake?.()}
            >
              <Icon name="camera" />
              <span>马上拍一张</span>
            </button>
            <button
              type="button"
              className="my-photo-link"
              onClick={() => onDirectPrint?.()}
            >
              <Icon name="print" />
              <span>手机选图冲印</span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  const safeIndex = activeIndex < photos.length ? activeIndex : 0;
  const activePhoto = photos[safeIndex];
  const hasMultiple = photos.length > 1;
  const label = photoLabel(activePhoto);
  const copy =
    PHOTO_SHOWCASE_COPIES[copyIndex % PHOTO_SHOWCASE_COPIES.length] ||
    PHOTO_SHOWCASE_COPIES[0];

  return (
    <section
      className="my-photo-card"
      data-multi={hasMultiple || undefined}
      data-paused={paused || pressing || docHidden || undefined}
      aria-label="最近成片"
      onPointerDown={() => setPressing(true)}
      onPointerUp={() => setPressing(false)}
      onPointerCancel={() => setPressing(false)}
      onPointerLeave={() => setPressing(false)}
    >
      <div className="my-photo-stage-wrap">
        <button
          type="button"
          className="my-photo-frame"
          aria-label={`查看${label}详情与全部服务`}
          onClick={() => onOpen?.(activePhoto)}
        >
          <span className="my-photo-viewport">
            {leavingPhoto && (
              <span
                key={`out-${leavingPhoto.id}-${photoTick}`}
                className="my-photo-slide my-photo-slide--out"
                aria-hidden="true"
              >
                <img
                  src={actualPhotoURL(leavingPhoto)}
                  alt=""
                  draggable={false}
                />
              </span>
            )}
            <span
              key={`in-${activePhoto.id}-${photoTick}`}
              className={
                photoTick > 0
                  ? "my-photo-slide my-photo-slide--in"
                  : "my-photo-slide"
              }
            >
              <img
                src={actualPhotoURL(activePhoto)}
                alt={label}
                draggable={false}
              />
            </span>
          </span>
        </button>
      </div>

      <div className="my-photo-editorial">
        <div
          key={`copy-${copy.id}-${copyTick}`}
          className={
            copyTick > 0 ? "my-photo-copy my-photo-copy--in" : "my-photo-copy"
          }
        >
          <strong className="my-photo-title">{copy.title}</strong>
          <span className="my-photo-hint">{copy.hint}</span>
        </div>

        <div className="my-photo-actions" role="group" aria-label="成片快捷服务">
          <button
            type="button"
            className="my-photo-cta"
            onClick={() => onPrint?.(activePhoto)}
          >
            <Icon name="print" />
            <span>冲印这张</span>
          </button>
          <button
            type="button"
            className="my-photo-link"
            onClick={() => onOutfit?.(activePhoto)}
          >
            <Icon name="shirt" />
            <span>换装</span>
          </button>
          <span className="my-photo-sep" aria-hidden="true">
            ·
          </span>
          <button
            type="button"
            className="my-photo-link my-photo-link--subtle"
            aria-label="更多照片服务"
            onClick={() => onOpen?.(activePhoto)}
          >
            <span>更多</span>
          </button>
        </div>
      </div>

      {hasMultiple && (
        <div className="my-photo-dots" role="group" aria-label="切换展示成片">
          {photos.map((photo, index) => {
            const active = index === safeIndex;
            return (
              <button
                key={photo.id}
                type="button"
                className="my-photo-dot"
                aria-pressed={active}
                aria-label={`切换到第${index + 1}张成片：${photoLabel(photo)}`}
                onClick={() => transitionTo(index)}
              />
            );
          })}
        </div>
      )}
    </section>
  );
}
