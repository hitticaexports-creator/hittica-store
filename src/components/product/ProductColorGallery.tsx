"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import ZoomGallery from "@/components/product/ZoomGallery";

type Selection = { color: string; setColor: (color: string) => void; images: string[] };
const ProductColor = createContext<Selection | null>(null);

export function useProductColor() {
  return useContext(ProductColor);
}

export function ProductColorProvider({
  initialColor,
  images,
  colorImages,
  children,
}: {
  initialColor: string;
  images: string[];
  colorImages: Record<string, string[]>;
  children: ReactNode;
}) {
  const [color, setColor] = useState(initialColor);
  const gallery = Object.hasOwn(colorImages, color) ? colorImages[color] : undefined;
  const primary = Object.hasOwn(colorImages, initialColor) ? colorImages[initialColor] : undefined;
  return (
    <ProductColor.Provider value={{ color, setColor, images: gallery ?? primary ?? images }}>
      {children}
    </ProductColor.Provider>
  );
}

export function ProductColorGallery({ name }: { name: string }) {
  const selection = useProductColor();
  return <ZoomGallery key={selection?.color} images={selection?.images ?? []} name={name} />;
}
