'use client';

import {
  useState,
  useEffect,
  useRef,
  useCallback,
  type MutableRefObject,
} from 'react';

export type CameraStatus = 'idle' | 'requesting' | 'active' | 'error';

export interface HandPoint {
  x: number;
  y: number;
}

// ─── Minimal types for the MediaPipe Hands CDN API ───────────────────────────
interface MPLandmark { x: number; y: number; z: number }
interface MPResults  { multiHandLandmarks?: MPLandmark[][] }
interface MPHands {
  setOptions(opts: {
    maxNumHands?: number;
    modelComplexity?: number;
    minDetectionConfidence?: number;
    minTrackingConfidence?: number;
    selfieMode?: boolean;
  }): void;
  onResults(cb: (results: MPResults) => void): void;
  send(inputs: { image: HTMLVideoElement }): Promise<void>;
  close(): void;
}

const MP_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240';

/** Inject a <script> tag once and resolve when loaded. */
function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) { resolve(); return; }
    const s = document.createElement('script');
    s.src = src;
    s.crossOrigin = 'anonymous';
    s.onload  = () => resolve();
    s.onerror = () => reject(new Error(`Could not load: ${src}`));
    document.head.appendChild(s);
  });
}

/** Load MediaPipe Hands from CDN and return a configured instance. */
async function createHandsDetector(): Promise<MPHands> {
  await loadScript(`${MP_CDN}/hands.js`);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const HandsClass = (window as any).Hands as new (cfg: object) => MPHands;
  const hands = new HandsClass({
    locateFile: (file: string) => `${MP_CDN}/${file}`,
  });

  hands.setOptions({
    maxNumHands: 1,
    modelComplexity: 0,          // 0 = lite (faster), 1 = full
    minDetectionConfidence: 0.7,
    minTrackingConfidence: 0.5,
    selfieMode: false,           // we mirror x manually to match preview CSS
  });

  return hands;
}

// ─── Hook ────────────────────────────────────────────────────────────────────

interface UseHandTrackingResult {
  status: CameraStatus;
  error: string | null;
  videoRef: MutableRefObject<HTMLVideoElement | null>;
  start: () => Promise<void>;
  stop: () => void;
}

/**
 * Manages webcam access and MediaPipe hand tracking.
 * Detected hand position is written directly into `handPointRef` so the
 * canvas animation loop can read it without triggering React re-renders.
 */
export function useHandTracking(
  handPointRef: MutableRefObject<HandPoint | null>
): UseHandTrackingResult {
  const [status, setStatus] = useState<CameraStatus>('idle');
  const [error,  setError]  = useState<string | null>(null);

  const videoRef   = useRef<HTMLVideoElement | null>(null);
  const streamRef  = useRef<MediaStream | null>(null);
  const handsRef   = useRef<MPHands | null>(null);
  const rafRef     = useRef<number>(0);
  const activeRef  = useRef(false);
  const sendingRef = useRef(false); // prevent overlapping sends

  const detectLoop = useCallback(() => {
    if (!activeRef.current) return;

    const video = videoRef.current;
    const hands = handsRef.current;

    if (video && hands && video.readyState >= 2 && !sendingRef.current) {
      sendingRef.current = true;
      hands.send({ image: video }).finally(() => {
        sendingRef.current = false;
      });
    }

    rafRef.current = requestAnimationFrame(detectLoop);
  }, []);

  const start = useCallback(async () => {
    if (activeRef.current || status === 'requesting') return;
    setStatus('requesting');
    setError(null);

    try {
      // 1. Request webcam
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: 'user' },
        audio: false,
      });
      streamRef.current = stream;

      if (!videoRef.current) videoRef.current = document.createElement('video');
      const video = videoRef.current;
      video.srcObject = stream;
      video.playsInline = true;
      video.muted = true;
      await video.play();

      // 2. Load MediaPipe from CDN (script tag — never touches the bundler)
      const hands = await createHandsDetector();

      // 3. Wire up results callback
      // ALPHA controls smoothing: lower = smoother but more lag (0.25–0.45 is good)
      const ALPHA = 0.35;

      hands.onResults((results: MPResults) => {
        if (results.multiHandLandmarks?.length) {
          const lm  = results.multiHandLandmarks[0];

          // Average index tip (8) and wrist (0) for a stable palm-centre point.
          // Using just the fingertip alone amplifies small finger tremors.
          const tip   = lm[8];
          const wrist = lm[0];
          const rawX  = (1 - (tip.x + wrist.x) / 2) * window.innerWidth;
          const rawY  =      (tip.y + wrist.y) / 2  * window.innerHeight;

          // Exponential moving average: blends new reading with previous position.
          // This smooths out frame-to-frame jitter without adding complex filters.
          const prev = handPointRef.current;
          handPointRef.current = prev
            ? { x: prev.x + ALPHA * (rawX - prev.x),
                y: prev.y + ALPHA * (rawY - prev.y) }
            : { x: rawX, y: rawY }; // snap on first detection
        } else {
          handPointRef.current = null;
        }
      });

      handsRef.current = hands;
      activeRef.current = true;
      setStatus('active');
      detectLoop();
    } catch (err) {
      activeRef.current = false;
      const msg = err instanceof Error ? err.message : String(err);
      const isPermission =
        msg.toLowerCase().includes('permission') ||
        msg.toLowerCase().includes('notallowed') ||
        msg.toLowerCase().includes('denied');
      setError(
        isPermission
          ? 'Camera access denied. Please allow camera access in your browser settings.'
          : `Setup failed: ${msg}`
      );
      setStatus('error');
    }
  }, [status, detectLoop, handPointRef]);

  const stop = useCallback(() => {
    activeRef.current = false;
    cancelAnimationFrame(rafRef.current);
    handsRef.current?.close();
    handsRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    handPointRef.current = null;
    setStatus('idle');
    setError(null);
  }, [handPointRef]);

  useEffect(() => {
    return () => {
      activeRef.current = false;
      cancelAnimationFrame(rafRef.current);
      handsRef.current?.close();
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return { status, error, videoRef, start, stop };
}
