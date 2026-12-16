import { ArrowRight, MapPin, Wrench } from 'lucide-react';
import { Link } from 'react-router-dom';
import SaveListingButton from './SaveListingButton';

export default function ProductCard({ listing }) {
  const availability = listing.availability === 'Available'
    ? 'Available'
    : listing.availability === 'Unavailable'
      ? 'Unavailable'
      : 'Availability not confirmed';

  return (
    <article className="market-listing-card">
      <Link to={`/listings/${listing._id}`} className="listing-image" aria-label={`View ${listing.title}`}>
        {listing.images?.[0] ? <img src={listing.images[0]} alt={listing.title} loading="lazy" /> : <Wrench aria-hidden="true" />}
        <span className="listing-type">{listing.transactionType}</span>
      </Link>
      <div className="listing-card-content">
        <span className="listing-category">{listing.category}</span>
        <h2><Link to={`/listings/${listing._id}`}>{listing.title}</Link></h2>
        <p><MapPin size={15} /> {listing.location.city}, {listing.location.district}, Odisha</p>
        <div className="listing-card-bottom">
          <strong>₹{Number(listing.price).toLocaleString('en-IN')}</strong>
          <Link to={`/listings/${listing._id}`}>View details <ArrowRight size={15} /></Link>
        </div>
        <small className={`listing-availability ${listing.availability === 'Available' ? 'available' : ''}`}>{availability}</small>
        <SaveListingButton listingId={listing._id} />
      </div>
    </article>
  );
}
