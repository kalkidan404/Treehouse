# Rollback Plan (T-143)

## Application Rollback (Client & Express API)
1. Revert to the previous known-good deployment artifact/tag in the hosting provider (static web host for `client/dist`, Node host for `server/dist`).
2. Verify `/health` returns `200 OK` and check error rates/logs.

## Database Rollback
- **Additive migrations:** Prefer keeping additive columns/tables in place while rolling back application code.
- **Breaking migrations:** Never edit an already-applied migration. Restore from the pre-deploy PostgreSQL snapshot/PITR timestamp taken immediately before the release, or ship a forward-fix migration.

## Post-Rollback Verification
- Confirm `npm run verify` passes on the rolled-back tag.
- Verify authentication (`/api/v1/auth/refresh`), discovery (`/api/v1/discovery`), and realtime Socket.IO connections.
