import test from 'node:test';
import assert from 'node:assert/strict';
import { EXERCISE_LIBRARY } from '../data/exercises';
import { EXERCISE_MEDIA_CATALOG, getExerciseMediaAsset } from '../data/exerciseMediaCatalog';
import {
  getExerciseMuscleMap,
  resolveExercisePlaybackSource,
} from './exerciseMedia';

test('Every exercise in EXERCISE_LIBRARY has a unique entry in EXERCISE_MEDIA_CATALOG', () => {
  for (const ex of EXERCISE_LIBRARY) {
    const asset = EXERCISE_MEDIA_CATALOG[ex.id];
    assert.ok(asset, `Missing media catalog entry for ${ex.id}`);
    assert.equal(asset.exerciseId, ex.id);
    assert.ok(asset.resourceId.length > 0);
  }
});

test('Verified animated media URLs are strictly 1-to-1 with zero reuse across distinct exercises', () => {
  const seenUrls = new Map<string, string>();
  const seenResourceIds = new Set<string>();

  for (const ex of EXERCISE_LIBRARY) {
    const asset = getExerciseMediaAsset(ex);
    assert.equal(
      seenResourceIds.has(asset.resourceId),
      false,
      `Duplicate resourceId ${asset.resourceId} found for ${ex.id}`
    );
    seenResourceIds.add(asset.resourceId);

    if (asset.verifiedForMovement && asset.mediaUrl) {
      assert.equal(
        seenUrls.has(asset.mediaUrl),
        false,
        `Media URL reused between ${seenUrls.get(asset.mediaUrl)} and ${ex.id}: ${asset.mediaUrl}`
      );
      seenUrls.set(asset.mediaUrl, ex.id);
      assert.ok(asset.licenseName.length > 0, `Missing licenseName for ${ex.id}`);
      assert.ok(asset.attributionText.length > 0, `Missing attributionText for ${ex.id}`);
    }
  }

  // Verify expected verified real animated demonstrations count (14 verified, 2 honest fallbacks)
  assert.equal(seenUrls.size, 14);
});

test('Leg exercises (Squat, RDL, Bulgarian Split Squat, Hip Thrust) each have distinct videos', () => {
  const ids = [
    'sentadilla-trasera-barra',
    'peso-muerto-rumano',
    'sentadilla-bulgara-mancuernas',
    'hip-thrust-barra-banco',
  ];
  const urls = ids.map((id) => EXERCISE_MEDIA_CATALOG[id].mediaUrl);
  assert.equal(new Set(urls.filter(Boolean)).size, 4);
});

test('Offline, stream error, and saveData gracefully resolve to local static fallback without empty src', () => {
  const squat = EXERCISE_LIBRARY.find((e) => e.id === 'sentadilla-trasera-barra')!;

  const online = resolveExercisePlaybackSource(squat, { isOnline: true });
  assert.equal(online.mode, 'video');
  assert.equal(online.isAnimated, true);
  assert.ok(online.src.startsWith('https://wger.de/media/'));

  const offline = resolveExercisePlaybackSource(squat, { isOnline: false });
  assert.equal(offline.mode, 'static_fallback');
  assert.equal(offline.isAnimated, false);
  assert.equal(offline.fallbackReason, 'offline');
  assert.equal(offline.src, squat.imageUrl);

  const failed = resolveExercisePlaybackSource(squat, { isOnline: true, mediaFailed: true });
  assert.equal(failed.mode, 'static_fallback');
  assert.equal(failed.fallbackReason, 'stream_error');
  assert.equal(failed.src, squat.imageUrl);

  const saveData = resolveExercisePlaybackSource(squat, { isOnline: true, saveData: true });
  assert.equal(saveData.mode, 'static_fallback');
  assert.equal(saveData.fallbackReason, 'save_data');
  assert.equal(saveData.src, squat.imageUrl);
});

test('Exercises without verified external animation honestly stay static_fallback', () => {
  const gluteBridge = EXERCISE_LIBRARY.find((e) => e.id === 'puente-gluteos-suelo')!;
  const plank = EXERCISE_LIBRARY.find((e) => e.id === 'plancha-isometrica-core')!;

  for (const ex of [gluteBridge, plank]) {
    const resolved = resolveExercisePlaybackSource(ex, { isOnline: true });
    assert.equal(resolved.hasVerifiedAnimation, false);
    assert.equal(resolved.mode, 'static_fallback');
    assert.equal(resolved.fallbackReason, 'no_verified_resource');
    assert.equal(resolved.src, ex.imageUrl);
  }
});

test('Anatomical muscle mapper stays faithful to each exercise muscle group', () => {
  const bench = EXERCISE_LIBRARY.find((e) => e.id === 'press-banca-plano-barra')!;
  const benchMap = getExerciseMuscleMap(bench);
  assert.ok(benchMap.primaryZones.includes('pectoral_esternal'));
  assert.equal(benchMap.primaryZones.includes('isquiosurales'), false);

  const rdl = EXERCISE_LIBRARY.find((e) => e.id === 'peso-muerto-rumano')!;
  const rdlMap = getExerciseMuscleMap(rdl);
  assert.ok(rdlMap.primaryZones.includes('isquiosurales'));
  assert.ok(rdlMap.primaryZones.includes('gluteo_mayor'));
  assert.equal(rdlMap.preferredView, 'back');
});
