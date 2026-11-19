
/**
 * Layer:  L1 -- Web SDK
 * File:   src/badge.ts
 * Role:   Minimal "Secured by CertiLayer" trust badge.
 * Author: Youssef Emad
 */

export type BadgePosition =
  | 'bottom-right'
  | 'bottom-left'
  | 'top-right'
  | 'top-left'

export interface BadgeOptions {
  position?: BadgePosition
  theme?: 'dark' | 'light' | 'auto'
  showPulse?: boolean
  zIndex?: number
}

const BADGE_ID = '__cl_badge'
const BADGE_CSS_ID = '__cl_badge_css'

export function showBadge(options: BadgeOptions = {}): void {
  if (typeof document === 'undefined' || !document.body) return

  // Avoid duplicate badges.
  if (document.getElementById(BADGE_ID)) return

  const {
    position = 'bottom-right',
    theme = 'auto',
    showPulse = true,
    zIndex = 999999,
  } = options

  // Install shared styles only once.
  if (!document.getElementById(BADGE_CSS_ID)) {
    const style = document.createElement('style')
    style.id = BADGE_CSS_ID
    style.textContent = `
      #${BADGE_ID} {
        /* light theme (default) */
        --cl-bg: rgba(255, 255, 255, 0.96);
        --cl-border: rgba(17, 24, 39, 0.12);
        --cl-text: #555963;
        --cl-brand: #6441C8;
        --cl-icon: #7047D7;
        --cl-shadow: 0 2px 10px rgba(0, 0, 0, 0.07);
        --cl-dot: #35B879;

        box-sizing: border-box;
        gap: 8px;
        font-family: -apple-system, BlinkMacSystemFont,
          "Segoe UI", sans-serif;
        font-size: 11px;
        font-weight: 500;
        line-height: 1;
        letter-spacing: 0;
        text-decoration: none;
        white-space: nowrap;
        user-select: none;
        -webkit-tap-highlight-color: transparent;
        background: var(--cl-bg);
        border: 1px solid var(--cl-border);
        box-shadow: var(--cl-shadow);
        transition: opacity 160ms ease, background-color 160ms ease,
          border-color 160ms ease;
      }

      #${BADGE_ID}[data-cl-theme="dark"] {
        --cl-bg: rgba(20, 20, 24, 0.94);
        --cl-border: rgba(255, 255, 255, 0.11);
        --cl-text: #C4C4CC;
        --cl-brand: #D0C5FF;
        --cl-icon: #B6A3FF;
        --cl-shadow: 0 2px 10px rgba(0, 0, 0, 0.16);
      }

      #${BADGE_ID}:hover {
        opacity: 0.88;
      }

      #${BADGE_ID}:focus-visible {
        outline: 2px solid #8B7CF6;
        outline-offset: 3px;
      }

      #${BADGE_ID} .__cl_fingerprint {
        flex-shrink: 0;
        display: block;
      }

      #${BADGE_ID} .__cl_icon {
        stroke: var(--cl-icon);
      }

      #${BADGE_ID} .__cl_text {
        color: var(--cl-text);
      }

      #${BADGE_ID} .__cl_brand {
        color: var(--cl-brand);
        font-weight: 600;
        margin-left: -5px;
      }

      #${BADGE_ID} .__cl_pulse {
        width: 5px;
        height: 5px;
        flex-shrink: 0;
        border-radius: 50%;
        background: var(--cl-dot);
        animation: __cl_badge_pulse 2.8s ease-in-out infinite;
      }

      @keyframes __cl_badge_pulse {
        0%, 100% { opacity: 0.9; }
        50% { opacity: 0.4; }
      }

      @media (prefers-reduced-motion: reduce) {
        #${BADGE_ID},
        #${BADGE_ID} .__cl_pulse {
          transition: none;
          animation: none;
        }
      }
    `
    document.head?.appendChild(style)
  }

  const positions: Record<BadgePosition, Record<string, string>> = {
    'bottom-right': { bottom: '16px', right: '16px' },
    'bottom-left': { bottom: '16px', left: '16px' },
    'top-right': { top: '16px', right: '16px' },
    'top-left': { top: '16px', left: '16px' },
  }

  // Use a real anchor for keyboard accessibility and navigation.
  const badge = document.createElement('a')
  badge.id = BADGE_ID
  badge.href = 'https://certilayer.net'
  badge.target = '_blank'
  badge.rel = 'noopener noreferrer'
  badge.setAttribute(
    'aria-label',
    'Secured by CertiLayer. Learn more.'
  )

  badge.innerHTML = `
    <svg
      class="__cl_fingerprint"
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <g
        class="__cl_icon"
        stroke-width="1.55"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="M8.1 4.1A9.1 9.1 0 0 1 21 12"/>
        <path d="M4.5 7.1A9.1 9.1 0 0 1 6.6 5"/>
        <path d="M3 12a9 9 0 0 1 .4-2.6"/>
        <path d="M5.2 13.1c.1 3.2-.5 5.3-1.4 7"/>
        <path d="M8 10.3a4.5 4.5 0 0 1 8.3 2.4c0 3.3-.6 6-1.8 8"/>
        <path d="M9.2 14c0 2.5-.3 4.7-1.2 6.8"/>
        <path d="M11.8 8.7a4.1 4.1 0 0 1 3.7 4.1"/>
        <path d="M12 12.2c0 2.4-.1 4.9-.8 7.2"/>
        <path d="M19.7 15.8c-.3 1.6-.8 3.1-1.5 4.4"/>
      </g>
    </svg>

    <span class="__cl_text">Secured by</span>
    <span class="__cl_brand">CertiLayer</span>

    ${showPulse ? `<span class="__cl_pulse" aria-hidden="true"></span>` : ''}
  `

  Object.assign(badge.style, {
    position: 'fixed',
    display: 'inline-flex',
    alignItems: 'center',
    padding: '9px 12px',
    borderRadius: '8px',
    backdropFilter: 'blur(10px)',
    WebkitBackdropFilter: 'blur(10px)',
    zIndex: String(zIndex),
    cursor: 'pointer',
    ...positions[position],
  })

  document.body.appendChild(badge)

  stopThemeWatch?.()
  stopThemeWatch = watchTheme(badge, theme)
}

