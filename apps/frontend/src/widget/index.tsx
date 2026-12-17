import { StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import widgetStyles from '../index.css?inline';
import { WidgetApp } from './WidgetApp';

export interface TryOnWidgetInitOptions {
  sku?: string;
  productId?: string;
  storeKey: string;
  apiBase: string;
  mount?: string | HTMLElement;
  container?: string | HTMLElement;
  theme?: 'light' | 'dark' | 'auto';
  accent?: string;
  buttonLabel?: string;
  sizeSelector?: string;
  addToCartSelector?: string;
  onAddToCart?: (sku: string, size: string) => void;
}

let activeRoot: Root | null = null;
let activeOptions: TryOnWidgetInitOptions | null = null;

function resolveContainer(target?: string | HTMLElement): HTMLElement {
  if (target instanceof HTMLElement) return target;
  if (typeof target === 'string') {
    const found = document.querySelector(target);
    if (found instanceof HTMLElement) return found;
  }
  const existing = document.getElementById('tryon-widget-host');
  if (existing) return existing;
  const created = document.createElement('div');
  created.id = 'tryon-widget-host';
  document.body.appendChild(created);
  return created;
}

function renderWidget(opts: TryOnWidgetInitOptions): void {
  const sku = opts.sku || opts.productId || '';
  if (!sku || !opts.apiBase || !opts.storeKey) return;

  const host = resolveContainer(opts.mount || opts.container);
  const shadow = host.shadowRoot ?? host.attachShadow({ mode: 'open' });

  if (!shadow.querySelector('style[data-tryon-styles]')) {
    const styleEl = document.createElement('style');
    styleEl.setAttribute('data-tryon-styles', 'true');
    styleEl.textContent = widgetStyles;
    shadow.appendChild(styleEl);
  }

  let mountEl = shadow.querySelector('#tryon-shadow-root') as HTMLElement | null;
  if (!mountEl) {
    mountEl = document.createElement('div');
    mountEl.id = 'tryon-shadow-root';
    shadow.appendChild(mountEl);
  }

  if (!activeRoot) {
    activeRoot = createRoot(mountEl);
  }

  activeRoot.render(
    <StrictMode>
      <WidgetApp
        sku={sku}
        apiBase={opts.apiBase}
        storeKey={opts.storeKey}
        theme={opts.theme}
        accent={opts.accent}
        buttonLabel={opts.buttonLabel}
        sizeSelector={opts.sizeSelector}
        addToCartSelector={opts.addToCartSelector}
        onAddToCart={opts.onAddToCart}
      />
    </StrictMode>,
  );
}

export function init(options: TryOnWidgetInitOptions): void {
  activeOptions = options;
  renderWidget(options);
}

export function setProduct(sku: string): void {
  if (!activeOptions) return;
  activeOptions = { ...activeOptions, sku, productId: sku };
  renderWidget(activeOptions);
}

export const TryOnWidget = {
  init,
  setProduct,
};

declare global {
  interface Window {
    TryOnWidget?: typeof TryOnWidget;
  }
}

if (typeof window !== 'undefined') {
  window.TryOnWidget = TryOnWidget;

  const readScriptOptions = (script: Element): TryOnWidgetInitOptions => ({
    storeKey: script.getAttribute('data-store-key') ?? '',
    apiBase: script.getAttribute('data-api-base') ?? '',
    sku: script.getAttribute('data-sku') ?? script.getAttribute('data-product-id') ?? '',
    mount: script.getAttribute('data-mount') ?? script.getAttribute('data-container') ?? '#tryon-widget-container',
    theme: (script.getAttribute('data-theme') as 'light' | 'dark' | 'auto' | null) ?? undefined,
    accent: script.getAttribute('data-accent') ?? undefined,
    buttonLabel: script.getAttribute('data-button-label') ?? undefined,
    sizeSelector: script.getAttribute('data-size-selector') ?? undefined,
    addToCartSelector: script.getAttribute('data-add-to-cart-selector') ?? undefined,
  });

  const autoInit = () => {
    const script = document.querySelector('script[data-store-key][data-api-base]');
    if (!script) return;

    const opts = readScriptOptions(script);
    if (opts.storeKey && opts.apiBase && opts.sku) {
      init(opts);
    }

    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === 'attributes' && (m.attributeName === 'data-sku' || m.attributeName === 'data-product-id')) {
          const nextSku = script.getAttribute('data-sku') ?? script.getAttribute('data-product-id') ?? '';
          if (nextSku) setProduct(nextSku);
        }
      }
    });
    observer.observe(script, { attributes: true, attributeFilter: ['data-sku', 'data-product-id'] });
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', autoInit);
  } else {
    autoInit();
  }
}
