import { categories, type CategoryName } from "@baito/tokens";

// The site's category slugs that differ from the design's names
const ALIASES: Record<string, CategoryName> = { healthcare: "health" };

const isCategoryName = (name: string): name is CategoryName => Object.hasOwn(categories, name);

/** The design's name for a category slug; unknown slugs get "other". Its colors are --token-category-<name>-background and -foreground. */
export function categoryName(slug: string): CategoryName {
  if (isCategoryName(slug)) return slug;
  return Object.hasOwn(ALIASES, slug) ? ALIASES[slug] : "other";
}

/** The category's soft background with its own text color, as inline styles. */
export function categoryTint(slug: string) {
  const name = categoryName(slug);
  return { backgroundColor: `var(--token-category-${name}-background)`, color: `var(--token-category-${name}-foreground)` };
}

/** Icon for a job category, in the category's own color. */
export function CategoryIcon({ slug, className = "size-5" }: { slug: string; className?: string }) {
  const name = categoryName(slug);
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={className}
      style={{ color: `var(--token-category-${name}-foreground)` }}
    >
      <path d={categories[name].icon} />
    </svg>
  );
}
