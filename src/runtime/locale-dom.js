// Scoped DOM translator for frontend static UI inside `.phone`.
// Leaves backend-returned dynamic subtrees (`[data-i18n-dynamic="true"]`)
// untouched so original backend strings remain verbatim in every locale.
import { translateStaticText } from "../domain/i18n.js";

const TRANSLATABLE_ATTRS = ["placeholder", "aria-label", "title"];
const SKIP_TEXT_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT"]);
const SKIP_ATTR_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT"]);

function isInsideDynamicBoundary(node) {
  const el =
    node?.nodeType === 1 ? node : node?.parentElement || null;
  return !!el?.closest?.('[data-i18n-dynamic="true"]');
}

export function createPhoneLocaleTranslator(root) {
  const originalText = new WeakMap();
  const originalAttrs = new WeakMap();
  let currentLocale = "zh-CN";
  let applying = false;

  function translateTextNode(node) {
    if (!node || node.nodeType !== 3) return;
    const parent = node.parentElement;
    if (!parent || SKIP_TEXT_TAGS.has(parent.tagName)) return;
    if (isInsideDynamicBoundary(parent)) {
      if (originalText.has(node)) {
        const raw = originalText.get(node);
        if (node.nodeValue !== raw) node.nodeValue = raw;
        originalText.delete(node);
      }
      return;
    }
    const current = node.nodeValue || "";
    if (currentLocale === "zh-CN") {
      if (originalText.has(node)) {
        const raw = originalText.get(node);
        if (current !== raw) node.nodeValue = raw;
      }
      return;
    }
    let source = originalText.get(node);
    if (source === undefined || (/[\u4e00-\u9fff]/.test(current) && current !== source)) {
      source = current;
      originalText.set(node, source);
    }
    const next = translateStaticText(source, currentLocale);
    if (next !== current) node.nodeValue = next;
  }

  function translateElementAttrs(el) {
    if (!el || el.nodeType !== 1 || SKIP_ATTR_TAGS.has(el.tagName)) return;
    const dynamic = isInsideDynamicBoundary(el);
    let saved = originalAttrs.get(el);
    for (const attr of TRANSLATABLE_ATTRS) {
      if (!el.hasAttribute(attr)) continue;
      const val = el.getAttribute(attr) || "";
      if (dynamic || currentLocale === "zh-CN") {
        if (saved && Object.hasOwn(saved, attr) && val !== saved[attr]) {
          el.setAttribute(attr, saved[attr]);
        }
        continue;
      }
      if (!saved) {
        saved = {};
        originalAttrs.set(el, saved);
      }
      if (!Object.hasOwn(saved, attr) || (/[\u4e00-\u9fff]/.test(val) && val !== saved[attr])) {
        saved[attr] = val;
      }
      const next = translateStaticText(saved[attr], currentLocale);
      if (next !== val) el.setAttribute(attr, next);
    }
  }

  function walk(subtree) {
    if (!subtree) return;
    if (subtree.nodeType === 3) {
      translateTextNode(subtree);
      return;
    }
    if (subtree.nodeType !== 1) return;
    translateElementAttrs(subtree);
    const walker = document.createTreeWalker(
      subtree,
      NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
    );
    let node = walker.nextNode();
    while (node) {
      if (node.nodeType === 3) translateTextNode(node);
      else if (node.nodeType === 1) translateElementAttrs(node);
      node = walker.nextNode();
    }
  }

  const observer = new MutationObserver((records) => {
    if (applying || currentLocale !== "en-US") return;
    applying = true;
    try {
      for (const record of records) {
        if (record.type === "characterData") {
          translateTextNode(record.target);
        } else if (record.type === "attributes") {
          if (record.attributeName === "data-i18n-dynamic") {
            walk(record.target);
          } else {
            translateElementAttrs(record.target);
          }
        } else if (record.type === "childList") {
          for (const added of record.addedNodes) walk(added);
        }
      }
    } finally {
      applying = false;
    }
  });

  observer.observe(root, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: [...TRANSLATABLE_ATTRS, "data-i18n-dynamic"],
  });

  return {
    sync(locale) {
      currentLocale = locale === "en-US" ? "en-US" : "zh-CN";
      applying = true;
      try {
        walk(root);
      } finally {
        applying = false;
      }
    },
    disconnect() {
      observer.disconnect();
    },
  };
}
