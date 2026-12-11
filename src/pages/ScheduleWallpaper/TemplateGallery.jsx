import useMobileSheetDismiss from '../../lib/useMobileSheetDismiss.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { SUBMIT_DESIGN_PATH } from '../../../shared/seo.js';
import { ArrowRight, ChevronDown, Heart, Plus, X } from 'lucide-react';
import { deviceResolutions, galleryScheduleFor } from '../../assets/wallpaperPresets.js';
import useInfiniteGallery from '../../lib/useInfiniteGallery.js';
import { useCatalogStatus } from '../../lib/catalogContext.js';
import { WallpaperCanvas } from './CanvasPreview.jsx';
import WallpaperViewer from './WallpaperViewer.jsx';
import { customizeWallpaperTemplate, galleryPreviewTemplate } from '../../utils/wallpaperTheme.js';
import { designGalleryCategories as galleryCategories, matchesDesignGalleryCategory as matchesGalleryCategory, rankGalleryCategories } from '../../utils/galleryCategories.js';
import { templateProperties, trackEvent } from '../../lib/analytics.js';
import useDesignDownloads from '../../lib/useDesignDownloads.js';
import CollectionFilters from '../../components/CollectionFilters.jsx';
import DevicePicker from '../../components/DevicePicker.jsx';
import { layoutIcons, stylePickerOptions } from '../../components/wallpaperOptionIcons.js';
import SortPicker from '../../components/SortPicker.jsx';
import ClickSpark from '../../components/ClickSpark.jsx';
import GalleryCardSkeleton from '../../components/GalleryCardSkeleton.jsx';
import { isNewTemplate } from '../../utils/templateFreshness.js';
import useDesignLikes from '../../lib/useDesignLikes.js';
import { sortTemplatesByLikes } from '../../utils/sortTemplatesByLikes.js';
import { scheduleLayoutOptions } from '../../utils/canvasHelpers.js';
import { supportsTemplateDevice } from '../../utils/templateDevices.js';
import { searchWallpaperTemplates } from '../../utils/wallpaperSearch.js';

const previewSchedule = galleryScheduleFor;

