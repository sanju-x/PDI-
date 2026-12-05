# Changelog

## 2026-12-05
- Glass theme. A grouped floating left menu with coloured icons hides after 3 seconds, or straight away on a click outside it. Added the new A.M. Motors logo.
- New **Accessories** page: the ACSRS dashboard read live from Google Drive every 5 minutes. The uploaded copy is used if Drive can't be read.
- New Overview cards: delivery count, MGA per car, VASP per car, cooling film % and count, under body % and count, and low-MGA deliveries. Each card opens the Accessories page.
- The tax invoice (inside the ACSRS file) now counts as a delivery source, together with both delivery reports.
- Labour now sits above Accessories and IBND on Overview.
- Every chart and table has Excel, Image (PNG at 2x) and Full-screen buttons.
- Excel downloads are colour-formatted, with:
  - all borders;
  - bold borders on column headers, sub-header rows and totals;
  - centred numbers;
  - a frozen header and filters.
- Website: reports and the ACSRS file now refresh every 5 minutes.
- New `SITE_PASSWORD` option and `/api/health` check.
