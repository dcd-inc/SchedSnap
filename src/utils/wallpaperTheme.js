export const wallpaperFonts = [
  { value: 'DM Sans Variable', label: 'DM Sans' },
  { value: 'Geist Variable', label: 'Geist' },
  { value: 'Poppins', label: 'Poppins' },
  { value: 'Inter Variable', label: 'Inter' },
  { value: 'Roboto Variable', label: 'Roboto' },
  { value: 'Open Sans Variable', label: 'Open Sans' },
  { value: 'Montserrat Variable', label: 'Montserrat' },
  { value: 'Lato', label: 'Lato' },
  { value: 'DM Serif Display', label: 'DM Serif Display' },
  { value: 'Georgia', label: 'Georgia' },
  { value: 'Quicksand', label: 'Quicksand · rounded' },
  { value: 'Nunito', label: 'Nunito · soft' },
  { value: 'Itim', label: 'Itim · handwritten' },
  { value: 'Fredoka', label: 'Fredoka · playful' },
  { value: 'Baloo 2', label: 'Baloo 2 · bubbly' },
  { value: 'Patrick Hand', label: 'Patrick Hand · handwritten' },
];

export function wallpaperFontScale(template) {
  const defaultValue = template?.scheduleLayout === 'day-columns' ? 1.305 : 1;
  const value = Number(template?.fontScale ?? defaultValue);
  return Number.isFinite(value) ? Math.min(1.6, Math.max(0.7, value)) : defaultValue;
}

export function wallpaperContainerWidth(template) {
  const value = Number(template?.containerWidth ?? 100);
  return Number.isFinite(value) ? Math.max(50, Math.min(150, value)) : 100;
}

export function wallpaperContainerHeight(template) {
  const value = Number(template?.containerHeight ?? 100);
  return Number.isFinite(value) ? Math.max(50, Math.min(150, value)) : 100;
}

export function wallpaperFillOpacity(template) {
  const value = Number(template.containerOpacity ?? 100);
  return Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 100;
}

export function timelineLineWidth(template) {
  const value = Number(template.timelineLineWidth ?? 2);
  return Number.isFinite(value) ? Math.max(0.5, Math.min(24, value)) : 2;
}

export function wallpaperColorIntensity(template) {
  const defaultValue = template.containerStyle === 'colored-glass' ? 70 : 60;
  const value = Number(template.colorIntensity ?? defaultValue);
  return Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : defaultValue;
}

export function timelineDayStyle(template, index) {
  if (template.containerStyle === 'none') return { ...template, containerFill: false, containerBorder: false };
  if (template.containerStyle === 'outline') return { ...template, containerFill: false };
  if (!['colored', 'colored-glass', 'colored-light', 'colored-dark', 'colored-alternating'].includes(template.containerStyle)) return template;
  const palette = ['#ed839b', '#79b8a0', '#8da8ec', '#e6bb62', '#b697d9'];
  const color = palette[index % palette.length];
  const strength = wallpaperColorIntensity(template) / 100;
  const surface = '#' + [1, 3, 5].map(offset => Math.round(255 + (parseInt(color.slice(offset, offset + 2), 16) - 255) * strength).toString(16).padStart(2, '0')).join('');
  return { ...template, surface, ...(template.containerFill !== false && !template.customTextColor ? { ink: '#243044', muted: '#243044' } : {}) };
}

export function wallpaperCornerRadius(template) {
  const layout = template.scheduleLayout || 'stacked';
  const defaultRadius = layout === 'stacked' ? 50 : layout === 'grouped-list' ? 5 : 10;
  const value = Number(template.containerRadius ?? defaultRadius);
  return Number.isFinite(value) ? Math.max(0, Math.min(50, value)) : defaultRadius;
}

export function snapSchedulePosition(value, dragging = false, defaultValue = 0) {
  return dragging && Math.abs(value - defaultValue) <= 5 ? defaultValue : value;
}

export function mascotPosition(template) {
  return ['left', 'center', 'right'].includes(template.mascotPosition) ? template.mascotPosition : template.mascotSide === 'right' ? 'right' : 'left';
}

export function galleryPreviewTemplate(template) {
  if (!template) return template;
  // Noctis portraits need the schedule higher so the lower artwork has room.
  const verticalPosition = template.collection === 'noctis' ? -65 : 0;
  return { ...template, topMargin: 0, bottomMargin: 0, leftMargin: 0, rightMargin: 0,
    leftMarginEnabled: false, rightMarginEnabled: false, horizontalPosition: 0, verticalPosition,
    ...(template.collection === 'noctis' ? { containerHeight: 80 } : {}) };
}

export function customizeWallpaperTemplate(template, settings = {}, device = template?.device) {
  if (!template) return template;
  const tabletPortrait = device === 'tablet';
  const imageWallpaper = Boolean(template.image || template.deviceImages) && template.layout !== 'mascot' && !template.customBackground;
  const stacked = (settings.scheduleLayout || template.scheduleLayout || 'stacked') === 'stacked';
  if (!tabletPortrait && !imageWallpaper && (template.collection !== 'genshin' || template.containerStyle === 'glass') && !Object.keys(settings).length) return template;
  // Catalog artwork shares the titled pill-row default, including older remote presets.
  const defaults = {
    ...(imageWallpaper ? { showTitle: true, showScheduleTitle: true, ...(stacked ? { containerShape: 'pill', containerRadius: 50 } : {}) } : {}),
    ...(template.collection === 'genshin' ? { containerStyle: 'glass' } : {}),
    ...(tabletPortrait ? { schedulePosition: 'center', containerStyle: 'glass', tabletBoxSpacing: stacked ? 24 : 80 } : {}),
  };
  // Device defaults precede the user's explicit appearance choices.
  const customized = { ...template, ...defaults, ...settings };
  if (tabletPortrait) customized.orientation = 'portrait';
  if (customized.customBackground && !settings.muted) customized.muted = customized.ink;
  if (settings.ink) {
    customized.muted = settings.ink;
    customized.headingInk = settings.ink;
    customized.customTextColor = true;
  }
  // Full wallpaper artwork is fixed; animal cutouts and native patterns are separate.
  if (template.image && template.layout !== 'mascot') {
    customized.background = template.background;
  } else if (settings.background) {
    customized.gradient = undefined;
  }
  return customized;
}

export function colorInputValue(value) {
  if (!value) return '#ffffff';
  if (/^#[0-9a-f]{6}/i.test(value)) return value.slice(0, 7).toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(value)) return `#${value[1]}${value[1]}${value[2]}${value[2]}${value[3]}${value[3]}`.toLowerCase();
  const channels = value?.match(/^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
  return channels ? `#${channels.slice(1).map((channel) => Number(channel).toString(16).padStart(2, '0')).join('')}`.toLowerCase() : '#ffffff';
}

export function wallpaperTextOpacity(template) {
  return Number.isFinite(template.textOpacity) ? Math.max(0, Math.min(100, template.textOpacity)) : 100;
}