export default function TemplateGallery({ onUpload, selectedId, settings = {}, schedule: enteredSchedule, scheduleTitle = 'Class Schedule', onSelect, category: selectedCategory = 'all', onCategoryChange, device = 'mobile', onDeviceChange, sort = 'likes', onSortChange, previewLayout = 'stacked', onLayoutChange, previewStyle = 'glass', onStyleChange, searchQuery = '', onClearSearch }) {
  const schedule = enteredSchedule;
  const { templates: wallpaperTemplates, loading: catalogLoading, error } = useCatalogStatus();
  const thumbnailWidth = device === 'laptop' ? 480 : device === 'tablet' ? 384 : 270;
  const designResolution = () => deviceResolutions[device];
  const category = ['chikawa', 'little-friends'].includes(selectedCategory) ? 'chiikawa' : galleryCategories.some((item) => item.id === selectedCategory) ? selectedCategory : 'all';
  const [preview, setPreview] = useState(null);
  const [showSchedule, setShowSchedule] = useState(null);
  const { likes, rankingLikes, loading: likesLoading, pending, error: likeError, refresh: refreshLikes, toggle: toggleLike } = useDesignLikes();
  const { downloads, loading: downloadsLoading, error: downloadError, refresh: refreshDownloads } = useDesignDownloads(device);
  const loading = catalogLoading || (sort === 'likes' && likesLoading) || (sort === 'downloads' && downloadsLoading);
  const isSearching = Boolean(searchQuery && searchQuery.trim());
  const activeCategory = isSearching ? 'all' : category;
  const previewWithSchedule = showSchedule ?? (activeCategory !== 'noctis');
  const rankedCategories = useMemo(() => {
    if (catalogLoading || likesLoading || downloadsLoading) return galleryCategories;
    const eligible = wallpaperTemplates.filter(item => supportsTemplateDevice(item, device));
    return rankGalleryCategories(galleryCategories, eligible, rankingLikes, downloads);
  }, [catalogLoading, likesLoading, downloadsLoading, wallpaperTemplates, device, rankingLikes, downloads]);

  const visibleTemplates = useMemo(() => {
    const matching = isSearching
      ? searchWallpaperTemplates(wallpaperTemplates, searchQuery)
      : wallpaperTemplates.filter((item) => matchesGalleryCategory(item, category));
    return sortTemplatesByLikes(matching.filter(item => supportsTemplateDevice(item, device)), rankingLikes, sort, downloads);
  }, [wallpaperTemplates, searchQuery, isSearching, category, rankingLikes, device, sort, downloads]);

  const filterKey = `${sort}:${isSearching ? `search:${searchQuery.trim()}` : category}:${device}`;
  const { count: galleryCount, hasMore, sentinel, loadMore } = useInfiniteGallery(visibleTemplates.length, filterKey, 8);

  const activeCategoryName = galleryCategories.find((collection) => collection.id === activeCategory)?.name || 'Design';
  return <div>
    <div role="group" aria-label="Filter designs" className="template-filters gallery-filter-row">
      <div className="gallery-quick-filters">
      <DevicePicker value={device} onChange={onDeviceChange} label="Filter by device" />
      <SortPicker value={sort} onChange={onSortChange} />
      <DevicePicker value={previewLayout} onChange={onLayoutChange} label="Preview schedule layout" options={scheduleLayoutOptions(device).map(option => [option.value, option.label, layoutIcons[option.value]])} />
      <DevicePicker value={previewStyle} onChange={onStyleChange} label="Preview style" options={stylePickerOptions} />
      </div>
      <CollectionFilters categories={rankedCategories} templates={wallpaperTemplates} device={device} value={activeCategory} controls="template-gallery" onChange={id => {
        if (isSearching && onClearSearch) {
          onClearSearch();
        }
        if (category !== id) {
          onCategoryChange(id);
          trackEvent('collection_filtered', { collection: id });
        }
      }} />
    </div>
    <label className="appearance-switch">
      <input type="checkbox" checked={previewWithSchedule} onChange={event => setShowSchedule(event.target.checked)} aria-controls="template-gallery" />
      Show schedule on thumbnails
    </label>
    {activeCategory === 'community' && <section className="gallery-contribute" aria-labelledby="gallery-contribute-title">
      <div>
        <h2 id="gallery-contribute-title">Get your design featured</h2>
        <p>Share a wallpaper you made.</p>
      </div>
      <Link className="button-primary" to={SUBMIT_DESIGN_PATH}>Share design <ArrowRight size={16} aria-hidden="true" /></Link>
    </section>}
    {downloadError && <div className="gallery-like-error" role="alert"><span>{downloadError}</span><button type="button" className="text-link" onClick={refreshDownloads}>Retry</button></div>}
    {likeError && <div className="gallery-like-error" role="alert"><span>{likeError}</span><button type="button" className="text-link" onClick={() => refreshLikes(true)} disabled={!!pending}>Retry</button></div>}
    <div id="template-gallery" role="group" aria-label={`${activeCategoryName} gallery`} aria-busy={loading} className={`template-grid template-grid-${device}`}>
      {onUpload && activeCategory === 'all' && !isSearching && <div className="template-card min-w-0">
      <button type="button" className="gallery-upload-card" onClick={onUpload}>
        <span className="gallery-upload-card-icon"><Plus size={28} aria-hidden="true" /></span>
        <strong>Upload Background</strong>
      </button>
      <div className="template-card-caption"><div className="template-card-details">
        <button type="button" className="template-card-name" onClick={onUpload}>Blank / Custom</button>
        <p className="template-downloads">Upload your own wallpaper.</p>
      </div></div>
      </div>}
      {loading && Array.from({ length: 10 }, (_, i) => <GalleryCardSkeleton key={`skeleton-${i}`} device={device} />)}
      {!loading && visibleTemplates.length === 0 && (
        <div className="gallery-empty-state" role="status">
          {isSearching ? (
            <>
              <p>No designs found matching &ldquo;{searchQuery.trim()}&rdquo;{device !== 'mobile' ? ` for ${device}` : ''}</p>
              {onClearSearch && (
                <button type="button" className="button-secondary" onClick={onClearSearch}>
                  Clear search
                </button>
              )}
            </>
          ) : category !== 'all' ? (
            <>
              <p>No designs found in &ldquo;{activeCategoryName}&rdquo;{device !== 'mobile' ? ` for ${device}` : ''}</p>
              {onCategoryChange && (
                <button type="button" className="button-secondary" onClick={() => onCategoryChange('all')}>
                  Clear filter
                </button>
              )}
            </>
          ) : (
            <>
              <p>No designs available{device !== 'mobile' ? ` for ${device}` : ''}.</p>
              {device !== 'mobile' && onDeviceChange && (
                <button type="button" className="button-secondary" onClick={() => onDeviceChange('mobile')}>
                  Switch to mobile
                </button>
              )}
            </>
          )}
        </div>
      )}
      {!loading && visibleTemplates.slice(0, galleryCount).map((original) => { const base = galleryPreviewTemplate(original); const item = { ...customizeWallpaperTemplate(base, { ...settings[original.id], scheduleLayout: previewLayout, containerStyle: previewStyle }, device), scheduleTitle, device }; const isNew = isNewTemplate(original); const fullResolution = designResolution(item); const thumbnailResolution = { ...fullResolution, width: thumbnailWidth, height: Math.round(thumbnailWidth * fullResolution.height / fullResolution.width) }; const vote = likes[item.id]; const openPreview = () => { setPreview(item); trackEvent('template_previewed', templateProperties(item)); }; return <div key={item.id} className="template-card min-w-0">
        <button type="button" aria-label={`Preview ${item.name}${isNew ? ', New design' : ''}`} aria-haspopup="dialog" onClick={openPreview} className="template-option block w-full rounded-xl text-left">
        <div className={`template-art w-full overflow-hidden rounded-xl ${selectedId === item.id ? 'outline-2 -outline-offset-2 outline-ink' : ''}`}>
          <WallpaperCanvas lazy schedule={schedule?.classes.length ? schedule : previewSchedule(item)} template={previewWithSchedule ? item : { ...item, wallpaperOnly: true }} resolution={thumbnailResolution} className="block h-auto w-full" label={previewWithSchedule ? `${item.name} with ${schedule?.classes.length ? 'your' : 'sample'} classes` : `${item.name} artwork`} />
          {isNew && <span className="template-new-badge">New</span>}
        </div>
        </button>
        <div className="template-card-caption">
          <div className="template-card-details">
            <button type="button" className="template-card-name" aria-haspopup="dialog" onClick={openPreview}>{item.name}</button>
            {item.collection !== 'noctis' && item.artistCredit && <p className="template-downloads break-words">By {item.artistCredit}</p>}
            {item.collection === 'community' && item.aiGenerated === true && <span className="template-ai-label">AI-generated</span>}
            <p className="template-downloads">{downloads[item.id] === undefined ? 'Downloads unavailable' : `${downloads[item.id].toLocaleString()} ${downloads[item.id] === 1 ? 'download' : 'downloads'}`}</p>
          </div>
          <ClickSpark sparkColor="#be123c" sparkSize={14} sparkRadius={30} sparkCount={8} duration={500} disabled={!vote} style={{ width: 'auto', height: 'auto', flexShrink: 0 }}>
          <button type="button" className="template-heart" aria-pressed={vote?.liked || false} aria-label={`${vote?.liked ? 'Unlike' : 'Like'} ${item.name}${vote ? `, ${vote.count} ${vote.count === 1 ? 'like' : 'likes'}` : ', likes unavailable'}`} disabled={!vote} onClick={() => toggleLike(item.id)}>
            <Heart size={20} fill={vote?.liked ? 'currentColor' : 'none'} aria-hidden="true" /><span aria-hidden="true">{vote ? vote.count.toLocaleString() : 'â€”'}</span>
          </button>
          </ClickSpark>
        </div>
      </div>; })}
    </div>
    {loading && <p role="status" className="sr-only">Loading designsâ€¦</p>}
    {!loading && error && <p role="alert">{error}</p>}
    {!loading && visibleTemplates.length > 0 && hasMore && <div ref={sentinel} className="gallery-load-more"><button type="button" className="button-secondary" onClick={loadMore}>Load more designs</button></div>}
    {preview && <DesignPreview template={preview} schedule={schedule} resolution={designResolution(preview)} onClose={() => setPreview(null)} onSelect={() => onSelect(preview.id)} onLayoutChange={layout => { const current = { ...settings[preview.id] }; delete current.fontScale; setPreview({ ...customizeWallpaperTemplate(galleryPreviewTemplate(wallpaperTemplates.find(item => item.id === preview.id)), { ...current, scheduleLayout: layout, containerStyle: previewStyle }, device), scheduleTitle, device }); onLayoutChange(layout); }} />}
  </div>;
}

