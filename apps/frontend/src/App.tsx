import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { CartDrawer } from './components/CartDrawer';
import { Navbar } from './components/Navbar';
import { useCart } from './hooks/useCart';
import { AdminPage } from './pages/AdminPage';
import { HomePage } from './pages/HomePage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { ProductsPage } from './pages/ProductsPage';

export function App() {
  const cart = useCart();

  return (
    <BrowserRouter>
      <div className="min-h-screen flex flex-col bg-stone-50 text-stone-900">
        <Navbar cartCount={cart.totalCount} onOpenCart={() => cart.setIsOpen(true)} />
        <main className="flex-1">
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/products" element={<ProductsPage />} />
            <Route
              path="/products/:id"
              element={
                <ProductDetailPage
                  onAddToCart={(product, size) =>
                    cart.addItem({
                      productId: product.id,
                      productName: product.productName,
                      price: product.price,
                      imageUrl: product.imageUrl,
                      size,
                    })
                  }
                />
              }
            />
            <Route path="/admin" element={<AdminPage />} />
          </Routes>
        </main>
        <CartDrawer
          isOpen={cart.isOpen}
          items={cart.items}
          subtotal={cart.subtotal}
          onClose={() => cart.setIsOpen(false)}
          onRemoveItem={cart.removeItem}
        />
      </div>
    </BrowserRouter>
  );
}

export default App;
