import type { ProductAudience } from '@tryon/shared-types';

export interface AudienceSuggestionRule {
  audience: ProductAudience;
  keywords: string[];
  label: string;
}

/**
 * Editable category/name-based audience suggestion rules.
 * Suggestions preselect the field on create, but the admin must confirm or change it.
 */
export const AUDIENCE_SUGGESTION_RULES: AudienceSuggestionRule[] = [
  {
    audience: 'GIRLS',
    label: "girls'",
    keywords: ['girls', 'girl', 'pattu pavadai', 'pavadai', 'frock'],
  },
  {
    audience: 'BOYS',
    label: "boys'",
    keywords: ['boys', 'boy'],
  },
  {
    audience: 'UNISEX_KIDS',
    label: 'kids',
    keywords: ['kids', 'kid', 'children', 'child', 'toddler', 'junior', 'youth'],
  },
  {
    audience: 'WOMEN',
    label: "women's",
    keywords: [
      'saree',
      'sari',
      'blouse',
      'saree top',
      'chudi',
      'churidar',
      'salwar',
      'kameez',
      'leggings',
      'lehenga',
      'dupatta',
      'kurti',
      'women',
      'womens',
      'dress',
      'midi',
      'gown',
    ],
  },
  {
    audience: 'MEN',
    label: "men's",
    keywords: [
      'dhoti',
      'veshti',
      'lungi',
      'panche',
      'sherwani',
      'angavastram',
      'banian',
      'kurta',
      'men',
      'mens',
      'oxford shirt',
    ],
  },
];

function normalizeText(name: string, category: string): string {
  return `${name} ${category}`.toLowerCase();
}

function matchesKeyword(text: string, keyword: string): boolean {
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`\\b${escaped}\\b`, 'i').test(text);
}

export function suggestAudience(name: string, category: string): ProductAudience | null {
  const text = normalizeText(name, category);
  if (!text.trim()) return null;

  for (const rule of AUDIENCE_SUGGESTION_RULES) {
    if (rule.keywords.some((kw) => matchesKeyword(text, kw))) {
      return rule.audience;
    }
  }
  return null;
}

export function detectAudienceConflict(
  name: string,
  category: string,
  chosen: ProductAudience | '' | null,
): string | null {
  if (!chosen) return null;
  const suggested = suggestAudience(name, category);
  if (!suggested || suggested === chosen) return null;

  const isAdultChoice = chosen === 'MEN' || chosen === 'WOMEN' || chosen === 'UNISEX_ADULT';
  const isKidsChoice = chosen === 'BOYS' || chosen === 'GIRLS' || chosen === 'UNISEX_KIDS';
  const isKidsSuggested =
    suggested === 'BOYS' || suggested === 'GIRLS' || suggested === 'UNISEX_KIDS';

  if (suggested === 'WOMEN' && (chosen === 'MEN' || isKidsChoice)) {
    return "This looks like a women's item. Are you sure?";
  }
  if (suggested === 'MEN' && (chosen === 'WOMEN' || isKidsChoice)) {
    return "This looks like a men's item. Are you sure?";
  }
  if (isKidsSuggested && isAdultChoice) {
    return 'This looks like a kids item. Are you sure?';
  }
  if (suggested === 'BOYS' && chosen === 'GIRLS') {
    return "This looks like a boys' item. Are you sure?";
  }
  if (suggested === 'GIRLS' && chosen === 'BOYS') {
    return "This looks like a girls' item. Are you sure?";
  }
  return null;
}
