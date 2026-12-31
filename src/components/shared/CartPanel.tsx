
import React, { useState, useRef, useEffect, lazy, Suspense } from 'react';
import { createPortal } from 'react-dom';
import { CartItem as AdminCartItem, ExchangeRate } from '../../admin/types';
import { CartItem as PublicCartItem } from '../../types';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { lazyPreload } from '../../lib/lazyWithRetry';
import { EmblemLoader } from './EmblemLoader';
import { useAppStore } from '../../lib/store';
import { sellerOrders } from '../../lib/sellerShop';

const PublicCart = lazyPreload(() => import('./PublicCart').then(m => ({ default: m.PublicCart })));
const SellerOrder = lazyPreload(() => import('./SellerOrder').then(m => ({ default: m.SellerOrder })));
const OrderTabs = lazyPreload(() => import('./SellerOrder').then(m => ({ default: m.OrderTabs })));

const AdminCart = lazy(() => import('./AdminCart').then(m => ({ default: m.AdminCart })));
// The owner's buying basket: lazy, so the shop's own bundle never carries it.
const BuyingBasket = lazy(() => import('./BuyingBasket').then(m => ({ default: m.BuyingBasket })));
const InProcess = lazy(() => import('./InProcess').then(m => ({ default: m.InProcess })));

type AdminProps = {
  mode: 'admin';
  cart: AdminCartItem[];
  setCart: (cart: AdminCartItem[]) => void;
  onClearCart: () => void;
  onSuccess: () => void;
  rates: ExchangeRate[];
  showToast: (message: string, type?: string) => void;
};

type PublicProps = {
  mode: 'public';
  storeSlug: string;
  storeName: string;
  cart: PublicCartItem[];
  onRemoveItem: (lineKey: string) => void;
  onUpdateQuantity: (lineKey: string, grams: number) => void;
  onUpdatePacks: (lineKey: string, packs: number) => void;
  onAddItem: (item: PublicCartItem) => void;
  /** Optional per-store override; falls back to platform default when absent. */
  whatsappNumber?: string;
  contactEmail?: string;
  canBePaid?: boolean;
  checkoutState?: 'loading' | 'error' | 'ready';
  onRetryStore?: () => void;
};

/** Buying from suppliers: the shop's basket turned around (BuyingBasket.tsx). */
type BuyingProps = { mode: 'buying' | 'inprocess' };

type CartPanelProps = { isOpen: boolean; onClose: () => void } & (AdminProps | PublicProps | BuyingProps);

