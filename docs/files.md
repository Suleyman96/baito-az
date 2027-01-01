# Files: photos and CVs

Files are in private object storage; the database keeps only their address (`storageKey`). In production that is Vercel Blob, on a developer's computer and in the tests a local folder. Nobody reads storage directly: `/api/images/{id}` is public, `/api/resumes/{id}` and the app's `/api/v1/resumes/{id}` check who asks on every request.

## How a file is sent

1. The client asks for an address (`POST /api/v1/uploads`, or the server action `startUpload` on the website). The server checks the person, type, size and limits (60 files an hour, 150 a day).
2. The client sends the file there itself: one `PUT` with the file as its body. The address takes one file, up to the size limit, for 15 minutes.
3. The client calls `complete` within the hour. The server reads what really arrived, checks it, draws pictures anew (right way up, at most 2000 px, without place, time or device) and keeps **its own copy**. What the client sent is deleted.
4. The form or the app sends the upload's id. Only its owner can use it, once, for the purpose it was made for, within 24 hours.

If the browser cannot reach storage, small files (4 MB in all) are sent with the form, as before.

## How a file is deleted

A trigger writes the address of every deleted `Image` or `Resume` row into `FileDeletion`, however the row was deleted. The files go right after the answer, and what fails is repeated by `GET /api/cron/clean-files`, daily at 00:30 UTC. It also deletes unused uploads. It needs `CRON_SECRET`, like the archive run.

From then on `/api/images/{id}` answers 404. Smaller copies (`?size=small` or `medium`) are made for each request and never stored. Pictures are never kept in shared caches (`Cache-Control: private`), only by the browsers that already showed them, for up to a week.

## Setting up production

**Do this before the first deployment with this version.** Without a store, new photos and CVs are refused with an error text; files are never kept in a wrong place instead.

1. Vercel → the project → **Storage** → **Create** → **Blob**.
2. Access: **Private**. It cannot be changed later. A public store does not work with this code.
3. Region: in Europe, the same as the project's functions. It cannot be changed later either.
4. Connect it to the project for **Production**. Vercel adds `BLOB_STORE_ID` and gives the project a short-lived login by itself, so there is no key to copy.
5. For previews, create a **second** private store and connect it to **Preview** only. Preview deployments must not share the store or the database of the real site.
6. Check that `CRON_SECRET` is set, then deploy. All steps for a new site: `docs/deploy.md`.
7. Try it on the site: a photo, a CV of almost 5 MB, opening that CV, deleting it.

The free plan has 1 GB of storage and monthly limits on operations and traffic; above them the store stops for 30 days. The numbers are in `docs/deploy.md`, "Plans". `npm run files:backup` copies them to your computer ("Backups" there).

## Settings

| Variable | Meaning |
|---|---|
| `BLOB_STORE_ID` | Set by Vercel when a store is connected |
| `BLOB_READ_WRITE_TOKEN` | Only to reach the store from outside Vercel, for the copy below. Secret |
| `FILE_STORAGE="local"` | Insist on the local folder even if a store is set. The tests do this |
| `LOCAL_FILES_DIR` | The local folder. Default: `apps/web/.local-files` |

The local folder works only with a database on this computer and never on Vercel. A production build uses it only for the tests: `FILE_STORAGE="local"`, a database named `*_e2e` or `*_test`, and an `APP_URL` on this computer (`src/server/storage/choose.ts`).

To upload from a phone to a development server, set `APP_URL` to an address the phone can reach, such as `http://192.168.1.20:3000`: the upload address starts with it.

## Moving old files out of the database

Files saved before this version have their bytes in the `data` column and keep working from there. Not needed for an empty database.

1. In the store's connection settings, add a read-write token. On your computer, set `BLOB_READ_WRITE_TOKEN` and the production `DATABASE_URL` for one command only. Do not save them in a file.
2. `npm run files:move -w @baito/web` copies each file, reads it back and compares it. It can be stopped and repeated; the site stays online.
3. `npm run files:move -w @baito/web -- --check` only compares. It must end with 0 wrong and 0 still in the database.
4. Remove the token.

The copy is exact, so old photos keep the data they had. The website already removed place data from photos it made smaller in the browser.

**Later, as its own change:** when the check has been clean for some time and there is a backup, drop the old columns. The migration is `ALTER TABLE "Image" DROP COLUMN "data", ALTER COLUMN "storageKey" SET NOT NULL;` and the same for `"Resume"`. Dropping `data` also drops the `*_has_file` rules. Remove the fallback in `open()` in `src/server/services/files.ts` and the script in the same change. Until then, going back to the version before this one loses sight of new files, because it reads only `data`.
