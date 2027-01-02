import { safeColor, type Tag } from "@/lib/bookmarks/types";

/** Simbolo di un tag: la sua emoji oppure, se manca, l'iniziale su fondo del colore del tag. */
export function TagGlyph({ tag, className = "" }: { tag: Tag; className?: string }) {
  const emoji = tag.emoji.trim();
  if (emoji)
    return (
      <span aria-hidden="true" data-testid="tag-emoji" className={className}>
        {emoji}
      </span>
    );
  const initial = [...tag.name.trim()][0]?.toLocaleUpperCase("it") ?? "#";
  return (
    <span
      aria-hidden="true"
      data-testid="tag-initial"
      className={`tag-cell-initial ${className}`}
      style={{ backgroundColor: safeColor(tag.color) }}
    >
      {initial}
    </span>
  );
}
