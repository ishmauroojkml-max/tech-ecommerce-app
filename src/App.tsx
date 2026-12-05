import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { fromOrderRow, fromProductRow, type CartItem, type CartItemRow, type Order, type OrderRow, type Product, type ProductRow, type Review, type User, type View } from '@/types';
import DemoPaymentForm from '@/components/DemoPaymentForm';
import CheckoutPage, { OrderReceipt, type PaymentMethod, type PlacedOrder, type ShippingDetails } from '@/components/CheckoutPage';
import { categories, currency, formatDate, friendlyError, isValidEmail, isValidHttpUrl, toNonNegativeInteger, toPositiveNumber } from '@/lib/utils';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Heart,
  LayoutDashboard,
  LogOut,
  Menu,
  Minus,
  Package,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Star,
  Tag,
  Trash2,
  TriangleAlert,
  UserRound,
  X,
  Zap,
} from 'lucide-react';

const PROMO_CODES: Record<string, { discount: number; label: string }> = {
  SAVE10: { discount: 0.1, label: '10% off your order' },
  WELCOME15: { discount: 0.15, label: '15% off your first order' },
  NEXA20: { discount: 0.2, label: '20% off — flash deal' },
};

const TAX_RATE = 0.08;
const FREE_SHIPPING_THRESHOLD = 100;
const SHIPPING_FEE = 9.99;

function orderTotals(subtotal: number, promoDiscount: number) {
  const safeDiscount = Math.min(Math.max(promoDiscount, 0), 1);
  const discountAmount = subtotal * safeDiscount;
  const afterDiscount = Math.max(subtotal - discountAmount, 0);
  const shipping = subtotal === 0 || afterDiscount >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE;
  const tax = afterDiscount * TAX_RATE;
  return { discountAmount, shipping, tax, total: afterDiscount + shipping + tax };
}

type Toast = { id: number; message: string; kind: 'success' | 'error' | 'info' };

