import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AFFECTED_ACCOUNT_DATA_CATEGORIES,
  ACCOUNT_BASE_STORAGE_KEYS,
  createBlankAccountState,
  getAccountScopedStorageKey,
  purgeAccountStorageKeys,
  StorageLike,
  validateDeletionVerification,
  validateRegistrationInput,
} from './accountEngine';

function createMemoryStorage(): StorageLike & { dump(): Record<string, string> } {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    getItem(k: string) {
      return map.has(k) ? map.get(k)! : null;
    },
    setItem(k: string, v: string) {
      map.set(k, v);
    },
    removeItem(k: string) {
      map.delete(k);
    },
    dump() {
      return Object.fromEntries(map.entries());
    },
  };
}

test('AFFECTED_ACCOUNT_DATA_CATEGORIES lists all 13 required deletion categories', () => {
  assert.equal(AFFECTED_ACCOUNT_DATA_CATEGORIES.length, 13);
  assert.ok(AFFECTED_ACCOUNT_DATA_CATEGORIES.includes('Datos personales'));
  assert.ok(AFFECTED_ACCOUNT_DATA_CATEGORIES.includes('Fotografías de progreso'));
  assert.ok(AFFECTED_ACCOUNT_DATA_CATEGORIES.includes('Historial nutricional'));
  assert.ok(AFFECTED_ACCOUNT_DATA_CATEGORIES.includes('Información personalizada de la IA'));
});

test('validateRegistrationInput validates name, email, password strength and confirmation match', () => {
  assert.equal(
    validateRegistrationInput({
      name: 'A',
      email: 'carlos@kinetix.ai',
      password: 'Password123',
      confirmPassword: 'Password123',
    }).valid,
    false
  );

  assert.equal(
    validateRegistrationInput({
      name: 'Carlos Mendoza',
      email: 'correo-invalido',
      password: 'Password123',
      confirmPassword: 'Password123',
    }).valid,
    false
  );

  assert.equal(
    validateRegistrationInput({
      name: 'Carlos Mendoza',
      email: 'carlos@kinetix.ai',
      password: 'short',
      confirmPassword: 'short',
    }).valid,
    false
  );

  assert.equal(
    validateRegistrationInput({
      name: 'Carlos Mendoza',
      email: 'carlos@kinetix.ai',
      password: 'Password123',
      confirmPassword: 'Password999',
    }).valid,
    false
  );

  const validRes = validateRegistrationInput({
    name: 'Elena Vargas',
    email: 'elena@kinetix.ai',
    password: 'StrongPassword2026',
    confirmPassword: 'StrongPassword2026',
  });
  assert.equal(validRes.valid, true);
});

test('validateDeletionVerification requires ELIMINAR phrase and password for email_password accounts', () => {
  assert.equal(
    validateDeletionVerification({
      authMethod: 'email_password',
      passwordInput: 'StrongPassword2026',
      confirmationPhrase: 'BORRAR',
    }).valid,
    false
  );

  assert.equal(
    validateDeletionVerification({
      authMethod: 'email_password',
      passwordInput: '',
      confirmationPhrase: 'ELIMINAR',
    }).valid,
    false
  );

  assert.equal(
    validateDeletionVerification({
      authMethod: 'email_password',
      passwordInput: 'StrongPassword2026',
      confirmationPhrase: 'eliminar',
    }).valid,
    true
  );
});

test('createBlankAccountState creates a 100% clean zero-carryover account state', () => {
  const state = createBlankAccountState('acc_new_01', 'Elena Vargas', 'elena@kinetix.ai');

  assert.equal(state.userId, 'acc_new_01');
  assert.equal(state.assessment.name, 'Elena Vargas');
  assert.equal(state.email, 'elena@kinetix.ai');
  assert.equal(state.hasCompletedOnboarding, false);

  // Zero workouts, zero photos, zero measurements, zero nutrition logs
  assert.equal(state.sessions.length, 0);
  assert.equal(state.measurements.length, 0);
  assert.equal(state.photos.length, 0);
  assert.equal(state.foodLogs.length, 0);
  assert.equal(state.hydrationLogs.length, 0);
  assert.equal(state.customFoods.length, 0);
});

test('purgeAccountStorageKeys removes all scoped and legacy keys for deleted account without touching other accounts', () => {
  const storage = createMemoryStorage();
  const accA = 'acc_111';
  const accB = 'acc_222';

  storage.setItem(ACCOUNT_BASE_STORAGE_KEYS.ASSESSMENT, '{"legacy":true}');
  storage.setItem(getAccountScopedStorageKey(ACCOUNT_BASE_STORAGE_KEYS.SESSIONS, accA), '[1,2]');
  storage.setItem(getAccountScopedStorageKey(ACCOUNT_BASE_STORAGE_KEYS.PHOTOS, accA), '[3]');
  storage.setItem(getAccountScopedStorageKey(ACCOUNT_BASE_STORAGE_KEYS.SESSIONS, accB), '[99]');

  purgeAccountStorageKeys(storage, accA);

  assert.equal(storage.getItem(ACCOUNT_BASE_STORAGE_KEYS.ASSESSMENT), null);
  assert.equal(
    storage.getItem(getAccountScopedStorageKey(ACCOUNT_BASE_STORAGE_KEYS.SESSIONS, accA)),
    null
  );
  assert.equal(
    storage.getItem(getAccountScopedStorageKey(ACCOUNT_BASE_STORAGE_KEYS.PHOTOS, accA)),
    null
  );
  // Account B data remains intact and isolated
  assert.equal(
    storage.getItem(getAccountScopedStorageKey(ACCOUNT_BASE_STORAGE_KEYS.SESSIONS, accB)),
    '[99]'
  );
});
