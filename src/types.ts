export type Product = {
  id: number;
  name: string;
  category: string;
  price: number;
  originalPrice: number;
  rating: number;
  reviews: number;
  image: string;
  badge?: string;
  stock?: number;
  description?: string;
};

export type CartItem = Product & { quantity: number };

export type User = {
  id: string;
  name: string;
  email: string;
  role: 'customer' | 'admin';
};

export type Order = {
  id: string;
  displayId: string;
  email: string;
  items: CartItem[];
  total: number;
  date: string;
  status: string;
  shippingName: string;
  shippingAddress: string;
  shippingCity: string;
  shippingZip: string;
  paymentMethod: string;
};

export type Review = {
  id: string;
  product_id: number;
  user_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  display_name: string;
};

export type OrderRow = {
  id: string;
  email: string;
  items: CartItem[];
  total: number;
  created_at: string;
  status: string;
  display_id: string | null;
  shipping_name: string | null;
  shipping_address: string | null;
  shipping_city: string | null;
  shipping_zip: string | null;
  payment_method: string | null;
};

export const ORDER_STATUSES = ['Processing', 'Shipped', 'Delivered'] as const;

export const fromOrderRow = (row: OrderRow): Order => ({
  id: row.id,
  displayId: row.display_id || 'ORD-PENDING',
  email: row.email,
  items: row.items,
  total: Number(row.total),
  date: row.created_at,
  status: row.status,
  shippingName: row.shipping_name || '',
  shippingAddress: row.shipping_address || '',
  shippingCity: row.shipping_city || '',
  shippingZip: row.shipping_zip || '',
  paymentMethod: row.payment_method || 'card',
});

export type View = 'store' | 'login' | 'signup' | 'admin' | 'account' | 'orders' | 'product' | 'demo-pay' | 'checkout';

export type ProductRow = Omit<Product, 'originalPrice'> & { original_price: number; stock?: number };

export type CartItemRow = {
  id: string;
  user_id: string;
  product_id: number;
  quantity: number;
};

export const fromProductRow = (row: ProductRow): Product => ({
  ...row,
  originalPrice: Number(row.original_price),
  stock: row.stock,
});
