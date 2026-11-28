# Juktora — Developer HTML & CSS Design Customization Guide

Juktora is engineered with a **strictly decoupled Data Layer and Presentation Layer**. Any web developer can update the HTML markup, JSX templates, or CSS stylesheets to redesign the website **without losing or corrupting any user data**.

---

## 1. How Data Stays 100% Safe During Design Updates

All application state and user-generated content live exclusively in the isolated persistence service (`src/services/db.ts`) using version-locked browser storage keys:

- `juktora_users_v4` — Registered accounts, profiles, avatars, verification badges, and friends
- `juktora_posts_v4` — All Video, Photo, and Text posts, reactions, comments, replies, saved items, and privacy settings
- `juktora_stories_v4` — User stories and 24h notes
- `juktora_groups_v4` & `juktora_pages_v4` — Communities, pages, members, and followers
- `juktora_conversations_v4` & `juktora_messages_v4` — Real-time Messenger chats
- `juktora_payment_config_v4` & `juktora_payment_requests_v4` — Payment gateway settings and requests

**Guarantee:** On startup, `JuktoraDB` reads existing records first and **never overwrites** existing user data when HTML, CSS, or UI components are updated and redeployed.

---

## 2. Instant Design Updates via HTML & CSS (No Rebuild Required)

Even inside the built Netlify deployment folder, any developer can open **`index.html`** and **`custom-theme.css`** in any code editor:

### A. Edit Global Colors, Fonts, & Card Styling (`custom-theme.css`)
Update CSS custom properties in `/custom-theme.css`:
```css
:root {
  --jk-font-sans: 'Plus Jakarta Sans', sans-serif;
  --jk-bg-page: #18191a;
  --jk-bg-header: #242526;
  --jk-bg-card: #242526;
  --jk-border-card: #1e293b;
  --jk-brand-primary: #1877F2;
  --jk-card-radius: 16px;
}
```

### B. Target Semantic HTML Classes & Attributes
Every major layout region and post card exposes clean semantic HTML hooks:
- `[data-juktora-section="app-shell"]` / `.jk-app-shell`
- `[data-juktora-section="header"]` / `.jk-header`
- `[data-juktora-section="sidebar-left"]` / `.jk-sidebar-left`
- `[data-juktora-section="feed-main"]` / `.jk-feed-container`
- `[data-juktora-section="create-post-box"]` / `.jk-create-post-box`
- `.jk-post-card` (with `data-juktora-post-type="video"`, `"photo"`, or `"text"`)
  - `.jk-post-header`
  - `.jk-post-body`
  - `.jk-post-media`
  - `.jk-post-actions`
  - `.jk-post-comments`

### C. Inject Custom HTML Banners or Footers (`index.html`)
`index.html` includes two ready-to-use HTML slots:
- `<div id="juktora-custom-top-banner"></div>`
- `<div id="juktora-custom-footer"></div>`

---

## 3. Full Source Component Editing (JSX / HTML Templates)

When editing source templates (`src/components/*.tsx`), keep calls to `db.*` methods intact and freely rearrange HTML tags, Tailwind classes, icons, or layout grids, then run:
```bash
npm run build
```
Upload the newly built `dist/` folder to Netlify — all existing user accounts, posts, photos, videos, and messages on that domain remain intact.
