'use client';

import { useRef, useState } from 'react';
import ParticleCanvas from '@/components/ParticleCanvas';
import HandTracker from '@/components/HandTracker';
import { useHandTracking, type HandPoint } from '@/hooks/useHandTracking';

export default function Home() {
  // Shared ref: hand position is written by the tracker, read by the canvas.
  // Using a ref (not state) means hand movement never triggers React re-renders.
  const handRef = useRef<HandPoint | null>(null);

  // Mode is also a ref so the canvas reads the latest value without re-renders.
  const [mode, setMode] = useState<'repel' | 'attract'>('repel');
  const modeRef = useRef<'repel' | 'attract'>('repel');

  const { status, error, videoRef, start, stop } = useHandTracking(handRef);

  const isActive = status === 'active';
  const isLoading = status === 'requesting';

  const toggleMode = () => {
    const next = mode === 'repel' ? 'attract' : 'repel';
    setMode(next);
    modeRef.current = next; // sync ref immediately
  };

  // Status indicator colour
  const dotColor =
    status === 'active'    ? '#4eff91' :
    status === 'requesting' ? '#ffcc00' :
    status === 'error'      ? '#ff4444' : '#444';

  const statusLabel =
    status === 'active'    ? 'Camera active — move your hand over the particles' :
    status === 'requesting' ? 'Loading model…' :
    status === 'error'      ? 'Error (see below)' : 'Camera off';

  return (
    <>
      {/* ── Full-screen particle canvas (z-index 0) ── */}
      <ParticleCanvas handRef={handRef} modeRef={modeRef} />

      {/* ── Webcam preview (z-index 20) ── */}
      <HandTracker videoRef={videoRef} active={isActive} />

      {/* ── UI overlay (z-index 30) ── */}
      <div
        style={{
          position: 'fixed',
          top: 20,
          left: 20,
          zIndex: 30,
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          fontFamily: 'system-ui, -apple-system, sans-serif',
        }}
      >
        {/* Enable / Disable camera */}
        <button
          onClick={isActive ? stop : start}
          disabled={isLoading}
          style={{
            padding: '10px 22px',
            borderRadius: 8,
            border: '1px solid rgba(255,255,255,0.22)',
            background: isActive
              ? 'rgba(200, 40, 40, 0.35)'
              : 'rgba(40, 130, 220, 0.35)',
            color: '#fff',
            fontSize: 14,
            fontWeight: 600,
            cursor: isLoading ? 'wait' : 'pointer',
            backdropFilter: 'blur(12px)',
            letterSpacing: '0.4px',
            transition: 'background 0.2s',
          }}
        >
          {isLoading ? '⏳ Loading model…' : isActive ? 'Disable Camera' : 'Enable Camera'}
        </button>

        {/* Repel / Attract toggle — only while camera is active */}
        {isActive && (
          <button
            onClick={toggleMode}
            style={{
              padding: '8px 18px',
              borderRadius: 8,
              border: '1px solid rgba(255,255,255,0.18)',
              background:
                mode === 'repel'
                  ? 'rgba(255, 80, 80, 0.28)'
                  : 'rgba(80, 180, 255, 0.28)',
              color: '#fff',
              fontSize: 13,
              fontWeight: 500,
              cursor: 'pointer',
              backdropFilter: 'blur(12px)',
              transition: 'background 0.2s',
            }}
          >
            {mode === 'repel' ? '↔  Repel' : '↕  Attract'}
          </button>
        )}

        {/* Status dot + label */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            color: 'rgba(255,255,255,0.65)',
            fontSize: 12,
          }}
        >
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              background: dotColor,
              flexShrink: 0,
              boxShadow: status === 'active' ? `0 0 6px ${dotColor}` : 'none',
            }}
          />
          {statusLabel}
        </div>

        {/* Error message */}
        {error && (
          <div
            style={{
              maxWidth: 270,
              padding: '9px 13px',
              borderRadius: 8,
              background: 'rgba(200, 40, 40, 0.3)',
              border: '1px solid rgba(200, 40, 40, 0.5)',
              color: '#ffaaaa',
              fontSize: 12,
              lineHeight: 1.5,
              backdropFilter: 'blur(12px)',
            }}
          >
            {error}
          </div>
        )}
      </div>

      {/* ── Bottom hint (only when inactive) ── */}
      {!isActive && !isLoading && (
        <p
          style={{
            position: 'fixed',
            bottom: 24,
            left: '50%',
            transform: 'translateX(-50%)',
            color: 'rgba(255,255,255,0.35)',
            fontSize: 13,
            textAlign: 'center',
            zIndex: 10,
            pointerEvents: 'none',
            whiteSpace: 'nowrap',
          }}
        >
          Click "Enable Camera" to interact with particles using your hand
        </p>
      )}
    </>
  );
}
