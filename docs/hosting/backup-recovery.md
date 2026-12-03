# PostgreSQL backup recovery

## Local recovery drill

From the repository root, with Docker, Go and Goose available, run:

```sh
sh scripts/check-preview-restore.sh
```

The drill starts two disposable PostgreSQL 17 containers on loopback ports. It applies the current migrations to the first database and seeds fictional preview records plus a sample business image and string photo. It creates a custom-format dump and restores it into the second database in one transaction. If a SQL statement fails or the recovered records differ, the drill fails. Both containers, their volumes and the temporary dump are removed on exit.

On 3 December 2026, the restored database matched the source row counts and checksums for orders, order status history, inventory lots, reservations, movements, catalogue variants, business images and migration history. It recovered **8 orders, 192 inventory lots, 8 reservations and both sample photos**. The dump was about 322 KB and the restore and checks took 2 seconds on the local machine. Use these numbers as fixture evidence. Hosted recovery time and tolerated data loss depend on the actual backup and need their own measurement.

## Hosted recovery rehearsal before launch

1. Retrieve the latest scheduled backup from the off-server destination. Record its creation time, completion status, PostgreSQL version and format. Keep the archive and any credentials in the authorised backup location.
2. Restore to a fresh, private PostgreSQL instance of the same major version. Use the appropriate tool for the archive format. For a PostgreSQL custom-format dump, inspect it with `pg_restore --list`, then use `pg_restore --exit-on-error --single-transaction` against the fresh database with the intended recovery role. Run the application from the matching release with outbound SMS, email, billing and payment integrations disabled.
3. Check migration state, API readiness, recent orders and status events, stock and reservations, and at least one business image and string photo. Compare recent record IDs and counts with the source or its backup manifest. Open the recovered records in the application and verify that the images render.
4. Record the time from starting the recovery to a usable application. Record the age of the recovered backup at the time of the drill and the newest recovered order. Assign follow-up work for any gaps in backup coverage or recovery time. Remove the recovery copy under the existing retention process once the checks are recorded.
