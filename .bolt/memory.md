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
- Admin Dashboard: tabbed layout (Overview, Orders Management) with product form modal; Orders tab shows a live badge with orders awaiting fulfilment
- KPI cards: Total Revenue, Total Orders (with awaiting-fulfilment count), Active Products (in-stock vs. catalog size), Low Stock Alerts (≤5 or sold out)
- 7-month revenue chart plots real order revenue by month; friendly empty state until first order
- Orders Management: table with order number, customer email/name, item count, total, date, color-coded status; dropdown to advance status; cancelled orders locked from updates

## Decisions, constraints & rationale

- Path alias `@/` used for all imports; no extra UI/icon packages installed
- Custom routing pattern: navigate path + popstate handler + view render switch; View type enum extended as routes were added
- CartDrawer includes navigation buttons for demo payment / secure checkout
- Order placement: generates unique order ID (e.g. #ORD-2026-8492), deducts product stock in the database, clears cart UI and saved cart; orders persist per user
- Demo-speed lifecycle auto-advances statuses over a few minutes; admin manual status changes save to DB immediately and reflect in customer's My Orders
- Cancellation of Processing orders restores item stock
- Cart & pricing integrity (hardened):
  - Quantity clamped to [1, available stock] everywhere: "+"/"Buy Now" stop at stock limit, adding an in-cart product caps combined quantity, order placement re-normalizes quantities before send
  - Promo codes validated strictly against predefined list (`SAVE10`, `WELCOME15`, `NEXA20`); codes normalized to uppercase consistently in cart and checkout
  - Discount math clamped to 0–100% — no negative totals, no stacking
  - Server-side `create_order` dedupes/merges duplicate line items per product, caps 100 units per line, caps total order value, and performs atomic stock checks (no oversell under concurrency); wider collision-resistant order-number space
- Admin security (hardened, security audit complete):
  - Product save/delete actions require verified admin session checked server-side; profile `role` not writable by users (no self-escalation)
  - Stale duplicate order-creation function removed; order/review/admin RPCs locked to signed-in users; new trigger functions not directly callable; admin backdoor removed
- Client-side validation for admin product form: positive price, whole-number stock ≥ 0, http/https image URLs; DB enforces same rules
- Data hardening: saved carts/wishlists validated before use; review comments capped at 1,000 chars; no raw-HTML injection points
- Credential hygiene: no secrets in client source; `.env` git-ignored; demo admin seed documented in README as sandbox-only
- Build and typecheck pass; DB security advisor findings reduced to 13, remainder intentional (admin-gated RPCs, public review reads)

## Open questions & assumptions

- No real payment gateway integration intended; card fields validated client-side only
- Order status advancement timing is a demo-speed approximation, not tied to real fulfillment
- Low-stock threshold (≤5) is a hardcoded heuristic, not configurable
- Fixes verified via inspection, build, and DB security scanner — admin login flow and hardened cart/pricing paths not yet clicked through end-to-end in the running app; needs manual confirmation