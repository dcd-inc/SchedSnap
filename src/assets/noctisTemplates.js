const designs = [
  ['ivory-edge', 'Ivory Edge', '#f6f6ee', '#202127', '#fafaf5'],
  ['midnight-profile', 'Midnight Profile', '#080b0e', '#f1f5fb', '#18212c'],
  ['silver-hour', 'Silver Hour', '#d1d1d1', '#f5f5f5', '#242424'],
  ['lucian-eclipse', 'Lucian Eclipse', '#101010', '#f8f8f8', '#242424'],
  ['pale-horizon', 'Pale Horizon', '#bfd1e1', '#132339', '#edf5fc'],
  ['crownward', 'Crownward', '#e6ebe8', '#f3f6fa', '#1c252d'],
  ['royal-pinstripe', 'Royal Pinstripe', '#14191f', '#f5f7fa', '#18212c', 'Mira Chan'],
  ['amber-profile', 'Amber Profile', '#14191f', '#f5f7fa', '#33271e'],
  ['lantern-light', 'Lantern Light', '#14191f', '#f5f7fa', '#26333b'],
  ['porchside', 'Porchside', '#14191f', '#f5f7fa', '#322720'],
  ['blue-signal', 'Blue Signal', '#14191f', '#f5f7fa', '#172330'],
];

export const noctisTemplates = designs.map(([slug, name, background, ink, surface, artistCredit]) => {
  const id = `noctis-${slug}`;
  const image = `/wallpapers/scenic/${id}/mobile.png`;
  return {
    id, name, collection: 'noctis', mobileOnly: true,
    ...(artistCredit ? { artistCredit } : {}),
    keywords: 'Final Fantasy XV, FFXV, Noctis Lucis Caelum, Lucis, portrait',
    background, ink, muted: ink, headingInk: ['silver-hour', 'crownward'].includes(slug) ? '#171b21' : ink,
    surface, line: ink,
    containerStyle: 'solid', containerShape: 'rounded', containerOpacity: 100,
    particleStyle: 'none', image, deviceImages: { mobile: image },
  };
});
