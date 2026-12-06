"use client";

import { createContext, useContext, type ReactNode } from "react";
import {
  DEFAULT_PRODUCT_CARD_THEME,
  type ProductCardTheme,
} from "@/lib/productCardThemes";

const ProductCardThemeContext = createContext<ProductCardTheme>(
  DEFAULT_PRODUCT_CARD_THEME,
);

/** Carries the super-admin chosen product card theme (Settings → Shop) to every card. */
export function ProductCardThemeProvider({
  theme,
  children,
}: {
  theme: ProductCardTheme;
  children: ReactNode;
}) {
  return (
    <ProductCardThemeContext.Provider value={theme}>
      {children}
    </ProductCardThemeContext.Provider>
  );
}

export function useProductCardTheme(): ProductCardTheme {
  return useContext(ProductCardThemeContext);
}
