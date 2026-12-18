import { galleryCategories, matchesGalleryCategory } from '../config/collections.js';

export const designGalleryCategories = galleryCategories;
export const matchesDesignGalleryCategory = matchesGalleryCategory;

const categoryPriority = { all: 2, community: 1 };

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
  return [...categories].sort((a, b) =>
    (categoryPriority[b.id] ?? 0) - (categoryPriority[a.id] ?? 0) || scores.get(b.id) - scores.get(a.id));
}
