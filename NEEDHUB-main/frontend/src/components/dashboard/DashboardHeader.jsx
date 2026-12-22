import { useState } from 'react';
import { Link } from 'react-router-dom';
import { UserRound } from 'lucide-react';

export default function DashboardHeader({ title, subtitle, user }) {
  const [today] = useState(() => new Date());
  return (
    <header className="dashboard-header">
      <div>
        <span className="kicker">NEEDHUB workspace</span>
        <h1>{title}</h1>
        <p>{subtitle}</p>
        <time dateTime={today.toISOString()}>{today.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</time>
      </div>
      {user && (
        <Link className="profile-shortcut" to={`/dashboard/${user.role}?section=Profile`} aria-label="Open profile">
          {user.profileImage ? <img src={user.profileImage} alt="" /> : <UserRound />}
          <span>{user.name}<small>View profile</small></span>
        </Link>
      )}
    </header>
  );
}
