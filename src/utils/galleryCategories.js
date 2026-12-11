import { galleryCategories, matchesGalleryCategory } from '../config/collections.js';

export const designGalleryCategories = galleryCategories;
export const matchesDesignGalleryCategory = matchesGalleryCategory;

export function rankGalleryCategories(categories, templates, likes, downloads) {
  const scores = new Map(categories.map(category => [category.id, 0]));
  for (const template of templates) {
    const engagement = (likes?.[template.id]?.count ?? 0) + (downloads[template.id] ?? 0);
    if (!engagement) continue;
    for (const category of categories) {
      if (category.id !== 'all' && matchesGalleryCategory(template, category.id)) {
        scores.set(category.id, scores.get(category.id) + engagement);
      }
    }
  }
  return [...categories].sort((a, b) => {
    if (a.id === 'all') return -1;
    if (b.id === 'all') return 1;
    return scores.get(b.id) - scores.get(a.id);
  });
}
