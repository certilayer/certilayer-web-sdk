// Layer: L1 -- Web SDK
// File: src/banner.ts
// Role: One-time branded console banner. Browser only, opt-out via banner: false.

const ART: string[] = [
  "  ____          _   _ _                          ",
  " / ___|___ _ __| |_(_) |    __ _ _   _  ___ _ __ ",
  "| |   / _ \\ '__| __| | |   / _` | | | |/ _ \\ '__|",
  "| |__|  __/ |  | |_| | |__| (_| | |_| |  __/ |   ",
  " \\____\\___|_|   \\__|_|_____\\__,_|\\__, |\\___|_|   ",
  "                                 |___/           ",
];

const DOCS_URL = 'https://developers.certilayer.net';
const STYLE_BRAND = 'color:#7C3AED;font-family:monospace;font-weight:bold;';
const STYLE_LINK = 'color:#9D5FF0;font-family:monospace;';

let _bannerShown = false;

/** Prints the CertiLayer banner once per page load. No-op outside the browser. */
export function printBanner(): void {
  if (_bannerShown) return;
  if (typeof window === 'undefined' || typeof console === 'undefined') return;
  _bannerShown = true;
  try {
    console.log('%c' + ART.join('\n') + '\n%cDocs: ' + DOCS_URL, STYLE_BRAND, STYLE_LINK);
  } catch (_e) {
    // never break the host page
  }
}

/** Test helper only. */
export function _resetBannerForTests(): void {
  _bannerShown = false;
}
