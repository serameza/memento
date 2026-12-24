#!/bin/sh
# Starts Memento: waits for PostgreSQL, saves the database, applies the migrations, starts the server.
# When a step fails the container stops. It never runs `prisma db push`, which could drop data.

set -e

BACKUP_DIR="/app/data/backups"
MAX_BACKUPS=5
DB_WAIT_RETRIES=30
DB_WAIT_INTERVAL=2
MIGRATE_TIMEOUT=120

# --- Logging ---
log()  { echo "[$(date '+%Y-%m-%d %H:%M:%S')] [entrypoint] $*"; }
err()  { echo "[$(date '+%Y-%m-%d %H:%M:%S')] [entrypoint] ERROR: $*" >&2; }

case "${DATABASE_URL:-}" in
  postgres://*|postgresql://*) ;;
  *) err "DATABASE_URL must be a PostgreSQL address (postgresql://user:password@host:5432/database)."; exit 1 ;;
esac

# --- Ensure data directories exist ---
mkdir -p "$BACKUP_DIR" 2>/dev/null || true
mkdir -p /app/data/uploads/notes 2>/dev/null || true

# --- Wait for the database ---
log "Waiting for the database..."
i=0
until node -e "
  const { hostname, port } = new URL(process.env.DATABASE_URL);
  const socket = require('net').createConnection(Number(port || 5432), hostname, () => process.exit(0));
  socket.setTimeout(3000, () => process.exit(1));
  socket.on('error', () => process.exit(1));
" 2>/dev/null; do
  i=$((i + 1))
  if [ "$i" -ge "$DB_WAIT_RETRIES" ]; then
    err "Database unreachable after $((DB_WAIT_RETRIES * DB_WAIT_INTERVAL)) seconds."
    exit 1
  fi
  sleep "$DB_WAIT_INTERVAL"
done

# --- Save the database before migrating ---
if [ "${SKIP_PREMIGRATE_BACKUP:-0}" != "1" ]; then
  if ! command -v pg_dump >/dev/null 2>&1; then
    err "pg_dump not found: refusing to migrate without a backup (set SKIP_PREMIGRATE_BACKUP=1 to bypass)."
    exit 1
  fi
  ts=$(date '+%Y%m%d_%H%M%S')
  backup_sql="$BACKUP_DIR/pre_migrate_${ts}.sql"
  log "Creating backup: ${backup_sql}.gz ($(pg_dump --version))"
  # Prisma URLs may carry ?schema=public, which libpq rejects.
  if pg_dump --no-owner --no-privileges --format=plain "${DATABASE_URL%%\?*}" > "$backup_sql" && gzip "$backup_sql"; then
    size=$(du -h "${backup_sql}.gz" | cut -f1)
    log "Backup OK ($size)"
  else
    rm -f "$backup_sql" "${backup_sql}.gz"
    err "pg_dump failed: refusing to migrate without a backup (check client/server versions, or set SKIP_PREMIGRATE_BACKUP=1)."
    exit 1
  fi
fi

# --- Cleanup old backups ---
count=$(ls -1 "$BACKUP_DIR"/pre_migrate_* 2>/dev/null | wc -l)
if [ "$count" -gt "$MAX_BACKUPS" ]; then
  to_remove=$((count - MAX_BACKUPS))
  log "Cleaning up $to_remove old backup(s)..."
  ls -1t "$BACKUP_DIR"/pre_migrate_* 2>/dev/null | tail -n "$to_remove" | xargs rm -f
fi

# --- Migrate ---
PRISMA="node ./node_modules/prisma/build/index.js"

log "Running database migrations..."

if timeout "$MIGRATE_TIMEOUT" $PRISMA migrate deploy 2>&1; then
  log "Migrations applied successfully."
else
  migrate_exit=$?
  err "prisma migrate deploy failed (exit $migrate_exit). Stopping: no automatic schema sync."
  err "Fix it by hand, without losing data:"
  err "  1. $PRISMA migrate status"
  err "  2. $PRISMA migrate resolve --applied <migration_already_in_db>"
  err "  3. $PRISMA migrate deploy"
  err "Backup taken before this attempt: $BACKUP_DIR"
  exit 1
fi

# --- Scheduled tasks (agents, reminders, trash) ---
# The scheduler and the server share this environment, so a random secret for this container is enough.
if [ -z "${CRON_SECRET:-}" ]; then
  CRON_SECRET="$(node -e "process.stdout.write(require('crypto').randomBytes(32).toString('hex'))")"
  export CRON_SECRET
  log "CRON_SECRET is not set: using a random one for this container."
fi

if [ "${CRON_SCHEDULER:-shell}" = "worker" ]; then
  log "Scheduled tasks run in the background worker."
else
  node scripts/scheduler.mjs &
fi

# --- Listening address ---
# "::" takes IPv4 and IPv6 together. Kept only when it answers in IPv4 too: a system without IPv6 stays on 0.0.0.0.
if [ "${HOSTNAME:-}" = "0.0.0.0" ] && node -e "
  const net = require('net');
  setTimeout(() => process.exit(1), 3000);
  const server = net.createServer().on('error', () => process.exit(1));
  server.listen(0, '::', () => {
    net.createConnection(server.address().port, '127.0.0.1', () => process.exit(0)).on('error', () => process.exit(1));
  });
" 2>/dev/null; then
  export HOSTNAME="::"
fi

# --- Start server ---
log "Starting server..."
exec node server.js
