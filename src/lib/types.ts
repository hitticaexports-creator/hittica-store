/* Client-safe shapes passed from server loaders into client components. */

export interface ProductCardData {
  id: string;
  slug: string;
  name: string;
  category: string;
  price: number;
  compareAt: number | null;
  images: string[];
  /** Catalog Cover (640 × 850) for grids; null → first image */
  coverImage: string | null;
  /** Approved swatch hex per color */
  colorSwatches: Record<string, string>;
  /** Primary color first */
  colors: string[];
  sizes: string[];
  material: string | null;
  featured: boolean;
  /** Pinned to the home page 3D hero showcase */
  heroFeatured: boolean;
  stock: number;
  rating: number | null;
  reviewCount: number;
  salesCount: number;
  createdAt: string;
  description: string;
  variants: VariantData[];
}

export interface VariantData {
  id: string;
  sku: string;
  color: string;
  size: string;
  stock: number;
}

export interface ProductDetailData extends ProductCardData {
  sku: string;
  colorImages: Record<string, string[]>;
}

export interface ReviewData {
  id: string;
  rating: number;
  title: string | null;
  body: string;
  author: string;
  isVerifiedBuyer: boolean;
  createdAt: string;
}

export interface CategorySummary {
  key: string;
  slug: string;
  label: string;
  count: number;
  image: string;
}
