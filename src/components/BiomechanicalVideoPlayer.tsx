import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ExerciseDefinition } from '../types/fitness';
import { resolveExercisePlaybackSource } from '../utils/exerciseMedia';
import { AnatomicalMuscleDiagram } from './AnatomicalMuscleDiagram';

interface NetworkInformationLike {
  saveData?: boolean;
  effectiveType?: string;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

interface BiomechanicalVideoPlayerProps {
  exercise: ExerciseDefinition;
  nextExercise?: ExerciseDefinition | null;
  className?: string;
}

/**
 * Integrated Exercise Demonstration & Anatomical Muscle Stage.
 * Renders real continuous-loop exercise demonstrations (MP4 / WebM / GIF)
 * auto-playing silently without permanent playback controls, and allows clean
 * toggling in the exact same visual space between DEMOSTRACIÓN and MÚSCULOS.
 */
export const BiomechanicalVideoPlayer: React.FC<BiomechanicalVideoPlayerProps> = ({
  exercise,
  nextExercise = null,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [viewMode, setViewMode] = useState<'demo' | 'muscles'>('demo');
  const [isInViewport, setIsInViewport] = useState(true);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [connInfo, setConnInfo] = useState<{ saveData: boolean; effectiveType: string }>(() => {
    if (typeof navigator === 'undefined') {
      return { saveData: false, effectiveType: '4g' };
    }
    const nav = navigator as Navigator & { connection?: NetworkInformationLike };
    return {
      saveData: Boolean(nav.connection?.saveData),
      effectiveType: nav.connection?.effectiveType || '4g',
    };
  });

  const [mediaFailed, setMediaFailed] = useState(false);
  const [isBuffering, setIsBuffering] = useState(true);
  const [serverOverride, setServerOverride] = useState<{
    url: string | null;
    type: 'video_mp4' | 'video_webm' | 'gif' | null;
  }>({ url: null, type: null });

  // Reset buffering & error state whenever active exercise changes
  useEffect(() => {
    setMediaFailed(false);
    setIsBuffering(true);
    setServerOverride({ url: null, type: null });

    let cancelled = false;
    // Non-blocking server-side optional commercial API resolution check
    fetch(`/api/media/exercise/${encodeURIComponent(exercise.id)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data && data.overrideUrl) {
          setServerOverride({
            url: data.overrideUrl,
            type: data.overrideType || 'video_mp4',
          });
        }
      })
      .catch(() => {
        // Silent fallback to verified local catalog URLs
      });

    return () => {
      cancelled = true;
    };
  }, [exercise.id]);

  // Listen for online / offline and network quality changes
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setMediaFailed(false);
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const nav = navigator as Navigator & { connection?: NetworkInformationLike };
    const conn = nav.connection;
    const handleConnChange = () => {
      if (conn) {
        setConnInfo({
          saveData: Boolean(conn.saveData),
          effectiveType: conn.effectiveType || '4g',
        });
      }
    };
    conn?.addEventListener?.('change', handleConnChange);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      conn?.removeEventListener?.('change', handleConnChange);
    };
  }, []);

  // Lazy visibility observer to pause playback smoothly when off-screen
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setIsInViewport(entry.isIntersecting);
        }
      },
      { threshold: 0.15 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const resolved = useMemo(
    () =>
      resolveExercisePlaybackSource(exercise, {
        isOnline,
        saveData: connInfo.saveData,
        effectiveType: connInfo.effectiveType,
        mediaFailed,
        serverOverrideUrl: serverOverride.url,
        serverOverrideType: serverOverride.type,
      }),
    [exercise, isOnline, connInfo.saveData, connInfo.effectiveType, mediaFailed, serverOverride]
  );

  // Ensure smooth muted autoplay & proper memory cleanup when switching exercises
  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl || viewMode !== 'demo' || resolved.mode !== 'video') return;

    if (isInViewport) {
      videoEl.muted = true;
      const playPromise = videoEl.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // Browser autoplay policy blocked unmuted/initial play; poster remains visible cleanly
        });
      }
    } else {
      videoEl.pause();
    }

    return () => {
      try {
        videoEl.pause();
      } catch {
        // Ignore cleanup errors
      }
    };
  }, [resolved.src, resolved.mode, viewMode, isInViewport]);

  // Lightly prefetch the next exercise's media metadata when online & data-saving is off
  const nextResolved = useMemo(() => {
    if (!nextExercise) return null;
    return resolveExercisePlaybackSource(nextExercise, {
      isOnline,
      saveData: connInfo.saveData,
      effectiveType: connInfo.effectiveType,
    });
  }, [nextExercise, isOnline, connInfo.saveData, connInfo.effectiveType]);

  return (
    <div
      ref={containerRef}
      data-testid="exercise-visual-stage"
      data-exercise-id={exercise.id}
      data-view-mode={viewMode}
      data-media-mode={resolved.mode}
      className={`relative w-full bg-[#090A0F] overflow-hidden ${
        viewMode === 'muscles'
          ? 'min-h-[290px] sm:min-h-0 sm:aspect-[16/9]'
          : 'aspect-[16/10] sm:aspect-[16/9]'
      } ${className}`}
    >
      {/* Top Bar Inside Visual Space: Left Muscle Context + Right Segmented Switcher */}
      <div className="absolute top-3 left-3 right-3 z-20 flex items-center justify-between gap-2 pointer-events-none">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <span className="px-2.5 py-1 rounded-lg bg-[#090A0F]/80 backdrop-blur-md border border-white/10 text-[11px] font-semibold text-[#CCFF00]">
            {exercise.muscleGroup}
          </span>
          <span className="hidden sm:inline-block px-2.5 py-1 rounded-lg bg-[#090A0F]/80 backdrop-blur-md border border-white/10 text-[11px] text-slate-300 truncate max-w-[220px]">
            {exercise.primaryMuscles[0]}
          </span>
        </div>

        <div
          role="tablist"
          aria-label="Modo de visualización del ejercicio"
          className="pointer-events-auto inline-flex items-center p-0.5 rounded-xl bg-[#090A0F]/85 backdrop-blur-md border border-white/12 shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'demo'}
            onClick={() => setViewMode('demo')}
            className={`px-3 py-1.5 rounded-[10px] text-[11px] font-semibold tracking-wide transition-colors cursor-pointer ${
              viewMode === 'demo'
                ? 'bg-[#CCFF00] text-[#090A0F]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            DEMOSTRACIÓN
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'muscles'}
            onClick={() => setViewMode('muscles')}
            className={`px-3 py-1.5 rounded-[10px] text-[11px] font-semibold tracking-wide transition-colors cursor-pointer ${
              viewMode === 'muscles'
                ? 'bg-[#CCFF00] text-[#090A0F]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            MÚSCULOS
          </button>
        </div>
      </div>

      {/* VIEW 1: DEMOSTRACIÓN (Real Video / GIF Loop or Honest Fallback) */}
      {viewMode === 'demo' ? (
        <div className="relative w-full h-full bg-[#090A0F]">
          {/* Poster / Cover backdrop visible immediately while video/GIF buffers */}
          {(isBuffering || resolved.mode === 'static_fallback') && (
            <img
              src={resolved.posterUrl}
              alt={exercise.name}
              className={`w-full h-full ${
                resolved.mode === 'static_fallback'
                  ? 'object-cover object-center'
                  : 'object-cover object-center opacity-50 blur-[1px]'
              }`}
            />
          )}

          {resolved.mode === 'video' && (
            <video
              key={resolved.src}
              ref={videoRef}
              src={resolved.src}
              poster={resolved.posterUrl}
              autoPlay
              loop
              muted
              playsInline
              preload={resolved.preloadStrategy}
              aria-label={`Demostración animada de ${exercise.name}`}
              onLoadedData={() => setIsBuffering(false)}
              onCanPlay={() => setIsBuffering(false)}
              onError={() => {
                setMediaFailed(true);
                setIsBuffering(false);
              }}
              className={`absolute inset-0 w-full h-full object-contain transition-opacity duration-300 ${
                isBuffering ? 'opacity-0' : 'opacity-100'
              }`}
            />
          )}

          {resolved.mode === 'gif' && (
            <img
              key={resolved.src}
              src={resolved.src}
              alt={`Demostración animada de ${exercise.name}`}
              referrerPolicy="no-referrer"
              onLoad={() => setIsBuffering(false)}
              onError={() => {
                setMediaFailed(true);
                setIsBuffering(false);
              }}
              className={`absolute inset-0 w-full h-full object-contain transition-opacity duration-300 ${
                isBuffering ? 'opacity-0' : 'opacity-100'
              }`}
            />
          )}

          {/* Subtle dark edge integration */}
          <div className="absolute inset-0 pointer-events-none bg-gradient-to-t from-[#13151C]/90 via-transparent to-[#090A0F]/45" />

          {/* Discrete status / CC attribution label (non-intrusive, zero error clutter) */}
          <div className="absolute bottom-2.5 left-3 right-3 z-10 flex items-center justify-between gap-2 pointer-events-none">
            {resolved.mode === 'static_fallback' ? (
              <span className="px-2.5 py-1 rounded-lg bg-[#090A0F]/80 backdrop-blur-md border border-white/10 text-[10px] text-slate-300">
                {resolved.fallbackReason === 'offline'
                  ? 'Sin conexión · Vista anatómica local'
                  : resolved.fallbackReason === 'save_data'
                    ? 'Ahorro de datos · Vista anatómica'
                    : 'Demostración animada no disponible aún · Vista anatómica'}
              </span>
            ) : (
              <span className="text-[10px] text-slate-400/80 truncate">
                {resolved.asset.attributionText}
              </span>
            )}
          </div>
        </div>
      ) : (
        /* VIEW 2: MÚSCULOS (Targeted Anatomical Muscle Visualization) */
        <div className="w-full h-full pt-10 bg-[#090A0F]">
          <AnatomicalMuscleDiagram exercise={exercise} />
        </div>
      )}

      {/* Lightweight next-exercise metadata prefetch */}
      {nextResolved && nextResolved.isAnimated && nextResolved.mode === 'video' && (
        <video
          key={`prefetch-${nextResolved.src}`}
          src={nextResolved.src}
          preload="metadata"
          muted
          playsInline
          aria-hidden="true"
          className="hidden"
        />
      )}
    </div>
  );
};
