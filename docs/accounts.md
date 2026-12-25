# Adding GitHub and Google sign-in

Nobody has to sign in. Progress lives in the browser, and an account only adds a copy that follows the reader to other
devices. The code for that is ready in `src/progress/`; what is missing is a service to sign in with.

## How it fits together

- `types.ts`: what is remembered. Every entry has the time it last changed.
- `merge.ts`: combines two copies. The order does not matter and repeating it changes nothing, so a reader who worked
  signed out, or offline on two devices, loses nothing.
- `account.ts`: the interface a sign-in service has to provide.
- `store.ts`: call `progress.connect(account)` once, and it loads, combines and saves by itself.

## What to build

1. A service that knows GitHub and Google and can store one JSON document per reader. GitHub Pages cannot do this alone.
   Supabase is the smallest option: it has both sign-ins, and its public key may be in the page.
2. `src/progress/<service>.ts`, which implements `Account`.
3. A line in `src/layouts/Page.astro` that calls `progress.connect(...)`, and buttons on the progress page.

```sql
create table progress (
  reader uuid primary key references auth.users on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table progress enable row level security;
create policy "Readers see and change only their own progress" on progress
  for all using (auth.uid() = reader) with check (auth.uid() = reader);
```

## Things that will bite

- **Leave the page to sign in; never use a pop-up.** Pages that run the compiler are isolated from other windows, so a
  pop-up cannot report back.
- **Load no scripts from other sites.** Isolated pages block them. Install packages and bundle them.
- Merge before the first save. Saving first would overwrite work from another device.
- `drafts` holds code people wrote. Say so in the privacy note, and delete it with the account.

## Active readers

With accounts, daily and monthly active readers come from the database: count distinct readers by day and by month in a
small `visits (reader, day)` table. Without accounts, `src/lib/visits.ts` counts browsers through Umami.
