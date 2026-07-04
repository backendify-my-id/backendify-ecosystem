---
name: "refactor-cleaner"
description: "Picu skill ini jika user meminta memfaktorkan ulang kode (refactoring), optimasi performa, membersihkan dead code, atau modularisasi fungsi."
---

# Refactor Cleaner Skill

Skill ini bertugas memandu pembersihan, optimalisasi, dan penyederhanaan basis kode.

## Aturan Utama:
1. Terapkan prinsip SOLID dan DRY (Don't Repeat Yourself).
2. Bersihkan kode mati (*dead code*), import yang tidak terpakai, dan komentar TODO yang sudah usang.
3. Selalu pertahankan integritas fungsionalitas utama (jalankan tes regresi) setelah melakukan pemfaktoran ulang.
4. Jangan merusak dokumentasi API atau struktur router yang sudah disepakati.
