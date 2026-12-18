import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { ProtectedRoute } from './components/ProtectedRoute.jsx';
import LoginPage from './pages/LoginPage.jsx';
import DoctorRegisterPage from './pages/DoctorRegisterPage.jsx';
import DoctorDashboardPage from './pages/DoctorDashboardPage.jsx';
import DoctorNewPlanPage from './pages/DoctorNewPlanPage.jsx';
import DoctorReviewPlanPage from './pages/DoctorReviewPlanPage.jsx';
import DoctorPatientDetailPage from './pages/DoctorPatientDetailPage.jsx';
import DoctorPatientReportPage from './pages/DoctorPatientReportPage.jsx';
import PatientHomePage from './pages/PatientHomePage.jsx';
import PatientCheckinPage from './pages/PatientCheckinPage.jsx';

function HomeRedirect() {
  const { user, token } = useAuth();
  if (!token || !user) return <Navigate to="/login" replace />;
  return <Navigate to={user.role === 'doctor' ? '/doctor' : '/patient'} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register-doctor" element={<DoctorRegisterPage />} />
          <Route
            path="/doctor"
            element={
              <ProtectedRoute role="doctor">
                <DoctorDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/doctor/plans/new"
            element={
              <ProtectedRoute role="doctor">
                <DoctorNewPlanPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/doctor/plans/:id/review"
            element={
              <ProtectedRoute role="doctor">
                <DoctorReviewPlanPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/doctor/patients/:id"
            element={
              <ProtectedRoute role="doctor">
                <DoctorPatientDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/doctor/patients/:id/report"
            element={
              <ProtectedRoute role="doctor">
                <DoctorPatientReportPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/patient"
            element={
              <ProtectedRoute role="patient">
                <PatientHomePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/patient/checkin"
            element={
              <ProtectedRoute role="patient">
                <PatientCheckinPage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<HomeRedirect />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
