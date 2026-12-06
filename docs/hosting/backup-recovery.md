# PostgreSQL backup recovery

## Local recovery drill

From the repository root, with Docker, Go, Goose and Python 3 available, run:

```sh
sh scripts/check-preview-restore.sh
```

The drill starts two disposable PostgreSQL 17 containers on loopback ports. It applies the current migrations to the first database and seeds fictional preview records plus a sample business image and string photo. It creates a custom-format dump and restores it into the second database in one transaction. If a SQL statement fails or the recovered records differ, the drill fails. It then starts the real API on loopback with provider integrations disabled. It checks readiness, signs in with a fictional preview session, reads a recovered order and compares the bytes returned by both image routes. Both database containers, their volumes, the API process and the temporary dump are removed on exit.

On 3 December 2026, the restored database matched the source row counts and checksums for orders, order status history, inventory lots, reservations, movements, catalogue variants, business images and migration history. It recovered **8 orders, 192 inventory lots, 8 reservations and both sample photos**. The dump was about 322 KB and the restore and checks took 2 seconds on the local machine. Use these numbers as fixture evidence. Hosted recovery time and tolerated data loss depend on the actual backup and need their own measurement.

The updated drill restored a 321,501-byte archive and verified the API in
about 3 seconds. It recovered 8 orders and returned the original bytes for
the business image and string photo. The measurement starts with a built
API binary and an available PostgreSQL image.

## Hosted recovery result on 4 December 2026

A fresh custom-format dump from hosted preview PostgreSQL 17.12 restored in one transaction on the same host, in a disposable PostgreSQL container with no network access. The archive was 3.7 MB and took 1 second to create. The restore and database checks took 5 seconds.

The recovered schema was version 27. Row counts and checksums matched for accounts, orders, status and payment history, checkout attempts, stock reservations, grip inventory and catalogue variants, including five stored string photos. The hosted database held no tracked string lots or business images at the time. The seeded local drill above covers both. The temporary archive and recovery container were removed and the hosted marketplace remained available after the drill.

Coolify showed zero backup schedules for the marketplace application. This drill used a fresh on-server snapshot. Configure a scheduled off-server PostgreSQL backup and repeat the rehearsal from that archive with the application connected to the isolated recovery database. Record the archive age and the full time to recover a usable application.

## Hosted recovery rehearsal before launch

1. Retrieve the latest scheduled backup from the off-server destination. Record its creation time, completion status, PostgreSQL version and format. Keep the archive and any credentials in the authorised backup location.
2. Restore to a fresh, private PostgreSQL instance of the same major version. Use the appropriate tool for the archive format. For a PostgreSQL custom-format dump, inspect it with `pg_restore --list`, then use `pg_restore --exit-on-error --single-transaction` against the fresh database with the intended recovery role. Run the application from the matching release with outbound SMS, email, billing and payment integrations disabled.
3. Check migration state, API readiness, recent orders and status events, stock and reservations, and at least one business image and string photo. Compare recent record IDs and counts with the source or its backup manifest. Open the recovered records in the application and verify that the images render.
4. Record the time from starting the recovery to a usable application. Record the age of the recovered backup at the time of the drill and the newest recovered order. Assign follow-up work for any gaps in backup coverage or recovery time. Remove the recovery copy under the existing retention process once the checks are recorded.
