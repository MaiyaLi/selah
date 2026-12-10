import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { DatabaseProvider } from './app/DatabaseProvider';
import { AppLayout } from './navigation/AppLayout';
import { BiblePage } from './pages/BiblePage';
import { HomePage } from './pages/HomePage';
import { SermonsPage } from './pages/SermonsPage';
import { ServiceEditorPage } from './pages/ServiceEditorPage';
import { ServiceReaderPage } from './pages/ServiceReaderPage';
import { SettingsPage } from './pages/SettingsPage';

export default function App() {
  return (
    <DatabaseProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/sermons" element={<SermonsPage />} />
            <Route path="/sermons/new" element={<ServiceEditorPage />} />
            <Route path="/sermons/:id" element={<ServiceReaderPage />} />
            <Route path="/sermons/:id/edit" element={<ServiceEditorPage />} />
            <Route path="/bible" element={<BiblePage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </DatabaseProvider>
  );
}
