# Buildnest Review Web Application

A lightweight, high-performance, mobile-first customer feedback and review web application for **Buildnest Nagpur** (Architecture & Interior Design Studio).

Rebuilt using a clean, maintainable, dependency-light architecture:
- **Frontend**: HTML5, Vanilla CSS3, Vanilla JavaScript (No React, Next.js, TypeScript, or Tailwind)
- **Backend**: Node.js with Express & connection pooling (No ORM, No heavy abstractions)
- **Database**: PostgreSQL with atomic conditional updates for multi-user concurrency
- **Content Master**: `Buildnest_Genuine_Review_Suggestions_50.xlsx`

---

## 1. Directory Structure

```text
buildnest-review/
│
├── public/
│   ├── index.html               # Semantic, mobile-first review page
│   ├── css/
│   │   └── style.css            # Vanilla CSS with Buildnest brand tokens
│   ├── js/
│   │   └── app.js               # Vanilla JS managing API, editing & clipboard flow
│   ├── assets/
│   │   ├── logo.svg             # Scalable vector brand logo
│   │   └── images/              # Verified studio photography and favicons
│   │       ├── logo.png
│   │       ├── about_detail.webp
│   │       └── hero_bg.webp
│   └── favicon.ico
│
├── src/
│   ├── server.js                # Express server with security headers & static serving
│   ├── config/
│   │   └── database.js          # PostgreSQL connection pool (pg)
│   ├── routes/
│   │   └── review.routes.js     # API route declarations
│   ├── controllers/
│   │   └── review.controller.js # Request validation & controller logic
│   ├── services/
│   │   └── review.service.js    # Database queries & atomic update logic
│   └── middleware/
│       └── rateLimiter.js       # In-memory sliding-window rate limiter
│
├── database/
│   ├── schema.sql               # PostgreSQL DDL with indexes
│   └── seed.sql                 # Standalone SQL seed of all 50 suggestions
│
├── scripts/
│   ├── import-reviews.js        # Excel workbook parser & database upsert script
│   ├── test_app.js              # Full automated test suite (19 test cases)
│   └── validate_data.py         # Data fidelity verification tool
│
├── .env.example                 # Environment configuration template
├── package.json                 # Minimal dependencies (express, pg, dotenv, cors, xlsx)
├── ecosystem.config.js          # PM2 production configuration
├── nginx.conf                   # Hostinger VPS Nginx reverse proxy configuration
├── deploy.sh                    # Automated deployment script for Ubuntu VPS
└── README.md
```

---

## 2. Brand Identity & Visual System

Directly aligned with the official Buildnest Brand Identity Guidelines:

| Token | Hex Value | Role |
| :--- | :--- | :--- |
| **Deep Teal** | `#0F5C69` | Primary Brand Color (Buttons, headers, accents) |
| **Dark Teal** | `#0A3E47` | Hover & Active States |
| **Rich Bronze** | `#A66B3D` | Accent Color (Eyebrows, tags, highlights) |
| **Deep Plum** | `#4A365A` | Secondary Accent |
| **Soft Ivory** | `#FCFBF9` | Page Background |
| **Pure White** | `#FFFFFF` | Surface Cards |
| **Charcoal Black** | `#1E2125` | Headings Typography |
| **Slate Gray** | `#5F666E` | Body Text |

**Typography**:
- **Headings**: `Montserrat` (400, 500, 600, 700, 800)
- **Body**: `Jost` (300, 400, 500, 600, 700)

---

## 3. Database Schema & Concurrency

### PostgreSQL Table: `review_suggestions`

```sql
CREATE TABLE IF NOT EXISTS review_suggestions (
    id BIGSERIAL PRIMARY KEY,
    review_code VARCHAR(30) UNIQUE NOT NULL,
    serial_number INTEGER NOT NULL,
    category VARCHAR(100) NOT NULL,
    writing_style VARCHAR(50),
    review_text TEXT NOT NULL,
    word_count INTEGER,
    is_used BOOLEAN NOT NULL DEFAULT FALSE,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_review_suggestions_is_used ON review_suggestions (is_used);
CREATE INDEX idx_review_suggestions_category ON review_suggestions (category);
CREATE INDEX idx_review_suggestions_review_code ON review_suggestions (review_code);
CREATE INDEX idx_review_suggestions_avail_cat ON review_suggestions (is_used, category, serial_number);
```

### Atomic Usage Logic (Zero Race Conditions)

When a customer successfully copies a review to their clipboard, the backend executes an atomic conditional update:

```sql
UPDATE review_suggestions
SET 
    is_used = TRUE,
    used_at = NOW()
WHERE review_code = $1
    AND is_used = FALSE
RETURNING review_code, serial_number, category;
```

- If `rowCount === 1`: The suggestion was consumed successfully. Returns `HTTP 200`.
- If `rowCount === 0`: The suggestion was already consumed by another user (or does not exist). Returns `HTTP 409 Conflict`.
- Database transaction safety is fully preserved without manual locks.
- Consumed suggestions are automatically filtered out from `GET /api/reviews`.

---

## 4. Backend API Endpoints

### 1. `GET /health`
Returns health check and database connection status.
```json
{
  "status": "ok",
  "service": "buildnest-review",
  "database": "connected",
  "timestamp": "2026-11-30T02:00:00.000Z"
}
```

### 2. `GET /api/reviews`
Returns all available (unused) review suggestions, sorted by `serial_number ASC`.
- **Query Parameter (Optional)**: `category` (e.g. `?category=Architecture%20%26%20planning`)