export const CartPanel: React.FC<CartPanelProps> = (props) => {
  const { isOpen, onClose } = props;
  const buyerId = useAppStore(state => props.mode === 'public' ? state.activeUserId : null);
  // A first item gives the order panel a head start without loading its
  // checkout and QR code dependencies for every visitor.
  const hasOrder = props.mode === 'public' && props.cart.length > 0;
  useEffect(() => { if (hasOrder) void PublicCart.preload(); }, [hasOrder]);
  const isAdmin = props.mode === 'admin';

  // Each seller's teas are an order of their own, paid at their own checkout.
  const sellerCart = useAppStore(state => state.sellerCart);
  const cartSeller = useAppStore(state => state.cartSeller);
  const fromSellers = props.mode === 'public' ? sellerOrders(sellerCart) : [];
  // Sending the house order empties it, and its receipt stays up until the panel closes.
  const onHouse = useRef(false);
  const sellerOrder = fromSellers.find(order => order.seller.slug === cartSeller) ?? (hasOrder || onHouse.current ? undefined : fromSellers[0]);
  useEffect(() => { onHouse.current = isOpen && (onHouse.current || hasOrder) && !sellerOrder; });
  const hasSellerOrder = fromSellers.length > 0;
  useEffect(() => { if (hasSellerOrder) { void SellerOrder.preload(); void OrderTabs.preload(); } }, [hasSellerOrder]);
  const orderTabs = props.mode !== 'public' || fromSellers.length + (hasOrder ? 1 : 0) < 2 ? undefined : (
    <OrderTabs house={hasOrder ? { name: props.storeName, count: props.cart.length } : undefined} fromSellers={fromSellers} active={sellerOrder?.seller.slug} />
  );

  const isPublic = props.mode === 'public';

  // Visibility state, drives opacity-only fade matching AccountPanel
  const [mounted, setMounted] = useState(isOpen);
  const [savingOrder, setSavingOrder] = useState(false);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setMounted(true);
      // Next frame so the initial opacity-0 paints before transitioning to 1
      const id = requestAnimationFrame(() => setIsVisible(true));
      return () => cancelAnimationFrame(id);
    } else {
      setIsVisible(false);
      // Keep a pending request in its inert panel. Reopening it must not
      // offer a second submit button or discard the eventual receipt.
      if (savingOrder) return;
      const t = setTimeout(() => setMounted(false), 200);
      return () => clearTimeout(t);
    }
  }, [isOpen, savingOrder]);

  /**
   * The page's own docked bar stands down while this panel is open.
   *
   * The product page's order bar is `z-nav` (75) and this panel is `z-modal`
   * (40), so the bar was drawing over an open order panel: the reader saw the
   * price of the tea they were looking at floating on top of the order they
   * were editing. Raising the panel would put it over the navigation too,
   * which is a different and worse answer. The panel is the thing that knows
   * it is covering the page, so it is the thing that says so, and any other
   * surface that docks a bar inherits the fix.
   */
  useEffect(() => {
    if (!isOpen) return;
    document.body.classList.add('cart-panel-open');
    return () => document.body.classList.remove('cart-panel-open');
  }, [isOpen]);

  // The public panel is portalled outside the app. Keep the page behind
  // it out of the tab order even while checkout loads or replaces its form.
  useEffect(() => {
    if (!isOpen || !isPublic) return;
    // The Skip to content link lives outside #root. Restore only elements
    // this panel disabled, so an underlying overlay keeps its own state.
    const page = Array.from(document.querySelectorAll<HTMLElement>('body > #root, body > a[href="#main-content"]'))
      .filter(element => !element.inert);
    const opener = document.activeElement;
    for (const element of page) element.inert = true;
    return () => {
      for (const element of page) element.inert = false;
      if (opener instanceof HTMLElement && page.some(element => element.contains(opener))) {
        opener.focus({ preventScroll: true });
      }
    };
  }, [isOpen, isPublic]);

  // The first open mounts the portal one render after isOpen changes.
  const focusTrapRef = useFocusTrap<HTMLDivElement>(isOpen && mounted, {
    initialFocus: isPublic ? 'container' : 'first',
    visibleOnly: true,
  });

  // Swipe to dismiss (public only, drag handle on mobile)
  const [touchStart, setTouchStart] = useState<number | null>(null);
  const [touchOffset, setTouchOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const isDragHandle = useRef(false);

  const handleTouchStart = (e: React.TouchEvent) => {
    const target = e.target as HTMLElement;
    isDragHandle.current = !!target.closest('[data-drag-handle]');
    if (!isDragHandle.current) return;
    setTouchStart(e.touches[0].clientX);
    setIsDragging(true);
  };
  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isDragHandle.current || touchStart === null) return;
    const offset = e.touches[0].clientX - touchStart;
    if (offset > 0) setTouchOffset(offset);
  };
  const handleTouchEnd = () => {
    if (!isDragHandle.current || touchStart === null) return;
    if (touchOffset > 150) onClose();
    setTouchStart(null);
    setTouchOffset(0);
    setIsDragging(false);
    isDragHandle.current = false;
  };

  if (!mounted) return null;

  const dragTransform = isDragging ? `translateX(${touchOffset}px)` : undefined;
  const dragOpacity = isDragging ? Math.max(0.3, 1 - (touchOffset / 150) * 0.7) : undefined;

  return createPortal(
    <>
      {/* Backdrop, same pattern as AccountPanel */}
      <div
        className={`fixed inset-0 z-drawer bg-black/80 backdrop-blur-sm ${isVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
        style={{ transition: isVisible ? 'opacity 300ms ease' : 'opacity 150ms ease' }}
        onClick={onClose}
      />

      {/* Panel, docks right, opacity fade, viewport-attached via portal */}
      <div
        ref={focusTrapRef}
        role="dialog"
        aria-modal={isOpen || undefined}
        aria-hidden={!isOpen || undefined}
        aria-label={isPublic ? 'Your order' : isAdmin ? 'Order' : props.mode === 'buying' ? 'Buying' : 'In process'}
        tabIndex={-1}
        inert={!isOpen}
        onKeyDown={event => {
          if (!isPublic || event.defaultPrevented || event.nativeEvent.isComposing) return;
          // Suspense initially has no controls for the focus trap to cycle.
          if (event.key === 'Tab' && !event.currentTarget.querySelector('button:enabled')) event.preventDefault();
          if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            onClose();
          }
        }}
        className="fixed top-0 right-0 h-full w-full md:w-[400px] bg-tea-bg z-modal shadow-2xl flex flex-col border-l border-tea-border pb-[env(safe-area-inset-bottom,0px)]"
        style={{
          opacity: isDragging ? dragOpacity : (isVisible ? 1 : 0),
          transform: dragTransform,
          pointerEvents: isVisible ? undefined : 'none',
          transition: isDragging ? 'none' : (isVisible ? 'opacity 300ms ease' : 'opacity 150ms ease'),
        }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        {isAdmin && props.mode === 'admin' ? (
          <Suspense fallback={
            <div className="flex-1 flex items-center justify-center text-tea-text-sec">
              <div className="animate-pulse text-sm">Loading...</div>
            </div>
          }>
            <AdminCart
              cart={props.cart}
              setCart={props.setCart}
              onClearCart={props.onClearCart}
              onSuccess={props.onSuccess}
              onClose={onClose}
              rates={props.rates}
              showToast={props.showToast}
            />
          </Suspense>
        ) : props.mode === 'public' ? (
          <div className="flex flex-col flex-1 min-h-0">
            {/* Drag handle, mobile only */}
            <div data-drag-handle className="md:hidden flex justify-center py-2 cursor-grab active:cursor-grabbing touch-pan-x shrink-0">
              <div className={`h-1 rounded-full transition-all duration-150 ${isDragging ? 'bg-tea-gold w-16' : 'bg-tea-text-sec/30 w-10'}`} />
            </div>

            {/* The close lives in the order's own header row now (top-left,
                the panel rule), so the panel no longer spends a row on it. */}
            {/* Content */}
            <div className="flex flex-col flex-1 min-h-0">
              <Suspense fallback={<EmblemLoader />}>
                {sellerOrder && !savingOrder ? <SellerOrder key={sellerOrder.seller.slug} order={sellerOrder} orders={orderTabs} isOpen={isOpen} onClose={onClose} />
                : <PublicCart
                  orders={orderTabs}
                  key={buyerId ?? ''}
                  storeSlug={props.storeSlug}
                  storeName={props.storeName}
                  cart={props.cart}
                  onRemoveItem={props.onRemoveItem}
                  onUpdateQuantity={props.onUpdateQuantity}
                  onUpdatePacks={props.onUpdatePacks}
                  onAddItem={props.onAddItem}
                  isOpen={isOpen}
                  whatsappNumber={props.whatsappNumber}
                  contactEmail={props.contactEmail}
                  canBePaid={props.canBePaid}
                  checkoutState={props.checkoutState}
                  onRetryStore={props.onRetryStore}
                  onSavingChange={setSavingOrder}
                  onClose={onClose}
                />}
              </Suspense>
            </div>
          </div>
        ) : props.mode === 'buying' || props.mode === 'inprocess' ? (
          <div className="flex flex-col flex-1 min-h-0">
            <Suspense fallback={<div className="flex-1" />}>
              {props.mode === 'inprocess' ? <InProcess onClose={onClose} /> : <BuyingBasket onClose={onClose} />}
            </Suspense>
          </div>
        ) : null}
      </div>
    </>,
    document.body
  );
};
