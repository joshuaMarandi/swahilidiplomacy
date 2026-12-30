# Swahili Diplomacy Club website

Public website, staff area and digital archive for Swahili Diplomacy Club, a
proposed, student-led initiative.
Next.js, Tailwind, shadcn/ui and Supabase.

## Run it locally

1. `npm install`
2. `npm run dev`, then open http://localhost:3000

Without a Supabase project the site shows the starter content in
`src/content/starter.json`. To use a database, copy `.env.example` to
`.env.local` and fill it in.

## Checks

| Command | What it does |
|---|---|
| `npm run typecheck` | TypeScript |
| `npm run lint` | ESLint |
| `npm test` | Access rules for every role, publishing, consent and review rules, forms, files, dates |
| `npm run build` | Production build |

The database tests run the real migrations in an in-memory Postgres. They need
no Docker and never touch a real project.

## Set up Supabase

1. Create a project, then run `supabase link` and `supabase db push`.
2. Run `supabase/seed.sql` once in the SQL editor to load the starter content.
   It never overwrites existing items.
3. Under Authentication, turn off new user sign-ups and turn on authenticator
   app (TOTP) MFA. `supabase/config.toml` sets this for local use only.
4. Under Authentication > URL configuration, set the site URL and add
   `https://YOUR-SITE/staff/welcome` to the redirect URLs. Invitations and
   password resets lead there.
5. Set `SUPABASE_SECRET_KEY` on the server. `.env.example` explains every setting.
6. Create the first administrator under Authentication > Users > Add user, with
   a password, then run this once in the SQL editor with their user ID:

   ```sql
   insert into public.staff_roles (user_id, role) values ('USER-ID', 'administrator');
   ```

The first administrator signs in at `/staff`, scans a code with an authenticator
app, and invites everyone else under Administration > Users.

Public pages are built from the database, so the build needs the same settings
as the running site.

## Put it live

1. In CloudPanel, make a Node.js 22 site and note its user and port.
2. On the server, once: `bash setup.sh SITE-USER PORT` (from `deploy/`).
3. Fill in `swahilidiplomacy/.env` in the site user's home folder. Settings and
   keys live only there, never on GitHub.
4. For the first version and every new one: `bash update.sh`. It fetches `main`,
   builds it with limited memory, and goes back if the new version fails.

After changing `.env`, run `bash update.sh` again: some settings are built in.

## Who can do what

| Role | Programs, events | People, partners, pages, site settings | Archive | Messages | Users, audit log |
|---|---|---|---|---|---|
| Archive curator | - | - | Manage | Takedown requests | - |
| Journal editor | - | - | - | - | - |
| Events and communications editor | Manage | - | - | All but takedown requests | - |
| Publishing lead | Manage | Manage | Manage | All | - |
| Administrator | Manage | Manage | Manage | All | Manage |

Journal permissions arrive with that module. The database refuses all staff
access until the person has completed MFA, and nobody can change their own role.
Published items keep their web address for good.

Images in the `public-media` bucket are readable by anyone who has the address,
even while the item using them is a draft.

## Archive

- A contribution goes through received, review, and approved. Only then can it
  become an archive record, which stays a draft until someone publishes it.
- The database refuses to publish a record without consent to display it,
  evidence of permission, a credit and a rights statement. Collective knowledge
  also needs a named community authority.
- Withdrawing or restricting a contribution takes its record and files off the
  website at once.
- Files sit in the private `archive-private` bucket and are served only through
  the site, which checks each time. Images are redrawn, which removes location
  and camera details. Consent files can never be shown publicly.

## Try the staff area without a real project

`node --experimental-strip-types tests/supabase-stand-in.ts` runs a small stand-in for
Supabase on port 3102, with the real migrations and access rules. Start the site
with `NEXT_PUBLIC_SUPABASE_URL=http://localhost:3102`,
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=stand-in-public` and
`SUPABASE_SECRET_KEY=stand-in-secret`, then sign in as
`administrator@example.test` with `stand-in-password` and code `123456`.
Everything is forgotten when it stops. It is for testing only.

## Content

- Starter text lives in `src/content/starter.json`. After editing it, run
  `npm run seed:build` to refresh `supabase/seed.sql`.
- The baobab's wood is sculpted by `scripts/build-baobab.mjs`. After editing that file, run
  `npm run baobab:build` to refresh `public/models/baobab.bin`.
- The antelopes and the lion come from licensed models, see `assets/models/README.md`.
  `npm run gazelle:build` and `npm run lion:build` prepare them.
  Who runs where is in `src/components/baobab/chase.ts`, and `tests/chase.test.ts` checks that nobody collides.
- Changes made in the staff area appear on the site at once. Changes made
  directly in the database appear within five minutes.
- Words used in the staff area live in `src/i18n/en.ts`, and its lists and forms
  in `src/staff/modules.ts`.
- `SITE_INDEXABLE` must be `true` on the live site and unset everywhere else, so
  search engines never list staging.
