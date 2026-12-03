export interface TranslateLanguageOption {
  code: string;
  nativeName: string;
  englishName: string;
}

export const WORLDWIDE_LANGUAGES: TranslateLanguageOption[] = [
  { code: 'th', nativeName: 'ไทย (ภาษาต้นฉบับ)', englishName: 'Thai (Original)' },
  { code: 'en', nativeName: 'English', englishName: 'English' },
  { code: 'zh-CN', nativeName: '简体中文', englishName: 'Chinese (Simplified)' },
  { code: 'zh-TW', nativeName: '繁體中文', englishName: 'Chinese (Traditional)' },
  { code: 'ja', nativeName: '日本語', englishName: 'Japanese' },
  { code: 'ko', nativeName: '한국어', englishName: 'Korean' },
  { code: 'ms', nativeName: 'Bahasa Melayu', englishName: 'Malay' },
  { code: 'id', nativeName: 'Bahasa Indonesia', englishName: 'Indonesian' },
  { code: 'vi', nativeName: 'Tiếng Việt', englishName: 'Vietnamese' },
  { code: 'lo', nativeName: 'ລາວ', englishName: 'Lao' },
  { code: 'my', nativeName: 'မြန်မာ', englishName: 'Burmese' },
  { code: 'km', nativeName: 'ខ្មែរ', englishName: 'Khmer' },
  { code: 'hi', nativeName: 'हिन्दी', englishName: 'Hindi' },
  { code: 'ar', nativeName: 'العربية', englishName: 'Arabic' },
  { code: 'fr', nativeName: 'Français', englishName: 'French' },
  { code: 'de', nativeName: 'Deutsch', englishName: 'German' },
  { code: 'es', nativeName: 'Español', englishName: 'Spanish' },
  { code: 'pt', nativeName: 'Português', englishName: 'Portuguese' },
  { code: 'ru', nativeName: 'Русский', englishName: 'Russian' },
  { code: 'it', nativeName: 'Italiano', englishName: 'Italian' },
  { code: 'nl', nativeName: 'Nederlands', englishName: 'Dutch' },
  { code: 'tl', nativeName: 'Filipino', englishName: 'Filipino' },
];

export const GOOGLE_TRANSLATE_STORAGE_KEY = 'sdx_google_translate_lang';

let reactGuardInstalled = false;

/**
 * Prevents React NotFoundError when Google Translate wraps DOM text nodes inside <font> tags.
 */
export function installGoogleTranslateReactSafeGuard() {
  if (reactGuardInstalled || typeof Node === 'undefined') return;
  reactGuardInstalled = true;

  const originalRemoveChild = Node.prototype.removeChild;
  Node.prototype.removeChild = function <T extends Node>(this: Node, child: T): T {
    if (child.parentNode !== this) {
      if (child.parentNode && child.parentNode.contains(child)) {
        try {
          return child.parentNode.removeChild(child);
        } catch {
          return child;
        }
      }
      return child;
    }
    return originalRemoveChild.call(this, child) as T;
  };

  const originalInsertBefore = Node.prototype.insertBefore;
  Node.prototype.insertBefore = function <T extends Node>(
    this: Node,
    newNode: T,
    referenceNode: Node | null
  ): T {
    if (referenceNode && referenceNode.parentNode !== this) {
      return originalInsertBefore.call(this, newNode, null) as T;
    }
    return originalInsertBefore.call(this, newNode, referenceNode) as T;
  };
}

function ensureHiddenWidgetContainer(): HTMLElement {
  let el = document.getElementById('google_translate_element');
  if (!el) {
    el = document.createElement('div');
    el.id = 'google_translate_element';
    el.className = 'notranslate';
    el.setAttribute('aria-hidden', 'true');
    el.style.position = 'fixed';
    el.style.top = '-9999px';
    el.style.left = '-9999px';
    el.style.width = '1px';
    el.style.height = '1px';
    el.style.overflow = 'hidden';
    el.style.opacity = '0';
    el.style.pointerEvents = 'none';
    document.body.appendChild(el);
  }
  return el;
}

export function getGoogleComboSelect(): HTMLSelectElement | null {
  return document.querySelector<HTMLSelectElement>('select.goog-te-combo');
}

