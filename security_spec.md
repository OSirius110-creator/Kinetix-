# Security Specification — KINETIX AI Firestore Rules

## 1. Data Invariants
1. **Identity Isolation**: Every `/users/{userId}` document and subcollection document (`workouts`, `measurements`) is strictly private to the authenticated owner (`request.auth.uid == userId`) with `request.auth.token.email_verified == true`.
2. **Master Gate Relational Integrity**: Subcollection documents (`/users/{userId}/workouts/{workoutId}` and `/users/{userId}/measurements/{measurementId}`) cannot be created or accessed unless the parent `/users/{userId}` document exists and belongs to `request.auth.uid`.
3. **Strict Schema & Size Enforcements**: Every string field enforces `.size() <= maxLength` and regex pattern matching on IDs (`^[a-zA-Z0-9_\-]+$`) matching `firebase-blueprint.json`.
4. **Temporal & Immutable Fields**: `createdAt` must equal `request.time` on creation and remain immutable on update; `updatedAt` must equal `request.time` on updates; `userId` is immutable.
5. **Terminal State Locking**: Once a `WorkoutSession` is created with `status` in `['completed', 'skipped']`, it is locked against further state mutations.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection**: `UserProfile` creation containing an unallowed field `"isAdmin": true`.
2. **Identity Spoofing**: Creating `/users/victim_123` while authenticated as `attacker_456`.
3. **Unverified Email Write**: Writing to `/users/user_123` when `request.auth.token.email_verified == false`.
4. **ID Poisoning Attack**: Document ID containing invalid characters or length > 128 (`"../admin$%"`).
5. **String Overflow (Denial of Wallet)**: `name` field with 500 characters (exceeds `maxLength: 100`).
6. **Client Timestamp Forgery**: Setting `createdAt` to a past timestamp instead of `request.time`.
7. **Orphaned Subcollection Write**: Creating `/users/user_123/workouts/w_1` when `/users/user_123` does not exist.
8. **Cross-Tenant List Scraping**: Querying `/users/victim_123/workouts` as `attacker_456`.
9. **Immutable Field Mutation**: Updating `userId` or `createdAt` on `/users/user_123`.
10. **Value Poisoning on Update**: Updating `currentWeightKg` with a string `"heavy"` instead of a valid number.
11. **Invalid Enum Injection**: Setting `experienceLevel` to `"olympian"` (not in `["principiante", "intermedio", "avanzado"]`).
12. **Terminal Session Mutation**: Attempting to update a completed `WorkoutSession`.
