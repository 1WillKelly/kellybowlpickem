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
4. **Locking:** each game locks at kickoff, and the server rejects late picks.
   The championship pick (45 pts) locks when the first bowl kicks off.
5. Picks go into the existing `ParticipantPick` and
   `ParticipantChampionshipPick` tables, so settling, standings, streaks and the
   public picks pages all work unchanged.

### Playoff clarity and logos (done on this branch)

- `/play` is one scrolling list, built for phones first. A sticky header shows
  overall progress, with jump chips for Champ, Bowls and Playoff.
- The national champion pick is a grid of team logos: playoff teams first,
  with other teams behind an "Other teams" toggle until all 12 playoff teams
  are known. It says plainly that this pick also counts as your title-game
  pick.
- The College Football Playoff section is grouped by round (First Round,
  Quarterfinals, Semifinals, Title). A short "How playoff picks work" box sits
  at the top. Rounds that aren't set yet show "Matchup set after the ... Check
  back to pick." Playoff rounds are detected from game names
  (`src/utils/playoff.ts`).
- Logos come from one shared `TeamLogo` component, used on every page. The
  order is: the CFBD logo, then ESPN's logo CDN by team id (covers FCS teams
  like those in the Celebration Bowl), then an initials badge. `next.config`
  now allows `https` ESPN logos as well as `http`.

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
- [ ] **Hide picks until kickoff** on public picks pages, so people can't
      copy someone else's picks. Today the public pages show every pick.
- [ ] **Pick deadline mode.** If the pool should lock every pick at the first
      kickoff rather than per game, change one constant:
      `PICK_LOCK_MODE` in `season-config.ts`.
- [ ] **Team assignment.** New self-signups don't belong to a team (Dawgfathers
      and the like). Admins can assign them on `/admin/teams`.
- [ ] Production checklist: set `NEXTAUTH_SECRET` (already required in
      production), deploy, load placeholders on a preview deploy, run through
      the flow on a phone, then swap in the real games.
