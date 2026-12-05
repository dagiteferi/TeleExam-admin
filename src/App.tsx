import { BrowserRouter, Route, Routes, Navigate } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/contexts/AuthContext";
import { AdminLayout } from "@/components/AdminLayout";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import LoginPage from "@/pages/LoginPage";
import DashboardPage from "@/pages/DashboardPage";
import AnalyticsPage from "@/pages/AnalyticsPage";
import UsersPage from "@/pages/UsersPage";
import AdminsPage from "@/pages/AdminsPage";
import ExamsPage from "@/pages/ExamsPage";
import PaymentsPage from "@/pages/PaymentsPage";
import AnnouncementsPage from "@/pages/AnnouncementsPage";
import SettingsPage from "@/pages/SettingsPage";
import PromoReferralsPage from "@/pages/PromoReferralsPage";
import MostRepeatedPage from "@/pages/MostRepeatedPage";
import SystemHealthPage from "@/pages/SystemHealthPage";
import NotFound from "@/pages/NotFound";
import { g12Routes } from "@/g12/routes";

const App = () => (
  <AuthProvider>
    <TooltipProvider>
      <Sonner />
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<ProtectedRoute><AdminLayout /></ProtectedRoute>}>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/payments" element={<ProtectedRoute superAdminOnly><PaymentsPage /></ProtectedRoute>} />
            <Route path="/announcements" element={<ProtectedRoute superAdminOnly><AnnouncementsPage /></ProtectedRoute>} />
            <Route path="/analytics" element={<ProtectedRoute permission="view_stats"><AnalyticsPage /></ProtectedRoute>} />
            <Route path="/users" element={<ProtectedRoute permission="view_users"><UsersPage /></ProtectedRoute>} />
            <Route path="/exams" element={<ProtectedRoute permission="manage_content"><ExamsPage /></ProtectedRoute>} />
            <Route path="/most-repeated" element={<ProtectedRoute permission="manage_content"><MostRepeatedPage /></ProtectedRoute>} />
            <Route path="/admins" element={<ProtectedRoute superAdminOnly><AdminsPage /></ProtectedRoute>} />
            <Route path="/settings" element={<ProtectedRoute superAdminOnly><SettingsPage /></ProtectedRoute>} />
            <Route path="/promo-referrals" element={<ProtectedRoute superAdminOnly><PromoReferralsPage /></ProtectedRoute>} />
            <Route path="/system" element={<ProtectedRoute superAdminOnly><SystemHealthPage /></ProtectedRoute>} />
          </Route>
          {g12Routes}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </AuthProvider>
);

export default App;
