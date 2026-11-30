# Technical Audit Report 07: Infrastructure & Deployment

**Audit Target**: Hostinger VPS Deployment, PM2 Process & Nginx Reverse Proxy  
**Audit Date**: November 30, 2026  
**Auditor**: Antigravity Technical Audit Engine  
**Status**: VERIFIED & AUDITED  

---

## 1. Executive Summary

The deployment architecture was audited against the existing Hostinger Ubuntu VPS (`168.231.102.17`) environment to guarantee that the review page can run reliably and in complete isolation from the primary Buildnest website and other tenant services.

The deployment configuration strictly adheres to all VPS socket binding constraints, uses dedicated port `3014`, and provides automated deployment scripts.

---

## 2. Shared VPS Environment & Port Mapping

### VPS Port Allocation

| Port | Service Name | Status | Conflict Check |
| :--- | :--- | :--- | :--- |
| **3000** | `aquasaver` | Active on VPS | No conflict |
| **3001** | `w4y-api` | Active on VPS | No conflict |
| **3012** | `buildnest-website` (Next.js) | Active on VPS | No conflict |
| **3013** | `buildnest-software` (WMS) | Active on VPS | No conflict |
| **3014** | **`buildnest-review` (This App)** | **Assigned** | **Clean / Dedicated** |

---

## 3. Nginx Reverse Proxy Configuration Audit (`nginx.conf`)

### Adherence to VPS Nginx Protocol Rules

> **Critical VPS Rule**:
> - Do **NOT** use `listen [::]:80`. Use `listen 80;` only.
> - Do **NOT** use `http2` on the `listen` line (e.g., `listen 443 ssl http2;`). Use `listen 443 ssl;` only.

```nginx
server {
    listen 80;
    server_name reviews.buildnestnagpur.com;
    ...
}

server {
    listen 443 ssl;
    server_name reviews.buildnestnagpur.com;
    ...
}
```

**Audit Assessment**:
- [x] Zero occurrences of `[::]:80`.
- [x] Zero occurrences of `http2` keyword on the `listen` directive.
- [x] Clean upstream proxy pass to `http://127.0.0.1:3014`.
- [x] `X-Forwarded-For`, `X-Real-IP`, and `X-Forwarded-Proto` correctly propagated.
- [x] Static assets caching directive configured with `expires 7d`.
- [x] Gzip compression enabled for HTML, CSS, JavaScript, JSON, and SVG.

---

## 4. PM2 Process Configuration Audit (`ecosystem.config.js`)

```javascript
module.exports = {
  apps: [
    {
      name: 'buildnest-review',
      script: 'src/server.js',
      cwd: '/var/www/buildnest-review',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '300M',
      env: {
        NODE_ENV: 'production',
        PORT: 3014
      }
    }
  ]
};
```

**Audit Assessment**:
- `instances: 1` with `exec_mode: 'fork'` is appropriate for an in-memory rate-limited utility service without Redis.
- `max_memory_restart: '300M'` provides a safety boundary against memory leaks on the shared VPS.
- `watch: false` prevents accidental process churn during log writes.

---

## 5. Deployment Script Audit (`deploy.sh`)

The deployment script executes a 5-step automation sequence:
1. `git pull origin main`
2. `npm install --omit=dev`
3. `npm run import-reviews` (idempotent upsert preserving `is_used` flags)
4. `pm2 reload buildnest-review --update-env`
5. Probes `http://127.0.0.1:3014/health` for validation

**Audit Assessment**:
- The deployment script is safe and non-destructive.
- It validates the health probe before reporting completion.
- Isolation from `/var/www/buildnest-software` and `/var/www/buildnest-website` is guaranteed.