Response:
```json
{
  "success": true,
  "count": 50,
  "reviews": [
    {
      "reviewCode": "BN-REV-001",
      "serialNumber": 1,
      "category": "Overall experience",
      "writingStyle": "Warm",
      "reviewText": "My experience with Buildnest was a positive one. I appreciated the way the team handled the work and kept the process moving.",
      "wordCount": 22
    }
  ]
}
```

### 3. `GET /api/reviews/categories`
Returns available categories with counts of unused suggestions.
```json
{
  "success": true,
  "categories": [
    { "name": "Overall experience", "availableCount": 10, "totalCount": 10 },
    { "name": "Architecture & planning", "availableCount": 10, "totalCount": 10 }
  ]
}
```

### 4. `POST /api/reviews/:reviewCode/use`
Atomically records a suggestion as used **after** the customer successfully copies it.
- **Request Body**:
  ```json
  {
    "copied": true
  }
  ```
- **Response (Success - HTTP 200)**:
  ```json
  {
    "success": true,
    "message": "Suggestion recorded as used.",
    "consumed": {
      "review_code": "BN-REV-001",
      "serial_number": 1,
      "category": "Overall experience"
    }
  }
  ```
- **Response (Conflict - HTTP 409)**:
  ```json
  {
    "success": false,
    "message": "This suggestion is no longer available."
  }
  ```
- **Response (Bad Request - HTTP 400)**:
  ```json
  {
    "success": false,
    "message": "Copy confirmation required. Set { copied: true }."
  }
  ```

---

## 5. Excel Import Tooling

The authoritative content master is `Buildnest_Genuine_Review_Suggestions_50.xlsx`.

To import or re-sync reviews into PostgreSQL:

```bash
npm run import-reviews
```

**Import Features**:
- Reads worksheet `Review Suggestions`.
- Validates that exactly 50 records exist.
- Enforces unique `review_code` identifiers (`BN-REV-001` through `BN-REV-050`).
- **Preserves Usage Status**: Uses `ON CONFLICT (review_code) DO UPDATE` to update text/categories without ever resetting `is_used` or `used_at` flags.

---

## 6. Local Setup & Testing

### Prerequisites
- Node.js v18+ (tested on Node v24)
- PostgreSQL 14+ (local instance running)

### Step 1: Install Dependencies
```bash
npm install
```

### Step 2: Configure Environment
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```
Ensure your `DATABASE_URL` is set correctly:
```env
PORT=3000
NODE_ENV=development
DATABASE_URL=postgresql://postgres:password@localhost:5432/buildnest
DB_SSL=false
```

### Step 3: Run Database Migrations & Seed
```bash
npm run import-reviews
```

### Step 4: Run Automated Tests
```bash
npm test
```
Runs 19 automated tests covering health checks, static assets, category filtering, request validation, atomic updates, and 10-client concurrency.

### Step 5: Start Local Server
```bash
npm start
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 7. Production Deployment (Hostinger Ubuntu VPS)

### VPS Environment Map
- **Server IP**: `46.202.162.79`
- **Application Port**: **`3014`** (Free dedicated port)
- **PM2 App Name**: `buildnest-review`
- **PostgreSQL Database**: `buildnest`
- **Database User**: `buildnestuser`
- **Domain Subdomain**: `review.buildnestnagpur.com` (with `reviews.buildnestnagpur.com` alias)

### VPS Deployment Steps

#### 1. Clone into VPS Directory
```bash
sudo mkdir -p /var/www/buildnest-review
sudo chown -R $USER:$USER /var/www/buildnest-review
cd /var/www/buildnest-review
git clone https://github.com/advaitkhangar01/rohan-shahoo-reviews.git .
```

#### 2. Configure Environment (`/var/www/buildnest-review/.env`)
```env
PORT=3014
NODE_ENV=production
DATABASE_URL=postgresql://buildnestuser:YourStrongPasswordHere@localhost:5432/buildnest
DB_SSL=false
ALLOWED_ORIGIN=*
RATE_LIMIT_WINDOW_MS=60000
RATE_LIMIT_MAX_REQUESTS=120
```

#### 3. Install & Seed
```bash
npm install --omit=dev
npm run import-reviews
```

#### 4. Configure PM2
```bash
pm2 start ecosystem.config.js
pm2 save
```

#### 5. Configure Nginx Reverse Proxy
```bash
sudo cp nginx.conf /etc/nginx/sites-available/review.buildnestnagpur.com
sudo ln -sf /etc/nginx/sites-available/review.buildnestnagpur.com /etc/nginx/sites-enabled/

# Obtain SSL Certificate
sudo certbot --nginx -d review.buildnestnagpur.com -d reviews.buildnestnagpur.com

# Verify and reload Nginx
sudo nginx -t
sudo systemctl reload nginx
```

> **Important VPS Rule**: Nginx configuration strictly avoids `listen [::]:80` and `http2` on listen lines to prevent socket collisions with other running virtual hosts.

---

## 8. Verified Links & Touchpoints

- **Google Reviews Direct**: `https://g.page/r/CSkRBiOxGWLrEBM/review`
- **Official Website**: `https://buildnestnagpur.com`
- **WhatsApp Consultation**: `https://api.whatsapp.com/send/?phone=919424708016&text=Hi+Architect+Rohan+Shahoo%2C+I+want+to+discuss+building+my+home+in+Nagpur.&type=phone_number&app_absent=0`
- **Facebook**: `https://www.facebook.com/profile.php?id=61591824793874`
- **Instagram**: `https://www.instagram.com/buildnest_nagpur/`
- **YouTube**: `https://youtube.com/@buildnest_nagpur?si=0qtTGVxOBud0SGtX`
- **Studio Address**: `Panchtara Society, Plot No. 8, behind Orivision Hospital, Panchtara Housing Society Layout, New Narendra Nagar, Manish Nagar, Somalwada, Nagpur, Maharashtra 440015.`
