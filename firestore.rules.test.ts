import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('firestore.rules and firebase-blueprint.json enforce Eight Pillars and Dirty Dozen invariants', () => {
  const rules = fs.readFileSync('firestore.rules', 'utf8');
  const blueprint = JSON.parse(fs.readFileSync('firebase-blueprint.json', 'utf8'));

  // 1. Default deny catch-all
  assert.ok(rules.includes('match /{document=**}'));
  assert.ok(rules.includes('allow read, write: if false;'));

  // 2. Verified email & auth enforcement
  assert.ok(rules.includes('request.auth.token.email_verified == true'));

  // 3. ID Poisoning Regex Guard matching blueprint
  const idPattern = blueprint.entities.UserProfile.properties.userId.pattern;
  assert.ok(rules.includes(idPattern.replace('\\-', '\\\\-')));

  // 4. Master Gate parent lookup for subcollections
  assert.ok(rules.includes('parentUserExists(userId)'));

  // 5. Strict key validation (Anti-Shadow-Field)
  assert.ok(rules.includes('data.keys().hasAll('));
  assert.ok(rules.includes('data.keys().hasOnly('));
  assert.ok(rules.includes('affectedKeys().hasOnly('));

  // 6. Temporal integrity & immutability
  assert.ok(rules.includes('incoming().createdAt == request.time'));
  assert.ok(rules.includes('incoming().updatedAt == request.time'));
  assert.ok(rules.includes('incoming().userId == existing().userId'));
});
