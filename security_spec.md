# Security Specification — CBT Asesmen Sekolah

## 1. Data Invariants
1. **Admin Authority**: Only bootstrapped admin (`riki363@guru.smk.belajar.id` with `email_verified == true`) or UIDs explicitly listed in `/admins/{uid}` have full administrative access. Users cannot self-promote to Admin.
2. **Teacher PIN Binding**: A user can only register `/teachers/{uid}` if their `pinHash` matches an existing `/panel_pins/{pinHash}` document created by an Admin, and `izinGambar` must match that document.
3. **Package Ownership Isolation**: A Teacher (`isTeacher()`) can only read/list/create/update/delete `/paket/{kodePaket}` and `/soal/{soalId}` where `ownerUid == request.auth.uid`, and `ownerUid` is immutable after creation.
4. **Question List Protection**: Students cannot list `/soal` unless they possess an active exam session `/sesi_aktif/$(request.auth.uid + '_' + kodePaket)`.
5. **Immutable Exam Results**: `/hasil/{hasilId}` is strictly create-once by the verified student (`uid == request.auth.uid`, `createdAt == request.time`), cannot be updated by anyone, and can only be deleted by Admin.
6. **No Blanket List Scraping**: `/settings`, `/panel_pins`, `/guru`, `/siswa`, and `/paket_tokens` deny unauthorized `list` access.
7. **Strict Keys & Types**: Every `create` and `update` enforces `hasAll` + `hasOnly` + string `.size()` limits + `isValidId()` + `request.time` server timestamps.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read/write to any collection (`request.auth == null`).
2. Unverified email trying to write `/hasil/26020_PKT-100001` (`email_verified == false`).
3. Student trying to self-register `/admins/{uid}` (`isAdmin()` false).
4. Student trying to self-register `/teachers/{uid}` with a fabricated `pinHash` not in `/panel_pins`.
5. Teacher trying to set `izinGambar: true` when `/panel_pins/{pinHash}.izinGambar == false`.
6. Teacher A trying to update/delete Teacher B's `/paket/{kodePaket}` (`ownerUid != request.auth.uid`).
7. Teacher trying to change `ownerUid` on an existing `/paket` or `/soal` (immutability check).
8. Student trying to list `/soal` without an active `/sesi_aktif` document.
9. Student trying to list `/guru` (containing PINs) or `/siswa` (all student PII).
10. Client injecting a shadow/ghost field `{ ..., isVerified: true }` on `/hasil` or `/sesi_aktif` create.
11. Client injecting a 1MB string into document ID or `nama` field (`isValidId` / `.size()` guard).
12. Student trying to update `/hasil/{hasilId}` to alter `nilai` after submission (`allow update: if false`).
