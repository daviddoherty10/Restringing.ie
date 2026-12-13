#!/bin/sh
set -eu
cd "$(dirname "$0")/.."

for command in docker go goose python3; do
  command -v "$command" >/dev/null
done

scratch=$(mktemp -d)
source_db=
restored_db=
cleanup() {
  if [ -n "$restored_db" ]; then docker rm -fv "$restored_db" >/dev/null; fi
  if [ -n "$source_db" ]; then docker rm -fv "$source_db" >/dev/null; fi
  rm -f "$scratch/preview.dump" "$scratch/source.txt" "$scratch/restored.txt" \
    "$scratch/api" "$scratch/preview" "$scratch/api.log"
  rmdir "$scratch"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
umask 077

database=restringing_preview
user=restringing_preview
password=preview_local_only

start_database() {
  docker run --detach --publish 127.0.0.1::5432 \
    --env POSTGRES_DB="$database" --env POSTGRES_USER="$user" \
    --env POSTGRES_PASSWORD="$password" postgres:17
}

database_url() {
  port=$(docker port "$1" 5432/tcp)
  printf 'postgres://%s:%s@%s/%s?sslmode=disable\n' "$user" "$password" "$port" "$database"
}

wait_for_database() {
  for attempt in $(seq 1 30); do
    if docker exec "$1" pg_isready -q -h 127.0.0.1 -U "$user" -d "$database"; then return; fi
    sleep 1
  done
  echo 'The disposable PostgreSQL container did not become ready.' >&2
  return 1
}

sql() {
  docker exec -i "$1" psql -X -qAt -v ON_ERROR_STOP=1 -U "$user" -d "$database"
}

snapshot() {
  for table in goose_db_version orders order_status_events inventory_lots inventory_reservations inventory_movements string_variants business_images; do
    sql "$1" <<SQL
SELECT '$table', count(*), md5(COALESCE(string_agg(row_data, E'\\n' ORDER BY row_data), ''))
FROM (SELECT to_jsonb(t)::text AS row_data FROM $table AS t) AS rows;
SQL
  done

  sql "$1" <<'SQL'
SELECT 'string variant photos', count(*) FROM string_variants WHERE photo IS NOT NULL;
SQL
}

source_db=$(start_database)
wait_for_database "$source_db"
source_url=$(database_url "$source_db")
goose -dir backend/migrations postgres "$source_url" up
go -C backend build -o "$scratch/api" ./cmd/api
go -C backend build -o "$scratch/preview" ./cmd/preview
"$scratch/preview" seed -database-url "$source_url"

# The preview seed has no images. Add a one-pixel PNG to both supported image types.
pixel='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aAZkAAAAASUVORK5CYII='
variant_id=$(sql "$source_db" <<'SQL'
SELECT v.id FROM string_variants v JOIN string_products p ON p.id=v.product_id
WHERE v.active AND p.active ORDER BY v.id LIMIT 1;
SQL
)
business_id=$(sql "$source_db" <<'SQL'
SELECT id FROM stringers WHERE approval_status='approved' ORDER BY id LIMIT 1;
SQL
)
sql "$source_db" <<SQL
UPDATE string_variants SET photo = decode('$pixel', 'base64') WHERE id = '$variant_id';
INSERT INTO business_images (stringer_id, slot, data)
VALUES ('$business_id', 'profile', decode('$pixel', 'base64'));
SQL
snapshot "$source_db" > "$scratch/source.txt"
awk -F '|' '
  $1 == "orders" && $2 > 0 { orders = 1 }
  $1 == "inventory_lots" && $2 > 0 { inventory = 1 }
  $1 == "business_images" && $2 > 0 { business_image = 1 }
  $1 == "string variant photos" && $2 > 0 { variant_image = 1 }
  END { exit !(orders && inventory && business_image && variant_image) }
' "$scratch/source.txt"

backup_start=$(date +%s)
docker exec "$source_db" pg_dump -Fc -U "$user" "$database" > "$scratch/preview.dump"
backup_seconds=$(( $(date +%s) - backup_start ))

recovery_start=$(date +%s)
restored_db=$(start_database)
wait_for_database "$restored_db"
docker exec -i "$restored_db" pg_restore --exit-on-error --single-transaction \
  --no-owner --no-privileges -U "$user" -d "$database" < "$scratch/preview.dump"
snapshot "$restored_db" > "$scratch/restored.txt"
cmp "$scratch/source.txt" "$scratch/restored.txt"
python3 scripts/check-restored-preview-api.py "$scratch" "$(database_url "$restored_db")" \
  "$business_id" "$variant_id" "$pixel"
recovery_seconds=$(( $(date +%s) - recovery_start ))

cut -d '|' -f 1,2 "$scratch/restored.txt"
printf 'Preview backup: %s bytes in %s seconds. Restore through API verification: %s seconds.\n' \
  "$(wc -c < "$scratch/preview.dump" | tr -d ' ')" "$backup_seconds" "$recovery_seconds"
