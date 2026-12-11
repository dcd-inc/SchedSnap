import test from 'node:test';
import assert from 'node:assert/strict';
import { galleryCategories, matchesGalleryCategory } from '../src/config/collections.js';
import { genshinTemplates } from '../src/assets/genshinTemplates.js';
import { searchWallpaperTemplates } from '../src/utils/wallpaperSearch.js';
import { rankGalleryCategories } from '../src/utils/galleryCategories.js';

test('collection ranking pins All designs and Noctis ahead of popular collections', () => {
  const categories = ['all', 'snoopy', 'noctis', 'naruto', 'cars'].map(id => ({ id }));
  const templates = [
    { id: 'night', collection: 'noctis' },
    { id: 'dawn', collection: 'noctis' },
    { id: 'dog', collection: 'snoopy' },
  ];
  const likes = { night: { count: 2 }, dawn: { count: 2 }, dog: { count: 50 } };
  const ranked = rankGalleryCategories(categories, templates, likes, { night: 2 });
  assert.deepEqual(ranked.map(category => category.id), ['all', 'noctis', 'snoopy', 'naruto', 'cars']);
});

test('shared gallery categories include the artwork collections and style filters', () => {
  assert.deepEqual(galleryCategories.map(category => category.id), ['all', 'noctis', 'community', 'gachiakuta', 'transformers', 'wuthering-waves', 'cars', 'anime', 'naruto', 'arcane', 'collage', 'graffiti', 'space', 'fruits', 'flowers', 'doodle', 'sanrio', 'snoopy', 'genshin', 'hunter-x-hunter', 'we-bare-bears', 'domo', 'adventure-time', 'chiikawa', 'ghibli', 'meep', 'capybara', 'pattern']);
});

test('Anime groups anime collections without changing stored collections', () => {
  for (const collection of ['anime', 'gachiakuta', 'naruto', 'hunter-x-hunter', 'ghibli', 'onepiece']) {
    assert.equal(matchesGalleryCategory({ collection }, 'anime'), true);
  }
  for (const collection of ['genshin', 'pattern', 'snoopy', 'domo', 'mascot']) {
    assert.equal(matchesGalleryCategory({ collection }, 'anime'), false);
  }
});

test('Genshin remains searchable by anime without appearing in the Anime category', () => {
  assert.ok(searchWallpaperTemplates(genshinTemplates, 'anime').length > 0);
  assert.ok(genshinTemplates.every(template => !matchesGalleryCategory(template, 'anime')));
});

test('catalog metadata matches parent collections and their style filters', () => {
  const design = { collection: 'mascot', layout: 'mascot', mascotStyle: 'goofy' };
  assert.equal(matchesGalleryCategory(design, 'all'), true);
  assert.equal(matchesGalleryCategory(design, 'mascot'), true);
  assert.equal(matchesGalleryCategory(design, 'style-3d'), false);
  assert.equal(matchesGalleryCategory(design, 'style-pixel'), false);
  assert.equal(matchesGalleryCategory({ collection: 'little-friends', layout: 'mascot' }, 'style-flat'), false);
  assert.equal(matchesGalleryCategory({ collection: 'scenic' }, 'scenic'), true);
  assert.equal(matchesGalleryCategory({ collection: 'meep', layout: 'mascot' }, 'meep'), true);
  assert.equal(matchesGalleryCategory({ collection: 'meep', layout: 'mascot' }, 'mascot'), false);
  assert.equal(matchesGalleryCategory({ collection: 'chikawa' }, 'chikawa'), true);
  assert.equal(matchesGalleryCategory({ collection: 'chikawa' }, 'scenic'), false);
  assert.equal(matchesGalleryCategory({ collection: 'ghibli' }, 'ghibli'), true);
  assert.equal(matchesGalleryCategory({ collection: 'ghibli' }, 'scenic'), false);
});
