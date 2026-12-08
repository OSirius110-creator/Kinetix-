import test from 'node:test';
import assert from 'node:assert/strict';
import { BASE_EXERCISE_LIBRARY, EXERCISE_LIBRARY } from '../data/exercises';
import { EXPANDED_EXERCISE_DEFINITIONS } from '../data/exercisesExpanded';
import {
  EXERCISE_MEDIA_CATALOG,
  VERIFIED_MEDIA_CATALOG,
  getExerciseMediaAsset,
} from '../data/exerciseMediaCatalog';
import {
  getExerciseMuscleMap,
  resolveExercisePlaybackSource,
} from './exerciseMedia';

test('Expanded catalog merges cleanly with base library (16 + 109 = 125 unique exercises)', () => {
  assert.equal(BASE_EXERCISE_LIBRARY.length, 16);
  assert.equal(EXPANDED_EXERCISE_DEFINITIONS.length, 109);
  assert.equal(EXERCISE_LIBRARY.length, 125);

  const uniqueIds = new Set(EXERCISE_LIBRARY.map((e) => e.id));
  assert.equal(uniqueIds.size, EXERCISE_LIBRARY.length);
});

test('Every exercise in EXERCISE_LIBRARY has a unique entry in VERIFIED_MEDIA_CATALOG', () => {
  for (const ex of EXERCISE_LIBRARY) {
    const asset = VERIFIED_MEDIA_CATALOG[ex.id];
    assert.ok(asset, `Missing media catalog entry for ${ex.id}`);
    assert.equal(asset.exerciseId, ex.id);
    assert.ok(asset.resourceId.length > 0);
  }
});

test('All 109 newly added exercises have verified movement-exact animated demonstrations with zero URL reuse', () => {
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

  for (const newEx of EXPANDED_EXERCISE_DEFINITIONS) {
    const asset = getExerciseMediaAsset(newEx);
    assert.equal(asset.verifiedForMovement, true, `New exercise ${newEx.id} lacks verified animation`);
    assert.ok(asset.mediaUrl && asset.mediaUrl.startsWith('https://'), `Invalid URL for ${newEx.id}`);
  }

  // 14 verified base + 109 verified expanded = 123 unique animated demonstrations
  assert.equal(seenUrls.size, 123);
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

test('Anatomical muscle mapper highlights faithful target zones including posterior calves (gemelos)', () => {
  const bench = EXERCISE_LIBRARY.find((e) => e.id === 'press-banca-plano-barra')!;
  const benchMap = getExerciseMuscleMap(bench);
  assert.ok(benchMap.primaryZones.includes('pectoral_esternal'));
  assert.equal(benchMap.primaryZones.includes('isquiosurales'), false);

  const rdl = EXERCISE_LIBRARY.find((e) => e.id === 'peso-muerto-rumano')!;
  const rdlMap = getExerciseMuscleMap(rdl);
  assert.ok(rdlMap.primaryZones.includes('isquiosurales'));
  assert.ok(rdlMap.primaryZones.includes('gluteo_mayor'));
  assert.equal(rdlMap.preferredView, 'back');

  const calfEx = EXERCISE_LIBRARY.find(
    (e) => e.muscleGroup === 'Piernas' && getExerciseMediaAsset(e).anatomy.primaryZones.includes('gemelos')
  );
  assert.ok(calfEx, 'Expected at least one expanded calf exercise mapped to gemelos');
  assert.ok(getExerciseMuscleMap(calfEx).primaryZones.includes('gemelos'));
});
