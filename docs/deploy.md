# Putting the site online

Two sites, each with its **own** Vercel project, database and file store. They never share anything.

| | Test site | Real site |
|---|---|---|
| Data | Demo data | Empty, then real |
| Search engines | Kept away | Allowed |
| Who can open it | People with access | Everyone |

Commands run from the root of the repository, after `npm install`. A new site needs three things from outside: a PostgreSQL database, a private Vercel Blob store (`docs/files.md`) and the settings below.

## Settings

Set them in the Vercel project → Settings → Environment Variables, for **Production**. A change works only after a new deployment.

| Variable | Test site | Real site |
|---|---|---|
| `DATABASE_URL` | The **pooled** address of its database | The same, of its own database |
| `APP_URL` | The site's `https://` address | `https://` and the domain |
| `CRON_SECRET` | Random, at least 16 letters and digits | Another one |
| `CURSOR_SECRET` | Random, at least 32 characters | Another one |
| `SITE_INDEXABLE` | Leave out | `1` |
| `RESEND_API_KEY`, `MAIL_FROM` | Leave out: no email is sent | From Resend, with the verified domain |
| The five `WHATSAPP_…` | Leave out: WhatsApp is not offered | [whatsapp.md](whatsapp.md) |
| `EXPO_ACCESS_TOKEN` | Leave out | When the app is released |

`BLOB_STORE_ID` comes by itself when the store is connected. The remaining variables in `apps/web/.env.example` are not for Vercel. `openssl rand -hex 32` makes a random value.

Never put a real value in a file of this repository.

## The address for commands

Database providers give two addresses: **pooled** for the site, and **direct** for the commands below. To use the direct one without leaving it in the shell's history or in a file:

```bash
read -rs DATABASE_URL && export DATABASE_URL   # paste the direct address, press Enter; nothing is shown
# ... the commands ...
unset DATABASE_URL
```

## Test site

1. Create the database in Frankfurt.
2. In Vercel, import the repository. Root directory: `apps/web`. Keep the suggested build settings. The functions run in Frankfurt (`apps/web/vercel.json`).
3. Add the settings above and deploy. Pages with data show an error until step 6.
4. Settings → Deployment Protection → Vercel Authentication for **All Deployments**. Check in a private window that the site asks for a login.
5. Storage → create a **private** Blob store in Frankfurt and connect it to Production (`docs/files.md`).
6. With the direct address in `DATABASE_URL`, create the tables and add the demo data:

   ```bash
   npm run db:deploy
   read -rs DEMO_PASSWORD && export DEMO_PASSWORD   # a new password, at least 12 characters
   SEED_REMOTE_DB="host/database" npm run db:seed
   unset DEMO_PASSWORD DATABASE_URL
   ```

   **The seed deletes everything in the database.** So `SEED_REMOTE_DB` must be exactly the host and database it names when it refuses, and it stops when somebody has made an account of their own. To start again after that, empty the database first.
7. Deploy again, so that the site uses the store.
8. Give testers the link from the deployment's **Share** button, and the demo password separately. Try the link on one phone first.
9. Check: log in, send a photo and a CV of almost 5 MB, open the CV, and run both tasks from the project's Cron Jobs page.

## Real site

