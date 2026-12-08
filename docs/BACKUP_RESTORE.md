# Hello Campus — Database Backup & Restore Procedure

Covers Neon PostgreSQL automated logical backups via `pg_dump` and safe verification against a non-production staging/test database.

> **Security Rule:** Never print, echo, log, or commit `DATABASE_URL` or `DIRECT_URL` connection strings. Always pass credentials through environment variables (`PG*` or `DIRECT_URL` inside CI/cron secrets).

---

## 1. Automated Backup Script (`backend/scripts/backup-db.sh`)

- Uses PostgreSQL custom format (`--format=custom --compress=9 --no-owner --no-acl`) against `DIRECT_URL` (falling back to `DATABASE_URL`) so Neon connection pooler idle timeouts are avoided.
- Never prints connection URLs, hostnames, or credentials in stdout or stderr.
- Retains backups in `./backups` (or `BACKUP_DIR`) with `BACKUP_RETENTION_DAYS` cleanup (default `14` days).

```bash
# Prerequisites: PostgreSQL client tools >= 16 (pg_dump, pg_restore)
export DIRECT_URL="postgres://<USER>:<PASSWORD>@<DIRECT_HOST>/<DB>?sslmode=require"
bash backend/scripts/backup-db.sh
```

---

## 2. Recommended Schedule

| Environment | Frequency | Retention | Storage Location |
| :--- | :--- | :--- | :--- |
| Pilot Production (Neon) | Daily `02:00 UTC` via GitHub Actions / Render Cron | 14 days rolling + Neon Point-in-Time Restore (verify current plan window) | Private encrypted bucket (Cloudflare R2 private bucket, Block Public Access) |
| Pre-Migration Snapshot | Before every `prisma migrate deploy` | Until migration verified + 7 days | Pre-release artifact bucket |

Example cron entry (server/CI runner with `DIRECT_URL` injected securely):

```cron
0 2 * * * /opt/hello-campus/backend/scripts/backup-db.sh >> /var/log/hello-campus-backup.log 2>&1
```

---

## 3. Restore Test Procedure (Monthly & Pre-Pilot Drill)

Never run a restore drill against the live production database. Always restore into an isolated temporary Neon branch or local PostgreSQL database.

1. **Create a clean target database** (or temporary Neon branch):
   ```bash
   export RESTORE_DATABASE_URL="postgres://<USER>:<PASSWORD>@<NON_PROD_HOST>/hello_campus_restore_test?sslmode=require"
   ```
2. **Verify dump archive integrity (metadata check without restoring):**
   ```bash
   pg_restore --list ./backups/hello-campus-YYYYMMDD-HHMMSS.dump | head -n 40
   ```
3. **Restore into the isolated target database:**
   ```bash
   pg_restore --clean --if-exists --no-owner --no-acl --exit-on-error --dbname="$RESTORE_DATABASE_URL" ./backups/hello-campus-YYYYMMDD-HHMMSS.dump
   ```
4. **Verify row counts and schema migrations cleanly:**
   ```bash
   psql "$RESTORE_DATABASE_URL" -c "SELECT COUNT(*) AS users FROM users; SELECT COUNT(*) AS timetables FROM timetables; SELECT migration_name FROM _prisma_migrations ORDER BY finished_at DESC LIMIT 5;"
   ```
5. **Tear down the temporary restore branch/database** after recording pass date and row counts in release notes.
