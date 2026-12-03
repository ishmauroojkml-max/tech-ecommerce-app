# Project memory

## Product intent & audience

- E-commerce store built with Vite + React, Tailwind CSS, Lucide React icons
- Full end-to-end shopping flow: catalog → cart → multi-step checkout → order confirmation → order history ("My Orders")
- Audience: shoppers/end-users; payments are simulated demo only (no real charges), clearly labeled as such

## Brand personality & voice

- Modern, polished, premium e-commerce experience
- "Beautiful, not cookie cutter" — production-worthy UI is a core expectation

## Visual design & UX direction

- Dark-mode UI with indigo gradients and glowing sheen effects
- 3D credit card preview: live-updating, flips to back on CVC focus; auto-formatting (card number spaced in 4s, expiry MM/YY); brand detection badge (VISA, Mastercard, AMEX, Discover)
- Smooth focus animations on inputs; field validation with inline error hints
- Checkout: three labeled steps — Shipping details, Payment method (Card or Cash on Delivery), Review & place order — with order summary sidebar carrying promo discount and total
- Success/confirmation: animated checkmark, receipt summary, order number, delivery details, "Continue shopping" CTA
- Simulated processing delay (~1.8s) with loading spinner before success screen
- My Orders: visual progress timeline (Processing → Shipped → Delivered), color-coded status badges, expandable receipts (items, payment method, total, shipping address); Processing orders cancellable

## Decisions, constraints & rationale

- Component route: `DemoPaymentForm` as a view/component wired into App routing; later superseded by full multi-step checkout page
- Path alias `@/` used for all imports; no extra UI/icon packages installed
- Custom routing pattern: navigate path + popstate handler + view render switch; View type enum extended as routes were added
- CartDrawer includes navigation buttons for demo payment / secure checkout
- Order placement: generates unique order ID (e.g. #ORD-2026-8492), deducts quantities from product stock in the database, clears cart UI and saved cart
- Orders persist per user in the database; demo-speed lifecycle auto-advances statuses over a few minutes
- Cancellation of Processing orders restores item stock
- Old unused checkout modal code removed after replacement

## Open questions & assumptions

- No real payment gateway integration intended; card fields validated client-side only
- Payment/order state persists in DB, but no order history integration beyond My Orders receipts
- Order status advancement timing is a demo-speed approximation, not tied to real fulfillment