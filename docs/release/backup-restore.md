# Backup and Restore Drill (T-142)

## Automated Daily Backups
- Production PostgreSQL runs on Supabase-managed PostgreSQL with daily automated backups enabled.
- Point-in-Time Recovery (PITR) should be enabled before production launch for sub-day recovery granularity.

## Restore Drill Procedure (Staging)
1. Provision a fresh staging PostgreSQL database.
2. Restore the latest daily snapshot into the staging database.
3. Verify schema & migration state:
   ```bash
   cd server
   npx prisma migrate status
   ```
4. Run smoke queries verifying row counts across `User`, `Listing`, `BookRequest`, `BookClub`, `Conversation`, and `Message`.
5. Start the Express API against the restored staging database and verify `/health` and read endpoints.
6. Document drill date, restore duration, and any discrepancies.
