import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Bag } from '@/api/types';
import { useAuth } from '@/context/auth';
import { money } from '@/utils/format';
import { pickupDayOf } from '@/utils/pickup';

/**
 * Cart is kept on the device (one store at a time, like most food apps) and belongs to the signed-in user.
 * The order itself is created on the server at checkout.
 */
export type CartItem = { bag: Bag; qty: number };

/** 'momo' | 'zalopay' | 'qr' | 'cash' | `card:<cardId>` */
export type PaymentMethod = string;
/** Choices made between B-25 and B-31; reset when the order is placed. */
export type Checkout = { note: string; slot?: string; payment: PaymentMethod; voucherId?: string; donate: boolean };
const NEW_CHECKOUT: Checkout = { note: '', payment: 'momo', donate: false };

type Ctx = {
  items: CartItem[];
  count: number;
  subtotal: number;
  /** Adds a bag; a bag from another store replaces the cart. */
  add: (bag: Bag, qty?: number) => 'added' | 'replaced';
  setQty: (bagId: string, qty: number) => void;
  remove: (bagId: string) => void;
  clear: () => void;
  /** Replaces saved bags with fresh server copies (null = gone). Returns messages about what changed. */
  sync: (fresh: { id: string; bag: Bag | null }[]) => string[];
  checkout: Checkout;
  setCheckout: (patch: Partial<Checkout>) => void;
};
const CartContext = createContext<Ctx | null>(null);
const keyOf = (userId: string) => `foodsave.cart.${userId}`;

const sameHours = (a: Bag, b: Bag) => a.pickupStart === b.pickupStart && a.pickupEnd === b.pickupEnd && a.pickupDay === b.pickupDay;

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [checkout, setCheckoutState] = useState<Checkout>(NEW_CHECKOUT);
  // Latest items for `add`, which must report 'replaced' synchronously.
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const userId = useAuth().user?._id;
  /** User whose saved cart has been loaded; nothing is saved before that. */
  const [loadedFor, setLoadedFor] = useState<string>();

  // Another user (or sign-out): start empty, then load that user's own saved cart.
  useEffect(() => {
    setLoadedFor(undefined);
    setItems([]);
    setCheckoutState(NEW_CHECKOUT);
    if (!userId) return;
    let live = true;
    AsyncStorage.getItem(keyOf(userId))
      .then((v) => {
        if (live && v && !itemsRef.current.length) setItems(JSON.parse(v));
      })
      .catch(() => {})
      .finally(() => live && setLoadedFor(userId));
    return () => {
      live = false;
    };
  }, [userId]);
  useEffect(() => {
    if (loadedFor) AsyncStorage.setItem(keyOf(loadedFor), JSON.stringify(items)).catch(() => {});
  }, [items, loadedFor]);

  const add = useCallback((bag: Bag, qty = 1) => {
    const current = itemsRef.current;
    const otherStore = current.length > 0 && current[0].bag.store?._id !== bag.store?._id;
    const base = otherStore ? [] : current;
    const found = base.find((i) => i.bag._id === bag._id);
    const next = found
      ? base.map((i) => (i.bag._id === bag._id ? { bag, qty: Math.min(i.qty + qty, bag.quantity) } : i))
      : [...base, { bag, qty: Math.min(qty, bag.quantity) }];
    itemsRef.current = next;
    setItems(next);
    // A cart started from scratch must not keep the old note/slot/voucher; a new bag may also not fit the chosen slot.
    if (otherStore || !current.length) setCheckoutState(NEW_CHECKOUT);
    else if (!found || !sameHours(found.bag, bag)) setCheckoutState((c) => ({ ...c, slot: undefined }));
    return otherStore ? 'replaced' : 'added';
  }, []);
  const setQty = useCallback((bagId: string, qty: number) => {
    setItems((prev) => prev.map((i) => (i.bag._id === bagId ? { ...i, qty: Math.max(1, Math.min(qty, i.bag.quantity)) } : i)));
  }, []);
  const remove = useCallback((bagId: string) => setItems((prev) => prev.filter((i) => i.bag._id !== bagId)), []);
  const clear = useCallback(() => {
    itemsRef.current = []; // a refresh finishing right now must not see the bags just ordered
    setItems([]);
    setCheckoutState(NEW_CHECKOUT);
  }, []);
  const sync = useCallback((fresh: { id: string; bag: Bag | null }[]) => {
    const notes: string[] = [];
    let moved = false;
    const next = itemsRef.current.flatMap((item) => {
      const found = fresh.find((f) => f.id === item.bag._id);
      if (!found) return [item];
      const { bag } = found;
      if (!bag || bag.status !== 'active' || bag.quantity < 1) {
        notes.push(`${item.bag.title} đã hết nên được bỏ khỏi giỏ.`);
        return [];
      }
      if (bag.price !== item.bag.price) notes.push(`${bag.title} đổi giá từ ${money(item.bag.price)} thành ${money(bag.price)}.`);
      if (bag.quantity < item.qty) notes.push(`${bag.title} chỉ còn ${bag.quantity} túi.`);
      if (!sameHours(bag, item.bag)) {
        moved = true;
        notes.push(`${bag.title} đổi giờ nhận: ${bag.pickupStart} – ${bag.pickupEnd} ${pickupDayOf(bag) === 'tomorrow' ? 'ngày mai' : 'hôm nay'}. Hãy chọn lại khung giờ.`);
      }
      // The distance depends on the user's location and is not part of the refreshed copy.
      return [{ bag: { ...bag, distance: item.bag.distance }, qty: Math.min(item.qty, bag.quantity) }];
    });
    itemsRef.current = next;
    setItems(next);
    if (moved) setCheckoutState((c) => ({ ...c, slot: undefined }));
    return notes;
  }, []);
  const setCheckout = useCallback((patch: Partial<Checkout>) => setCheckoutState((c) => ({ ...c, ...patch })), []);

  const value = useMemo(
    () => ({
      items,
      count: items.reduce((s, i) => s + i.qty, 0),
      subtotal: items.reduce((s, i) => s + i.qty * i.bag.price, 0),
      add,
      setQty,
      remove,
      clear,
      sync,
      checkout,
      setCheckout,
    }),
    [items, add, setQty, remove, clear, sync, checkout, setCheckout],
  );
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
