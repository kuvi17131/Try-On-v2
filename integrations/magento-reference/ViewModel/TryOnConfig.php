<?php
declare(strict_types=1);

namespace Vendor\AiTryOn\ViewModel;

use Magento\Catalog\Model\Product;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\Registry;
use Magento\Framework\View\Element\Block\ArgumentInterface;
use Magento\Store\Model\ScopeInterface;

class TryOnConfig implements ArgumentInterface
{
    public function __construct(
        private readonly ScopeConfigInterface $scopeConfig,
        private readonly Registry $registry
    ) {
    }

    public function isEnabled(): bool
    {
        return $this->scopeConfig->isSetFlag('ai_tryon/general/enabled', ScopeInterface::SCOPE_STORE)
            && $this->getApiBaseUrl() !== ''
            && $this->getStoreKey() !== ''
            && $this->getCurrentSku() !== '';
    }

    public function getApiBaseUrl(): string
    {
        return rtrim((string) $this->scopeConfig->getValue('ai_tryon/general/api_base_url', ScopeInterface::SCOPE_STORE), '/');
    }

    public function getStoreKey(): string
    {
        return trim((string) $this->scopeConfig->getValue('ai_tryon/general/store_key', ScopeInterface::SCOPE_STORE));
    }

    public function getCurrentSku(): string
    {
        $product = $this->registry->registry('current_product');
        return $product instanceof Product ? (string) $product->getSku() : '';
    }
}
