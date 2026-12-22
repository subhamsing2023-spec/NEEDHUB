import useOdishaLocations from '../../hooks/useOdishaLocations';

export default function ServiceEditor({ form, setForm, onSubmit, categories, editing = false, onCancel }) {
  const { cities, loading, error } = useOdishaLocations();
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  return (
    <form className="inline-form" onSubmit={onSubmit}>
      <input required maxLength={120} placeholder="Service title" value={form.title} onChange={(event) => update('title', event.target.value)} />
      <input required maxLength={2000} placeholder="Description" value={form.description} onChange={(event) => update('description', event.target.value)} />
      <select required value={form.category} onChange={(event) => update('category', event.target.value)}>
        <option value="">Select a category</option>
        {categories.map((category) => <option key={category._id} value={category.name}>{category.name}</option>)}
      </select>
      <input required type="number" min="0" step="0.01" placeholder="Price" value={form.price} onChange={(event) => update('price', event.target.value)} />
      <select value={form.priceType} onChange={(event) => update('priceType', event.target.value)}>
        <option value="starting">Starting price</option><option value="fixed">Fixed</option><option value="hourly">Hourly</option>
      </select>
      <select value={form.availability} onChange={(event) => update('availability', event.target.value)}>
        <option value="Available">Available</option>
        <option value="Unavailable">Unavailable</option>
        <option value="Schedule on request">Schedule on request</option>
        <option value="Unconfirmed">Availability not confirmed</option>
      </select>
      <label className="service-location-select">Odisha city<select required disabled={loading || Boolean(error)} value={form.location} onChange={(event) => update('location', event.target.value)}><option value="">Select a city</option>{cities.map((city) => <option key={city.name} value={city.name}>{city.name}, {city.district}</option>)}</select></label>
      {error && <span className="form-error" role="alert">{error}</span>}
      <label className="service-image-field">Image URLs (one per line)<textarea rows={3} value={form.imagesText} onChange={(event) => update('imagesText', event.target.value)} placeholder="https://example.com/service-image.jpg" /><small>Up to five images. You can also upload image files below.</small></label>
      <label className="service-image-field">Upload service images<input name="images" type="file" accept="image/jpeg,image/png,image/webp" multiple /><small>Image uploads require Cloudinary to be configured.</small></label>
      <div className="service-form-actions">
        <button className="btn btn-primary">{editing ? 'Save changes' : 'Add service'}</button>
        {editing && <button className="btn btn-soft" type="button" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}
