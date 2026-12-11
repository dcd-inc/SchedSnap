const designs = [
  ['ivory-edge', 'Ivory Edge', '#f4f4ed', '#202127', '#fafaf5'],
  ['silver-hour', 'Silver Hour', '#151518', '#f5f5f5', '#242424'],
  ['lucian-eclipse', 'Lucian Eclipse', '#101010', '#f8f8f8', '#242424'],
  ['crownward', 'Crownward', '#e5eae7', '#f3f6fa', '#1c252d'],
  ['royal-pinstripe', 'Royal Pinstripe', '#dce8eb', '#17212c', '#f5f8fa', 'Mira Chan'],
  ['amber-profile', 'Amber Profile', '#ead8b5', '#33271e', '#fff4df'],
  ['lantern-light', 'Lantern Light', '#dce7e8', '#17212c', '#f4f8f9'],
  ['porchside', 'Porchside', '#e4d6c9', '#322720', '#fff8ef'],
  ['evening-formal', 'Evening Formal', '#27201a', '#f8f2e9', '#362d26', '@iPromptography'],
  ['blue-ember', 'Blue Ember', '#100e17', '#edf4ff', '#20293d'],
  ['night-watch', 'Night Watch', '#0b1014', '#f2f5fa', '#18212b', '@iPromptography'],
  ['golden-gaze', 'Golden Gaze', '#65727a', '#1b2026', '#edf0ef'],
  ['garden-reverie', 'Garden Reverie', '#8a947b', '#22271f', '#f0f2e9', 'TifaCaelum / NOCTIFA'],
  ['dusk-overlook', 'Dusk Overlook', '#efbc95', '#34231e', '#fff0de', '@iPromptography'],
];

export const noctisTemplates = designs.map(([slug, name, background, ink, surface, artistCredit]) => {
  const id = `noctis-${slug}`;
  const image = `/wallpapers/scenic/${id}/mobile.png`;
  return {
    id, name, collection: 'noctis', mobileOnly: true,
    ...(artistCredit ? { artistCredit } : {}),
    keywords: 'Final Fantasy XV, FFXV, Noctis Lucis Caelum, Lucis, portrait',
    background, ink, muted: ink,
    headingInk: slug === 'crownward' ? '#171b21' : ['lantern-light', 'porchside'].includes(slug) ? '#ffffff' : ink,
    surface, line: ink,
    containerStyle: 'solid', containerShape: 'rounded', containerOpacity: 100,
    particleStyle: 'none', image, deviceImages: { mobile: image },
  };
});
