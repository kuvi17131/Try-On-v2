import { ShoppingBag, Sparkles, Shield } from 'lucide-react';
import { Link } from 'react-router-dom';

interface NavbarProps {
  cartCount: number;
  onOpenCart: () => void;
}

export function Navbar({ cartCount, onOpenCart }: NavbarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
        <div className="flex items-center gap-6">
          <Link to="/" className="flex items-center gap-2 text-lg font-semibold tracking-tight">
            <Sparkles className="h-5 w-5 text-stone-800" />
            <span>ATELIER</span>
          </Link>
          <nav className="hidden items-center gap-5 text-sm font-medium text-stone-600 sm:flex">
            <Link to="/" className="hover:text-stone-900">
              Home
            </Link>
            <Link to="/products" className="hover:text-stone-900">
              Catalogue
            </Link>
            <Link to="/admin" className="inline-flex items-center gap-1 hover:text-stone-900">
              <Shield className="h-3.5 w-3.5" />
              Admin
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <Link to="/products" className="text-sm font-medium text-stone-600 sm:hidden">
            Shop
          </Link>
          <Link to="/admin" className="text-sm font-medium text-stone-600 sm:hidden">
            Admin
          </Link>
          <button
            type="button"
            onClick={onOpenCart}
            aria-label="Open shopping cart"
            className="inline-flex items-center gap-2 rounded-full border border-stone-300 bg-white px-3.5 py-1.5 text-sm font-medium text-stone-800 transition hover:bg-stone-100"
          >
            <ShoppingBag className="h-4 w-4" />
            <span>Cart ({cartCount})</span>
          </button>
        </div>
      </div>
    </header>
  );
}
