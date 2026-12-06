# Carpool

Group carpooling for friends' trips. Create a trip, share the link, and anyone can add a car (with seats) or join the waiting list / take a seat, with no login. Static React site on GitHub Pages, data in Supabase.

Anyone with a trip link can edit everything in that trip. Trip links are random 16-character IDs, and the database can only be reached through functions that need the link ID, so trips cannot be listed or scraped.

## 1. Supabase (5 min)
1. Create a free project at supabase.com.
2. SQL Editor -> New query -> paste all of `supabase/schema.sql` -> Run.
3. Project Settings -> API: copy the **Project URL** and the **anon public** key.

## 2. GitHub
1. Create a repo and push these files to the `main` branch.
2. Settings -> Secrets and variables -> Actions -> New repository secret. Add:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
3. Settings -> Pages -> Source: **GitHub Actions**.
4. Push to `main` (or run the workflow from the Actions tab). Your site appears at `https://<user>.github.io/<repo>/`.

## Run locally
```
cp .env.example .env     # fill in your values
npm install
npm run dev
```

## Notes
- Updates appear for everyone within about 4 seconds (polling), and immediately after your own actions.
- Booking the last seat is atomic in the database, so two people can't take the same seat.
- Deleting a car moves its riders back to the waiting list.
- Supabase's free tier pauses projects after about a week of no activity. Open the site (or the Supabase dashboard) to wake it.
