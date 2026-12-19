# Spesifikasi Keamanan Firestore — Rumah Kenangan

## 1. Data Invariants
1. Semua operasi baca/tulis pada `/albums/{albumId}` dan `/photos/{photoId}` wajib terautentikasi (`request.auth != null`) dengan email terverifikasi (`request.auth.token.email_verified == true`).
2. Setiap dokumen `Album` dan `Photo` terikat secara ketat pada `ownerId == request.auth.uid`. `ownerId`, `id`, dan `createdAt` bersifat *immutable* (tidak dapat diubah setelah pembuatan).
3. Tidak ada pengguna lain yang dapat membaca, mendaftar (`list`), mengubah, atau menghapus album maupun foto milik pengguna lain.
4. `Photo.albumId` apabila tidak kosong wajib merujuk pada dokumen `/albums/{albumId}` yang benar-benar ada dan dimiliki oleh `request.auth.uid`.
5. `imageUrl` hanya mengizinkan path media server `/api/media/<uuid>.<ext>` atau URL `https://` yang aman (menolak `javascript:`, `data:`, `svg`).
6. Setiap timestamp (`createdAt`, `updatedAt`) wajib sama persis dengan `request.time`.
7. Semua field string memiliki batas panjang (`size()`) ketat dan `id` hanya mengizinkan `^[a-zA-Z0-9_\-]+$`.
8. Tidak ada field bayangan (*shadow fields*): `create` menggunakan `keys().hasAll(...) && keys().hasOnly(...)` dan setiap cabang `update` menggunakan `diff(existing()).affectedKeys().hasOnly(...)`.

## 2. "Dirty Dozen" Payloads (Wajib `PERMISSION_DENIED`)
1. **Unauthenticated List**: `LIST /photos` tanpa token login.
2. **Unverified Email Write**: `CREATE /albums/alb-1` dengan `email_verified: false`.
3. **Identity Spoofing on Create**: `CREATE /photos/p-1` dengan `ownerId: "victim-uid"` sementara `auth.uid == "attacker-uid"`.
4. **Shadow Field Injection**: `CREATE /albums/alb-1` dengan tambahan field `isAdmin: true`.
5. **Cross-Tenant Read**: `GET /photos/p-victim` oleh `attacker-uid`.
6. **Cross-Tenant Update**: `UPDATE /photos/p-victim` mengubah `title` oleh `attacker-uid`.
7. **Orphan Album Reference**: `CREATE /photos/p-2` dengan `albumId: "album-tidak-ada"`.
8. **Cross-Tenant Album Link**: `CREATE /photos/p-3` dengan `albumId` milik pengguna lain.
9. **Owner Transfer Attempt**: `UPDATE /photos/p-1` mencoba mengubah `ownerId`.
10. **Malicious imageUrl (XSS/SVG)**: `CREATE /photos/p-4` dengan `imageUrl: "javascript:alert(1)"` atau `mimeType: "image/svg+xml"`.
11. **Oversized String / Value Poisoning**: `UPDATE /photos/p-1` dengan `title` sepanjang 5000 karakter atau tipe `boolean`.
12. **Client-Spoofed Timestamp**: `CREATE /albums/alb-2` dengan `createdAt` mundur 1 tahun (tidak sama dengan `request.time`).
