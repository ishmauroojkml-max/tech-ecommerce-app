# Project memory

## Product intent & audience

- E-commerce store built with Vite + React, Tailwind CSS, Lucide React icons
- Full end-to-end shopping flow: catalog → cart → multi-step checkout → order confirmation → order history ("My Orders")
- Audience: shoppers/end-users; payments are simulated demo only (no real charges), clearly labeled as sandbox
- Admin Dashboard is data-driven and CRUD-complete: product create/edit/delete, stock updates, live KPIs, and order management — all persisted in the database
- Admin login documented in README as sandbox-only demo credentials (`admin@tech.com`)

## Brand personality & voice

- Modern, polished, premium e-commerce experience
- "Beautiful, not cookie cutter" — production-worthy UI is a core expectation

## Visual design & UX direction

- Dark-mode UI with indigo gradients and glowing sheen effects
- 3D credit card preview: live-updating, flips to back on CVC focus; auto-formatting (card number spaced in 4s, expiry MM/YY); brand detection badge (VISA, Mastercard, AMEX, Discover)
- Smooth focus animations on inputs; field validation with inline error hints
- Checkout: three labeled steps — Shipping details, Payment method (Card or Cash on Delivery), Review & place order — with order summary sidebar carrying promo discount and total
- Success/confirmation: animated checkmark, receipt summary, order number, delivery details, "Continue shopping" CTA; simulated processing delay (~1.8s) with loading spinner
- My Orders: visual progress timeline (Processing → Shipped → Delivered), color-coded status badges, expandable receipts; Processing orders cancellable
- Admin Dashboard: tabbed layout (Overview, Orders Management) with product form modal; live badge for orders awaiting fulfilment; KPI cards (Total Revenue, Total Orders, Active Products, Low Stock Alerts ≤5/sold out); 7-month revenue chart with friendly empty state
- Orders Management: table with color-coded status, dropdown to advance status; cancelled orders locked from updates
- New crash/error pattern: app-wide error boundary renders a clean "Something went wrong" recovery screen (with reload button, reassurance that cart/orders are safe) instead of a blank page

## Decisions, constraints & rationale

- Path alias `@/` used for all imports; no extra UI/icon packages installed
- Custom routing pattern: navigate path + popstate handler + view render switch; View type enum extended as routes were added
- CartDrawer includes navigation buttons for demo payment / secure checkout
- Order placement: unique order ID (e.g. #ORD-2026-8492), deducts stock in DB, clears cart UI and saved cart; orders persist per user
- Demo-speed lifecycle auto-advances statuses over a few minutes; admin manual status changes save to DB immediately
- Cancellation of Processing orders restores item stock
- Cart & pricing integrity: quantities clamped to [1, stock] everywhere; strict promo code list (`SAVE10`, `WELCOME15`, `NEXA20`) with consistent uppercase normalization; discount clamped 0–100%; server-side `create_order` dedupes line items, caps 100 units/line and total order value, atomic stock checks (no oversell)
- Admin security: server-side admin session checks on product save/delete; `role` not user-writable; order/review/admin RPCs locked to signed-in users; no callable backdoors
- Admin product form validation (positive price, stock ≥ 0, http/https image URLs) mirrored in DB
- Data hardening: saved carts/wishlists validated before use; review comments capped at 1,000 chars; no raw-HTML injection points
- Safe error handling (complete):
  - Guarded localStorage writes — storage-full/blocked (e.g. private browsing) falls back to in-memory operation, no crash
  - App-wide error boundary prevents blank-page crashes with clean recovery UI
  - Central friendly-error translator used by all forms (auth, reviews, order placement/cancellation, admin save/delete/status): known cases map to helpful guidance (wrong password, too many attempts, out of stock, session expired, connection lost); raw DB codes/permission denials hidden — users see plain "please try again" style messages; technical details go to console only
- Build and typecheck pass; DB security advisor findings reduced to 13, remainder intentional

## Open questions & assumptions

- No real payment gateway integration intended; card fields validated client-side only
- Order status advancement timing is a demo-speed approximation, not tied to real fulfillment
- Low-stock threshold (≤5) is a hardcoded heuristic, not configurable
- All four security passes verified via code review, build, and DB security scanner only — no end-to-end manual click-through yet (admin login with README credentials, hardened cart limits, error-boundary behavior in running app)