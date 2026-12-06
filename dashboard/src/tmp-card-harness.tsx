import { useState } from "react";
import { createRoot } from "react-dom/client";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SettingsSection } from "@/components/settings/SettingsSection";
import { ProductCardThemePicker } from "@/components/settings/ProductCardThemePicker";
import type { ProductCardTheme } from "@/lib/productCardThemes";
import { Palette } from "lucide-react";
import "./index.css";

function H() {
  const [v, setV] = useState<ProductCardTheme>("classic");
  return (
    <div className="mx-auto max-w-5xl p-6">
      <SettingsSection title="Product card theme" description="Pick how product cards look across the storefront (shop grid and list). The choice is saved with the rest of the Shop settings and goes live right after Save." icon={Palette}>
        <ProductCardThemePicker value={v} onChange={setV} />
      </SettingsSection>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<ThemeProvider><TooltipProvider><H /></TooltipProvider></ThemeProvider>);
