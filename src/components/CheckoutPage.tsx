import { FormEvent, useState } from 'react';
import { ArrowLeft, Banknote, Check, CreditCard, Lock, MapPin, Package, ShieldCheck, Truck } from 'lucide-react';
import type { CartItem, Order } from '@/types';
import { currency, formatDate } from '@/lib/utils';

import { friendlyError } from '@/lib/utils';

export type ShippingDetails = {
  name: string;
  address: string;
  city: string;
  zip: string;
};

export type PaymentMethod = 'card' | 'cod';

export type PlacedOrder = {
  displayId: string;
  total: number;
  paymentMethod: PaymentMethod;
};

const DEMO_CARD = { number: '4242 4242 4242 4242', expiry: '12/26', cvc: '123' };

function formatCardNumber(value: string) {
  return value.replace(/\D/g, '').slice(0, 16).replace(/(.{4})/g, '$1 ').trim();
}

function formatExpiry(value: string) {
  const digits = value.replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

const steps = ['Shipping', 'Payment', 'Review'] as const;

export default function CheckoutPage({ items, total, promoLabel, onComplete, onBack }: {
  items: CartItem[];
  total: number;
  promoLabel: string;
  onComplete: (shipping: ShippingDetails, payment: PaymentMethod) => Promise<PlacedOrder>;
  onBack: () => void;
}) {
  const [step, setStep] = useState(0);
  const [shipping, setShipping] = useState<ShippingDetails>({ name: '', address: '', city: '', zip: '' });
  const [payment, setPayment] = useState<PaymentMethod>('card');
  const [cardName, setCardName] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvc, setCardCvc] = useState('');
  const [stepError, setStepError] = useState('');
  const [placing, setPlacing] = useState(false);
  const [placed, setPlaced] = useState<PlacedOrder | null>(null);

  const validateShipping = () => {
    if (!shipping.name.trim()) return 'Enter the recipient name.';
    if (!shipping.address.trim()) return 'Enter a street address.';
    if (!shipping.city.trim()) return 'Enter a city.';
    if (!/^[A-Za-z0-9 -]{3,10}$/.test(shipping.zip.trim())) return 'Enter a valid ZIP / postal code.';
    return '';
  };

  const validatePayment = () => {
    if (payment === 'cod') return '';
    if (!cardName.trim()) return 'Enter the name on the card.';
    if (cardNumber.replace(/\s/g, '').length !== 16) return 'Enter the full 16-digit card number.';
    if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(cardExpiry)) return 'Enter a valid expiry as MM/YY.';
    if (cardCvc.length < 3) return 'Enter the 3-digit CVC.';
    return '';
  };

  const goNext = () => {
    const error = step === 0 ? validateShipping() : validatePayment();
    setStepError(error);
    if (!error) setStep((current) => Math.min(2, current + 1));
  };

  const placeOrder = async () => {
    setStepError('');
    setPlacing(true);
    try {
      const result = await onComplete(shipping, payment);
      setPlaced(result);
    } catch (err) {
      setStepError(friendlyError(err, 'We could not place your order. Please try again.'));
    } finally {
      setPlacing(false);
    }
  };

  if (placed) {
    const cod = placed.paymentMethod === 'cod';
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600"><Check className="h-8 w-8" /></div>
          <h1 className="mt-5 text-2xl font-black">Order placed!</h1>
          <p className="mt-2 text-sm text-slate-500">
            Your order <b>#{placed.displayId}</b> has been confirmed. {cod ? 'Pay with cash when it arrives.' : 'Payment was simulated — no real charge was made.'}
          </p>
          <div className="mt-6 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-left text-xs">
            <div className="flex justify-between"><span className="font-semibold text-slate-500">Order number</span><b>{placed.displayId}</b></div>
            <div className="flex justify-between"><span className="font-semibold text-slate-500">Total</span><b>{currency(placed.total)}</b></div>
            <div className="flex justify-between"><span className="font-semibold text-slate-500">Shipping to</span><span className="text-right font-semibold">{shipping.name}, {shipping.city}</span></div>
            <div className="flex justify-between"><span className="font-semibold text-slate-500">Track it</span><span className="text-right font-semibold">My Orders → order history</span></div>
          </div>
          <button onClick={onBack} className="mt-6 w-full rounded-lg bg-[#4438ca] py-3 text-sm font-bold text-white hover:bg-[#3730a3]">Continue shopping</button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <button onClick={onBack} className="mb-6 flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-slate-900"><ArrowLeft className="h-4 w-4" /> Back to cart</button>
      <div className="mb-6">
        <p className="text-xs font-bold uppercase tracking-widest text-[#4438ca]">Checkout</p>
        <h1 className="mt-1 text-3xl font-black">Complete your order</h1>
      </div>

      <ol className="mb-8 flex items-center gap-2 text-xs font-bold">
        {steps.map((label, index) => (
          <li key={label} className="flex items-center gap-2">
            <span className={`flex h-7 w-7 items-center justify-center rounded-full ${index < step ? 'bg-emerald-500 text-white' : index === step ? 'bg-[#4438ca] text-white' : 'bg-slate-200 text-slate-500'}`}>
              {index < step ? <Check className="h-4 w-4" /> : index + 1}
            </span>
            <span className={index === step ? 'text-slate-900' : 'text-slate-400'}>{label}</span>
            {index < steps.length - 1 && <span className="mx-1 h-px w-6 bg-slate-300 sm:w-10" />}
          </li>
        ))}
      </ol>

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          {step === 0 && (
            <>
              <h2 className="flex items-center gap-2 text-lg font-black"><MapPin className="h-5 w-5 text-[#4438ca]" /> Shipping details</h2>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <input value={shipping.name} onChange={(e) => setShipping({ ...shipping, name: e.target.value })} placeholder="Full name" className="form-input sm:col-span-2" autoComplete="name" />
                <input value={shipping.address} onChange={(e) => setShipping({ ...shipping, address: e.target.value })} placeholder="Street address" className="form-input sm:col-span-2" autoComplete="street-address" />
                <input value={shipping.city} onChange={(e) => setShipping({ ...shipping, city: e.target.value })} placeholder="City" className="form-input" autoComplete="address-level2" />
                <input value={shipping.zip} onChange={(e) => setShipping({ ...shipping, zip: e.target.value })} placeholder="ZIP / postal code" className="form-input" autoComplete="postal-code" />
              </div>
            </>
          )}

          {step === 1 && (
            <>
              <h2 className="flex items-center gap-2 text-lg font-black"><CreditCard className="h-5 w-5 text-[#4438ca]" /> Payment method</h2>
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <button type="button" onClick={() => setPayment('card')} className={`rounded-xl border-2 p-4 text-left transition ${payment === 'card' ? 'border-[#4438ca] bg-indigo-50/50' : 'border-slate-200 hover:border-slate-300'}`}>
                  <CreditCard className="h-5 w-5 text-[#4438ca]" />
                  <p className="mt-2 text-sm font-bold">Card</p>
                  <p className="text-xs text-slate-500">Simulated demo payment</p>
                </button>
                <button type="button" onClick={() => setPayment('cod')} className={`rounded-xl border-2 p-4 text-left transition ${payment === 'cod' ? 'border-[#4438ca] bg-indigo-50/50' : 'border-slate-200 hover:border-slate-300'}`}>
                  <Banknote className="h-5 w-5 text-emerald-600" />
                  <p className="mt-2 text-sm font-bold">Cash on delivery</p>
                  <p className="text-xs text-slate-500">Pay when it arrives</p>
                </button>
              </div>

              {payment === 'card' && (
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <input value={cardName} onChange={(e) => setCardName(e.target.value)} placeholder="Name on card" className="form-input sm:col-span-2" autoComplete="cc-name" />
                  <input value={cardNumber} onChange={(e) => setCardNumber(formatCardNumber(e.target.value))} placeholder="Card number" inputMode="numeric" className="form-input sm:col-span-2" autoComplete="cc-number" />
                  <input value={cardExpiry} onChange={(e) => setCardExpiry(formatExpiry(e.target.value))} placeholder="MM/YY" inputMode="numeric" className="form-input" autoComplete="cc-exp" />
                  <input value={cardCvc} onChange={(e) => setCardCvc(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="CVC" inputMode="numeric" className="form-input" autoComplete="cc-csc" />
                  <p className="text-[11px] text-slate-400 sm:col-span-2">Demo only — use test card {DEMO_CARD.number}, any future expiry and any CVC. No real charge is made.</p>
                </div>
              )}
              {payment === 'cod' && (
                <p className="mt-4 rounded-xl bg-emerald-50 p-4 text-xs font-semibold text-emerald-700">Pay in cash when your package is delivered. Keep exact change if possible.</p>
              )}
            </>
          )}

          {step === 2 && (
            <>
              <h2 className="flex items-center gap-2 text-lg font-black"><Package className="h-5 w-5 text-[#4438ca]" /> Review & place order</h2>
              <div className="mt-5 space-y-4 text-sm">
                <div className="rounded-xl border border-slate-200 p-4">
                  <div className="flex items-center justify-between">
                    <b className="text-xs uppercase tracking-wide text-slate-400">Ship to</b>
                    <button onClick={() => { setStep(0); setStepError(''); }} className="text-xs font-bold text-[#4438ca]">Edit</button>
                  </div>
                  <p className="mt-2 font-semibold">{shipping.name}</p>
                  <p className="text-xs text-slate-500">{shipping.address}, {shipping.city} {shipping.zip}</p>
                </div>
                <div className="rounded-xl border border-slate-200 p-4">
                  <div className="flex items-center justify-between">
                    <b className="text-xs uppercase tracking-wide text-slate-400">Payment</b>
                    <button onClick={() => { setStep(1); setStepError(''); }} className="text-xs font-bold text-[#4438ca]">Edit</button>
                  </div>
                  <p className="mt-2 font-semibold">{payment === 'card' ? `Card ending in ${cardNumber.slice(-4) || '••••'}` : 'Cash on delivery'}</p>
                </div>
                <div className="rounded-xl border border-slate-200 p-4">
                  <b className="text-xs uppercase tracking-wide text-slate-400">Items ({items.reduce((sum, item) => sum + item.quantity, 0)})</b>
                  <div className="mt-3 space-y-2">
                    {items.map((item) => (
                      <div key={item.id} className="flex items-center gap-3 text-xs">
                        <img src={item.image} alt="" className="h-8 w-8 rounded object-cover mix-blend-multiply" />
                        <span className="flex-1 font-semibold">{item.name}</span>
                        <span className="text-slate-400">×{item.quantity}</span>
                        <span className="font-bold">{currency(item.price * item.quantity)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}

          {stepError && <p className="mt-4 text-xs font-semibold text-[#ef2d48]">{stepError}</p>}

          <div className="mt-6 flex gap-3">
            {step > 0 && <button onClick={() => { setStep((current) => current - 1); setStepError(''); }} className="flex-1 rounded-lg border border-slate-200 py-3 text-sm font-bold text-slate-600">Back</button>}
            {step < 2 ? (
              <button onClick={goNext} className="flex-1 rounded-lg bg-[#4438ca] py-3 text-sm font-bold text-white hover:bg-[#3730a3]">Continue</button>
            ) : (
              <button onClick={placeOrder} disabled={placing} className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#4438ca] py-3 text-sm font-bold text-white hover:bg-[#3730a3] disabled:opacity-60">
                {placing ? 'Placing order...' : <>Place order · {currency(total)}</>}
              </button>
            )}
          </div>
        </div>

        <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-sm font-black uppercase tracking-wide">Order summary</h2>
          <div className="mt-4 space-y-1.5 text-sm">
            {items.map((item) => (
              <div key={item.id} className="flex justify-between text-xs">
                <span className="truncate font-semibold text-slate-600">{item.name} ×{item.quantity}</span>
                <span className="font-bold">{currency(item.price * item.quantity)}</span>
              </div>
            ))}
          </div>
          <div className="mt-4 border-t border-slate-100 pt-4 text-xl font-black">{currency(total)}</div>
          {promoLabel && <p className="mt-1 text-[11px] font-semibold text-emerald-600">{promoLabel} applied</p>}
          <div className="mt-5 space-y-2.5 border-t border-slate-100 pt-5 text-[11px] text-slate-500">
            <p className="flex items-center gap-2"><Truck className="h-3.5 w-3.5 text-[#4438ca]" /> Free shipping on orders over $100</p>
            <p className="flex items-center gap-2"><ShieldCheck className="h-3.5 w-3.5 text-[#4438ca]" /> 30-day hassle-free returns</p>
            <p className="flex items-center gap-2"><Lock className="h-3.5 w-3.5 text-[#4438ca]" /> Simulated demo checkout — no real payment</p>
          </div>
        </aside>
      </div>
    </div>
  );
}

export function orderStatusMeta(status: string): { label: string; className: string } {
  switch (status) {
    case 'Delivered': return { label: 'Delivered', className: 'bg-emerald-50 text-emerald-600' };
    case 'Shipped': return { label: 'Shipped', className: 'bg-sky-50 text-sky-600' };
    case 'Cancelled': return { label: 'Cancelled', className: 'bg-red-50 text-red-600' };
    case 'Paid': return { label: 'Paid', className: 'bg-emerald-50 text-emerald-600' };
    default: return { label: 'Processing', className: 'bg-amber-50 text-amber-600' };
  }
}

export function OrderReceipt({ order }: { order: Order }) {
  const meta = orderStatusMeta(order.status);
  return (
    <div className="invoice-box text-left">
      <div className="flex justify-between"><span>Order number</span><b>{order.displayId}</b></div>
      <div className="flex justify-between"><span>Placed</span><span>{formatDate(order.date)}</span></div>
      <div className="flex justify-between"><span>Status</span><span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${meta.className}`}>{meta.label}</span></div>
      <div className="flex justify-between"><span>Payment</span><span>{order.paymentMethod === 'cod' ? 'Cash on delivery' : 'Card (demo)'}</span></div>
      <div className="mt-2 border-t border-slate-200 pt-2" />
      {order.items.map((item) => (
        <div key={item.id} className="flex justify-between text-xs"><span>{item.name} ×{item.quantity}</span><span>{currency(item.price * item.quantity)}</span></div>
      ))}
      <div className="mt-2 flex justify-between border-t border-slate-200 pt-2"><span>Total</span><b>{currency(order.total)}</b></div>
      <div className="mt-2 flex justify-between text-xs text-slate-500"><span>Ship to</span><span className="text-right">{order.shippingName || '—'}, {order.shippingCity || '—'} {order.shippingZip || ''}</span></div>
    </div>
  );
}
