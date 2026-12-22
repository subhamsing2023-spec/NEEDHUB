export default function AdminUsers({ users, onToggle }) {
  if (!users.length) return <div className="empty-inline">No matching users.</div>;
  return (
    <div className="admin-user-list">
      {users.map((item) => (
        <article className="admin-user-row" key={item._id}>
          <div className="mini-avatar">{item.name?.[0] || 'U'}</div>
          <div className="admin-user-info"><strong>{item.name}</strong><small>{item.email} · {item.role}</small></div>
          <span className={`status ${item.isActive ? 'confirmed' : 'cancelled'}`}>{item.isActive ? 'Active' : 'Suspended'}</span>
          {item.role !== 'admin' && <button className="btn btn-soft" onClick={() => onToggle(item, !item.isActive)}>{item.isActive ? 'Suspend' : 'Activate'}</button>}
        </article>
      ))}
    </div>
  );
}
