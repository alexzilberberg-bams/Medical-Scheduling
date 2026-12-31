# Home Visit Scheduler (prototype)

Scheduling for practices that send providers to patients' homes. A patient books
a visit (today through a Visit Connect export, later directly), the office
matches it to a qualified, available provider with the least extra driving, and
the app works out what the office owes each provider, plus their travel
reimbursement.

One Expo (React Native) codebase runs as a web app and as iPhone and Android apps.

## What's in it

**Weekly plan for a large specialty group** (the first button on the welcome screen)
- One screen for an operations manager with three lists: care due, staffing
  changes, and patients to invite. It plans the month 8 to 12 weeks out, before
  the staff schedule is set. The sample group and all its numbers are made up.
- Care due: patients whose clinician asked them to come back and who have nothing
  booked, split into those who suit a PA or NP and those who need a physician.
  New or worse problems, no treatment plan and anything unstable always go to a
  physician. The group's physicians set the rest under Rules.
- Staffing changes: compares the hours needed with open PA and NP time, then
  suggests added half-days only where the clinician, a medical assistant and a
  room are all free. Approve, change or skip each one.
- Patients to invite: most overdue first, up to the open and approved time. Staff
  record contacted, booked, declined, or something new or worse, which takes the
  patient off the list for staff to handle.
- Results: hours filled, overdue patients seen, dollars collected.
- Fit check: four weeks of totals, no patient information, to see whether a group
  has open time and enough patients due back to fill it.
- It reads data only. Staff make the changes in the systems they already use. It
  isn't connected to an EMR or to home visit scheduling, and opening the demo
  leaves the other practices on the device alone.
- Code: `src/lib/plan.ts` (logic), `src/lib/planSeed.ts` (sample group),
  `src/app/(plan)/` (screens).

**Every request handled** (December 2026 update, from Michael's and Jeff's feedback)
- Every request has an owner, a due time (urgent and routine response times are
  set in Practice details) and a status the patient and approved family can see.
  The inbox filters by Mine, Urgent, Overdue and No owner.
- Who asked: the office, the patient, a family member (including one in another
  state), a caregiver or a referring clinician. Family and caregivers see visit
  details only once the patient's permission is recorded, and can ask to be told
  when the provider is on the way and arrives.
- Patient and family request form (`/family`) with larger text, a call-the-office
  button and an "is it urgent" question; staff decide whether it really is urgent.
- Status page (`/family/status/<request id>`): Received, Scheduled, On the way,
  Arrived, Done. Providers tap On my way and Arrived on the visit.
- Urgent visits go to the top, the picker sorts by who can get there soonest, and
  routine visits that overlap can be moved back to the inbox while booking.
- Repeating series (daily, twice a week, weekly, every 2 weeks) booked in one go,
  with the same provider and time when possible; any visit that can't be placed
  waits in the inbox.
- Optional non-medical help category (rides, errands), off by default, and the
  type of organization (house-call practice, home health agency, non-medical home care).
- Results on the Today tab: requests received, time to schedule, scheduled on time,
  visits completed and no-shows over the last 30 days.

**Practice setup** (Setup tab)
- Sign up a practice, add office staff, and give providers app access.
- Provider types the office defines itself: pay per visit or per hour, rate,
  default visit length, gap after each visit, and a travel allowance (mileage
  rate, daily commute deduction, flat amount per visit, optional paid drive time).
- Providers: type, specialties, qualifications, weekly hours, home base, daily
  visit cap, and their own rate or visit length if different from their type.
- Visit types mapped to a default specialty, allowed provider types and required
  qualifications. Schedulers can override the specialty for a booking.
- First visits and follow-ups: a visit type can send the first visit to one set of
  provider types (e.g. physicians) and follow-ups to another (e.g. PA, RN, MA).
  Pay follows whoever does the visit. See `src/lib/stages.ts`.
- Patients with home address and access notes. "Find on map" looks up coordinates.

**Scheduling** (Requests and Schedule tabs)
- Requests inbox (manual or imported from Visit Connect). Each request shows which
  provider types it goes to.
- "Assign to" on a request: change the kind of visit, or switch between first visit
  and follow-up. The app sets this from the patient's earlier visits of the same
  type or specialty; after 12 months without one (set in Practice details) the
  patient counts as new again. In a series, follow-ups are handed to one follow-up provider.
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
