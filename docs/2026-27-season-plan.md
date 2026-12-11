# 2026–27 Bowl Season Plan

Goal: roll the app over to the 2026–27 bowl season and let anyone make their
picks directly in the app with an email address only: no password, no account,
no Google sign-in.

## Where things stand

- Season rollover is already automatic. `currentSeasonYear()` treats anything
  from November onward as the new season, so as of December 2026 the app
  reads and writes season `2026` ("2026-27"). The first call to `getSeason()`
  creates the row.
- Games come from CollegeFootballData (`/api/sync/sync-bowl-games`). Picks
  have so far been entered by an admin (CSV import on `/admin/picks`).
- Google sign-in exists, but only for the admin pages.

## Phase 1: Season rollover with placeholder data (done on this branch)

1. **Placeholder bowl slate.** `src/server/sync/placeholder-season.ts` creates
   about 20 bowl games for the current season with TBD teams, placeholder
   dates and point values, and a placeholder national championship. Every row
   uses an apiId that starts with `placeholder-`, so it never collides with
   real CFBD data.
2. **Admin buttons** on `/admin/games`: "Load placeholder games" and "Clear
   placeholder games". Clearing also deletes any picks made on those games.
3. **Season constants** (`src/server/constants/season-config.ts`) replace the
   hard-coded "Tue, Jan 11" championship date.

Once the real matchups are known: run **Sync games** from CFBD, set point
values in the admin UI, then clear the placeholders.

## Phase 2: Email-only picks (done on this branch)

The flow at `/play` ("Make Picks" in the nav):

1. Enter your email. If we haven't seen it before, we also ask for a display
   name. That's the whole sign-up.
2. The server finds or creates the `Participant` with that email (emails are
   lowercased and trimmed) and returns a signed entry token (an HMAC of the
   participant id using `NEXTAUTH_SECRET`). The browser keeps it in
   `localStorage`, so returning visitors go straight to their picks.
3. Pick screen: one card per bowl with two team buttons that show the point
   value for each side. A tap saves right away; there is no submit button. A
   progress bar shows how many bowls are left.
4. **Locking:** every pick locks at one deadline (see "Bracket, one
   deadline, privacy" below), and the server rejects late picks.
5. Picks go into the existing `ParticipantPick` and
   `ParticipantChampionshipPick` tables, so settling, standings, streaks and the
   public picks pages all work unchanged.

### Bracket, one deadline, privacy (done on this branch)

- **One deadline for every pick:** Tue Dec 15 2026, 2:30 PM PT, the first
  kickoff. It's pinned in `PICKS_DEADLINE_UTC` (`season-config.ts`) so a
  schedule sync can't move it. Admins can override it on `/admin/bracket`
  (stored as `Season.bracketLocksAt`). All lock logic goes through
  `src/server/picks-deadline.ts`. A game that kicks off before the deadline
  still locks at its own kickoff, and the Bracket page warns about it.
- **Picks are private until the deadline.** The public endpoints
  (`participants`, `picks`, `teams`) return no picks or scores before it,
  so hiding doesn't depend on the UI. Standings show progress instead.
- **The playoff is a bracket filled out up front** (`src/utils/bracket.ts`):
  First Round 8v9, 5v12, 7v10, 6v11; Quarterfinals against seeds 1-4;
  Semifinals; Final (= the champion pick, 45 pts). Changing an early pick
  clears only the later picks that depended on it. Admins enter the 12
  seeds on `/admin/bracket`.
- After the deadline, `syncPlayoffPicks` (run by the sync webhooks) copies
  bracket picks onto the real playoff games as normal picks, so scoring
  is unchanged. A busted pick scores 0.
- `/play`: one scrolling page built for phones, logos everywhere (CFBD, then
  ESPN's CDN, then initials), favorite on the left, a "Remaining" filter,
  and a deadline banner.

### Admin tools (done on this branch)

- Admins: `ADMIN_ALLOWED_EMAILS` plus anyone added on `/admin/admins`.
  A new admin signs in with Google; if they aren't on the list yet, the page
  shows their email and tells them to ask an admin to add it.
- `/admin` Overview (deadline, counts, needs attention, recent activity,
  champion spread), Entries (search, filters, invite links, copy emails of
  incomplete entries, open someone's entry to fill it in for them), entry
  detail, Picks grid with CSV, Bracket, Admins.

**Known trade-off:** with email only, anyone who knows someone's email can
open that person's entry and change their picks. That's fine for a
friends-and-family pool. If it becomes a problem, Phase 3 closes the gap
without changing the UI.

## Phase 3: Next steps (not started)

- [ ] **Email receipt / magic link.** Add a mail provider (e.g. Resend, which
      needs a `RESEND_API_KEY`). Then (a) email each person a summary of their
      picks with a link back to `/play`, and/or (b) make `identify` send a
      one-click link instead of returning the token directly. Because the token
      seam already exists, (b) is a server-only change.
- [ ] **Team assignment.** New self-signups don't belong to a team (Dawgfathers
      and the like). Admins can assign them on `/admin/teams`.
- [ ] **Submit step / late exceptions / audit log** from the organizers'
      handoff plan. Not needed for launch: autosave plus "an admin can open
      and fix anyone's entry" covers it for ~50 people.
- [ ] Launch checklist: see the PR description ("Before sending the link").
