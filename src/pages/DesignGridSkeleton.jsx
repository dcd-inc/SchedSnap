import GalleryCardSkeleton from '../components/GalleryCardSkeleton.jsx';
import './designCards.css';

export default function DesignGridSkeleton({ label = 'Loading designs', device = 'mobile', className = '', count = 8 }) {
  return <div role="status">
    <span className="sr-only">{label}</span>
    <div className={`admin-design-grid admin-grid-${device} ${className}`.trim()} data-device={device} aria-hidden="true">
      {Array.from({ length: count }, (_, index) => <GalleryCardSkeleton key={index} device={device} />)}
    </div>
  </div>;
}
