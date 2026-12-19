
import React, { createContext, useContext, useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { DESIGN_TOKENS } from '../designTokens';

interface ThemeContextType {
  theme: 'light' | 'dark';
  toggleTheme: (e?: React.MouseEvent) => void;
  designTokens: typeof DESIGN_TOKENS;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('teajia_theme');
    if (saved === 'light' || saved === 'dark') {
      return saved;
    }
    // Default to dark — only go light if explicitly chosen
    return 'dark';
  });

  // Radial reveal animation state
  const [revealClip, setRevealClip] = useState<string | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);

  // Set seasonal gold accent CSS custom property
  useEffect(() => {
    const month = new Date().getMonth();
    let seasonalGold: string;
    if (month >= 2 && month <= 4) {
      seasonalGold = '#a0a868'; // Spring — slightly greener
    } else if (month >= 5 && month <= 7) {
      seasonalGold = '#c4a04a'; // Summer — warmer
    } else if (month >= 8 && month <= 10) {
      seasonalGold = '#b8862e'; // Autumn — deeper amber
    } else {
      seasonalGold = '#a09878'; // Winter — cooler
    }
    document.documentElement.style.setProperty('--tea-gold-seasonal', seasonalGold);
  }, []);

  useEffect(() => {
    localStorage.setItem('teajia_theme', theme);
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
      document.documentElement.classList.remove('light');
    } else {
      document.documentElement.classList.remove('dark');
      document.documentElement.classList.add('light');
    }
  }, [theme]);

  // No system preference listener — dark is always the default.
  // Users can toggle manually; their choice persists in localStorage.

  const toggleTheme = useCallback((e?: React.MouseEvent) => {
    const nextTheme = theme === 'light' ? 'dark' : 'light';

    // If we have a click event, do radial reveal animation
    if (e) {
      const x = e.clientX;
      const y = e.clientY;
      const maxRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y)
      );

      setRevealClip(`circle(0px at ${x}px ${y}px)`);
      setTheme(nextTheme);

      // Animate the clip-path expanding
      requestAnimationFrame(() => {
        setRevealClip(`circle(${maxRadius}px at ${x}px ${y}px)`);
        setTimeout(() => setRevealClip(null), 500);
      });
    } else {
      document.documentElement.classList.add('theme-transitioning');
      setTheme(nextTheme);
      setTimeout(() => document.documentElement.classList.remove('theme-transitioning'), 500);
    }
  }, [theme]);

  const value = useMemo(() => ({ theme, toggleTheme, designTokens: DESIGN_TOKENS }), [theme, toggleTheme]);

  return (
    <ThemeContext.Provider value={value}>
      {children}
      {/* Radial reveal overlay for dark mode transition */}
      {revealClip && (
        <div
          ref={overlayRef}
          className="fixed inset-0 z-overlay pointer-events-none transition-[clip-path] duration-500 ease-out"
          style={{
            clipPath: revealClip,
            backgroundColor: 'var(--tea-bg)',
          }}
        />
      )}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};

/**
 * Just the theme, for a shared part that only needs to pick its tones. Outside
 * a ThemeProvider (a part rendered alone) it answers the default, dark.
 */
export const useThemeName = (): 'light' | 'dark' => useContext(ThemeContext)?.theme ?? 'dark';
