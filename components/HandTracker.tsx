'use client';

import { useEffect, useRef, type MutableRefObject } from 'react';

interface Props {
  /** The hidden video element feeding webcam frames to the detector. */
  videoRef: MutableRefObject<HTMLVideoElement | null>;
  /** Only renders the preview when the camera is active. */
  active: boolean;
}

/**
 * Renders a small mirrored camera preview in the bottom-right corner.
 * The actual tracking logic lives in useHandTracking — this component
 * just gives visual feedback that the camera is running.
 */
export default function HandTracker({ videoRef, active }: Props) {
  const previewRef = useRef<HTMLVideoElement>(null);

  // Mirror the MediaStream from the hidden tracking video into the preview
  useEffect(() => {
    const preview = previewRef.current;
    const source = videoRef.current;
    if (!preview || !source || !active) return;

    if (source.srcObject) {
      preview.srcObject = source.srcObject;
      preview.play().catch(() => {
        // Autoplay may be blocked; that's fine — preview is cosmetic only
      });
    }
  }, [videoRef, active]);

  if (!active) return null;

  return (
    <video
      ref={previewRef}
      autoPlay
      playsInline
      muted
      style={{
        position: 'fixed',
        bottom: 16,
        right: 16,
        width: 160,
        height: 120,
        borderRadius: 8,
        border: '2px solid rgba(255, 255, 255, 0.15)',
        objectFit: 'cover',
        // Mirror so the preview matches natural hand movement
        transform: 'scaleX(-1)',
        zIndex: 20,
        opacity: 0.75,
        background: '#000',
      }}
    />
  );
}
