import { NavLink, Outlet } from 'react-router-dom';

const navItems = [
  { to: '/wiki', label: 'Wiki' },
  { to: '/ingest', label: 'Ingest' },
  { to: '/generate', label: 'Generate' },
  { to: '/settings', label: 'Settings' },
];

export default function Layout() {
  return (
    <div style={{ display: 'flex', height: '100vh', fontFamily: 'sans-serif' }}>
      <nav style={{
        width: 200,
        background: '#1a1a2e',
        color: '#eee',
        padding: '24px 0',
        flexShrink: 0,
      }}>
        <div style={{ padding: '0 20px 24px', fontSize: 18, fontWeight: 700, color: '#fff' }}>
          Regista
        </div>
        {navItems.map(({ to, label }) => (
          <NavLink
            key={to}
            to={to}
            style={({ isActive }) => ({
              display: 'block',
              padding: '10px 20px',
              color: isActive ? '#fff' : '#aaa',
              background: isActive ? '#16213e' : 'transparent',
              textDecoration: 'none',
              fontSize: 14,
            })}
          >
            {label}
          </NavLink>
        ))}
      </nav>
      <main style={{ flex: 1, padding: 32, overflow: 'auto', background: '#f9f9f9' }}>
        <Outlet />
      </main>
    </div>
  );
}
