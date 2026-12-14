import { useEffect, useState } from 'react';
import { ArrowRight, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import api from '../api';
import ContactForm from '../components/common/ContactForm';
import MarketplaceLayout from '../layouts/MarketplaceLayout';
import { categoryIcons, listingCategoryIcons } from '../data/categories';

function CategoriesPage() {
  const [products, setProducts] = useState([]);
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([api.get('/listings/categories'), api.get('/categories')])
      .then(([productResponse, serviceResponse]) => {
        if (!active) return;
        setProducts(productResponse.data.data);
        setServices(serviceResponse.data.data);
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Categories could not be loaded');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const renderCategory = (name, kind, Icon) => (
    <Link
      className="odisha-category-card"
      key={`${kind}-${name}`}
      to={`/browse?kind=${kind}&category=${encodeURIComponent(name)}`}
    >
      <span className="odisha-category-icon"><Icon aria-hidden="true" /></span>
      <span className="category-kind">{kind === 'product' ? 'Products' : 'Services'}</span>
      <strong>{name}</strong>
      <ArrowRight aria-hidden="true" />
    </Link>
  );

  return (
    <MarketplaceLayout>
      <main className="page-shell info-page">
        <header className="page-heading">
          <div><span className="kicker">Discover locally</span><h1>Marketplace categories</h1><p>Choose a category to see matching Odisha listings.</p></div>
        </header>
        {error && <p className="form-error" role="alert">{error}</p>}
        {loading ? <div className="loading">Loading categories…</div> : (
          <>
            <section className="info-category-section">
              <h2>Products</h2>
              <div className="odisha-category-grid">{products.map((name) =>
                renderCategory(name, 'product', listingCategoryIcons[name] || categoryIcons.default),
              )}</div>
            </section>
            <section className="info-category-section">
              <h2>Services</h2>
              <div className="odisha-category-grid">{services.map((category) =>
                renderCategory(category.name, 'service', categoryIcons[category.name] || categoryIcons.default),
              )}</div>
            </section>
          </>
        )}
      </main>
    </MarketplaceLayout>
  );
}

function AboutPage() {
  return (
    <MarketplaceLayout>
      <main className="page-shell info-page about-page">
        <header className="info-hero">
          <span className="kicker">A local marketplace for Odisha</span>
          <h1>Useful things and local services, closer to home.</h1>
          <p>NEEDHUB helps people discover products and home services in Odisha, with clear categories, local locations and direct service information.</p>
          <div className="info-actions">
            <Link className="btn btn-primary" to="/browse">Explore the marketplace <ArrowRight size={16} /></Link>
            <Link className="btn btn-soft" to="/contact">Contact our team</Link>
          </div>
        </header>
        <section className="info-copy-section">
          <span className="kicker">Our purpose</span>
          <h2>Built around local discovery</h2>
          <p>People often need a practical way to find an item nearby or discover help for everyday home needs. NEEDHUB brings those searches together and keeps locations focused on Odisha.</p>
          <p>Product owners can publish items for sale or rent. Service providers can describe their skills, service areas and pricing. Listings show their current details so people can make informed enquiries.</p>
        </section>
        <section className="info-copy-section">
          <span className="kicker">How NEEDHUB works</span>
          <div className="info-steps">
            <article><strong>01</strong><h3>Search nearby</h3><p>Choose products or services, then filter by category and Odisha location.</p></article>
            <article><strong>02</strong><h3>Review the details</h3><p>Compare descriptions, prices, images and availability information before deciding.</p></article>
            <article><strong>03</strong><h3>Connect directly</h3><p>Contact the listing owner or request a service when the provider is verified and accepting requests.</p></article>
          </div>
        </section>
        <section className="info-cta">
          <div><MapPin /><h2>Start with your Odisha community</h2><p>Browse local listings or share an item with nearby people.</p></div>
          <Link className="btn btn-primary" to="/browse">Browse NEEDHUB <ArrowRight size={16} /></Link>
        </section>
      </main>
    </MarketplaceLayout>
  );
}

function ContactPage() {
  return (
    <MarketplaceLayout>
      <main className="page-shell info-page">
        <section className="contact-section contact-page-section">
          <div className="contact-copy">
            <span className="kicker">We’re listening</span>
            <h1>Contact NEEDHUB</h1>
            <p>Send a question or share feedback with our team. Required fields are checked before the message is sent.</p>
            <div className="contact-location"><MapPin /><span>Serving Odisha<br /><strong>Bhubaneswar is our starting location</strong></span></div>
          </div>
          <ContactForm />
        </section>
      </main>
    </MarketplaceLayout>
  );
}

export { AboutPage, CategoriesPage, ContactPage };