export function readWidgetLanguageOptions(): TranslateLanguageOption[] {
  const combo = getGoogleComboSelect();
  if (!combo) return WORLDWIDE_LANGUAGES;

  const knownMap = new Map(WORLDWIDE_LANGUAGES.map((l) => [l.code, l]));
  const extras: TranslateLanguageOption[] = [];

  Array.from(combo.options).forEach((opt) => {
    const code = opt.value?.trim();
    const label = opt.textContent?.trim();
    if (!code || !label || knownMap.has(code)) return;
    extras.push({
      code,
      nativeName: label,
      englishName: label,
    });
  });

  return [...WORLDWIDE_LANGUAGES, ...extras];
}

let initPromise: Promise<boolean> | null = null;

export function initGoogleTranslate(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  installGoogleTranslateReactSafeGuard();
  ensureHiddenWidgetContainer();

  if (getGoogleComboSelect()) {
    return Promise.resolve(true);
  }

  if (initPromise) return initPromise;

  initPromise = new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      resolve(ok);
    };

    const pollForCombo = () => {
      let attempts = 0;
      const timer = window.setInterval(() => {
        attempts += 1;
        if (getGoogleComboSelect()) {
          window.clearInterval(timer);
          finish(true);
        } else if (attempts >= 40) {
          window.clearInterval(timer);
          finish(false);
        }
      }, 150);
    };

    (window as any).googleTranslateElementInit = () => {
      try {
        const gt = (window as any).google?.translate;
        if (gt?.TranslateElement) {
          const container = ensureHiddenWidgetContainer();
          if (!container.hasChildNodes()) {
            new gt.TranslateElement(
              {
                pageLanguage: 'th',
                autoDisplay: false,
              },
              'google_translate_element'
            );
          }
          pollForCombo();
        } else {
          finish(false);
        }
      } catch {
        finish(false);
      }
    };

    const existingScript = document.getElementById('google-translate-script') as HTMLScriptElement | null;
    if (existingScript) {
      if ((window as any).google?.translate?.TranslateElement) {
        (window as any).googleTranslateElementInit();
      } else {
        pollForCombo();
      }
      return;
    }

    const script = document.createElement('script');
    script.id = 'google-translate-script';
    script.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
    script.async = true;
    script.onerror = () => finish(false);
    document.head.appendChild(script);
  });

  return initPromise;
}

function setGoogTransCookie(langCode: string) {
  const host = window.location.hostname;
  if (!langCode || langCode === 'th') {
    document.cookie = 'googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;';
    document.cookie = `googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; domain=${host};`;
    document.cookie = `googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; domain=.${host};`;
  } else {
    const val = `/th/${langCode}`;
    document.cookie = `googtrans=${val}; path=/;`;
    if (host && host !== 'localhost') {
      document.cookie = `googtrans=${val}; path=/; domain=.${host};`;
    }
  }
}

export function getSavedGoogleLanguage(): string {
  try {
    const saved = localStorage.getItem(GOOGLE_TRANSLATE_STORAGE_KEY);
    if (saved) return saved;
  } catch {
    // ignore storage errors
  }
  const match = document.cookie.match(/googtrans=\/[a-zA-Z-]+\/([a-zA-Z-]+)/);
  return match?.[1] || 'th';
}

export async function applyGoogleLanguage(langCode: string): Promise<'widget' | 'unavailable'> {
  try {
    localStorage.setItem(GOOGLE_TRANSLATE_STORAGE_KEY, langCode);
  } catch {
    // ignore
  }

  setGoogTransCookie(langCode);
  const ready = await initGoogleTranslate();
  const combo = getGoogleComboSelect();

  if (!ready || !combo) {
    return 'unavailable';
  }

  if (langCode === 'th') {
    // Try clicking Google's banner "Show original" button if present in iframe
    const bannerFrame = document.querySelector<HTMLIFrameElement>(
      'iframe.goog-te-banner-frame, iframe.VIpgJd-ZVi9od-ORHb-OEVmcd'
    );
    try {
      const restoreBtn =
        bannerFrame?.contentDocument?.getElementById(':1.restore') ||
        bannerFrame?.contentDocument?.querySelector<HTMLElement>('button[id*="restore"], a[id*="restore"]');
      if (restoreBtn) {
        restoreBtn.click();
        return 'widget';
      }
    } catch {
      // cross-origin iframe fallback below
    }

    const hasTh = Array.from(combo.options).some((opt) => opt.value === 'th');
    combo.value = hasTh ? 'th' : '';
    combo.dispatchEvent(new Event('change', { bubbles: true }));
    return 'widget';
  }

  const targetExists = Array.from(combo.options).some((opt) => opt.value === langCode);
  if (targetExists) {
    combo.value = langCode;
    combo.dispatchEvent(new Event('change', { bubbles: true }));
    return 'widget';
  }

  return 'unavailable';
}
