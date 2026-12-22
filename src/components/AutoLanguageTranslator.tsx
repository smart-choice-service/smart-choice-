import { useEffect } from 'react';
import { useGlobalCurrency } from '../context/CurrencyContext';
import type { LanguageCode } from '../types';
import { translateDynamicMessage } from '../utils/appTranslations';
import { isRtlLanguage } from '../utils/i18nAndCurrency';
import { translateUiText } from '../utils/uiPhraseDictionary';

const SKIP_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'SVG',
  'PATH',
  'CODE',
  'PRE',
  'TEXTAREA',
]);

const ATTRS_TO_TRANSLATE = ['placeholder', 'title', 'aria-label'] as const;

interface TrackedTextEntry {
  source: string;
  translated: string;
}

type TrackedAttrMap = Partial<Record<(typeof ATTRS_TO_TRANSLATE)[number], TrackedTextEntry>>;

const textNodeStore = new WeakMap<Text, TrackedTextEntry>();
const attrElementStore = new WeakMap<Element, TrackedAttrMap>();

function isElementSkipped(el: Element | null): boolean {
  let cur: Element | null = el;
  while (cur) {
    if (SKIP_TAGS.has(cur.tagName)) return true;
    if (
      cur.classList?.contains('material-symbols-outlined') ||
      cur.classList?.contains('material-icons') ||
      cur.classList?.contains('notranslate') ||
      cur.classList?.contains('gm-style') ||
      cur.getAttribute('translate') === 'no' ||
      cur.getAttribute('contenteditable') === 'true'
    ) {
      return true;
    }
    cur = cur.parentElement;
  }
  return false;
}

function resolveTranslatedText(source: string, lang: LanguageCode): string {
  if (lang === 'en') return source;
  const trimmed = source.trim();
  if (!trimmed) return source;
  const uiHit = translateUiText(source, lang);
  if (uiHit !== source) return uiHit;
  const dynHit = translateDynamicMessage(trimmed, lang);
  if (dynHit && dynHit !== trimmed) {
    const leading = /^\s*/.exec(source)?.[0] ?? '';
    const trailing = /\s*$/.exec(source)?.[0] ?? '';
    return `${leading}${dynHit}${trailing}`;
  }
  return source;
}

function translateTextNode(node: Text, lang: LanguageCode): void {
  const parent = node.parentElement;
  if (!parent || isElementSkipped(parent)) return;

  const currentVal = node.nodeValue ?? '';
  if (!currentVal.trim()) return;

  const prev = textNodeStore.get(node);
  const source =
    prev && currentVal === prev.translated ? prev.source : currentVal;

  const nextVal = resolveTranslatedText(source, lang);
  textNodeStore.set(node, { source, translated: nextVal });

  if (nextVal !== currentVal) {
    node.nodeValue = nextVal;
  }
}

function translateElementAttributes(el: Element, lang: LanguageCode): void {
  if (isElementSkipped(el)) return;
  let stored = attrElementStore.get(el);

  for (const attr of ATTRS_TO_TRANSLATE) {
    const currentAttr = el.getAttribute(attr);
    if (currentAttr === null || !currentAttr.trim()) continue;

    const prev = stored?.[attr];
    const source =
      prev && currentAttr === prev.translated ? prev.source : currentAttr;
    const nextVal = resolveTranslatedText(source, lang);

    if (!stored) {
      stored = {};
      attrElementStore.set(el, stored);
    }
    stored[attr] = { source, translated: nextVal };

    if (nextVal !== currentAttr) {
      el.setAttribute(attr, nextVal);
    }
  }
}

function translateSubtree(root: Node, lang: LanguageCode): void {
  const doc = root.ownerDocument || (root instanceof Document ? root : document);
  if (!doc) return;

  if (root instanceof Text) {
    translateTextNode(root, lang);
    return;
  }

  if (root instanceof Element) {
    translateElementAttributes(root, lang);
  }

  const walker = doc.createTreeWalker(
    root,
    NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
    null
  );

  let current: Node | null = walker.nextNode();
  while (current) {
    if (current instanceof Text) {
      translateTextNode(current, lang);
    } else if (current instanceof Element) {
      translateElementAttributes(current, lang);
    }
    current = walker.nextNode();
  }
}

/**
 * Global React-safe DOM & same-origin iframe translator.
 * Preserves all React text nodes in place (updating nodeValue only) and syncs
 * HTML lang/dir across the root document and embedded same-origin iframes
 * (such as the Marketplace module).
 */
