import { StrictMode } from "react";
import { Toaster } from "./components/toast";
import { TooltipProvider } from "./components/ui/tooltip";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { AuthProvider, useAuth } from "./auth";
import { useStyle } from "./style";
import { Layout, Loading } from "./components/ui";
import Admin from "./pages/Admin";
import Classification from "./pages/Classification";
import Configuration from "./pages/Configuration";
import Dashboard from "./pages/Dashboard";
import Destruction from "./pages/Destruction";
import Folder from "./pages/Folder";
import Folders from "./pages/Folders";
import Incidents from "./pages/Incidents";
import Login from "./pages/Login";
import Recolement from "./pages/Recolement";
import RoomPlan from "./pages/RoomPlan";
import Rooms from "./pages/Rooms";
import Scan from "./pages/Scan";
import DestructionPrint from "./pages/DestructionPrint";
import Labels from "./pages/Labels";
import FolderPrint from "./pages/FolderPrint";
import BoxContents from "./pages/BoxContents";
import Structure from "./pages/Structure";
import "./index.css";

/** Every page but /login needs a signed-in user. */
function RequireAuth() {
  const { user, loading } = useAuth();
  const location = useLocation();
  useStyle(user?.id); // every page, scan and print previews included
  if (loading) return <Loading />;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  return <Outlet />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <TooltipProvider delayDuration={150}>
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route element={<RequireAuth />}>
            <Route path="/scan" element={<Scan />} />
            <Route path="/scan/:qr" element={<Scan />} />
            <Route path="/destruction/:id/imprimer" element={<DestructionPrint />} />
            <Route path="/etiquettes" element={<Labels />} />
            <Route path="/dossiers/:id/imprimer" element={<FolderPrint />} />
            <Route path="/boites/:id/contenu" element={<BoxContents />} />
            <Route element={<Layout />}>
              <Route index element={<Dashboard />} />
              <Route path="/salles" element={<Rooms />} />
              <Route path="/salles/:id/plan" element={<RoomPlan />} />
              <Route path="/dossiers" element={<Folders />} />
              <Route path="/dossiers/:id" element={<Folder />} />
              <Route path="/incidents" element={<Incidents />} />
              <Route path="/recolement" element={<Recolement />} />
              <Route path="/destruction" element={<Destruction />} />
              <Route path="/configuration" element={<Configuration />} />
              <Route path="/plan" element={<Classification />} />
              <Route path="/structure" element={<Structure />} />
              <Route path="/administration" element={<Admin />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
      <Toaster />
    </AuthProvider>
    </TooltipProvider>
  </StrictMode>,
);
