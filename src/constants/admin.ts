/**
 * Admin Panel Configuration Constants
 * Centralized configuration for the admin panel components
 */

// Timing intervals in milliseconds
export const TIMING = {
  EXCHANGE_RATE_REFRESH_MS: 3 * 60 * 60 * 1000, // 3 hours
  AUTO_SAVE_INTERVAL_MS: 30 * 1000, // 30 seconds
  TOAST_DURATION_MS: 5 * 1000, // 5 seconds
  UNDO_WINDOW_MS: 5 * 1000, // 5 seconds for undo
} as const;