export function DesignPreview({ template, schedule, resolution, onClose, onSelect, onLayoutChange, selectLabel = 'Use this design' }) {
  const dialog = useRef(null);
  const [enlarged, setEnlarged] = useState(false);
  useMobileSheetDismiss(dialog, onClose);
  const layoutPicker = useRef(null);
  const selectedLayout = scheduleLayoutOptions(resolution.id).find(option => option.value === template.scheduleLayout) || scheduleLayoutOptions(resolution.id)[0];
  const SelectedLayoutIcon = layoutIcons[selectedLayout.value];
  useEffect(() => {
    const node = dialog.current;
    const trigger = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    node.setAttribute('tabindex', '-1');
    node.showModal();
    node.focus();
    return () => { node.close(); document.body.style.overflow = overflow; if (trigger?.isConnected) trigger.focus(); };
  }, []);
  useEffect(() => {
    const dismiss = event => {
      if (!layoutPicker.current?.contains(event.target)) layoutPicker.current?.removeAttribute('open');
    };
    const escape = event => {
      if (event.key === 'Escape' && layoutPicker.current?.open) {
        event.preventDefault();
        event.stopPropagation();
        layoutPicker.current.open = false;
        layoutPicker.current.querySelector('summary')?.focus();
      }
    };
    document.addEventListener('pointerdown', dismiss, true);
    document.addEventListener('keydown', escape, true);
    return () => {
      document.removeEventListener('pointerdown', dismiss, true);
      document.removeEventListener('keydown', escape, true);
    };
  }, []);
  return <dialog ref={dialog} className="design-preview-dialog" data-custom-background={template.customBackground || undefined} data-device={resolution.id} data-orientation={resolution.width > resolution.height ? 'landscape' : 'portrait'} style={{ '--design-preview-ratio': resolution.width / resolution.height }} aria-labelledby="design-preview-title" onCancel={onClose} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <header><div className="min-w-0"><h2 id="design-preview-title">{template.name}</h2>{template.collection !== 'noctis' && template.artistCredit && <p className="template-downloads break-words">By {template.artistCredit}</p>}{template.collection === 'community' && template.aiGenerated === true && <span className="template-ai-label">AI-generated</span>}</div><button type="button" className="template-modal-control" aria-label="Close design preview" onClick={onClose}><X size={20} aria-hidden="true" /></button></header>
    <div className="design-preview-body"><button type="button" className="design-preview-enlarge" aria-label={`Enlarge ${template.name} preview`} aria-haspopup="dialog" onClick={() => setEnlarged(true)}><WallpaperCanvas schedule={schedule?.classes.length ? schedule : previewSchedule(template)} template={template} resolution={resolution} className="block h-auto w-full" label={`${template.name} with ${schedule?.classes.length ? 'your' : 'sample'} classes`} /></button></div>
    <footer>
      <details ref={layoutPicker} className="device-picker preview-layout-picker">
        <summary className="button-secondary" aria-label={`Schedule layout: ${selectedLayout.label}`}><SelectedLayoutIcon aria-hidden="true" /><span>{selectedLayout.label}</span><ChevronDown aria-hidden="true" /></summary>
        <div className="device-picker-menu" role="group" aria-label="Schedule layout">
          {scheduleLayoutOptions(resolution.id).map(option => { const Icon = layoutIcons[option.value]; return <button key={option.value} type="button" aria-pressed={template.scheduleLayout === option.value} onClick={event => { onLayoutChange(option.value); event.currentTarget.closest('details').open = false; }}><Icon aria-hidden="true" /><span>{option.label}</span></button>; })}
        </div>
      </details>
      <button type="button" className="button-primary" onClick={onSelect}>{selectLabel}<ArrowRight size={16} aria-hidden="true" /></button>
    </footer>
    {enlarged && <WallpaperViewer title={template.name} resolution={resolution} onClose={() => setEnlarged(false)}><WallpaperCanvas schedule={schedule?.classes.length ? schedule : previewSchedule(template)} template={template} resolution={resolution} className="block h-auto w-full" /></WallpaperViewer>}
  </dialog>;
}
