import { Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/Layout';
import WikiPage from './pages/WikiPage';
import IngestPage from './pages/IngestPage';
import GeneratePage from './pages/GeneratePage';
import SettingsPage from './pages/SettingsPage';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Layout />}>
        <Route index element={<Navigate to="/wiki" replace />} />
        <Route path="wiki" element={<WikiPage />} />
        <Route path="ingest" element={<IngestPage />} />
        <Route path="generate" element={<GeneratePage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>
    </Routes>
  );
}
