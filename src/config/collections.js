
export const designCollections = [
  { id: 'all', name: 'All designs' },
  { id: 'noctis', name: 'Final Fantasy XV: Noctis', chipLabel: 'Noctis', searchTerms: ['Final Fantasy', 'FFXV', 'Noctis Lucis Caelum'] },
  { id: 'community', name: 'Community' },
  { id: 'gachiakuta', name: 'Gachiakuta', searchTerms: ['Rudo', 'Enjin', 'Zanka', 'Riyo', 'Cleaners'] },
  { id: 'transformers', name: 'Transformers', searchTerms: ['Autobots', 'Decepticons', 'Cybertron'] },
  { id: 'wuthering-waves', name: 'Wuthering Waves', searchTerms: ['WuWa', 'Wuthering'] },
  { id: 'cars', name: 'Cars', searchTerms: ['car wallpaper', 'automotive', 'sports car', 'Porsche', 'Ferrari', 'McLaren'] },
  { id: 'anime', name: 'Anime', searchTerms: ['anime wallpaper', 'manga'] },
  { id: 'naruto', name: 'Naruto', searchTerms: ['Naruto Shippuden', 'Hidden Leaf', 'Akatsuki'] },
  { id: 'arcane', name: 'Arcane', searchTerms: ['League of Legends', 'Jinx', 'Vi', 'Ekko', 'Caitlyn', 'Viktor', 'LoL', 'Zaun'] },
  { id: 'collage', name: 'Collage', searchTerms: ['scrapbook', 'grunge', 'music collage', 'gothic collage'] },
  { id: 'graffiti', name: 'Graffiti', searchTerms: ['street art', 'spray paint', 'urban art'] },
  { id: 'space', name: 'Space', searchTerms: ['outer space', 'astronomy', 'galaxy', 'planets', 'astronaut', 'cosmos'] },
  { id: 'fruits', name: 'Fruits', searchTerms: ['fruit', 'citrus', 'tropical fruit', 'food patterns'] },
  { id: 'flowers', name: 'Flowers', searchTerms: ['flower', 'floral', 'botanical', 'blooms'] },
  { id: 'doodle', name: 'Doodle', searchTerms: ['doodles', 'cute characters', 'cartoon crowd'] },
  { id: 'sanrio', name: 'Sanrio' },
  { id: 'snoopy', name: 'Snoopy', searchTerms: ['Peanuts', 'Woodstock'] },
  { id: 'genshin', name: 'Genshin', searchTerms: ['Genshin Impact'] },
  { id: 'hunter-x-hunter', name: 'Hunter × Hunter', searchTerms: ['Hunter x Hunter', 'HxH'] },
  { id: 'we-bare-bears', name: 'We Bare Bears' },
  { id: 'domo', name: 'Domo' },
  { id: 'adventure-time', name: 'Adventure Time' },
  { id: 'chiikawa', name: 'Chiikawa' },
  { id: 'ghibli', name: 'Ghibli' },
  { id: 'meep', name: 'Meep' },
  { id: 'capybara', name: 'Capybara', searchTerms: ['capy', 'cute animals'] },
  { id: 'pattern', name: 'Patterns & prints' },
];

const legacyNarutoIds = new Set(['anime-akatsuki-crimson-assembly', 'anime-naruto-neon-dojutsu', 'anime-naruto-ink-quartet', 'anime-crimson-sharingan', 'anime-crimson-manga-eye']);
export const getTemplateCollection = (template) => legacyNarutoIds.has(template.id) ? 'naruto' : (['chikawa', 'little-friends'].includes(template.collection) ? 'chiikawa' : template.collection) || 'original';

export const scenicFamilies = [
  { id: 'tropical-botanical', name: 'Tropical botanicals' },
  { id: 'paper-stationery', name: 'Paper & stationery' },
  { id: 'mountain-dawn', name: 'Mountain dawn' },
  { id: 'abstract-waves', name: 'Blue abstract waves' },
  { id: 'comic-graphics', name: 'Comic graphics' },
  { id: 'moonlit-blossoms', name: 'Moonlit blossoms' },
  { id: 'sunset-travelers', name: 'Sunset travelers' },
  { id: 'cozy-city', name: 'Cozy city' },
  { id: 'floral-skies', name: 'Floral skies' },
  { id: 'alpine-landscapes', name: 'Alpine landscapes' },
  { id: 'anime-adventures', name: 'Illustrated adventures' },
  { id: 'blossom-clouds', name: 'Blossom clouds' },
  { id: 'color-contours', name: 'Colorful paper contours' },
];

// Styles are gallery filters; stored designs retain their parent collection.
export const galleryCategories = [...designCollections];

export function matchesGalleryCategory(template, category) {
  if (category === 'anime') return ['anime', 'gachiakuta', 'naruto', 'hunter-x-hunter', 'ghibli', 'onepiece'].includes(getTemplateCollection(template));
  return category === 'all' || getTemplateCollection(template) === (['chikawa', 'little-friends'].includes(category) ? 'chiikawa' : category);
}
