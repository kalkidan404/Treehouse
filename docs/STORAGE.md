# Supabase Storage Configuration (T-029)

Treehouse accesses Supabase Storage **exclusively through the Express API** using the server-side `SUPABASE_SERVICE_ROLE_KEY`. Browser clients never receive the service-role key or upload directly to Storage.

## Required Buckets

| Bucket | Env Variable | Visibility | Contents |
|---|---|---|---|
| `treehouse-public` | `SUPABASE_PUBLIC_BUCKET` | Public read | User avatars (`avatars/...`), listing images (`listings/...`), public club covers (`clubs/public/...`) |
| `treehouse-private` | `SUPABASE_PRIVATE_BUCKET` | Private (signed URLs only) | Private club covers (`clubs/private/...`) |

## Access & Processing Rules

1. **Upload validation & sanitization (`server/src/lib/images.ts`):**
   - Accepts JPEG, PNG, and WebP up to 5 MB per file (verified by file bytes, not just extension).
   - Re-encodes to WebP and strips EXIF/location metadata before uploading to Storage.
2. **Public bucket (`treehouse-public`):**
   - Public `SELECT` on objects so `<img src="...">` URLs load directly.
   - `INSERT`, `UPDATE`, and `DELETE` restricted to `service_role` (Express API only).
3. **Private bucket (`treehouse-private`):**
   - No public `SELECT`. All `SELECT`, `INSERT`, `UPDATE`, and `DELETE` restricted to `service_role`.
   - Express generates short-lived signed URLs (`createSignedUrl(..., 600)`) only after verifying active club membership.
4. **Visibility transitions (`server/src/services/club.service.ts`):**
   - Changing a club between `PUBLIC` and `PRIVATE` copies the cover to the target bucket before DB commit, cleans up staged copies on rollback, and deletes the old object only after commit.