function ToastStack({ toasts, onDismiss }: { toasts: Toast[]; onDismiss: (id: number) => void }) {
  return (
    <div className="toast-stack" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast toast-${toast.kind}`} role="status">
          {toast.kind === 'success' && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />}
          {toast.kind === 'error' && <TriangleAlert className="h-4 w-4 shrink-0 text-red-400" />}
          {toast.kind === 'info' && <Bell className="h-4 w-4 shrink-0 text-indigo-300" />}
          <span className="flex-1">{toast.message}</span>
          <button onClick={() => onDismiss(toast.id)} className="rounded p-0.5 text-slate-400 hover:text-white" aria-label="Dismiss notification"><X className="h-3.5 w-3.5" /></button>
        </div>
      ))}
    </div>
  );
}

const seedProducts: Product[] = [
  { id: 1, name: 'iPhone 15 Pro Max', category: 'Smartphones', price: 999, originalPrice: 1199, rating: 4.9, reviews: 128, image: 'https://images.pexels.com/photos/13844013/pexels-photo-13844013.jpeg?auto=compress&cs=tinysrgb&h=650&w=940', badge: 'Hot Deal', stock: 12, description: 'A17 Pro chip, 48MP camera with 5x telephoto zoom, 6.7-inch Super Retina XDR display, and titanium build.' },
  { id: 2, name: 'Dell XPS 13 Plus', category: 'Laptops', price: 1099, originalPrice: 1299, rating: 4.8, reviews: 86, image: 'https://images.pexels.com/photos/129205/pexels-photo-129205.jpeg?auto=compress&cs=tinysrgb&h=650&w=940', badge: '20% Off', stock: 8, description: '13.4-inch edge-to-edge display, 12th Gen Intel Core, zero-lattice keyboard, and quad speakers.' },
  { id: 3, name: 'Sony WH-1000XM5', category: 'Audio', price: 299, originalPrice: 399, rating: 4.9, reviews: 214, image: 'https://images.pexels.com/photos/14935011/pexels-photo-14935011.jpeg?auto=compress&cs=tinysrgb&h=650&w=940', badge: 'Best Seller', stock: 25, description: 'Industry-leading noise cancellation, 30-hour battery life, and Hi-Res audio with 8-microphone array.' },
  { id: 4, name: 'Samsung Galaxy Watch 6', category: 'Smartwatches', price: 249, originalPrice: 329, rating: 4.7, reviews: 74, image: 'https://images.pexels.com/photos/12564670/pexels-photo-12564670.jpeg?auto=compress&cs=tinysrgb&h=650&w=940', badge: 'New', stock: 4, description: 'Always-on AMOLED display, sleep coaching, body composition analysis, and seamless Android integration.' },
  { id: 5, name: 'AirPods Pro 2nd Gen', category: 'Audio', price: 189, originalPrice: 249, rating: 4.8, reviews: 165, image: 'https://images.pexels.com/photos/33298190/pexels-photo-33298190.jpeg?auto=compress&cs=tinysrgb&h=650&w=940', badge: '15% Off', stock: 30, description: 'H2 chip with 2x more Active Noise Cancellation, Adaptive Transparency, and Personalized Spatial Audio.' },
  { id: 6, name: 'Canon EOS R50', category: 'Cameras', price: 549, originalPrice: 699, rating: 4.6, reviews: 42, image: 'https://images.pexels.com/photos/38555191/pexels-photo-38555191.jpeg?auto=compress&cs=tinysrgb&h=650&w=940', badge: 'Limited', stock: 3, description: '24.2MP APS-C sensor, Dual Pixel CMOS AF II, 4K video, and guided UI for creators stepping up.' },
];

function StarRating({ value, onChange, size = 'h-4 w-4' }: { value: number; onChange?: (v: number) => void; size?: string }) {
  return (
    <div className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          disabled={!onChange}
          onClick={() => onChange?.(star)}
          className={onChange ? 'hover:scale-110 transition-transform' : 'cursor-default'}
        >
          <Star className={`${size} ${star <= value ? 'fill-[#f6b51b] text-[#f6b51b]' : 'fill-transparent text-slate-300'}`} />
        </button>
      ))}
    </div>
  );
}

function ProductCard({ product, onAdd, onBuyNow, onToggleWishlist, inWishlist, onView }: { product: Product; onAdd: (product: Product) => void; onBuyNow: (product: Product) => void; onToggleWishlist: (product: Product) => void; inWishlist: boolean; onView: (id: number) => void }) {
  const outOfStock = product.stock !== undefined && product.stock <= 0;
  const lowStock = product.stock !== undefined && product.stock > 0 && product.stock <= 5;
  return (
    <article className="product-card group">
      <div className="relative flex h-52 items-center justify-center overflow-hidden rounded-2xl bg-[#f3f5fb]">
        {product.badge && <span className="absolute left-3 top-3 z-10 rounded-md bg-[#ef2d48] px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-white">{product.badge}</span>}
        {outOfStock && <span className="absolute right-3 top-3 z-10 rounded-md bg-slate-800 px-2 py-1 text-[10px] font-bold uppercase text-white">Out of stock</span>}
        <button
          aria-label={inWishlist ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
          onClick={() => onToggleWishlist(product)}
          className={`absolute right-3 top-3 z-10 rounded-full p-2 shadow-sm transition ${inWishlist ? 'bg-[#ef2d48] text-white' : 'bg-white/90 text-slate-400 hover:text-[#ef2d48]'}`}
        >
          <Heart className={`h-4 w-4 ${inWishlist ? 'fill-white' : ''}`} />
        </button>
        <img src={product.image} alt={product.name} onClick={() => onView(product.id)} className="h-full w-full cursor-pointer object-cover mix-blend-multiply transition duration-500 group-hover:scale-105" />
      </div>
      <div className="space-y-2.5 px-1 pt-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">{product.category}</p>
        <h3 className="cursor-pointer truncate text-sm font-bold text-slate-900 hover:text-[#4438ca]" onClick={() => onView(product.id)}>{product.name}</h3>
        <div className="flex items-center gap-1 text-xs">
          <Star className="h-3.5 w-3.5 fill-[#f6b51b] text-[#f6b51b]" />
          <span className="font-semibold text-slate-700">{product.rating}</span>
          <span className="text-slate-400">({product.reviews})</span>
        </div>
        {product.stock !== undefined && product.stock > 0 && product.stock <= 5 && <p className="text-[10px] font-bold text-orange-500">Only {product.stock} left!</p>}
        {product.stock === 0 && <p className="text-[10px] font-bold text-red-500">Out of stock</p>}
        {product.stock !== undefined && product.stock > 5 && <p className="text-[10px] font-bold text-emerald-600">{product.stock} in stock</p>}
        <div className="flex items-center gap-2 pt-1">
          <div className="min-w-0">
            <span className="text-base font-extrabold text-slate-900">{currency(product.price)}</span>
            <span className="ml-1 text-xs text-slate-400 line-through">{currency(product.originalPrice)}</span>
          </div>
        </div>
        <div className="flex gap-2 pt-1">
          <button
            onClick={() => onAdd(product)}
            disabled={outOfStock}
            className="flex-1 rounded-lg bg-[#4438ca] px-3 py-2 text-xs font-bold text-white hover:-translate-y-0.5 hover:bg-[#3730a3] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0"
          >
            {outOfStock ? 'Sold out' : 'Add to cart'}
          </button>
          <button
            onClick={() => onBuyNow(product)}
            disabled={outOfStock}
            className="flex-1 rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:-translate-y-0.5 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0"
          >
            Buy Now
          </button>
        </div>
      </div>
    </article>
  );
}

function Header({ user, cartCount, wishlistCount, search, setSearch, onView, onCart, onWishlist }: { user: User | null; cartCount: number; wishlistCount: number; search: string; setSearch: (value: string) => void; onView: (view: View) => void; onCart: () => void; onWishlist: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="bg-[#111827] px-4 py-2 text-center text-[11px] font-medium text-white">
        Free shipping on all orders over $100 <span className="mx-2 text-slate-500">|</span> Easy returns within 30 days
      </div>
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex h-[74px] items-center gap-5">
            <button className="md:hidden" onClick={() => setOpen(!open)} aria-label="Toggle menu">{open ? <X /> : <Menu />}</button>
            <button onClick={() => onView('store')} className="flex shrink-0 items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#4438ca] text-white shadow-lg shadow-indigo-200"><Zap className="h-5 w-5 fill-white" /></span>
              <span className="text-lg font-black tracking-tight">NEXA<span className="text-[#4438ca]">TECH</span></span>
            </button>
            <nav className="hidden items-center gap-6 text-xs font-semibold text-slate-600 lg:flex">
              <a href="#store">Shop</a><a href="#categories">Categories</a><a href="#deals">Deals</a><a href="#new">New Arrivals</a>
            </nav>
            <div className="relative ml-auto hidden max-w-xs flex-1 md:block">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search for products..." className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs outline-none focus:border-indigo-400 focus:bg-white" />
            </div>
            <div className="flex items-center gap-1.5 text-slate-600">
              {user ? (
                <button onClick={() => onView(user.role === 'admin' ? 'admin' : 'account')} className="rounded-lg p-2 hover:bg-slate-100" aria-label="Account">
                  <UserRound className="h-[18px] w-[18px]" />
                </button>
              ) : (
                <button onClick={() => onView('login')} className="rounded-lg p-2 hover:bg-slate-100" aria-label="Sign in">
                  <UserRound className="h-[18px] w-[18px]" />
                </button>
              )}
              {user?.role === 'admin' && <button onClick={() => onView('admin')} className="hidden rounded-lg p-2 hover:bg-slate-100 sm:block" aria-label="Admin dashboard"><LayoutDashboard className="h-[18px] w-[18px]" /></button>}
              {user && user.role === 'customer' && <button onClick={() => onView('orders')} className="hidden rounded-lg p-2 hover:bg-slate-100 sm:block" aria-label="Order history"><Clock className="h-[18px] w-[18px]" /></button>}
              <button onClick={onWishlist} className="relative rounded-lg p-2 hover:bg-slate-100" aria-label="Wishlist">
                <Heart className="h-[19px] w-[19px]" />
                {wishlistCount > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#ef2d48] px-1 text-[9px] font-bold text-white">{wishlistCount}</span>}
              </button>
              <button onClick={onCart} className="relative rounded-lg p-2 hover:bg-slate-100" aria-label="Shopping cart">
                <ShoppingCart className="h-[19px] w-[19px]" />
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#4438ca] px-1 text-[9px] font-bold text-white">{cartCount}</span>
              </button>
            </div>
          </div>
          {open && (
            <div className="border-t border-slate-100 py-4 lg:hidden">
              <div className="relative mb-3">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search products..." className="w-full rounded-lg border border-slate-200 py-2 pl-9 text-sm" />
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm font-semibold">
                <a href="#store">Shop</a><a href="#categories">Categories</a><a href="#deals">Deals</a><a href="#new">New Arrivals</a>
                {user && user.role === 'customer' && <button onClick={() => { onView('orders'); setOpen(false); }}>My Orders</button>}
              </div>
            </div>
          )}
        </div>
      </header>
    </>
  );
}

function AuthPage({ mode, onMode, onLogin, onSignup, onBack }: {
  mode: 'login' | 'signup';
  onMode: (mode: 'login' | 'signup') => void;
  onLogin: (email: string, password: string) => Promise<void>;
  onSignup: (name: string, email: string, password: string) => Promise<void>;
  onBack: () => void;
}) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const normalizedEmail = email.trim().toLowerCase();
    if (!isValidEmail(normalizedEmail)) { setError('Enter a valid email address.'); return; }
    if (mode === 'signup' && (!name.trim() || password.length < 6)) { setError('Enter your name and a password with at least 6 characters.'); return; }
    setError(''); setSubmitting(true);
    try {
      if (mode === 'login') {
        await onLogin(normalizedEmail, password);
      } else {
        await onSignup(name.trim(), normalizedEmail, password);
      }
    } catch (err) {
      setError(friendlyError(err, 'We could not complete that request. Please try again.'));
    } finally { setSubmitting(false); }
  };

  return (
    <div className="auth-shell">
      <button onClick={onBack} className="absolute left-5 top-5 flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-slate-900"><ArrowLeft className="h-4 w-4" /> Back to store</button>
      <div className="auth-card">
        <div className="mb-8 flex items-center justify-center gap-2">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#4438ca] text-white"><Zap className="h-5 w-5 fill-white" /></span>
          <span className="text-xl font-black">NEXA<span className="text-[#4438ca]">TECH</span></span>
        </div>
        <div className="mb-7 text-center">
          <h1 className="text-2xl font-black">{mode === 'login' ? 'Welcome back' : 'Create your account'}</h1>
          <p className="mt-2 text-sm text-slate-500">{mode === 'login' ? 'Sign in to continue shopping.' : 'Save your cart and track every order.'}</p>
        </div>
        <form onSubmit={submit} className="space-y-4">
          {mode === 'signup' && <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" className="form-input" />}
          <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email address" className="form-input" />
          <input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" className="form-input" />
          {error && <p className="text-xs font-semibold text-[#ef2d48]">{error}</p>}
          <button disabled={submitting} className="w-full rounded-lg bg-[#4438ca] py-3 text-sm font-bold text-white hover:bg-[#3730a3] disabled:opacity-60">{submitting ? 'Working...' : mode === 'login' ? 'Sign in' : 'Create account'}</button>
        </form>
        <div className="mt-5 flex items-center justify-center gap-2 text-center text-[11px] text-slate-400">
          <ShieldCheck className="h-4 w-4 text-[#4438ca]" /> Admin access is limited to approved staff accounts.
        </div>
        <p className="mt-6 text-center text-xs text-slate-500">{mode === 'login' ? 'New to NexaTech?' : 'Already have an account?'} <button onClick={() => onMode(mode === 'login' ? 'signup' : 'login')} className="font-bold text-[#4438ca]">{mode === 'login' ? 'Create one' : 'Sign in'}</button></p>
      </div>
    </div>
  );
}

function CartDrawer({ items, onClose, onChange, onCheckout, onDemoPay, promoCode, onPromoChange, onToast }: {
  items: CartItem[];
  onClose: () => void;
  onChange: (id: number, amount: number) => void;
  onCheckout: () => void;
  onDemoPay: () => void;
  promoCode: string;
  onPromoChange: (code: string) => void;
  onToast: (message: string, kind?: 'success' | 'error' | 'info') => void;
}) {
  const [promoInput, setPromoInput] = useState(promoCode);
  const [promoMessage, setPromoMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const promo = promoCode ? PROMO_CODES[promoCode.trim().toUpperCase()] : undefined;
  const totals = orderTotals(subtotal, promo?.discount ?? 0);
  const discountLabel = promo ? `${Math.round(promo.discount * 100)}% off` : '';

  const applyPromo = () => {
    const normalized = promoInput.trim().toUpperCase();
    if (!promoInput.trim()) {
      setPromoMessage({ type: 'err', text: 'Enter a promo code first.' });
      return;
    }
    if (PROMO_CODES[normalized]) {
      onPromoChange(normalized);
      setPromoMessage({ type: 'ok', text: `${normalized} applied — ${PROMO_CODES[normalized].label}!` });
      onToast(`Promo code ${normalized} applied`, 'success');
    } else {
      setPromoMessage({ type: 'err', text: `"${normalized}" is not a valid code. Try SAVE10.` });
      onToast(`"${normalized}" is not a valid promo code`, 'error');
    }
  };

  const removePromo = () => {
    onPromoChange('');
    setPromoInput('');
    setPromoMessage(null);
  };

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <aside className="cart-drawer" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-200 pb-5">
          <div><p className="text-xs font-bold uppercase tracking-widest text-[#4438ca]">Your bag</p><h2 className="mt-1 text-xl font-black">Shopping cart</h2></div>
          <button onClick={onClose} className="rounded-lg p-2 hover:bg-slate-100"><X /></button>
        </div>
        <div className="flex-1 space-y-4 overflow-auto py-5">
          {items.length === 0 ? (
            <div className="py-16 text-center">
              <ShoppingCart className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-3 text-sm text-slate-500">Your cart is waiting for something great.</p>
              <button onClick={onClose} className="mt-4 rounded-lg bg-[#4438ca] px-4 py-2 text-xs font-bold text-white hover:bg-[#3730a3]">Browse products</button>
            </div>
          ) : items.map((item) => (
            <div key={item.id} className="flex gap-3">
              <img src={item.image} alt={item.name} className="h-16 w-16 rounded-lg object-cover mix-blend-multiply" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold">{item.name}</p>
                <p className="mt-1 text-sm font-black text-[#4438ca]">{currency(item.price)}</p>
                <div className="mt-2 flex items-center gap-3 text-xs">
                  <button onClick={() => onChange(item.id, -1)} className="flex h-6 w-6 items-center justify-center rounded border border-slate-200" aria-label={`Decrease ${item.name} quantity`}><Minus className="h-3 w-3" /></button>
                  <span className="w-5 text-center font-bold">{item.quantity}</span>
                  <button onClick={() => onChange(item.id, 1)} className="flex h-6 w-6 items-center justify-center rounded border border-slate-200" aria-label={`Increase ${item.name} quantity`}><Plus className="h-3 w-3" /></button>
                  <span className="ml-auto font-semibold text-slate-500">{currency(item.price * item.quantity)}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="border-t border-slate-200 pt-5">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Tag className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                value={promoInput}
                onChange={(e) => { setPromoInput(e.target.value); setPromoMessage(null); }}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); applyPromo(); } }}
                placeholder="Promo code (try SAVE10)"
                disabled={!items.length}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-8 pr-3 text-xs font-semibold uppercase tracking-wide outline-none focus:border-indigo-400 focus:bg-white disabled:opacity-50"
              />
            </div>
            <button onClick={promo ? removePromo : applyPromo} disabled={!items.length} className={`rounded-lg px-3 py-2 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-40 ${promo ? 'bg-slate-700' : 'bg-slate-900 hover:bg-slate-800'}`}>
              {promo ? 'Remove' : 'Apply'}
            </button>
          </div>
          {promoMessage && <p className={`mt-2 text-[11px] font-semibold ${promoMessage.type === 'ok' ? 'text-emerald-600' : 'text-[#ef2d48]'}`}>{promoMessage.text}</p>}
          <div className="mt-4 space-y-1.5 text-sm">
            <div className="flex justify-between font-bold"><span>Subtotal</span><span>{currency(subtotal)}</span></div>
            {promo && <div className="flex justify-between text-xs font-semibold text-emerald-600"><span>{discountLabel} ({promoCode})</span><span>−{currency(totals.discountAmount)}</span></div>}
            <div className="flex justify-between text-xs text-slate-500"><span>Shipping</span><span>{totals.shipping === 0 ? 'FREE' : currency(totals.shipping)}</span></div>
            <div className="flex justify-between text-xs text-slate-500"><span>Estimated tax (8%)</span><span>{currency(totals.tax)}</span></div>
            <div className="flex justify-between border-t border-slate-100 pt-2 text-base font-black"><span>Total</span><span>{currency(totals.total)}</span></div>
          </div>
          {subtotal > 0 && subtotal < FREE_SHIPPING_THRESHOLD && (
            <p className="mt-2 text-[11px] font-semibold text-[#4438ca]">Add {currency(FREE_SHIPPING_THRESHOLD - totals.discountAmount)} more for free shipping.</p>
          )}
          <button disabled={!items.length} onClick={onCheckout} className="mt-4 w-full rounded-lg bg-[#4438ca] py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-40">Secure checkout <ArrowRight className="ml-1 inline h-4 w-4" /></button>
          <button disabled={!items.length} onClick={onDemoPay} className="mt-2 w-full rounded-lg border border-slate-200 py-2.5 text-xs font-bold text-slate-600 disabled:cursor-not-allowed disabled:opacity-40">Try the demo payment form</button>
        </div>
      </aside>
    </div>
  );
}


function ProductDetail({ product, user, inWishlist, onToggleWishlist, onAdd, onBuyNow, onBack }: { product: Product; user: User | null; inWishlist: boolean; onToggleWishlist: (product: Product) => void; onAdd: (product: Product, quantity: number) => void; onBuyNow: (product: Product, quantity: number) => void; onBack: () => void }) {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [myRating, setMyRating] = useState(5);
  const [myComment, setMyComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [reviewSuccess, setReviewSuccess] = useState(false);
  const [quantity, setQuantity] = useState(1);

  const loadReviews = useCallback(async () => {
    const { data, error } = await supabase.rpc('get_product_reviews', { p_product_id: product.id });
    if (error) { console.error('[reviews] load error:', error.message); return; }
    setReviews((data || []) as Review[]);
  }, [product.id]);

  useEffect(() => {
    setLoading(true); void loadReviews().finally(() => setLoading(false));
  }, [loadReviews]);

  const submitReview = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) { setReviewError('Please sign in to leave a review.'); return; }
    setReviewError(''); setSubmitting(true);
    try {
      const { error } = await supabase.rpc('submit_review', {
        p_product_id: product.id, p_rating: myRating, p_comment: myComment.trim().slice(0, 1000) || null,
      });
      if (error) throw error;
      setReviewSuccess(true); setMyComment('');
      await loadReviews();
      window.setTimeout(() => setReviewSuccess(false), 3000);
    } catch (err) {
      setReviewError(friendlyError(err, 'Could not submit your review. Please try again.'));
    } finally { setSubmitting(false); }
  };

  const outOfStock = product.stock !== undefined && product.stock <= 0;
  const maxQty = product.stock ?? 10;

  const specRows = [
    ['Category', product.category],
    ['Rating', `${product.rating} out of 5 (${product.reviews} reviews)`],
    ['Availability', outOfStock ? 'Out of stock' : product.stock !== undefined && product.stock <= 5 ? `Low stock — ${product.stock} left` : 'In stock'],
    ['Warranty', '1-year manufacturer warranty'],
    ['Shipping', 'Free over $100 · 2-4 business days'],
    ['Returns', '30-day hassle-free returns'],
  ];

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <button onClick={onBack} className="mb-6 flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-slate-900"><ArrowLeft className="h-4 w-4" /> Back to store</button>
      <div className="grid gap-8 md:grid-cols-2">
        <div className="relative flex items-center justify-center rounded-2xl bg-[#f3f5fb]">
          <img src={product.image} alt={product.name} className="h-full w-full rounded-2xl object-cover mix-blend-multiply" />
          <button
            aria-label={inWishlist ? 'Remove from wishlist' : 'Save to wishlist'}
            onClick={() => onToggleWishlist(product)}
            className={`absolute right-4 top-4 rounded-full p-2.5 shadow-sm transition ${inWishlist ? 'bg-[#ef2d48] text-white' : 'bg-white/90 text-slate-400 hover:text-[#ef2d48]'}`}
          >
            <Heart className={`h-5 w-5 ${inWishlist ? 'fill-white' : ''}`} />
          </button>
        </div>
        <div className="space-y-4">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">{product.category}</p>
          <h1 className="text-3xl font-black tracking-tight">{product.name}</h1>
          <div className="flex items-center gap-2">
            <StarRating value={Math.round(product.rating)} size="h-5 w-5" />
            <span className="text-sm font-semibold text-slate-700">{product.rating}</span>
            <span className="text-sm text-slate-400">({product.reviews} reviews)</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-3xl font-black text-slate-900">{currency(product.price)}</span>
            <span className="text-lg text-slate-400 line-through">{currency(product.originalPrice)}</span>
            {product.badge && <span className="rounded-md bg-[#ef2d48] px-2 py-1 text-[10px] font-bold uppercase text-white">{product.badge}</span>}
          </div>
          {product.description && <p className="text-sm leading-6 text-slate-600">{product.description}</p>}
          {product.stock !== undefined && (
            <p className={`text-sm font-semibold ${outOfStock ? 'text-red-600' : product.stock <= 5 ? 'text-orange-500' : 'text-emerald-600'}`}>
              {outOfStock ? 'Out of stock' : product.stock <= 5 ? `Low stock — only ${product.stock} left!` : `${product.stock} in stock`}
            </p>
          )}
          {!outOfStock && (
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold uppercase tracking-widest text-slate-500">Qty</span>
              <div className="flex items-center rounded-lg border border-slate-200">
                <button onClick={() => setQuantity((q) => Math.max(1, q - 1))} className="flex h-9 w-9 items-center justify-center text-slate-500 hover:text-slate-900 disabled:opacity-40" disabled={quantity <= 1} aria-label="Decrease quantity"><Minus className="h-4 w-4" /></button>
                <span className="w-10 text-center text-sm font-black">{quantity}</span>
                <button onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))} className="flex h-9 w-9 items-center justify-center text-slate-500 hover:text-slate-900 disabled:opacity-40" disabled={quantity >= maxQty} aria-label="Increase quantity"><Plus className="h-4 w-4" /></button>
              </div>
            </div>
          )}
          <div className="flex gap-3">
            <button
              onClick={() => onAdd(product, quantity)}
              disabled={outOfStock}
              className="flex-1 rounded-lg bg-[#4438ca] py-3.5 text-sm font-bold text-white hover:bg-[#3730a3] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {outOfStock ? 'Sold out' : 'Add to cart'}
            </button>
            <button
              onClick={() => onBuyNow(product, quantity)}
              disabled={outOfStock}
              className="flex-1 rounded-lg bg-slate-900 py-3.5 text-sm font-bold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {outOfStock ? 'Sold out' : 'Buy Now'}
            </button>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <h2 className="text-sm font-black uppercase tracking-wide">Key specs</h2>
            <dl className="mt-3 space-y-2">
              {specRows.map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4 text-xs">
                  <dt className="font-semibold text-slate-400">{label}</dt>
                  <dd className="text-right font-semibold text-slate-700">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="border-t border-slate-200 pt-6">
            <h2 className="text-lg font-black">Reviews ({reviews.length})</h2>
            {loading ? <p className="mt-3 text-sm text-slate-400">Loading reviews...</p> : reviews.length === 0 ? <p className="mt-3 text-sm text-slate-400">No reviews yet. Be the first!</p> : (
              <div className="mt-4 space-y-4">
                {reviews.map((review) => (
                  <div key={review.id} className="rounded-xl border border-slate-100 bg-slate-50 p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold">{review.display_name}</span>
                      <span className="text-[10px] text-slate-400">{formatDate(review.created_at)}</span>
                    </div>
                    <div className="mt-1"><StarRating value={review.rating} size="h-3.5 w-3.5" /></div>
                    {review.comment && <p className="mt-2 text-sm text-slate-600">{review.comment}</p>}
                  </div>
                ))}
              </div>
            )}
            <form onSubmit={submitReview} className="mt-6 space-y-3 rounded-xl border border-slate-200 p-4">
              <h3 className="text-sm font-bold">{user ? 'Write a review' : 'Sign in to review'}</h3>
              <StarRating value={myRating} onChange={setMyRating} size="h-6 w-6" />
              <textarea value={myComment} onChange={(e) => setMyComment(e.target.value)} placeholder="Share your thoughts (optional)" rows={3} className="form-input resize-none" />
              {reviewError && <p className="text-xs font-semibold text-[#ef2d48]">{reviewError}</p>}
              {reviewSuccess && <p className="text-xs font-semibold text-emerald-600">Review submitted! Thank you.</p>}
              <button type="submit" disabled={!user || submitting} className="w-full rounded-lg bg-[#4438ca] py-2.5 text-xs font-bold text-white disabled:opacity-40">
                {submitting ? 'Submitting...' : 'Submit review'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

function AccountPage({ user, orders, onView, onLogout }: { user: User; orders: Order[]; onView: (view: View) => void; onLogout: () => Promise<void> }) {
  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <div>
        <p className="text-xs font-bold uppercase tracking-widest text-[#4438ca]">Account</p>
        <h1 className="mt-1 text-3xl font-black">Welcome, {user.name}</h1>
        <p className="mt-2 text-sm text-slate-500">{user.email}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <button onClick={() => onView('orders')} className="stat-card text-left hover:shadow-md">
          <span className="flex items-center gap-2"><Clock className="h-4 w-4 text-[#4438ca]" /> Order history</span>
          <b>{orders.length}</b>
          <small>View your past orders</small>
        </button>
        <button onClick={() => onView('store')} className="stat-card text-left hover:shadow-md">
          <span className="flex items-center gap-2"><ShoppingCart className="h-4 w-4 text-[#4438ca]" /> Continue shopping</span>
          <b>Browse</b>
          <small>Back to the store</small>
        </button>
      </div>
      <button onClick={onLogout} className="flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-red-500"><LogOut className="h-4 w-4" /> Sign out</button>
    </div>
  );
}

const STATUS_STEPS = ['Processing', 'Shipped', 'Delivered'] as const;

function OrdersPage({ orders, onCancel, onBack }: { orders: Order[]; onCancel: (order: Order) => Promise<void>; onBack: () => void }) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [cancelError, setCancelError] = useState('');

  const cancel = async (order: Order) => {
    setCancelError('');
    setCancelling(order.id);
    try {
      await onCancel(order);
    } catch (err) {
      setCancelError(friendlyError(err, 'Could not cancel this order. Please try again.'));
    } finally {
      setCancelling(null);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <button onClick={onBack} className="flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-slate-900"><ArrowLeft className="h-4 w-4" /> Back</button>
      <div><p className="text-xs font-bold uppercase tracking-widest text-[#4438ca]">History</p><h1 className="mt-1 text-3xl font-black">My Orders</h1></div>
      {orders.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
          <Package className="mx-auto h-12 w-12 text-slate-300" />
          <p className="mt-4 text-sm text-slate-500">You haven't placed any orders yet.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {cancelError && <p className="rounded-lg bg-red-50 px-4 py-2 text-xs font-semibold text-red-600">{cancelError}</p>}
          {orders.map((order) => {
            const stepIndex = STATUS_STEPS.indexOf(order.status as typeof STATUS_STEPS[number]);
            const cancelled = order.status === 'Cancelled';
            const expanded = expandedId === order.id;
            return (
              <div key={order.id} className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <b className="text-sm">#{order.displayId}</b>
                    <p className="mt-1 text-xs text-slate-400">{formatDate(order.date)} · {order.items.reduce((sum, item) => sum + item.quantity, 0)} item(s)</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${cancelled ? 'bg-red-50 text-red-600' : order.status === 'Delivered' ? 'bg-emerald-50 text-emerald-600' : order.status === 'Shipped' ? 'bg-sky-50 text-sky-600' : 'bg-amber-50 text-amber-600'}`}>{order.status}</span>
                    <span className="font-black">{currency(order.total)}</span>
                  </div>
                </div>

                {!cancelled && stepIndex >= 0 && (
                  <div className="mt-4 flex items-center">
                    {STATUS_STEPS.map((step, index) => (
                      <div key={step} className="flex flex-1 items-center last:flex-none">
                        <div className="flex flex-col items-center gap-1">
                          <span className={`flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-bold ${index <= stepIndex ? 'bg-[#4438ca] text-white' : 'bg-slate-200 text-slate-400'}`}>
                            {index < stepIndex ? <Check className="h-3.5 w-3.5" /> : index + 1}
                          </span>
                          <span className={`text-[9px] font-bold uppercase tracking-wide ${index <= stepIndex ? 'text-slate-700' : 'text-slate-400'}`}>{step}</span>
                        </div>
                        {index < STATUS_STEPS.length - 1 && <div className={`mx-1 mb-4 h-0.5 flex-1 ${index < stepIndex ? 'bg-[#4438ca]' : 'bg-slate-200'}`} />}
                      </div>
                    ))}
                  </div>
                )}

                <div className="mt-3 space-y-2">
                  {order.items.map((item) => (
                    <div key={item.id} className="flex items-center gap-3 text-xs">
                      <img src={item.image} alt="" className="h-8 w-8 rounded object-cover mix-blend-multiply" />
                      <span className="flex-1 font-semibold">{item.name}</span>
                      <span className="text-slate-400">×{item.quantity}</span>
                      <span className="font-bold">{currency(item.price * item.quantity)}</span>
                    </div>
                  ))}
                </div>

                <div className="mt-4 flex items-center gap-3">
                  <button onClick={() => setExpandedId(expanded ? null : order.id)} className="text-xs font-bold text-[#4438ca]">{expanded ? 'Hide receipt' : 'View receipt'}</button>
                  {order.status === 'Processing' && (
                    <button onClick={() => void cancel(order)} disabled={cancelling === order.id} className="text-xs font-bold text-slate-400 hover:text-red-500 disabled:opacity-50">
                      {cancelling === order.id ? 'Cancelling...' : 'Cancel order'}
                    </button>
                  )}
                </div>

                {expanded && (
                  <div className="mt-4 rounded-xl bg-slate-50 p-4">
                    <OrderReceipt order={order} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function AdminPage({ products, orders, onSaveProduct, onDeleteProduct, onUpdateOrderStatus, onLogout, onStore, onToast }: {
  products: Product[];
  orders: Order[];
  onSaveProduct: (product: Product, editingId: number | null) => Promise<void>;
  onDeleteProduct: (id: number) => Promise<void>;
  onUpdateOrderStatus: (orderId: string, status: string) => Promise<void>;
  onLogout: () => Promise<void>;
  onStore: () => void;
  onToast: (message: string, kind?: 'success' | 'error' | 'info') => void;
}) {
  const [tab, setTab] = useState<'overview' | 'orders'>('overview');
  const [editing, setEditing] = useState<Product | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [draft, setDraft] = useState<Partial<Product>>({});
  const [error, setError] = useState('');
  const [statusUpdating, setStatusUpdating] = useState<string | null>(null);
  const [statusError, setStatusError] = useState('');
  const totalSales = orders.filter((order) => order.status !== 'Cancelled').reduce((sum, order) => sum + order.total, 0);
  const activeOrders = orders.filter((order) => order.status === 'Processing' || order.status === 'Shipped').length;
  const lowStockProducts = products.filter((product) => product.stock !== undefined && product.stock > 0 && product.stock <= 5);
  const outOfStockProducts = products.filter((product) => product.stock !== undefined && product.stock <= 0);

  const monthLabels = (() => {
    const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const now = new Date();
    return Array.from({ length: 7 }, (_, index) => {
      const month = new Date(now.getFullYear(), now.getMonth() - (6 - index), 1);
      return names[month.getMonth()];
    });
  })();

  const monthlyRevenue = useMemo(() => {
    const now = new Date();
    const buckets = Array.from({ length: 7 }, () => 0);
    orders.forEach((order) => {
      if (order.status === 'Cancelled') return;
      const date = new Date(order.date);
      const monthsBack = (now.getFullYear() - date.getFullYear()) * 12 + (now.getMonth() - date.getMonth());
      if (monthsBack >= 0 && monthsBack < 7) buckets[6 - monthsBack] += order.total;
    });
    return buckets;
  }, [orders]);
  const maxMonthly = Math.max(100, ...monthlyRevenue);

  const updateStatus = async (orderId: string, status: string) => {
    setStatusError('');
    setStatusUpdating(orderId);
    try {
      await onUpdateOrderStatus(orderId, status);
      onToast(`Order marked as ${status}`, 'success');
    } catch (err) {
      setStatusError(friendlyError(err, 'Could not update the order status. Please try again.'));
    } finally {
      setStatusUpdating(null);
    }
  };

  const removeProduct = async (product: Product) => {
    try {
      await onDeleteProduct(product.id);
      onToast(`${product.name} removed from catalog`, 'success');
    } catch (err) {
      onToast(friendlyError(err, 'Could not delete this product. Please try again.'), 'error');
    }
  };

  const openForm = (product?: Product) => {
    setDraft(product || { name: '', category: 'Audio', price: 0, originalPrice: 0, rating: 5, reviews: 0, image: seedProducts[2].image, badge: 'New', stock: 50 });
    setEditing(product || null);
    setShowForm(true);
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const price = toPositiveNumber(draft.price as unknown as string);
    const originalPrice = toPositiveNumber(draft.originalPrice as unknown as string);
    const stock = toNonNegativeInteger(String(draft.stock ?? ''));
    const rating = Number(draft.rating);
    if (!draft.name?.trim() || draft.name.trim().length > 120) { setError('Enter a product name (max 120 characters).'); return; }
    if (!draft.image?.trim() || !isValidHttpUrl(draft.image.trim())) { setError('Enter a valid image URL starting with http:// or https://.'); return; }
    if (price === null || originalPrice === null) { setError('Prices must be positive numbers.'); return; }
    if (originalPrice < price) { setError('Original price must be greater than or equal to the sale price.'); return; }
    if (stock === null) { setError('Stock must be a whole number of 0 or more.'); return; }
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) { setError('Rating must be between 1 and 5.'); return; }
    const next: Product = { id: editing?.id || 0, name: draft.name.trim(), category: draft.category || 'Accessories', price, originalPrice, rating, reviews: Number(draft.reviews) || 0, image: draft.image.trim(), badge: draft.badge || 'New', stock };
    try {
      await onSaveProduct(next, editing?.id || null);
      setShowForm(false);
      setError('');
      onToast(editing ? `${next.name} updated` : `${next.name} added to catalog`, 'success');
    } catch (err) {
      setError(friendlyError(err, 'Could not save this product. Please check the details and try again.'));
    }
  };
  return (
    <div className="min-h-screen bg-[#f8f9fc]">
      <div className="admin-topbar">
        <button onClick={onStore} className="flex items-center gap-2 text-sm font-black"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#4438ca] text-white"><Zap className="h-4 w-4 fill-white" /></span>NEXATECH <span className="ml-2 rounded bg-indigo-100 px-2 py-1 text-[9px] font-bold uppercase text-[#4438ca]">Admin</span></button>
        <div className="flex items-center gap-4 text-sm text-slate-500"><button onClick={onStore} className="hidden sm:block">View store</button><button onClick={onLogout} className="flex items-center gap-2"><LogOut className="h-4 w-4" /> Sign out</button></div>
      </div>
      <main className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div><p className="text-xs font-bold uppercase tracking-widest text-[#4438ca]">Dashboard</p><h1 className="mt-1 text-3xl font-black">Good morning, Admin</h1><p className="mt-2 text-sm text-slate-500">Manage your catalog and keep an eye on store performance.</p></div>
          <div className="flex gap-2 rounded-xl border border-slate-200 bg-white p-1">
            <button onClick={() => setTab('overview')} className={`rounded-lg px-4 py-2 text-xs font-bold ${tab === 'overview' ? 'bg-[#4438ca] text-white' : 'text-slate-500 hover:text-slate-900'}`}>Overview</button>
            <button onClick={() => setTab('orders')} className={`rounded-lg px-4 py-2 text-xs font-bold ${tab === 'orders' ? 'bg-[#4438ca] text-white' : 'text-slate-500 hover:text-slate-900'}`}>Orders Management{activeOrders > 0 ? ` (${activeOrders})` : ''}</button>
          </div>
        </div>
        {tab === 'overview' && (
        <>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="stat-card"><span>Total revenue</span><b>{currency(totalSales)}</b><small>{orders.filter((order) => order.status !== 'Cancelled').length} paid order(s)</small></div>
          <div className="stat-card"><span>Total orders</span><b>{orders.length}</b><small>{activeOrders} awaiting fulfilment</small></div>
          <div className="stat-card"><span>Active products</span><b>{products.filter((product) => product.stock === undefined || product.stock > 0).length}</b><small>{products.length} in catalog</small></div>
          <div className="stat-card"><span>Low stock alerts</span><b className={lowStockProducts.length + outOfStockProducts.length > 0 ? 'text-orange-500' : ''}>{lowStockProducts.length + outOfStockProducts.length}</b><small>{outOfStockProducts.length} out of stock · {lowStockProducts.length} low</small></div>
        </div>
        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <section className="admin-panel">
            <div className="mb-6 flex items-center justify-between"><div><h2 className="text-lg font-black">Sales overview</h2><p className="mt-1 text-xs text-slate-500">Revenue over the last 7 months</p></div><span className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold">Last 7 months <ChevronDown className="ml-1 inline h-3 w-3" /></span></div>
            {orders.length === 0 ? (
              <p className="rounded-lg bg-slate-50 p-6 text-center text-xs text-slate-500">No orders yet — the revenue chart fills in as customers check out.</p>
            ) : (
              <div className="chart"><div className="chart-bars">{monthlyRevenue.map((value, index) => <div key={index} className="chart-column"><span style={{ height: `${Math.max(4, (value / maxMonthly) * 100)}%` }} /><small>{monthLabels[index]}</small></div>)}</div></div>
            )}
          </section>
          <section className="admin-panel">
            <div className="mb-5 flex items-center justify-between"><h2 className="text-lg font-black">Recent orders</h2><Package className="h-5 w-5 text-[#4438ca]" /></div>
            {orders.slice(0, 4).map((order) => <div key={order.id} className="flex items-center justify-between border-b border-slate-100 py-3 text-xs"><div><b>#{order.displayId}</b><p className="mt-1 text-slate-400">{order.email}</p></div><span className="font-bold">{currency(order.total)}</span></div>)}
            {!orders.length && <p className="rounded-lg bg-slate-50 p-5 text-center text-xs text-slate-500">Orders will appear here after checkout.</p>}
          </section>
        </div>
        <section className="admin-panel">
          <div className="mb-6 flex items-center justify-between"><div><h2 className="text-lg font-black">Product catalog</h2><p className="mt-1 text-xs text-slate-500">Add, edit, and manage your store products.</p></div><button onClick={() => openForm()} className="flex items-center gap-2 rounded-lg bg-[#4438ca] px-3 py-2 text-xs font-bold text-white"><Plus className="h-4 w-4" /> Add product</button></div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-400"><tr><th className="pb-3">Product</th><th className="pb-3">Category</th><th className="pb-3">Price</th><th className="pb-3">Stock</th><th className="pb-3">Status</th><th className="pb-3 text-right">Actions</th></tr></thead>
              <tbody>
                {products.map((product) => (
                  <tr key={product.id} className="border-b border-slate-100">
                    <td className="py-3"><div className="flex items-center gap-3"><img src={product.image} alt="" className="h-9 w-9 rounded object-cover mix-blend-multiply" /><b>{product.name}</b></div></td>
                    <td className="py-3 text-slate-500">{product.category}</td>
                    <td className="py-3 font-bold">{currency(product.price)}</td>
                    <td className="py-3"><span className={product.stock !== undefined && product.stock <= 5 ? 'font-bold text-orange-500' : ''}>{product.stock ?? '—'}</span></td>
                    <td className="py-3"><span className={`rounded-full px-2 py-1 text-[10px] font-bold ${product.stock !== undefined && product.stock <= 0 ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-600'}`}>{product.stock !== undefined && product.stock <= 0 ? 'Sold out' : 'Active'}</span></td>
                    <td className="py-3 text-right">
                      <button onClick={() => openForm(product)} className="mr-2 rounded p-2 text-slate-500 hover:bg-slate-100"><Pencil className="h-4 w-4" /></button>
                      <button onClick={() => void removeProduct(product)} className="rounded p-2 text-slate-500 hover:bg-red-50 hover:text-red-500" aria-label={`Delete ${product.name}`}><Trash2 className="h-4 w-4" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        </>
        )}
        {tab === 'orders' && (
          <section className="admin-panel">
            <div className="mb-6"><h2 className="text-lg font-black">Orders management</h2><p className="mt-1 text-xs text-slate-500">View every customer order and move it through fulfilment. Changes appear in the customer's "My Orders" instantly.</p></div>
            {statusError && <p className="mb-4 rounded-lg bg-red-50 px-4 py-2 text-xs font-semibold text-red-600">{statusError}</p>}
            {orders.length === 0 ? (
              <p className="rounded-lg bg-slate-50 p-8 text-center text-xs text-slate-500">No customer orders yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-400"><tr><th className="pb-3">Order</th><th className="pb-3">Customer</th><th className="pb-3">Items</th><th className="pb-3">Total</th><th className="pb-3">Placed</th><th className="pb-3">Status</th><th className="pb-3 text-right">Update</th></tr></thead>
                  <tbody>
                    {orders.map((order) => (
                      <tr key={order.id} className="border-b border-slate-100">
                        <td className="py-3"><b>#{order.displayId}</b></td>
                        <td className="py-3 text-slate-500">{order.email || '—'}<br /><span className="text-[10px] text-slate-400">{order.shippingName}{order.shippingCity ? `, ${order.shippingCity}` : ''}</span></td>
                        <td className="py-3 text-slate-500">{order.items.reduce((sum, item) => sum + item.quantity, 0)} item(s)</td>
                        <td className="py-3 font-bold">{currency(order.total)}</td>
                        <td className="py-3 text-slate-500">{formatDate(order.date)}</td>
                        <td className="py-3"><span className={`rounded-full px-2 py-1 text-[10px] font-bold ${order.status === 'Delivered' ? 'bg-emerald-50 text-emerald-600' : order.status === 'Shipped' ? 'bg-sky-50 text-sky-600' : order.status === 'Cancelled' ? 'bg-red-50 text-red-600' : 'bg-amber-50 text-amber-600'}`}>{order.status}</span></td>
                        <td className="py-3 text-right">
                          {order.status === 'Cancelled' ? (
                            <span className="text-[10px] text-slate-400">—</span>
                          ) : (
                            <select
                              value={order.status}
                              disabled={statusUpdating === order.id}
                              onChange={(e) => void updateStatus(order.id, e.target.value)}
                              className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-bold text-slate-700 outline-none focus:border-indigo-400 disabled:opacity-50"
                              aria-label={`Update status for order ${order.displayId}`}
                            >
                              {['Processing', 'Shipped', 'Delivered'].map((status) => <option key={status} value={status}>{status}</option>)}
                            </select>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </main>
      {showForm && (
        <div className="modal-backdrop">
          <form onSubmit={submit} className="product-form">
            <div className="flex items-center justify-between"><h2 className="text-xl font-black">{editing ? 'Edit product' : 'Add product'}</h2><button type="button" onClick={() => setShowForm(false)}><X /></button></div>
            {error && <p className="mt-4 text-xs font-semibold text-[#ef2d48]">{error}</p>}
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <input required value={draft.name || ''} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Product name" className="form-input sm:col-span-2" />
              <select value={draft.category || 'Audio'} onChange={(e) => setDraft({ ...draft, category: e.target.value })} className="form-input">{categories.map((c) => <option key={c}>{c}</option>)}</select>
              <input value={draft.badge || ''} onChange={(e) => setDraft({ ...draft, badge: e.target.value })} placeholder="Badge" className="form-input" />
              <input required type="number" value={draft.price || ''} onChange={(e) => setDraft({ ...draft, price: Number(e.target.value) })} placeholder="Sale price" className="form-input" />
              <input required type="number" value={draft.originalPrice || ''} onChange={(e) => setDraft({ ...draft, originalPrice: Number(e.target.value) })} placeholder="Original price" className="form-input" />
              <input required type="number" value={draft.stock ?? 50} onChange={(e) => setDraft({ ...draft, stock: Number(e.target.value) })} placeholder="Stock quantity" className="form-input sm:col-span-2" />
              <input required value={draft.image || ''} onChange={(e) => setDraft({ ...draft, image: e.target.value })} placeholder="Image URL" className="form-input sm:col-span-2" />
            </div>
            <button className="mt-5 w-full rounded-lg bg-[#4438ca] py-3 text-sm font-bold text-white">Save product</button>
          </form>
        </div>
      )}
    </div>
  );
}

function Storefront({ products, search, setSearch, activeCategory, setActiveCategory, onAdd, onBuyNow, onToggleWishlist, inWishlist, onView }: {
  products: Product[];
  search: string;
  setSearch: (value: string) => void;
  activeCategory: string;
  setActiveCategory: (value: string) => void;
  onAdd: (product: Product) => void;
  onBuyNow: (product: Product) => void;
  onToggleWishlist: (product: Product) => void;
  inWishlist: (id: number) => boolean;
  onView: (id: number) => void;
}) {
  const [maxPrice, setMaxPrice] = useState(1500);
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc' | 'rating'>('featured');

  const priceCeiling = useMemo(() => Math.max(100, ...products.map((p) => p.price)), [products]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    const result = products.filter((p) =>
      (p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q)) &&
      (activeCategory === 'All' || p.category === activeCategory) &&
      p.price <= maxPrice
    );
    if (sortBy === 'price-asc') result.sort((a, b) => a.price - b.price);
    else if (sortBy === 'price-desc') result.sort((a, b) => b.price - a.price);
    else if (sortBy === 'rating') result.sort((a, b) => b.rating - a.rating);
    return result;
  }, [products, search, activeCategory, maxPrice, sortBy]);

  return (
    <main id="top" className="mx-auto max-w-7xl space-y-10 px-4 py-7 sm:px-6 lg:px-8">
      <section className="hero-banner relative overflow-hidden rounded-2xl bg-[#080817] px-7 py-10 text-white sm:px-14 sm:py-14">
        <div className="relative z-10 max-w-sm">
          <span className="mb-4 inline-flex rounded-full bg-indigo-500/20 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-indigo-300">New collection 2026</span>
          <h1 className="text-4xl font-black leading-[1.04] tracking-tight sm:text-5xl">Future<br /><span className="text-indigo-300">Technology</span><br />Today.</h1>
          <p className="mt-4 max-w-xs text-xs leading-5 text-slate-300">Explore the latest smart devices and innovations designed for your everyday.</p>
          <button onClick={() => document.getElementById('store')?.scrollIntoView({ behavior: 'smooth' })} className="mt-7 rounded-lg bg-[#5146e5] px-5 py-3 text-xs font-bold text-white hover:bg-indigo-400">Shop Now <ArrowRight className="ml-2 inline h-3.5 w-3.5" /></button>
        </div>
        <div className="hero-orbit" /><div className="hero-devices"><div className="phone-shape" /><div className="earbuds-shape"><span /><span /></div><div className="watch-shape">10:09</div></div>
      </section>
      <section id="categories" className="grid grid-cols-4 gap-2 sm:grid-cols-8 sm:gap-4">
        <button onClick={() => setActiveCategory('All')} className={`category-tile ${activeCategory === 'All' ? 'category-active' : ''}`}><span className="category-icon">⊙</span><span className="text-[10px] font-bold text-slate-700">All items</span><span className="text-[9px] text-slate-400">View all</span></button>
        {categories.map((category) => <button key={category} onClick={() => setActiveCategory(activeCategory === category ? 'All' : category)} className={`category-tile ${activeCategory === category ? 'category-active' : ''}`}><span className="category-icon">◉</span><span className="text-[10px] font-bold text-slate-700">{category}</span><span className="text-[9px] text-slate-400">Explore</span></button>)}
      </section>
      <section id="deals" className="grid gap-4 md:grid-cols-3">
        <div className="deal-card bg-[#111827] text-white"><div><span className="text-[10px] font-bold uppercase text-slate-400">Limited time offer</span><h2 className="mt-2 text-xl font-black">MacBook Air M2</h2><p className="mt-1 text-[10px] text-slate-300">Starting from $999.00</p><button onClick={() => setSearch('laptop')} className="mt-5 rounded-md bg-white px-3 py-2 text-[10px] font-bold text-slate-900">Shop now <ArrowRight className="ml-1 inline h-3 w-3" /></button></div><img src="https://images.pexels.com/photos/4006158/pexels-photo-4006158.jpeg?auto=compress&cs=tinysrgb&h=650&w=940" alt="Laptop workspace" /></div>
        <div className="deal-card bg-[#4d32c8] text-white"><div><span className="text-[10px] font-bold uppercase text-indigo-200">Mega deal</span><h2 className="mt-2 text-xl font-black">Grab Up to<br />40% Off</h2><p className="mt-1 text-[10px] text-indigo-100">On selected items</p><button onClick={() => setActiveCategory('Audio')} className="mt-5 rounded-md bg-white px-3 py-2 text-[10px] font-bold text-slate-900">Shop deals <ArrowRight className="ml-1 inline h-3 w-3" /></button></div><img src="https://images.pexels.com/photos/14935011/pexels-photo-14935011.jpeg?auto=compress&cs=tinysrgb&h=650&w=940" alt="Wireless headphones" /></div>
        <div className="grid gap-4">
          <div className="mini-deal bg-[#e4effd]"><div><h2 className="text-lg font-black text-slate-900">Sound That<br />Moves You.</h2><button onClick={() => setActiveCategory('Audio')} className="mt-3 rounded bg-white px-2 py-1.5 text-[10px] font-bold">Shop audio</button></div><img src="https://images.pexels.com/photos/3394650/pexels-photo-3394650.jpeg?auto=compress&cs=tinysrgb&h=650&w=940" alt="White headphones" /></div>
          <div className="mini-deal bg-[#eaf4ca]"><div><h2 className="text-lg font-black text-slate-900">Capture Every<br />Detail.</h2><button onClick={() => setActiveCategory('Cameras')} className="mt-3 rounded bg-white px-2 py-1.5 text-[10px] font-bold">Shop cameras</button></div><img src="https://images.pexels.com/photos/10703759/pexels-photo-10703759.jpeg?auto=compress&cs=tinysrgb&h=650&w=940" alt="Camera and accessories" /></div>
        </div>
      </section>
      <section id="store">
        <div className="mb-5 flex items-end justify-between">
          <div><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#4438ca]">Handpicked for you</p><h2 className="mt-1 text-2xl font-black tracking-tight">Flash Deals</h2></div>
          <button onClick={() => { setActiveCategory('All'); setSearch(''); }} className="text-xs font-bold text-slate-600 hover:text-[#4438ca]">View all deals <ArrowRight className="ml-1 inline h-3.5 w-3.5" /></button>
        </div>
        <div className="mb-5 flex flex-wrap items-center gap-3 text-xs font-bold text-slate-500">
          <span className="rounded bg-[#ef2d48] px-2 py-1 text-[10px] text-white">ENDS IN</span>
          <span className="rounded bg-white px-2 py-1 shadow-sm">07</span><b>:</b><span className="rounded bg-white px-2 py-1 shadow-sm">45</span><b>:</b><span className="rounded bg-white px-2 py-1 shadow-sm">32</span>
          <div className="ml-auto flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 whitespace-nowrap">
              <span className="whitespace-nowrap">Up to {currency(maxPrice)}</span>
              <input
                type="range"
                min={100}
                max={priceCeiling}
                step={50}
                value={maxPrice}
                onChange={(e) => setMaxPrice(Number(e.target.value))}
                className="h-1.5 w-28 cursor-pointer accent-[#4438ca]"
                aria-label="Maximum price"
              />
            </label>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-700 outline-none focus:border-indigo-400"
              aria-label="Sort products"
            >
              <option value="featured">Featured</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
              <option value="rating">Top Rated</option>
            </select>
            {(activeCategory !== 'All' || maxPrice < priceCeiling || search) && (
              <button
                onClick={() => { setActiveCategory('All'); setMaxPrice(priceCeiling); setSearch(''); setSortBy('featured'); }}
                className="flex items-center gap-1 text-[#4438ca]"
              >
                Clear all <X className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {filtered.map((product) => <ProductCard key={product.id} product={product} onAdd={onAdd} onBuyNow={onBuyNow} onToggleWishlist={onToggleWishlist} inWishlist={inWishlist(product.id)} onView={onView} />)}
        </div>
        {!filtered.length && (
          <div className="rounded-xl bg-white p-12 text-center">
            <Search className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-3 text-sm font-bold text-slate-700">No products found</p>
            <p className="mt-1 text-xs text-slate-500">Try a different search, category, or price range.</p>
            <button onClick={() => { setActiveCategory('All'); setMaxPrice(priceCeiling); setSearch(''); setSortBy('featured'); }} className="mt-4 rounded-lg bg-[#4438ca] px-4 py-2 text-xs font-bold text-white hover:bg-[#3730a3]">Clear all filters</button>
          </div>
        )}
      </section>
      <section id="new" className="border-t border-slate-200 pt-9">
        <div className="mb-5"><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#4438ca]">Just landed</p><h2 className="mt-1 text-2xl font-black tracking-tight">New Arrivals</h2></div>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="new-arrival bg-[#e9e7ff]"><div><span className="rounded bg-[#4438ca] px-2 py-1 text-[9px] font-bold text-white">NEW</span><h3 className="mt-4 text-2xl font-black">AirPods Pro<br />(2nd Gen)</h3><p className="mt-2 max-w-[170px] text-xs text-slate-600">Active noise cancellation for an immersive sound.</p><button onClick={() => onView(5)} className="mt-5 rounded-lg bg-[#4438ca] px-4 py-2 text-[10px] font-bold text-white">Explore now <ArrowRight className="ml-1 inline h-3 w-3" /></button></div><img src="https://images.pexels.com/photos/33298190/pexels-photo-33298190.jpeg?auto=compress&cs=tinysrgb&h=650&w=940" alt="AirPods Pro" /></div>
          <div className="new-arrival bg-[#dff0ff]"><div><span className="rounded bg-[#0f766e] px-2 py-1 text-[9px] font-bold text-white">SMART LIVING</span><h3 className="mt-4 text-2xl font-black">Build your<br />perfect setup.</h3><p className="mt-2 max-w-[170px] text-xs text-slate-600">Everything you need to work, play, and create better.</p><button onClick={() => setActiveCategory('All')} className="mt-5 rounded-lg bg-slate-900 px-4 py-2 text-[10px] font-bold text-white">Explore collection <ArrowRight className="ml-1 inline h-3 w-3" /></button></div><img src="https://images.pexels.com/photos/10703759/pexels-photo-10703759.jpeg?auto=compress&cs=tinysrgb&h=650&w=940" alt="Modern tech setup" /></div>
        </div>
      </section>
    </main>
  );
}

function WishlistDrawer({ products, wishlistIds, onClose, onAdd, onRemove, onView }: {
  products: Product[];
  wishlistIds: number[];
  onClose: () => void;
  onAdd: (product: Product) => void;
  onRemove: (product: Product) => void;
  onView: (id: number) => void;
}) {
  const saved = products.filter((p) => wishlistIds.includes(p.id));
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <aside className="cart-drawer" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-200 pb-5">
          <div><p className="text-xs font-bold uppercase tracking-widest text-[#4438ca]">Saved for later</p><h2 className="mt-1 text-xl font-black">Wishlist</h2></div>
          <button onClick={onClose} className="rounded-lg p-2 hover:bg-slate-100" aria-label="Close wishlist"><X /></button>
        </div>
        <div className="flex-1 space-y-4 overflow-auto py-5">
          {saved.length === 0 ? (
            <div className="py-16 text-center">
              <Heart className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-3 text-sm text-slate-500">Nothing saved yet.<br />Tap the heart on any product to save it here.</p>
              <button onClick={onClose} className="mt-4 rounded-lg bg-[#4438ca] px-4 py-2 text-xs font-bold text-white hover:bg-[#3730a3]">Discover products</button>
            </div>
          ) : saved.map((product) => (
            <div key={product.id} className="flex gap-3">
              <img src={product.image} alt={product.name} onClick={() => onView(product.id)} className="h-16 w-16 cursor-pointer rounded-lg object-cover mix-blend-multiply" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold">{product.name}</p>
                <p className="mt-1 text-sm font-black text-[#4438ca]">{currency(product.price)}</p>
                <div className="mt-2 flex items-center gap-2">
                  <button onClick={() => onAdd(product)} disabled={product.stock !== undefined && product.stock <= 0} className="rounded-lg bg-[#4438ca] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#3730a3] disabled:cursor-not-allowed disabled:opacity-40">Add to cart</button>
                  <button onClick={() => onRemove(product)} className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:text-[#ef2d48]" aria-label={`Remove ${product.name} from wishlist`}><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
}

export default function App() {
  const [view, setView] = useState<View>(window.location.pathname === '/admin' ? 'admin' : 'store');
  const [user, setUser] = useState<User | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');
  const [cartOpen, setCartOpen] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastId = useRef(0);
  const showToast = useCallback((message: string, kind: Toast['kind'] = 'success') => {
    const id = ++toastId.current;
    setToasts((current) => [...current.slice(-2), { id, message, kind }]);
    window.setTimeout(() => setToasts((current) => current.filter((toast) => toast.id !== id)), 3000);
  }, []);
  const dismissToast = (id: number) => setToasts((current) => current.filter((toast) => toast.id !== id));
  const [loading, setLoading] = useState(true);
  const [dataError, setDataError] = useState('');
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null);
  const [wishlist, setWishlist] = useState<number[]>([]);
  const [wishlistOpen, setWishlistOpen] = useState(false);
  const [promoCode, setPromoCode] = useState('');

  const cartSyncing = useRef(false);

  useEffect(() => {
    // Guests still use localStorage so they don't lose items before signing in.
    if (!user || user.role === 'admin') {
      try {
        const savedCart = localStorage.getItem('nexa-cart');
        if (savedCart) {
          const parsed = JSON.parse(savedCart) as unknown;
          if (Array.isArray(parsed)) {
            setCart((parsed as unknown[]).filter((entry): entry is CartItem => {
              if (!entry || typeof entry !== 'object') return false;
              const item = entry as Record<string, unknown>;
              return typeof item.id === 'number' && typeof item.name === 'string'
                && typeof item.price === 'number' && item.price >= 0
                && typeof item.quantity === 'number' && Number.isInteger(item.quantity) && item.quantity > 0
                && typeof item.image === 'string' && isValidHttpUrl(item.image);
            }));
          }
        }
      } catch { setCart([]); }
    }
  }, [user]);

  useEffect(() => {
    if (user && user.role !== 'admin') return; // signed-in customers persist to Supabase, not localStorage
    try {
      localStorage.setItem('nexa-cart', JSON.stringify(cart));
    } catch {
      // Storage may be full or blocked (private mode); cart still works in memory.
    }
  }, [cart, user]);

  const navigate = (next: View) => {
    setView(next);
    const path = next === 'admin' ? '/admin' : next === 'account' ? '/account' : next === 'orders' ? '/orders' : next === 'product' ? '/product' : next === 'demo-pay' ? '/demo-pay' : next === 'checkout' ? '/checkout' : '/';
    window.history.pushState({}, '', path);
    window.scrollTo(0, 0);
  };
  useEffect(() => {
    const onPop = () => {
      const p = window.location.pathname;
      setView(p === '/admin' ? 'admin' : p === '/account' ? 'account' : p === '/orders' ? 'orders' : p === '/demo-pay' ? 'demo-pay' : p === '/checkout' ? 'checkout' : 'store');
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const addToCart = (product: Product, quantity = 1) => {
    const stockLimit = product.stock ?? Infinity;
    if (stockLimit <= 0 || quantity < 1) return;
    setCart((items) => {
      const existing = items.find((item) => item.id === product.id);
      const currentQty = existing ? existing.quantity : 0;
      const nextQty = Math.min(currentQty + quantity, stockLimit);
      if (nextQty <= currentQty) return items;
      return existing
        ? items.map((item) => item.id === product.id ? { ...item, quantity: nextQty } : item)
        : [...items, { ...product, quantity: nextQty }];
    });
    showToast(`${product.name} added to your cart`);
  };
  const changeCart = (id: number, amount: number) =>
    setCart((items) => items.flatMap((item) => {
      if (item.id !== id) return [item];
      const nextQty = item.quantity + amount;
      const stockLimit = item.stock ?? Infinity;
      if (nextQty < 1) return [];
      return [{ ...item, quantity: Math.min(nextQty, stockLimit) }];
    }));

  const buyNow = (product: Product, quantity = 1) => {
    const stockLimit = product.stock ?? Infinity;
    if (stockLimit <= 0) return;
    setCart([{ ...product, quantity: Math.min(Math.max(quantity, 1), stockLimit) }]);
    setPromoCode('');
    navigate('demo-pay');
  };

  const toggleWishlist = (product: Product) => {
    const has = wishlist.includes(product.id);
    const next = has ? wishlist.filter((id) => id !== product.id) : [...wishlist, product.id];
    setWishlist(next);
    if (user && user.role === 'customer') {
      if (has) void supabase.from('wishlist_items').delete().eq('product_id', product.id);
      else void supabase.from('wishlist_items').insert({ product_id: product.id }).then(({ error }) => { if (error) console.error('[wishlist] insert error:', error.message); });
    } else {
      try {
        localStorage.setItem('nexa-wishlist', JSON.stringify(next));
      } catch {
        // Storage unavailable; wishlist still works in memory.
      }
    }
    showToast(has ? `${product.name} removed from wishlist` : `${product.name} saved to wishlist`);
  };

  const inWishlist = (id: number) => wishlist.includes(id);

  const loadProfile = async (authUser: { id: string; email?: string; user_metadata?: { name?: string } }) => {
    const { data, error } = await supabase.from('profiles').select('id, display_name, role').eq('id', authUser.id).maybeSingle();
    if (error) throw error;
    return { id: authUser.id, name: data?.display_name || authUser.user_metadata?.name || 'Nexa customer', email: authUser.email || '', role: data?.role === 'admin' ? 'admin' as const : 'customer' as const };
  };

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      const [{ data: productRows, error: productError }, { data: sessionResult, error: sessionError }] = await Promise.all([
        supabase.from('products').select('id, name, category, price, original_price, rating, reviews, image, badge, stock').order('created_at'),
        supabase.auth.getSession(),
      ]);
      if (productError || sessionError) {
        if (mounted) setDataError('We could not load the store. Please refresh and try again.');
      } else if (mounted) {
        setProducts(((productRows || []) as ProductRow[]).map(fromProductRow));
        if (sessionResult.session?.user) {
          try { setUser(await loadProfile(sessionResult.session.user)); } catch { setDataError('We could not load your account.'); }
        }
      }
      if (mounted) {
        setLoading(false);
      }
    };
    void load();
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      void (async () => {
        if (!mounted) return;
        if (!session?.user) { setUser(null); return; }
        try { setUser(await loadProfile(session.user)); } catch { setUser(null); }
      })();
    });
    return () => { mounted = false; listener.subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!user || user.role === 'admin') { setOrders([]); return; }
    void supabase.from('orders').select('id, email, items, total, created_at, status, display_id, shipping_name, shipping_address, shipping_city, shipping_zip, payment_method').order('created_at', { ascending: false }).then(({ data, error }) => {
      if (error) { setDataError('We could not load your orders.'); return; }
      setOrders(((data || []) as OrderRow[]).map(fromOrderRow));
    });
  }, [user]);

  // Admin sees every customer's order via SECURITY DEFINER RPC (orders RLS is owner-scoped).
  useEffect(() => {
    if (!user || user.role !== 'admin') return;
    void (async () => {
      const { data, error } = await supabase.rpc('get_all_orders');
      if (error) { console.error('[admin orders] load error:', error.message); return; }
      setOrders(((data || []) as OrderRow[]).map(fromOrderRow));
    })();
  }, [user]);

  // Demo lifecycle: nudge Processing -> Shipped -> Delivered, then refresh the list.
  useEffect(() => {
    if (!user || user.role !== 'customer') return;
    const tick = async () => {
      await supabase.rpc('advance_order_statuses');
      const { data } = await supabase.from('orders').select('id, email, items, total, created_at, status, display_id, shipping_name, shipping_address, shipping_city, shipping_zip, payment_method').order('created_at', { ascending: false });
      if (data) setOrders(((data) as OrderRow[]).map(fromOrderRow));
    };
    void tick();
    const interval = window.setInterval(() => void tick(), 60000);
    return () => window.clearInterval(interval);
  }, [user]);

  // Load wishlist: Supabase for signed-in customers, localStorage for guests.
  useEffect(() => {
    if (user && user.role === 'customer') {
      void (async () => {
        const { data, error } = await supabase.from('wishlist_items').select('product_id');
        if (error) { console.error('[wishlist] load error:', error.message); return; }
        setWishlist(((data || []) as { product_id: number }[]).map((row) => row.product_id));
      })();
    } else {
      try {
        const saved = localStorage.getItem('nexa-wishlist');
        if (saved) {
          const parsed = JSON.parse(saved) as unknown;
          if (Array.isArray(parsed)) setWishlist((parsed as unknown[]).filter((entry): entry is number => typeof entry === 'number' && Number.isInteger(entry)));
        }
      } catch { setWishlist([]); }
    }
  }, [user]);

  // Load the signed-in customer's saved cart and merge with any guest cart.
  useEffect(() => {
    if (!user || user.role !== 'customer') return;
    let mounted = true;
    void (async () => {
      const { data: rows, error } = await supabase.from('cart_items').select('id, user_id, product_id, quantity');
      if (error) { console.error('[cart] load error:', error.message); return; }
      if (!mounted) return;
      const savedRows = (rows || []) as CartItemRow[];
      const savedItems = savedRows
        .map((row) => {
          const product = products.find((p) => p.id === row.product_id);
          return product ? { ...product, quantity: row.quantity } : null;
        })
        .filter((item): item is CartItem => item !== null);
      const guestCart = cart;
      const merged = new Map<number, CartItem>();
      savedItems.forEach((item) => merged.set(item.id, item));
      guestCart.forEach((item) => {
        const existing = merged.get(item.id);
        if (existing) merged.set(item.id, { ...existing, quantity: existing.quantity + item.quantity });
        else merged.set(item.id, item);
      });
      setCart(Array.from(merged.values()));
      cartSyncing.current = true;
    })();
    return () => { mounted = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // Persist the cart to Supabase for signed-in customers whenever it changes.
  useEffect(() => {
    if (!user || user.role !== 'customer' || !cartSyncing.current) return;
    void (async () => {
      const { error } = await supabase.from('cart_items').upsert(
        cart.map((item) => ({ user_id: user.id, product_id: item.id, quantity: item.quantity })),
        { onConflict: 'user_id,product_id' }
      );
      if (error) console.error('[cart] sync error:', error.message);
      // Remove rows for products no longer in the cart.
      const keptIds = cart.map((item) => item.id);
      const { data: dbRows } = await supabase.from('cart_items').select('product_id');
      const staleIds = ((dbRows || []) as CartItemRow[]).map((r) => r.product_id).filter((id) => !keptIds.includes(id));
      if (staleIds.length) {
        void supabase.from('cart_items').delete().in('product_id', staleIds);
      }
    })();
  }, [cart, user]);

  const login = async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    const profile = await loadProfile(data.user);
    setUser(profile);
    navigate(profile.role === 'admin' ? 'admin' : 'store');
  };
  const signup = async (name: string, email: string, password: string) => {
    const { error } = await supabase.auth.signUp({ email, password, options: { data: { name } } });
    if (error) throw error;
    navigate('store');
  };
  const logout = async () => {
    await supabase.auth.signOut();
    setUser(null);
    navigate('store');
  };

  const saveProduct = async (product: Product, editingId: number | null) => {
    const { data: savedRow, error: saveError } = await supabase.rpc('save_product', {
      p_id: editingId, p_name: product.name, p_category: product.category, p_price: product.price,
      p_original_price: product.originalPrice, p_image: product.image, p_stock: product.stock ?? 50,
      p_rating: product.rating, p_reviews: product.reviews, p_badge: product.badge || 'New',
    });
    if (saveError || !savedRow || !(savedRow as ProductRow[]).length) {
      console.error('[saveProduct] Database error:', saveError?.message, saveError?.code);
      throw saveError || new Error('Product was not saved');
    }
    const savedProduct = fromProductRow((savedRow as ProductRow[])[0]);
    setProducts((current) => editingId ? current.map((item) => item.id === editingId ? savedProduct : item) : [savedProduct, ...current]);
  };
  const deleteProduct = async (id: number) => {
    const { error: deleteError } = await supabase.rpc('delete_product', { p_id: id });
    if (deleteError) { console.error('[deleteProduct] Database error:', deleteError.message); throw deleteError; }
    setProducts((current) => current.filter((item) => item.id !== id));
  };

  const completeOrder = async (items: CartItem[], shipping: ShippingDetails, payment: PaymentMethod): Promise<PlacedOrder> => {
    const { data, error } = await supabase.rpc('create_order', {
      p_items: items.map((item) => ({
        id: item.id,
        quantity: Math.max(1, Math.min(Math.floor(item.quantity) || 1, item.stock ?? item.quantity)),
      })),
      p_shipping_name: shipping.name,
      p_shipping_address: shipping.address,
      p_shipping_city: shipping.city,
      p_shipping_zip: shipping.zip,
      p_payment_method: payment,
    });
    if (error || !data) throw error || new Error('Order was not created');
    setCart([]);
    setPromoCode('');
    if (user && user.role === 'customer') {
      const { error: clearError } = await supabase.from('cart_items').delete().eq('user_id', user.id);
      if (clearError) console.error('[cart] clear error after order:', clearError.message);
    }
    const orderId = String(data);
    const { data: latestOrders } = await supabase.from('orders').select('id, email, items, total, created_at, status, display_id, shipping_name, shipping_address, shipping_city, shipping_zip, payment_method').order('created_at', { ascending: false });
    if (latestOrders) setOrders(((latestOrders) as OrderRow[]).map(fromOrderRow));
    const { data: refreshed } = await supabase.from('products').select('id, name, category, price, original_price, rating, reviews, image, badge, stock').order('created_at');
    if (refreshed) setProducts(((refreshed as ProductRow[]).map(fromProductRow)));
    return { displayId: orderId, total: items.reduce((sum, item) => sum + item.price * item.quantity, 0), paymentMethod: payment };
  };

  const cancelOrder = async (order: Order) => {
    const { error } = await supabase.rpc('cancel_order', { p_order_id: order.id });
    if (error) throw error;
    setOrders((current) => current.map((item) => item.id === order.id ? { ...item, status: 'Cancelled' } : item));
    const { data: refreshed } = await supabase.from('products').select('id, name, category, price, original_price, rating, reviews, image, badge, stock').order('created_at');
    if (refreshed) setProducts(((refreshed as ProductRow[]).map(fromProductRow)));
  };

  const adminUpdateOrderStatus = async (orderId: string, status: string) => {
    const { error } = await supabase.rpc('admin_update_order_status', { p_order_id: orderId, p_status: status });
    if (error) throw error;
    setOrders((current) => current.map((item) => item.id === orderId ? { ...item, status } : item));
  };

  const selectedProduct = selectedProductId !== null ? products.find((p) => p.id === selectedProductId) || null : null;

  if (loading && view === 'store') return <div className="auth-shell"><div className="text-sm font-semibold text-slate-500">Loading NexaTech...</div></div>;
  if (view === 'login' || view === 'signup') return <AuthPage mode={view} onMode={setView} onLogin={login} onSignup={signup} onBack={() => navigate('store')} />;
  if (view === 'admin') return user?.role === 'admin' ? <AdminPage products={products} orders={orders} onSaveProduct={saveProduct} onDeleteProduct={deleteProduct} onUpdateOrderStatus={adminUpdateOrderStatus} onLogout={logout} onStore={() => navigate('store')} onToast={showToast} /> : <AuthPage mode="login" onMode={setView} onLogin={login} onSignup={signup} onBack={() => navigate('store')} />;
  if (view === 'checkout' && user && cart.length) {
    const checkoutSubtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const promo = promoCode ? PROMO_CODES[promoCode.trim().toUpperCase()] : undefined;
    const totals = orderTotals(checkoutSubtotal, promo?.discount ?? 0);
    return <div className="min-h-screen bg-[#f8f9fc] text-slate-900"><Header user={user} cartCount={cart.reduce((s, i) => s + i.quantity, 0)} wishlistCount={wishlist.length} search={search} setSearch={setSearch} onView={navigate} onCart={() => setCartOpen(true)} onWishlist={() => setWishlistOpen(true)} /><CheckoutPage items={cart} total={totals.total} promoLabel={promo ? `${Math.round(promo.discount * 100)}% off (${promoCode})` : ''} onComplete={(shipping, payment) => completeOrder(cart, shipping, payment)} onBack={() => navigate('store')} /></div>;
  }
  if (view === 'product' && selectedProduct) return <div className="min-h-screen bg-[#f8f9fc] text-slate-900"><Header user={user} cartCount={cart.reduce((s, i) => s + i.quantity, 0)} wishlistCount={wishlist.length} search={search} setSearch={setSearch} onView={navigate} onCart={() => setCartOpen(true)} onWishlist={() => setWishlistOpen(true)} /><ProductDetail product={selectedProduct} user={user} inWishlist={inWishlist(selectedProduct.id)} onToggleWishlist={toggleWishlist} onAdd={addToCart} onBuyNow={buyNow} onBack={() => navigate('store')} /></div>;
  if (view === 'account' && user) return <div className="min-h-screen bg-[#f8f9fc] text-slate-900"><Header user={user} cartCount={cart.reduce((s, i) => s + i.quantity, 0)} wishlistCount={wishlist.length} search={search} setSearch={setSearch} onView={navigate} onCart={() => setCartOpen(true)} onWishlist={() => setWishlistOpen(true)} /><AccountPage user={user} orders={orders} onView={navigate} onLogout={logout} /></div>;
  if (view === 'orders' && user) return <div className="min-h-screen bg-[#f8f9fc] text-slate-900"><Header user={user} cartCount={cart.reduce((s, i) => s + i.quantity, 0)} wishlistCount={wishlist.length} search={search} setSearch={setSearch} onView={navigate} onCart={() => setCartOpen(true)} onWishlist={() => setWishlistOpen(true)} /><OrdersPage orders={orders} onCancel={cancelOrder} onBack={() => navigate('store')} /></div>;

  return (
    <div className="min-h-screen bg-[#f8f9fc] text-slate-900">
      {dataError && <div className="border-b border-red-100 bg-red-50 px-4 py-3 text-center text-xs font-semibold text-red-700">{dataError}</div>}
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
      <Header user={user} cartCount={cart.reduce((sum, item) => sum + item.quantity, 0)} wishlistCount={wishlist.length} search={search} setSearch={setSearch} onView={navigate} onCart={() => setCartOpen(true)} onWishlist={() => setWishlistOpen(true)} />
      <Storefront products={products} search={search} setSearch={setSearch} activeCategory={activeCategory} setActiveCategory={setActiveCategory} onAdd={addToCart} onBuyNow={buyNow} onToggleWishlist={toggleWishlist} inWishlist={inWishlist} onView={(id) => { setSelectedProductId(id); navigate('product'); }} />
      <footer className="mt-12 bg-[#111827] text-white">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-4 lg:px-8">
          <div><div className="flex items-center gap-2 text-lg font-black"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#4438ca]"><Zap className="h-4 w-4 fill-white" /></span>NEXA<span className="text-indigo-300">TECH</span></div><p className="mt-4 max-w-xs text-xs leading-5 text-slate-400">Powering your world with the latest technology and thoughtful design.</p></div>
          <div><h4 className="text-xs font-bold">Customer service</h4><p className="mt-4 text-xs leading-7 text-slate-400">Help center<br />Shipping & delivery<br />Returns & refunds</p></div>
          <div><h4 className="text-xs font-bold">About NexaTech</h4><p className="mt-4 text-xs leading-7 text-slate-400">Our story<br />Careers<br />Contact us</p></div>
          <div><h4 className="text-xs font-bold">Stay in the loop</h4><p className="mt-4 text-xs text-slate-400">Get new product news and exclusive offers.</p><div className="mt-3 flex rounded-lg bg-white/10 p-1"><input className="min-w-0 flex-1 bg-transparent px-2 text-xs outline-none" placeholder="Your email" /><button className="rounded bg-[#4438ca] p-2"><Bell className="h-3.5 w-3.5" /></button></div></div>
        </div>
        <div className="border-t border-white/10 py-4 text-center text-[10px] text-slate-500">© 2026 NexaTech. All rights reserved.</div>
      </footer>
      {cartOpen && <CartDrawer items={cart} onClose={() => setCartOpen(false)} onChange={changeCart} onCheckout={() => { setCartOpen(false); if (user && user.role !== 'admin') navigate('checkout'); else navigate('login'); }} onDemoPay={() => { setCartOpen(false); navigate('demo-pay'); }} promoCode={promoCode} onPromoChange={setPromoCode} onToast={showToast} />}
      {wishlistOpen && <WishlistDrawer products={products} wishlistIds={wishlist} onClose={() => setWishlistOpen(false)} onAdd={(product) => { addToCart(product); setWishlistOpen(false); setCartOpen(true); }} onRemove={toggleWishlist} onView={(id) => { setWishlistOpen(false); setSelectedProductId(id); navigate('product'); }} />}
    </div>
  );
}
