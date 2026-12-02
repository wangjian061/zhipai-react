import React, { useLayoutEffect, useRef, useState } from "react";
import { visiblePhotoBounds } from "./photo-processing.js";
import "../styles/photo-processing.css";

const PAD = 4;

const MAIN_COMET_LAYERS = [
  {
    length: 210,
    dash: "210 790",
    width: 0.7,
    stroke: "rgba(56, 189, 248, 0.22)",
    cap: "butt",
    delay: "-1.738s",
  },
  {
    length: 155,
    dash: "155 845",
    width: 1.1,
    stroke: "rgba(34, 211, 238, 0.4)",
    cap: "round",
    delay: "-1.859s",
  },
  {
    length: 105,
    dash: "105 895",
    width: 1.6,
    stroke: "rgba(34, 211, 238, 0.66)",
    cap: "round",
    delay: "-1.969s",
  },
  {
    length: 60,
    dash: "60 940",
    width: 2.15,
    stroke: "rgba(125, 211, 252, 0.88)",
    cap: "round",
    delay: "-2.068s",
  },
  {
    length: 26,
    dash: "26 974",
    width: 2.65,
    stroke: "#E0F2FE",
    cap: "round",
    delay: "-2.1428s",
  },
  {
    length: 10,
    dash: "10 990",
    width: 3.4,
    stroke: "rgba(56, 189, 248, 0.85)",
    cap: "round",
    delay: "-2.178s",
    glow: true,
  },
  {
    length: 5,
    dash: "5 995",
    width: 2.8,
    stroke: "#FFFFFF",
    cap: "round",
    delay: "-2.189s",
  },
];

const SECONDARY_COMET_LAYERS = [
  {
    length: 125,
    dash: "125 875",
    width: 1.4,
    stroke: "rgba(34, 211, 238, 0.4)",
    cap: "round",
    delay: "-3.025s",
  },
  {
    length: 66,
    dash: "66 934",
    width: 1.9,
    stroke: "rgba(125, 211, 252, 0.66)",
    cap: "round",
    delay: "-3.1548s",
  },
  {
    length: 24,
    dash: "24 976",
    width: 2.4,
    stroke: "#E0F2FE",
    cap: "round",
    delay: "-3.2472s",
  },
  {
    length: 6,
    dash: "6 994",
    width: 2.6,
    stroke: "#FFFFFF",
    cap: "round",
    delay: "-3.2868s",
  },
];

export default function PhotoProcessingEffect({ active, imageSrc }) {
  const host = useRef(null);
  const [metrics, setMetrics] = useState(null);
  useLayoutEffect(() => {
    if (!active) return;
    const frame = host.current?.parentElement;
    const image = frame?.querySelector(":scope > img");
    if (!image) {
      setMetrics(null);
      return;
    }
    const update = () => {
      if (!image.complete) {
        setMetrics(null);
        return;
      }
      const style = getComputedStyle(image);
      const position = String(style.objectPosition ?? "").split(" ");
      const percentage = (value) =>
        value?.endsWith("%") ? parseFloat(value) / 100 : 0.5;
      const frameRect = frame.getBoundingClientRect();
      const bounds = visiblePhotoBounds({
        frame: frameRect,
        image: image.getBoundingClientRect(),
        naturalWidth: image.naturalWidth,
        naturalHeight: image.naturalHeight,
        fit: style.objectFit,
        positionX: percentage(position[0]),
        positionY: percentage(position[1]),
      });
      if (!bounds) {
        setMetrics(null);
        return;
      }
      const width = Math.max(
        24,
        Math.round((frameRect.width * bounds.width) / 100),
      );
      const height = Math.max(
        24,
        Math.round((frameRect.height * bounds.height) / 100),
      );
      const radius = Math.min(
        Math.max(parseFloat(style.borderRadius) || 0, 8),
        Math.min(width, height) / 4,
      );
      setMetrics({ bounds, width, height, radius });
    };
    const observer =
      typeof ResizeObserver === "function" ? new ResizeObserver(update) : null;
    observer?.observe(frame);
    observer?.observe(image);
    image.addEventListener("load", update);
    image.addEventListener("error", update);
    window.addEventListener("resize", update);
    update();
    return () => {
      observer?.disconnect();
      image.removeEventListener("load", update);
      image.removeEventListener("error", update);
      window.removeEventListener("resize", update);
    };
  }, [active, imageSrc]);
  if (!active) return null;
  if (!metrics) {
    return (
      <span
        ref={host}
        className="photo-processing-effect"
        aria-hidden="true"
        style={{ display: "none" }}
      />
    );
  }

  const { bounds, width, height, radius } = metrics;
  const cornerRadius = Math.max(0, radius);
  const viewWidth = width + PAD * 2;
  const viewHeight = height + PAD * 2;
  const renderLayer = (layer) => (
    <rect
      key={`comet-${layer.length}`}
      x={PAD}
      y={PAD}
      width={width}
      height={height}
      rx={cornerRadius}
      ry={cornerRadius}
      fill="none"
      pathLength="1000"
      className="photo-comet-tail"
      filter={layer.glow ? "url(#zhipaiCometGlow)" : undefined}
      style={{
        stroke: layer.stroke,
        strokeWidth: layer.width,
        strokeLinecap: layer.cap,
        strokeDasharray: layer.dash,
        animationDelay: layer.delay,
      }}
    />
  );

  return (
    <span
      ref={host}
      className="photo-processing-effect"
      aria-hidden="true"
      style={{
        left: `${bounds.left}%`,
        top: `${bounds.top}%`,
        width: `${bounds.width}%`,
        height: `${bounds.height}%`,
      }}
    >
      <svg
        className="photo-processing-comet"
        viewBox={`0 0 ${viewWidth} ${viewHeight}`}
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          <filter
            id="zhipaiCometGlow"
            x="-60%"
            y="-60%"
            width="220%"
            height="220%"
          >
            <feGaussianBlur stdDeviation="2.2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <rect
          x={PAD}
          y={PAD}
          width={width}
          height={height}
          rx={cornerRadius}
          ry={cornerRadius}
          fill="none"
          className="photo-comet-track"
        />
        {MAIN_COMET_LAYERS.map(renderLayer)}
        <g className="photo-comet-tail-secondary" style={{ opacity: 0.55 }}>
          {SECONDARY_COMET_LAYERS.map(renderLayer)}
        </g>
      </svg>
    </span>
  );
}

export function PhotoProcessingStatus({ label }) {
  if (!label) return null;
  return (
    <p className="photo-processing-status" role="status" aria-live="polite">
      {label}
    </p>
  );
}