let stopThemeWatch: (() => void) | null = null

/** 'auto' follows the host site's mode first, then the OS preference. */
function resolveTheme(theme: string): 'light' | 'dark' {
  if (theme === 'light' || theme === 'dark') return theme

  const root = document.documentElement
  const body = document.body
  const attr = (
    root.getAttribute('data-theme') ||
    root.getAttribute('data-mode') ||
    ''
  ).toLowerCase()

  if (root.classList.contains('dark') || body?.classList.contains('dark') || attr === 'dark') {
    return 'dark'
  }
  if (root.classList.contains('light') || body?.classList.contains('light') || attr === 'light') {
    return 'light'
  }

  const scheme = getComputedStyle(root).colorScheme
  if (scheme === 'dark') return 'dark'
  if (scheme === 'light') return 'light'

  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function watchTheme(badge: HTMLElement, theme: string): () => void {
  const apply = () => badge.setAttribute('data-cl-theme', resolveTheme(theme))
  apply()
  if (theme !== 'auto') return () => {}

  const mq = window.matchMedia?.('(prefers-color-scheme: dark)')
  mq?.addEventListener?.('change', apply)

  const observer = new MutationObserver(apply)
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class', 'data-theme', 'data-mode', 'style'],
  })

  return () => {
    mq?.removeEventListener?.('change', apply)
    observer.disconnect()
  }
}

export function hideBadge(): void {
  stopThemeWatch?.()
  stopThemeWatch = null
  document.getElementById(BADGE_ID)?.remove()
}
