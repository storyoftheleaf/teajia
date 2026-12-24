import React from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Icons } from '../Icons';
import type { Toast as ToastType } from '../../hooks/useToast';

interface ToastProps {
  toast: ToastType;
  onDismiss: (id: string) => void;
}

const ToastItem: React.FC<ToastProps> = ({ toast, onDismiss }) => {
  const { id, message, type, action } = toast;
  // Reserve the dismiss target on the first line only. An enlarged action
  // can then use the full next line without changing keyboard order.
  const actionableNote = type === 'note' && !!action;

  const bgColor = {
    success: 'bg-tea-leaf dark:bg-tea-leaf',
    error: 'bg-tea-error dark:bg-tea-error',
    warning: 'bg-tea-gold dark:bg-tea-gold',
    info: 'bg-tea-elevated dark:bg-tea-elevated',
    note: 'border border-tea-border bg-tea-elevated !text-tea-text',
  }[type];

  const icon = {
    success: <Icons.Check className="w-5 h-5" />,
    error: <Icons.Close className="w-5 h-5" />,
    warning: <span className="text-lg">⚠️</span>,
    info: <span className="text-lg">ℹ️</span>,
    note: <Icons.Check className="h-4 w-4 text-tea-gold" />,
  }[type];

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 20, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, x: 80, scale: 0.95 }}
      transition={{ type: 'spring', stiffness: 400, damping: 30 }}
      className={`${bgColor} text-tea-bg rounded-md shadow-lg ${actionableNote ? 'relative pl-3 before:float-right before:ml-1 before:h-tap before:min-w-tap' : 'flex items-center gap-3 px-4 py-3'} min-w-[280px] max-w-[90vw] md:max-w-md`}
      role="alert"
    >
      {!actionableNote && <div className="shrink-0">{icon}</div>}
      <div className={`font-medium ${actionableNote ? 'mr-1 inline-flex min-h-tap items-center align-middle font-sans text-ui-13' : 'flex-1 text-sm'}`}>{message}</div>
      {action && (
        <button type="button" onClick={action.onClick}
          className={actionableNote
            ? 'btn-quiet max-w-full h-auto whitespace-normal align-middle underline decoration-tea-gold underline-offset-4'
            : 'tap-target shrink-0 text-ui-13 font-medium text-tea-gold underline-offset-4 hover:underline'}
        >
          {action.label}
        </button>
      )}
      <button
        onClick={() => onDismiss(id)}
        className={actionableNote ? 'btn-icon absolute right-0 top-0' : 'shrink-0 hover:bg-tea-elevated/20 p-1 transition-colors'}
        aria-label="Dismiss notification"
      >
        <Icons.Close className="w-4 h-4" />
      </button>
    </motion.div>
  );
};

interface ToastContainerProps {
  toasts: ToastType[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  return createPortal(
    <div
      className="toast-stack fixed bottom-nav-gap right-4 z-toast flex flex-col gap-2 md:right-6"
      aria-live="polite"
      aria-atomic="true"
      role="status"
      // A press here is for the message alone. Through the portal it would
      // otherwise reach whatever drew it (a shop row, which opens its tea).
      onClick={event => event.stopPropagation()}
    >
      <AnimatePresence mode="popLayout">
        {toasts.map(toast => (
          <ToastItem key={toast.id} toast={toast} onDismiss={onDismiss} />
        ))}
      </AnimatePresence>
    </div>,
    document.body
  );
};
