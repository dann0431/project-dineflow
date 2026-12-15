export default function VenueAvatar({ venue, className = '' }) {
  const fallback = venue.initials || venue.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  return <span className={`venue-avatar ${className}`}>
    {venue.logoUrl && <img src={venue.logoUrl} alt="" onError={(event) => { event.currentTarget.style.display = 'none'; event.currentTarget.nextSibling.style.display = 'block'; }} />}
    <span style={{ display: venue.logoUrl ? 'none' : 'block' }}>{fallback}</span>
  </span>;
}
