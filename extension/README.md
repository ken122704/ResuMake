# ResuMake Copilot Chrome Extension (Manifest V3)

Companion extension for **ResuMake** that works on **OnlineJobs.ph**, **JobStreet**, **Indeed**, and major ATS boards (**Greenhouse**, **Lever**, **Workday**).

## Load in Chrome (30 seconds)
1. Open `chrome://extensions` in Chrome.
2. Enable **Developer mode** (top right).
3. Click **Load unpacked** and select `d:\resumake\extension`.
4. Open ResuMake (`http://localhost:3000/profile#extension`) and click **Connect Chrome Extension**.

## What It Does
- **Scan Page Best Matches:** On OnlineJobs.ph, JobStreet, or Indeed search pages, ranks visible jobs against your Master Resume, injects live **Match %** badges onto cards, and syncs them into `/jobs`.
- **Tailor & Autofill This Job:** Generates a new tailored pure-black Harvard ATS resume copy + vector PDF + OnlineJobs pitch, attaches the PDF to `<input type="file">`, autofills contact/profile/Q&A fields, and copies your pitch to the clipboard.
- **Auto-Add to Tracker:** Automatically logs applications to `/tracker` when you submit (or via the **Log as Applied** button).
