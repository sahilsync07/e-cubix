# e-Cubix — Project Context & Architecture Guide

> **For future AI assistants:** Read this before making any changes inside `C:\Projects\all-companies\e-cubix`.

---

## 1. Origin & Migration History
- **Origin:** Built during Dec 26–29, 2026 inside `c:\Projects\all-companies\sbe` (`cubix-catalog/cubix-app.html` and `frontend/public/cubix-standalone/index.html`), then **completely migrated out** to its own standalone workspace at `C:\Projects\all-companies\e-cubix` with **zero traces left in `sbe`**.
- **Strict Separation from `e-SBE`:**
  - **`e-SBE`** (`c:\Projects\all-companies\sbe`) uses **`sahilsync07/sbe-photos`** (GitHub + jsDelivr) and **Cloudinary (`dieqsg5tr`)**.
  - **`e-Cubix`** (`c:\Projects\all-companies\e-cubix`) uses **ImageKit (`sbesfskil`)** exclusively. **Never mix ImageKit URLs into `sbe` or vice versa.**

---

## 2. Files in This Folder
| File | Size | Purpose |
| :--- | :--- | :--- |
| `index.html` | ~440 KB | Complete **standalone single-file web app** (originally named `cubix-app.html`). Embeds CSS, JS, base64 transparent Cubix logo, and all `window.CUBIX_CATALOG` items inline so it runs directly with zero external local dependencies. |
| `cubix.html` | ~55 KB | Original **Atelier** UI design reference template (`#F3F2EE` plateau neumorphic system, Playfair Display + Inter, floating bottom pill nav) that `index.html` was styled after (adapted to a crisp white `#FFFFFF` / `#F7F8FA` theme). |
| `CONTEXT.md` | — | This architecture & history guide. |

---

## 3. Image CDN & Data Pipeline (ImageKit)
- **ImageKit Account ID:** `sbesfskil` (Forever Free tier: **20 GB storage**, **20 GB/month bandwidth**, unlimited basic transforms, no credit card required).
- **URL Endpoint:** `https://ik.imagekit.io/sbesfskil/cubix/<code-color>.jpg`
  - Grid cards request optimized WebP thumbnails: `?tr=w-420,f-webp,q-80`
  - Detail modal requests high-res: `?tr=w-900,q-85`
- **Source Photo Preparation & Cleanup:**
  - Originally OCR-renamed `4,078` full-size Cubix Telegram export photos (`C:\Projects\all-companies\cubix photos for sorting and not for pushing into cloud`, skipping `_thumb.jpg` files and stripping letter prefixes like `E 4052` → `4052 - black.jpg`), recovering `3,764` (`92.3%`).
  - **Pre-2024 Purge:** `1,206` photos from `2020–2023` were deleted from ImageKit `/cubix` and excluded from the app (local backup remains in `C:\Projects\all-companies\cubix photos for sorting...`).
  - **Active Catalog:** **`2,012` photos (`2024–2026`)**, sorted **newest → oldest** by original photo timestamp.

---

## 4. Catalog Schema & Classification Rules (`window.CUBIX_CATALOG`)
Each item inside `window.CUBIX_CATALOG` in `index.html` has:
```json
{
  "code": "12020",
  "color": "brown",
  "url": "https://ik.imagekit.io/sbesfskil/cubix/12020-brown.jpg",
  "year": 2026,
  "cat": "Men",
  "date": "2026-12-22 14:02:51"
}
```
- **Category Tabs:** `All`, `Men`, `Women`, `Girls`, `Boys`, `Men XL`, `Women XL`
- **Size-Based Classification Rules (verified via OCR + article-prefix voting):**
  - **Men:** `6x10`, `7x10`, `7x11`, `6x11`, `7x12`, `6x12`, `5x10` (and `10xxx` prefix series)
  - **Women:** `4x8`, `5x8`, `5x9`, `6x9`
  - **Girls / Boys:** `11x13`, `10x12`, `10x13`, `1x4`, `1x5` (when not an adult XL series)
  - **Men XL / Women XL:** `11-13`, `10-12`, `10-13`, `11-12`, `11-14` belonging to a `Men` or `Women` adult article code (note: Cubix posters use a tilted yellow `XL` badge that low-res OCR misses, so XL detection relies on size + article-code gender cross-reference).

---

## 5. UI & Feature Specs (`index.html`)
- **Visual Theme:** Crisp **white** (`#FFFFFF` / `#F7F8FA`) keeping the Atelier plateau/neumorphic bevel & soft shadow effects (`--plateau-card`, `--plateau-btn-light`, `--plateau-btn-dark`, `--plateau-float-nav`).
- **Header:** Transparent Cubix logo (`data:image/png;base64`), **Admin Upload JSON icon** (`openJsonModal()` — currently hardcoded prototype showing `"JSON file uploaded successfully"` + toast `"Live stock will be updated in a few minutes"`), and **Bag icon**.
- **Product Cards:** Edge-to-edge top/left/right image with curved bottom-left/bottom-right corners (`border-radius: 0 0 16px 16px`), heart save button on **top-left**, article code + color + `+` add-to-bag button below.
- **Detail Modal:** Touch swipe (`←` / `→`), arrow buttons, dot indicators, color variant switcher (`byCode[code]`), `Add to Bag`, `Open Full Size ↗`.
- **Bottom Nav:** Floating pill with **Home**, **Saved**, and **Bag** (persisted via `localStorage`, one-tap **Copy Order List for WhatsApp**).
- **Important Mobile Viewer Note:** Opening raw `.html` inside WhatsApp / Android HTML Viewer blocks external `https://` images and JS — always host via HTTPS (GitHub Pages / Netlify / Vercel) or serve via HTTP (`python -m http.server 8080 --bind 0.0.0.0`).

---

## 6. Pending / Future Roadmap
1. **Authentication + Hosting:** Planned AWS Cognito (phone-number OTP) + S3/CloudFront hosting on `ap-south-1` (previously blocked awaiting AWS account billing/subscription activation on account `768040537446`).
2. **Real Live Stock JSON Upload:** Wire the Admin `Upload JSON` modal in `index.html` to a real backend/GitHub push or ImageKit/JSON sync so live stock updates dynamically instead of using the embedded static array.
3. **Standalone Hosting:** Deploy `C:\Projects\all-companies\e-cubix` to its own dedicated repo/GitHub Pages site (since `cubix-standalone` was removed from `sahilsync07/sbe`).
