import type { ProductDTO } from '@tryon/shared-types';

export interface CartItem {
  productId: string;
  productName: string;
  price: number;
  imageUrl: string;
  size: string;
  quantity: number;
}

export type TryOnModalState =
  | 'idle'
  | 'consent'
  | 'uploading'
  | 'ready'
  | 'generating'
  | 'result'
  | 'error';

export interface TryOnSessionProduct {
  product: ProductDTO;
  selectedSize: string;
}
