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

On 15 December 2026, the drill repeated successfully at `7ac69b8` on
PostgreSQL 17. The 321,488-byte archive took about one second to create and two
seconds to restore through API verification. Checksums matched across the
recovered tables, including eight orders, 192 stock lots and eight reservations.
The authenticated order read and both image checks passed. The off-server
schedule and recovery from its latest archive still need verification.

## Hosted recovery result on 4 December 2026

A fresh custom-format dump from hosted preview PostgreSQL 17.12 restored in one transaction on the same host, in a disposable PostgreSQL container with no network access. The archive was 3.7 MB and took 1 second to create. The restore and database checks took 5 seconds.

The recovered schema was version 27. Row counts and checksums matched for accounts, orders, status and payment history, checkout attempts, stock reservations, grip inventory and catalogue variants, including five stored string photos. The hosted database held no tracked string lots or business images at the time. The seeded local drill above covers both. The temporary archive and recovery container were removed and the hosted marketplace remained available after the drill.

Coolify showed zero backup schedules for the marketplace application. This drill used a fresh on-server snapshot. Configure a scheduled off-server PostgreSQL backup and repeat the rehearsal from that archive with the application connected to the isolated recovery database. Record the archive age and the full time to recover a usable application.

## Schedule and verify an off-server backup

1. Confirm which PostgreSQL instance the marketplace uses and record its database name, major version, and backup owner. Use an S3-compatible bucket off the application host. Keep it private, restrict backup credentials to the destination, and store them in Coolify's team storage settings or the backup runner's secret store. Keep recovery access available independently of the application host.
2. If PostgreSQL is a standalone Coolify database resource, open **Backups → Add** on that resource, select the marketplace database, enable the S3 destination, and set the schedule and retention. Record the schedule's timezone. A backup of one database uses PostgreSQL custom format. Coolify's all-databases option instead produces a compressed SQL script, which requires a different restore command. [Coolify backup settings](https://coolify.io/docs/databases/backups) · [Coolify PostgreSQL backup formats](https://coolify.io/docs/databases/postgresql)
3. If PostgreSQL runs inside the Compose application, schedule a backup job with access to that service. Have it create a single-database archive with `pg_dump --format=custom` and upload it to the private bucket. Alert the backup owner on a failed upload or when the newest successful off-server backup exceeds the agreed maximum age.
4. Trigger a first backup, then verify the next unattended execution. Confirm the off-server upload succeeded and record the object identifier, backup creation time in UTC, file size, PostgreSQL version and format. Retrieve the file from the bucket using the recovery credentials and preflight it before the [hosted recovery rehearsal](#hosted-recovery-rehearsal-before-launch).

### Preflight a custom-format archive

On a trusted recovery machine, set `archive` to the path of the downloaded file. Use `pg_restore` from the PostgreSQL major version that produced the dump.

```sh
pg_restore --list "$archive" &&
  pg_restore --file=/dev/null "$archive"
```

The first command reads the archive's table of contents. The second reads its payload without connecting to a database. Stop on either error and retrieve a known-good archive. A passing preflight checks readability. The isolated restore and application checks below establish whether the backup is usable.

Log the backup age using the recorded creation time and the start of the drill. Time recovery from the start of retrieval until the application checks pass, and compare both measurements with the agreed recovery targets.

## Hosted recovery rehearsal before launch

1. Retrieve the latest scheduled backup from the off-server destination. Record its creation time, completion status, PostgreSQL version and format. Keep the archive and any credentials in the authorised backup location.
2. Restore to a fresh, private PostgreSQL instance of the same major version. Use the appropriate tool for the archive format. For a PostgreSQL custom-format dump, inspect it with `pg_restore --list`, then use `pg_restore --exit-on-error --single-transaction` against the fresh database with the intended recovery role. Run the application from the matching release with outbound SMS, email, billing and payment integrations disabled.
3. Check migration state, API readiness, recent orders and status events, stock and reservations, and at least one business image and string photo. Compare recent record IDs and counts with the source or its backup manifest. Open the recovered records in the application and verify that the images render.
4. Record the time from starting the recovery to a usable application. Record the age of the recovered backup at the time of the drill and the newest recovered order. Assign follow-up work for any gaps in backup coverage or recovery time. Remove the recovery copy under the existing retention process once the checks are recorded.
