# Project memory

## Product intent & audience

- E-commerce store built with Vite + React, Tailwind CSS, Lucide React icons
- Full end-to-end shopping flow: catalog → cart → multi-step checkout → order confirmation → order history ("My Orders")
- Audience: shoppers/end-users; payments are simulated demo only (no real charges), clearly labeled as such
- Admin Dashboard is data-driven and CRUD-complete: product create/edit/delete, stock updates, live KPIs, and order management — all persisted in the database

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
- Old unused checkout modal code removed after replacement
- Admin security: server-side role check gates the admin order list and status updates (admin-only)
- All admin mutations (products, stock, statuses) persist in the database so nothing resets on refresh

## Open questions & assumptions

- No real payment gateway integration intended; card fields validated client-side only
- Order status advancement timing is a demo-speed approximation, not tied to real fulfillment
- Low-stock threshold (≤5) is a hardcoded heuristic, not configurable