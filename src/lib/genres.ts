export const GENRE_COLORS: Record<string, string> = {
  Action: '#F97316',
  Adventure: '#F59E0B',
  Animation: '#EC4899',
  Children: '#F472B6',
  Comedy: '#EAB308',
  Crime: '#EF4444',
  Documentary: '#10B981',
  Drama: '#8B5CF6',
  Fantasy: '#A855F7',
  'Film-Noir': '#64748B',
  Horror: '#DC2626',
  IMAX: '#38BDF8',
  Musical: '#D946EF',
  Mystery: '#6366F1',
  Romance: '#FB7185',
  'Sci-Fi': '#06B6D4',
  Thriller: '#14B8A6',
  War: '#84CC16',
  Western: '#D97706',
  Unclassified: '#94A3B8',
};

export function getGenreHex(genre: string): string {
  return GENRE_COLORS[genre] ?? '#94A3B8';
}

export function getGenreGradient(genres: string[]): string {
  const c1 = getGenreHex(genres[0] ?? 'Drama');
  const c2 = getGenreHex(genres[1] ?? genres[0] ?? 'Sci-Fi');
  return `linear-gradient(135deg, ${c1}38 0%, ${c2}18 60%, rgba(14,19,32,0.9) 100%)`;
}

export function getInitialsGlyph(title: string): string {
  const words = title
    .replace(/[^a-zA-Z0-9\s]/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'MG';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}