export function AutoLanguageTranslator() {
  const { language } = useGlobalCurrency();

  useEffect(() => {
    if (typeof document === 'undefined') return;

    let activeLang: LanguageCode = language;
    let isApplying = false;
    let scheduledRaf: number | null = null;
    const observedIframeDocs = new WeakSet<Document>();
    const attachedIframes = new WeakSet<HTMLIFrameElement>();
    const observers: MutationObserver[] = [];

    const syncDocumentTree = (doc: Document, lang: LanguageCode) => {
      try {
        doc.documentElement.lang = lang;
        doc.documentElement.dir = isRtlLanguage(lang) ? 'rtl' : 'ltr';
        if (doc.body) {
          translateSubtree(doc.body, lang);
        }
      } catch {
        // Ignore cross-origin / detached document errors
      }
    };

    const bindIframeDocument = (iframe: HTMLIFrameElement) => {
      try {
        const iframeDoc = iframe.contentDocument;
        if (!iframeDoc || !iframeDoc.body) return;
        syncDocumentTree(iframeDoc, activeLang);

        if (!observedIframeDocs.has(iframeDoc)) {
          observedIframeDocs.add(iframeDoc);
          const iframeObserver = new MutationObserver(() => {
            if (isApplying) return;
            schedulePass();
          });
          iframeObserver.observe(iframeDoc.body, {
            childList: true,
            subtree: true,
            characterData: true,
            attributeFilter: ['placeholder', 'title', 'aria-label'],
          });
          observers.push(iframeObserver);
        }
      } catch {
        // Cross-origin frame — safely ignore
      }
    };

    const runPass = () => {
      if (isApplying) return;
      isApplying = true;
      try {
        syncDocumentTree(document, activeLang);
        const iframes = document.querySelectorAll('iframe');
        iframes.forEach((iframe) => {
          if (!attachedIframes.has(iframe)) {
            attachedIframes.add(iframe);
            iframe.addEventListener('load', () => {
              bindIframeDocument(iframe);
            });
          }
          bindIframeDocument(iframe);
        });
      } finally {
        isApplying = false;
      }
    };

    const schedulePass = () => {
      if (scheduledRaf !== null) return;
      scheduledRaf = window.requestAnimationFrame(() => {
        scheduledRaf = null;
        runPass();
      });
    };

    runPass();

    const mainObserver = new MutationObserver(() => {
      if (isApplying) return;
      schedulePass();
    });
    if (document.body) {
      mainObserver.observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true,
        attributeFilter: ['placeholder', 'title', 'aria-label'],
      });
      observers.push(mainObserver);
    }

    const onLanguageEvent = (ev: Event) => {
      const raw = (ev as CustomEvent<LanguageCode | { language?: LanguageCode } | undefined>).detail;
      const fromEvent = typeof raw === 'string' ? raw : raw?.language;
      let next = fromEvent;
      if (!next) {
        try {
          const stored = window.localStorage.getItem('app_language');
          if (stored) next = stored as LanguageCode;
        } catch {
          // ignore
        }
      }
      if (next && next !== activeLang) {
        activeLang = next;
      }
      runPass();
      window.setTimeout(runPass, 120);
      window.setTimeout(runPass, 420);
    };

    const onStorageEvent = (ev: StorageEvent) => {
      if (
        (ev.key === 'app_language' ||
          ev.key === 'sc_app_language_v1' ||
          ev.key === 'smartdrive_lang' ||
          ev.key === 'smartChoiceLanguageCode') &&
        ev.newValue &&
        ev.newValue !== activeLang
      ) {
        activeLang = ev.newValue as LanguageCode;
        runPass();
        window.setTimeout(runPass, 120);
      }
    };

    const onSyncEvent = () => {
      schedulePass();
      window.setTimeout(runPass, 180);
    };

    const t1 = window.setTimeout(runPass, 150);
    const t2 = window.setTimeout(runPass, 600);

    window.addEventListener('sc-language-change', onLanguageEvent);
    window.addEventListener('sc-sync-translation', onSyncEvent);
    window.addEventListener('storage', onStorageEvent);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      if (scheduledRaf !== null) {
        window.cancelAnimationFrame(scheduledRaf);
      }
      window.removeEventListener('sc-language-change', onLanguageEvent);
      window.removeEventListener('sc-sync-translation', onSyncEvent);
      window.removeEventListener('storage', onStorageEvent);
      for (const obs of observers) {
        obs.disconnect();
      }
    };
  }, [language]);

  return null;
}
