# Home Visit Scheduler (prototype)

Scheduling for practices that send providers to patients' homes. A patient books
a visit (today through a Visit Connect export, later directly), the office
matches it to a qualified, available provider with the least extra driving, and
the app works out what the office owes each provider, plus their travel
reimbursement.

One Expo (React Native) codebase runs as a web app and as iPhone and Android apps.

## What's in it

**Practice setup** (Setup tab)
- Sign up a practice, add office staff, and give providers app access.
- Provider types the office defines itself: pay per visit or per hour, rate,
  default visit length, gap after each visit, and a travel allowance (mileage
  rate, daily commute deduction, flat amount per visit, optional paid drive time).
- Providers: type, specialties, qualifications, weekly hours, home base, daily
  visit cap, and their own rate or visit length if different from their type.
- Visit types mapped to a default specialty, allowed provider types and required
  qualifications. Schedulers can override the specialty for a booking.
- Patients with home address and access notes. "Find on map" looks up coordinates.

**Scheduling** (Requests and Schedule tabs)
- Requests inbox (manual or imported from Visit Connect).
- For each request the app lists matching providers with their earliest open
  slot, drive time, extra driving added to their day and estimated pay. Turning
  on "Show providers who don't match" allows an override, with a required reason.
- Day schedule per provider with travel legs, total driving and a Google Maps route.
- Visit page: complete (with actual minutes for hourly pay), no-show, cancel
  (puts the request back in the inbox), reschedule or reassign.

**Pay** (Pay tab)
- Provider pay per period, invoices with numbering (mark paid, void), and invoice PDFs.
- Travel reimbursement PDF per provider and period, ready to upload to an expenses app.

**Extras**
- Visit Connect import: paste a JSON export (or load sample bookings). Bookings
  are matched to visit types by name and to existing patients by phone or name.
  See `src/lib/visitConnect.ts` for the format.
- Patient reminders by text or email (opens the device's messaging app with the
  practice's template filled in).
- Add to calendar: .ics file or Google Calendar link; providers can add their whole day.

**Provider app**: providers sign in to see "My day" (visits, drive times, route)
and "Earnings" (pay, travel reimbursement PDF, invoices).

## Prototype limits

- Data is stored on the device (localStorage / AsyncStorage). Every record carries
  a `practiceId`, so moving to a hosted database (e.g. Supabase with row-level
  security per practice) is the next step for real multi-practice use.
- Sign-in has no password yet.
- Travel time is estimated from straight-line distance (x1.3 road factor, 28 mph
  average, 5 min parking). Swap `estimateTravel` in `src/lib/travel.ts` for a
  routing API later. Addresses without coordinates use a flat estimate.
- Reminders are not sent automatically; that needs an SMS/email service.
- Not HIPAA-ready.

## Run it

```bash
npm install
npx expo start          # press w for web, or scan the QR code with Expo Go
npm run typecheck
npm run build:web       # static web build in dist/
npm run build:artifact  # web build that runs from any folder, in dist-artifact/
```

## Code map

- `src/app/` screens (Expo Router). `(office)` tabs for staff, `(provider)` tabs for providers.
- `src/lib/types.ts` data model; `scheduling.ts` matching and slots; `pay.ts`
  invoices and travel; `actions.ts` database operations; `seed.ts` demo practice.
- `src/lib/pdf.ts` invoice and travel PDF layouts; `files.ts` PDF and file saving
  on web and phones; `calendar.ts` .ics and reminders.