1. Fill in `apps/web/src/config/legal.ts` and the contact details in `apps/web/src/config/site.ts`.
2. Read [Plans](#plans): the site starts on the free ones. In Neon, take Frankfurt and PostgreSQL 18, the default.
3. Follow steps 1–3 and 5 of the test site with a new project, database and store. Leave out the demo data. Until step 7, keep the protection of step 4 on.
4. With the direct address in `DATABASE_URL`:

   ```bash
   npm run db:deploy
   ADMIN_EMAIL="you@example.com" npm run db:setup
   unset DATABASE_URL
   ```

   `db:setup` adds the categories and asks for the first admin's password. It deletes nothing and can be repeated.
5. Connect the domain, set `APP_URL` to it and verify the domain in Resend.
6. Deploy again. Repeat the checks of the test site, and one email. Make a [backup](#backups) and restore it once, to know that it works.
7. Add the site in Google Search Console and give it `https://<domain>/sitemap.xml`, so that new jobs are found sooner.
8. Set protection back to its standard level, so that the domain is open to everyone. `curl -I https://<domain>/az` must not show `x-robots-tag`.

## Plans

Checked on 25 December 2026. The numbers change; the links have the current ones.

| | Free plan | What happens above the limit |
|---|---|---|
| [Vercel Hobby](https://vercel.com/docs/plans/hobby) | 1 million function calls, 4 hours of processor time and 100 GB of traffic a month. Scheduled tasks run once a day, at any minute of the planned hour. Logs are kept for 1 hour | Vercel can pause the whole site. It does not come back by itself: write to their support or move to Pro |
| [Vercel Blob](https://vercel.com/docs/vercel-blob/usage-and-pricing) on Hobby | 1 GB of files, 10 GB of downloads, 10,000 reads and 2,000 uploads or lists a month | Photos and CVs stop working for 30 days |
| [Neon Free](https://neon.com/docs/introduction/plans) | 1 GB of data, 100 compute hours and 5 GB of traffic a month. History of up to 6 hours. The database sleeps after 5 minutes without visitors, so the next page is a little slower | The database stops until the next month, or refuses new data when it is full. Nothing is deleted |

100 compute hours are about 400 hours of the smallest size, and a month has about 730. So a site with visitors day and night can use them up. Look at the usage pages of Vercel and Neon once a week.

**When to pay:**

- **Vercel Pro, before the site brings in any money.** Hobby is only for "personal or non-commercial use" ([terms](https://vercel.com/legal/terms), section 4), and Vercel can switch off a site that breaks this without notice. Paid or highlighted jobs, advertisements, sponsors and commissions all count as income here. The terms do not say where the line is, so ask Vercel before adding a donation button too. Pro costs $20 a month for one person, plus use above its credit.
- **A paid plan, when a free limit comes close.** Neon's Launch plan has no monthly fee, only use, and up to 7 days of history.

## Backups

Neon Free can go back only 6 hours. `npm run db:backup` saves the whole database on your Mac. It needs [Postgres.app](https://postgresapp.com), with at least the database's version.

### Make one

```bash
npm run db:backup
```

It asks for the **direct** address of the real database (Neon → Connect → turn off "Connection pooling"). Paste it and press Enter; nothing is shown. The script then

- saves the backup in `BaitoBackups` in your home folder, which only you can open,
- reads the whole file back, so a damaged one is never kept,
- deletes its own backups that are older than 30 days, and no other file. This comes first, before it asks for the address.

It cannot delete anything while it does not run. **The privacy policy promises at most 30 days**, so run it every day, or at the latest on the date it shows at the end.

The files hold names, phone numbers and messages. Do not copy, rename, send or upload them, and never put them in this repository, which is public. The script keeps the folder out of Time Machine. Turn on FileVault (System Settings → Privacy & Security), so that nobody can read a stolen Mac. For another folder, set `BAITO_BACKUP_DIR` to its full path; folders that iCloud or another cloud can copy are refused.

### Photos and CVs

They are in the Blob store; a database backup holds only their addresses. Vercel's documentation describes no way to get a deleted file back.

```bash
npm run files:backup
```

It asks for the store's read-write token (Vercel → Storage → the store → its settings; nothing is shown when you paste it) and copies the files into `BaitoBackups/files`. Each file is downloaded only once, so later runs use little of the free downloads. When the site deletes a file, its copy is deleted 30 days later, **if this runs**: so run it together with `npm run db:backup`, at least every 30 days.

When the store lost its files: `npm run files:backup -- --restore`, with the token of the store that the site uses. It puts back what the store had at the last copy. Files that were deleted on the site between that copy and the loss come back without an owner and nobody sees them, so delete those by hand if it matters.

The token opens every photo and CV. Do not save it in a file or send it to anyone. Never delete the store or disconnect it from the project.

### Restore one

A backup goes only into a **new, empty** database. The script refuses any other, and always the one the backup is from. After an error the database is as empty as before.

To try it on your Mac, with Postgres.app running:

```bash
ls ~/BaitoBackups                      # the names of the backups
createdb baito_restore_check
npm run db:restore -- NAME.dump        # address: postgresql://localhost/baito_restore_check
dropdb baito_restore_check             # it holds real personal data
```

The script ends with the number of accounts and jobs. Never connect the website to such a trial copy together with the real file store: the daily clean-up could delete real files.

When the real database is lost or damaged:

1. If it happened less than 6 hours ago, try Neon's own restore first. It loses less.
2. Make a new database in Neon, in Frankfurt and with the same PostgreSQL version. Leave the old one as it is.
3. `npm run db:restore -- NAME.dump` with the direct address of the new one.
4. In Vercel, set `DATABASE_URL` to the **pooled** address of the new one, and deploy again.
5. Everything after the backup is missing. **Accounts deleted since then are back: delete them again.** Photos and CVs deleted since then stay gone.
6. When the site works, delete the old database.

### Every day by itself

Not set up. macOS can run the script daily with a `launchd` job, also after the Mac was asleep. The address then has to be in the Mac's Keychain, from where the job puts it into `DATABASE_URL`. A calendar reminder is simpler. Do not use GitHub Actions: this repository is public, and so are the files its runs save.

## Is the site up?

GitHub opens the site and asks the database for a job once an hour (`.github/workflows/site-check.yml`). When that fails, it emails the person who last changed that file. To get those emails: GitHub → Settings → Notifications → Actions → Email, "Only notify for failed workflows".

GitHub turns such a check off after 60 days without a commit in the repository, and emails before it does. Turn it on again under Actions → Site check.

## Later versions

1. Tables first: when the new version has migrations, make a backup, then run `npm run db:deploy` with the direct address of that site's database.
2. Then deploy. The build never changes a database.

Vercel can go back to an earlier deployment at once, but **that does not undo a migration**. So a migration must also work with the version before it: add first, and remove old columns in a later version.
