# Buildnest Nagpur — Mobile-First Customer Review & Connect Landing Page

A dedicated, lightweight, high-performance customer engagement and review landing page designed for **Buildnest Nagpur**. Accessed via an NFC tap or QR code scan at the Buildnest studio, project handovers, and customer touchpoints.

Primary conversion: **Help a customer express their genuine experience by selecting a review-writing suggestion, customizing it, copying it, and continuing to Buildnest's Google Business Profile review page.**

Secondary conversions: **Help customers find Buildnest, follow social channels, visit the official website, or chat directly with Architect Rohan Sahoo on WhatsApp.**

---

## 1. Page Layout & Architecture

The layout is deliberately minimal, direct, and mobile-optimized for instant review assistance:
- **No Hero Section:** Customers scanning an NFC tag or QR code are taken straight into the action without wading through promotional banners.
- **Brand Header:** Official Buildnest logo, `NAGPUR | ARCHITECTURE & INTERIORS`, and a prominent `Write Google Review` direct button.
- **Review Suggestions (Core List):** Clean heading (*"Not Sure What to Write?"*), instant search bar, touch-friendly category filter pills, and refined review cards.
- **Live Customisation & 1-Tap Copy:** Instant textarea editor, character/word counters, authenticity alert, and clipboard copy.
- **Direct Google Review Banner:** For clients who prefer writing from scratch.
- **Stay Connected With Buildnest:** 6 direct action cards (Google, Facebook, Instagram, WhatsApp, YouTube, Website).
- **Visit Our Studio:** Verified studio address, studio photography, and Google Maps directions link.
- **Footer:** Brand identity, disclaimer, and dynamic copyright year.

---

## 2. Review Suggestions Architecture (Source of Truth)

All 50 review suggestions are derived directly from the authoritative client workbook:
`Buildnest_Genuine_Review_Suggestions_50.xlsx` (`Review Suggestions` sheet).

### Categories Present:
1. **Overall experience** (10 suggestions)
2. **Architecture & planning** (10 suggestions)
3. **Home & bungalow design** (8 suggestions)
4. **Interior design** (8 suggestions)
5. **Construction & execution** (6 suggestions)
6. **Project coordination** (4 suggestions)
7. **Communication & support** (4 suggestions)

### Data Handling:
- The workbook is parsed into structured, lightweight JSON (`review-suggestions.json`) and a browser-compatible module (`js/review-data.js`).
- **Zero Browser Excel Parser Overhead:** Loads instantaneously under 500ms on mobile connections without pulling in heavy XLSX parsing libraries.
- Future workbook updates can be regenerated in 1 second with `npm run convert-data` (or `python scripts/convert_excel.py`).
- Integrity is verified using `npm run validate` (or `python scripts/validate_data.py`).

---

## 3. Core Features & UX Flow

### A. Suggestion Selection & Live Customization
1. **Interactive Cards:** Each card displays its category badge, writing style pill (e.g. *Warm*, *Professional*, *Conversational*), quotation text, word count, and unique ID (`BN-REV-001` through `BN-REV-050`).
2. **"Use This Suggestion":** Tapping smoothly scrolls to the **Customise Your Review** editor.
3. **Editable Textarea:** The client can freely personalize, rewrite, or expand the suggestion. Includes live word count, character count, and a "Reset to original wording" button.
4. **Authenticity Notice:** Emphasizes: *"Please choose or edit the wording to reflect your actual experience. You are always welcome to write your own feedback."*

### B. Device-Specific Suggestion Consumption (`localStorage`)
- When a customer copies a suggestion, it is marked as used on that specific device (`buildnest_used_reviews`) and hidden from their suggestion pool.
- This ensures returning customers are not repeatedly shown already-used suggestions on their personal phone.
- Total customer control: A discreet *"Restore all suggestions"* toggle is available in the UI.

