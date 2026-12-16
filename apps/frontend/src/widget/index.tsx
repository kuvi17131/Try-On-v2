import { StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import widgetStyles from '../index.css?inline';
import { WidgetApp } from './WidgetApp';

export interface TryOnWidgetInitOptions {
  productId: string;
  storeId: string;
  storeKey?: string;
  apiBase: string;
  container?: string | HTMLElement;
  onAddToCart?: (productId: string, size: string) => void;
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
  const host = resolveContainer(opts.container);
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
        productId={opts.productId}
        apiBase={opts.apiBase}
        storeKey={opts.storeKey}
        onAddToCart={opts.onAddToCart}
      />
    </StrictMode>,
  );
}

export function init(options: TryOnWidgetInitOptions): void {
  activeOptions = options;
  renderWidget(options);
}

export function setProduct(productId: string): void {
  if (!activeOptions) return;
  activeOptions = { ...activeOptions, productId };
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

  const autoInit = () => {
    const script = document.querySelector('script[data-store-id][data-api-base]');
    if (!script) return;
    const storeId = script.getAttribute('data-store-id') ?? '';
    const apiBase = script.getAttribute('data-api-base') ?? '';
    const storeKey = script.getAttribute('data-store-key') ?? undefined;
    const productId = script.getAttribute('data-product-id') ?? '';
    const container = script.getAttribute('data-container') ?? '#tryon-widget-container';

    if (storeId && apiBase && productId) {
      TryOnWidget.init({
        productId,
        storeId,
        storeKey,
        apiBase,
        container,
      });
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', autoInit);
  } else {
    autoInit();
  }
}
