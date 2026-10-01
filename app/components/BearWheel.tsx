"use client";

import { useEffect, useRef, useState } from "react";
import { BEAR_PHOTOS, CAPTIONS } from "../lib/bears";

const SPIN_MS = 4000;
const EXTRA_TURNS = 5;
const WHEEL_SIZE = 900;

function shuffle(items: number[]) {
  const next = [...items];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

function createBag(length: number) {
  const bag: number[] = [];
  let last: number | null = null;

  return () => {
    if (bag.length === 0) {
      const filled = shuffle(Array.from({ length }, (_, index) => index));
      if (
        last !== null &&
        length > 1 &&
        filled[filled.length - 1] === last
      ) {
        const swapWith = Math.floor(Math.random() * (length - 1));
        [filled[filled.length - 1], filled[swapWith]] = [
          filled[swapWith],
          filled[filled.length - 1],
        ];
      }
      bag.push(...filled);
    }

    const picked = bag.pop()!;
    last = picked;
    return picked;
  };
}

function rotationForIndex(index: number, current: number, count: number) {
  const slice = 360 / count;
  const targetMod = (((-index * slice) % 360) + 360) % 360;
  const currentMod = ((current % 360) + 360) % 360;
  let delta = targetMod - currentMod;
  if (delta <= 0) delta += 360;
  return current + delta + EXTRA_TURNS * 360;
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
) {
  const imageRatio = image.width / image.height;
  const destRatio = dw / dh;
  let sx = 0;
  let sy = 0;
  let sw = image.width;
  let sh = image.height;

  if (imageRatio > destRatio) {
    sw = image.height * destRatio;
    sx = (image.width - sw) / 2;
  } else {
    sh = image.width / destRatio;
    sy = (image.height - sh) / 2;
  }

  ctx.drawImage(image, sx, sy, sw, sh, dx, dy, dw, dh);
}

function drawWheel(
  ctx: CanvasRenderingContext2D,
  images: HTMLImageElement[],
  size: number,
) {
  const cx = size / 2;
  const cy = size / 2;
  const radius = size / 2 - 2;
  const slice = (Math.PI * 2) / images.length;

  ctx.clearRect(0, 0, size, size);

  images.forEach((image, index) => {
    const start = -Math.PI / 2 - slice / 2 + index * slice;
    const mid = start + slice / 2;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, radius, start, start + slice);
    ctx.closePath();
    ctx.clip();

    ctx.translate(cx, cy);
    // Local -Y points outward, so each photo is upright when its slice reaches the top.
    ctx.rotate(mid + Math.PI / 2);

    const imgSize = radius * 0.82;
    const centerDist = radius * 0.56;
    drawCover(
      ctx,
      image,
      -imgSize / 2,
      -centerDist - imgSize / 2,
      imgSize,
      imgSize,
    );
    ctx.restore();
  });

  images.forEach((_, index) => {
    const start = -Math.PI / 2 - slice / 2 + index * slice;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(
      cx + Math.cos(start) * radius,
      cy + Math.sin(start) * radius,
    );
    ctx.strokeStyle = "rgba(255, 250, 245, 0.95)";
    ctx.lineWidth = 4;
    ctx.stroke();
  });

  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.strokeStyle = "#fffaf5";
  ctx.lineWidth = 10;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.15, 0, Math.PI * 2);
  ctx.fillStyle = "#fffaf5";
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = "#e7d3c3";
  ctx.stroke();
}

function loadPhotos(sources: readonly string[]) {
  return Promise.all(
    sources.map(
      (src) =>
        new Promise<HTMLImageElement>((resolve, reject) => {
          const image = new Image();
          image.onload = () => resolve(image);
          image.onerror = () => reject(new Error(`無法載入 ${src}`));
          image.src = src;
        }),
    ),
  );
}

type Result = {
  id: number;
  src: string;
  caption: string;
};

export default function BearWheel() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rotationRef = useRef(0);
  const spinIdRef = useRef(0);
  const finishedIdRef = useRef(0);
  const pendingRef = useRef<{ id: number; index: number; caption: string } | null>(
    null,
  );
  const drawBearRef = useRef(createBag(BEAR_PHOTOS.length));
  const drawCaptionRef = useRef(createBag(CAPTIONS.length));

  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [spinMs, setSpinMs] = useState(SPIN_MS);
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    let cancelled = false;

    loadPhotos(BEAR_PHOTOS)
      .then((images) => {
        if (cancelled) return;
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext("2d");
        if (!canvas || !ctx) return;

        const dpr = window.devicePixelRatio || 1;
        canvas.width = WHEEL_SIZE * dpr;
        canvas.height = WHEEL_SIZE * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawWheel(ctx, images, WHEEL_SIZE);
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  function finishSpin(id: number) {
    const pending = pendingRef.current;
    if (!pending || pending.id !== id || finishedIdRef.current === id) return;
    finishedIdRef.current = id;
    setSpinning(false);
    setResult({
      id,
      src: BEAR_PHOTOS[pending.index],
      caption: pending.caption,
    });
  }

  useEffect(() => {
    if (!spinning) return;
    const id = spinIdRef.current;
    const timer = window.setTimeout(() => finishSpin(id), spinMs + 80);
    return () => window.clearTimeout(timer);
  }, [spinning, rotation, spinMs]);

  function onStart() {
    if (!ready || spinning) return;

    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const duration = reduced ? 0 : SPIN_MS;
    const index = drawBearRef.current();
    const caption = CAPTIONS[drawCaptionRef.current()];
    const id = spinIdRef.current + 1;
    spinIdRef.current = id;
    pendingRef.current = { id, index, caption };

    const next = rotationForIndex(index, rotationRef.current, BEAR_PHOTOS.length);
    rotationRef.current = next;
    setResult(null);
    setSpinMs(duration);
    setSpinning(true);
    setRotation(next);
  }

  function onSpinEnd(event: React.TransitionEvent<HTMLCanvasElement>) {
    if (event.propertyName !== "transform") return;
    finishSpin(spinIdRef.current);
  }

  const buttonLabel = failed
    ? "照片載入失敗"
    : !ready
      ? "小熊就位中…"
      : spinning
        ? "轉呀轉…"
        : "開始";

  return (
    <div className="wheel-app">
      <div className="wheel-stage">
        <div className="pointer" aria-hidden="true" />
        <canvas
          ref={canvasRef}
          className="wheel"
          style={{
            transform: `rotate(${rotation}deg)`,
            transitionDuration: `${spinMs}ms`,
          }}
          onTransitionEnd={onSpinEnd}
          aria-hidden="true"
        />
        {result ? (
          <img
            key={result.id}
            className="reveal-photo"
            src={result.src}
            alt="今天的小熊"
          />
        ) : null}
      </div>

      <button
        type="button"
        className="start-btn"
        onClick={onStart}
        disabled={!ready || spinning || failed}
      >
        {buttonLabel}
      </button>

      <div className="reveal" aria-live="polite">
        {result ? (
          <p className="reveal-caption">{result.caption}</p>
        ) : (
          <p className="reveal-hint">
            {failed
              ? "小熊照片沒有載入成功，重新整理再試一次。"
              : spinning
                ? "小熊在轉圈圈…"
                : "按開始，看看小熊今天長怎樣"}
          </p>
        )}
      </div>
    </div>
  );
}