### C. Reliable Clipboard & Google Flow
- **Modern Clipboard API** (`navigator.clipboard.writeText`) with automatic fallback to `execCommand('copy')` and manual text selection for restricted environments.
- **Copy Feedback Toast & Banner:** Clear visual confirmation: *"Review text copied! You can edit it further on Google before submitting."*
- **Explicit Step Distinction:** Clarifies that copying text does not submit a review.
- **Exact Destination:** Opens Buildnest's official Google Review link:
  `https://g.page/r/CSkRBiOxGWLrEBM/review`

### D. Mobile Sticky Action Bar
- On smartphones, selecting a review surfaces a compact floating bottom bar (`Review Ready • Copy & Continue`), keeping the primary action within thumb's reach while scrolling.

### E. Connect With Buildnest & Studio Section
- **6 Compact Action Cards:**
  1. **Google Reviews** (`Review Us` — highlighted)
  2. **Facebook** (`Find Us`)
  3. **Instagram** (`Follow Us`)
  4. **WhatsApp** (`Chat With Us` — pre-filled consultation message)
  5. **YouTube** (`Subscribe`)
  6. **Website** (`Visit Us`)
- **Verified Studio Address:**
  `Panchtara Society, Plot No. 8, behind Orivision Hospital, Panchtara Housing Society Layout, New Narendra Nagar, Manish Nagar, Somalwada, Nagpur, Maharashtra 440015.`
  - Direct 1-tap Google Maps directions link.

---

## 4. Local Development & Testing

### Prerequisites:
- Node.js (v18+) or Python 3.9+

### Quick Start:
```bash
# 1. Start the zero-dependency local server
npm start
# OR: npm run dev
# OR: node server.js
```

The application will be served at:
- **Local URL:** `http://localhost:3000`
- **Mobile NFC / QR Testing:** `http://<your-lan-ip>:3000` (e.g. `http://172.20.10.2:3000`)

### Validate Data Fidelity:
```bash
npm run validate
# Verifies 100% match between Excel, JSON, and JS data (all 50 records)
```

### Re-convert Excel if modified:
```bash
npm run convert-data
```

---

## 5. Deployment Guide

Because the application is built using standard semantic HTML5, modern CSS3, and modular JavaScript with pre-compiled data, it requires **zero build step** and can be deployed anywhere instantly:

### Option A: Static Hosting (Vercel / Netlify / Cloudflare Pages / GitHub Pages)
- Simply set the publish directory to the project root `.` (or `dist` if copying).
- No build command required.

### Option B: Nginx Web Server
```nginx
server {
    listen 80;
    server_name reviews.buildnestnagpur.com;
    root /var/www/buildnest-reviews;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    location ~* \.(webp|png|ico|css|js|json)$ {
        expires 30d;
        add_header Cache-Control "public, no-transform";
    }
}
```

### Option C: Node.js / PM2 Process Manager
```bash
pm2 start server.js --name "buildnest-reviews"
```

---

## 6. Verification & Quality Assurance Summary

| Check | Status | Verification Detail |
|---|---|---|
| All 50 Suggestions Loaded | **PASSED** | 50 records matched between Excel, JSON, and JS |
| Unique Review IDs | **PASSED** | `BN-REV-001` through `BN-REV-050` verified |
| Real-time Category Filtering | **PASSED** | All 7 categories filter correctly with counts |
| Keyword Search | **PASSED** | Instant search with clear button and empty state |
| Suggestion Selection & Edit | **PASSED** | Populates textarea, live word & char count, reset option |
| Clipboard Copy & Fallback | **PASSED** | Modern API + fallback + feedback toasts |
| Device-Specific State | **PASSED** | LocalStorage persistence; hidden suggestions restore toggle |
| Google Review Destination | **PASSED** | Opens exact verified link `CSkRBiOxGWLrEBM/review` |
| Social & Contact Links | **PASSED** | WhatsApp, Instagram, Facebook, YouTube, Website functional |
| Responsive Breakpoints | **PASSED** | 320px, 360px, 375px, 390px, 414px, 430px, 768px, 1024px, 1440px |
| 44px+ Touch Targets | **PASSED** | All interactive controls meet or exceed accessibility standards |
