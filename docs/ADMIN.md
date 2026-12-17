# Admin Guide: Product Audience & Photo Guidance

## Setting Product Audience & Type
Every product must have an `Audience` before virtual try-on is enabled:
- `MEN` — Menswear only
- `WOMEN` — Womenswear only
- `UNISEX_ADULT` — Both Menswear and Womenswear
- `BOYS` — Boys only
- `GIRLS` — Girls only
- `UNISEX_KIDS` — Both Boys and Girls

Adult items can never be tried on in kids sections, and kids items can never be tried on in adult sections. Accessories (`product_type = ACCESSORY`) follow the exact same rules and default to `try_on_enabled = false` with a note to test before enabling.

### Category Suggestions & Conflict Warnings
- Creating a product suggests an audience based on keywords in `productName` and `category` (configurable in `apps/frontend/src/config/audienceSuggestions.ts`).
- If the chosen audience conflicts with keywords (e.g. a `"Saree"` tagged `MEN`), a yellow warning prompts for confirmation without auto-changing your selection.

### Updating Existing Products
1. Open `/admin` → **Catalogue**.
2. A banner lists how many products still need an audience; click **Show Needs Audience** to filter them.
3. Select multiple rows and use **Set audience** to bulk-assign, edit individual products, or use **CSV Import / Export** (`audience` and `product_type` columns).

## Product Photo Guidance & Automated Quality Checks
- **Always-visible notice**: Upload a clear, full-view product photo where the pattern, print, border and embroidery are clearly visible.
- **Automated Sharp checks**: Selecting an image runs resolution, sharpness (Laplacian variance), brightness, contrast, and subject-area checks before saving.
  - Images below `GARMENT_MIN_SHORT_SIDE` (default `400`px) are blocked from saving.
  - Images below `GARMENT_RECOMMENDED_SHORT_SIDE` (default `600`px, ideally `1000+`px) or with lighting/blur/framing warnings can be overridden.
- **Acknowledgement**: Saving a new or replaced product image with try-on enabled requires checking `"I confirm this photo shows the whole product clearly with the pattern visible."`
