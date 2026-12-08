import { ExerciseDefinition } from '../types/fitness';
import {
  AnatomyZoneId,
  ExerciseMediaAsset,
  ExerciseMediaType,
  getExerciseMediaAsset,
} from '../data/exerciseMediaCatalog';

export interface PlaybackResolutionOptions {
  isOnline: boolean;
  saveData?: boolean;
  effectiveType?: string;
  mediaFailed?: boolean;
  serverOverrideUrl?: string | null;
  serverOverrideType?: ExerciseMediaType | null;
}

export interface ResolvedExercisePlayback {
  mode: 'video' | 'gif' | 'static_fallback';
  src: string;
  posterUrl: string;
  isAnimated: boolean;
  hasVerifiedAnimation: boolean;
  shouldConserveData: boolean;
  preloadStrategy: 'metadata' | 'none';
  fallbackReason:
    | 'none'
    | 'offline'
    | 'save_data'
    | 'stream_error'
    | 'no_verified_resource';
  asset: ExerciseMediaAsset;
}

export function resolveExercisePlaybackSource(
  exercise: ExerciseDefinition,
  options: PlaybackResolutionOptions
): ResolvedExercisePlayback {
  const asset = getExerciseMediaAsset(exercise);
  const posterUrl = exercise.imageUrl;

  const isVerySlowConnection =
    Boolean(options.saveData) ||
    options.effectiveType === 'slow-2g' ||
    options.effectiveType === '2g';

  const effectiveUrl = options.serverOverrideUrl || asset.mediaUrl;
  const effectiveType: ExerciseMediaType = options.serverOverrideType || asset.mediaType;
  const hasVerifiedAnimation = Boolean(
    effectiveUrl && (asset.verifiedForMovement || options.serverOverrideUrl)
  );

  if (!hasVerifiedAnimation || !effectiveUrl) {
    return {
      mode: 'static_fallback',
      src: posterUrl,
      posterUrl,
      isAnimated: false,
      hasVerifiedAnimation: false,
      shouldConserveData: isVerySlowConnection,
      preloadStrategy: 'none',
      fallbackReason: 'no_verified_resource',
      asset,
    };
  }

  if (!options.isOnline) {
    return {
      mode: 'static_fallback',
      src: posterUrl,
      posterUrl,
      isAnimated: false,
      hasVerifiedAnimation,
      shouldConserveData: isVerySlowConnection,
      preloadStrategy: 'none',
      fallbackReason: 'offline',
      asset,
    };
  }

  if (options.mediaFailed) {
    return {
      mode: 'static_fallback',
      src: posterUrl,
      posterUrl,
      isAnimated: false,
      hasVerifiedAnimation,
      shouldConserveData: isVerySlowConnection,
      preloadStrategy: 'none',
      fallbackReason: 'stream_error',
      asset,
    };
  }

  if (isVerySlowConnection) {
    return {
      mode: 'static_fallback',
      src: posterUrl,
      posterUrl,
      isAnimated: false,
      hasVerifiedAnimation,
      shouldConserveData: true,
      preloadStrategy: 'none',
      fallbackReason: 'save_data',
      asset,
    };
  }

  if (effectiveType === 'gif') {
    return {
      mode: 'gif',
      src: effectiveUrl,
      posterUrl,
      isAnimated: true,
      hasVerifiedAnimation: true,
      shouldConserveData: false,
      preloadStrategy: 'metadata',
      fallbackReason: 'none',
      asset,
    };
  }

  return {
    mode: 'video',
    src: effectiveUrl,
    posterUrl,
    isAnimated: true,
    hasVerifiedAnimation: true,
    shouldConserveData: false,
    preloadStrategy: 'metadata',
    fallbackReason: 'none',
    asset,
  };
}

export interface ExerciseMuscleAnatomyResult {
  primaryZones: AnatomyZoneId[];
  secondaryZones: AnatomyZoneId[];
  preferredView: 'front' | 'back' | 'both';
  primaryLabels: string[];
  secondaryLabels: string[];
}

export function getExerciseMuscleMap(
  exercise: ExerciseDefinition
): ExerciseMuscleAnatomyResult {
  const asset = getExerciseMediaAsset(exercise);
  return {
    primaryZones: asset.anatomy.primaryZones,
    secondaryZones: asset.anatomy.secondaryZones,
    preferredView: asset.anatomy.preferredView,
    primaryLabels: exercise.primaryMuscles,
    secondaryLabels: exercise.secondaryMuscles,
  };
}
