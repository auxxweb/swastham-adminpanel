import { createBrowserRouter, Navigate, Outlet, RouterProvider, useLocation } from "react-router-dom";
import Layout from "./components/Layout.jsx";
import { Empty, Spinner } from "./components/ui.jsx";
import { useAuth } from "./lib/auth.jsx";
import Activity from "./pages/Activity.jsx";
import { ForcePasswordChange, ForgotPassword, Login, ResetPassword } from "./pages/Auth.jsx";
import ContentEditor from "./pages/ContentEditor.jsx";
import ContentList from "./pages/ContentList.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import LeadDetail from "./pages/LeadDetail.jsx";
import Leads from "./pages/Leads.jsx";
import Media from "./pages/Media.jsx";
import Settings from "./pages/Settings.jsx";
import Users from "./pages/Users.jsx";

function Boot({ children }) {
  const { status } = useAuth();
  if (status === "loading")
    return (
      <div className="boot">
        <Spinner label="Opening Swastam Studio…" />
      </div>
    );
  return children;
}

function RequireAuth() {
  const { status, user } = useAuth();
  const loc = useLocation();
  if (status !== "signed-in") return <Navigate to="/login" replace state={{ from: loc.pathname + loc.search }} />;
  if (user?.mustChangePassword) return <ForcePasswordChange />;
  return <Outlet />;
}

function PublicOnly() {
  const { status } = useAuth();
  const loc = useLocation();
  if (status === "signed-in") return <Navigate to={loc.state?.from || "/"} replace />;
  return <Outlet />;
}

function Need({ perm, children }) {
  const { can } = useAuth();
  if (!can(perm))
    return (
      <Empty icon="alert" title="Not available for your role">
        Ask your Super Admin if you need access.
      </Empty>
    );
  return children;
}

/** Lead managers have no dashboard content permission issues; everyone lands on a page they can use. */
function Home() {
  const { can } = useAuth();
  if (can("dashboard")) return <Dashboard />;
  return <Navigate to="/settings" replace />;
}

const router = createBrowserRouter([
  {
    element: <PublicOnly />,
    children: [
      { path: "/login", element: <Login /> },
      { path: "/forgot-password", element: <ForgotPassword /> },
      { path: "/reset-password", element: <ResetPassword /> },
    ],
  },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <Layout />,
        children: [
          { path: "/", element: <Home /> },
          { path: "/content/:resource", element: <ContentList /> },
          { path: "/content/:resource/:id", element: <ContentEditor /> },
          { path: "/leads", element: <Need perm="leads"><Leads /></Need> },
          { path: "/leads/:id", element: <Need perm="leads"><LeadDetail /></Need> },
          { path: "/media", element: <Need perm="media"><Media /></Need> },
          { path: "/users", element: <Need perm="users"><Users /></Need> },
          { path: "/activity", element: <Need perm="activity"><Activity /></Need> },
          { path: "/settings", element: <Settings /> },
          { path: "*", element: <Empty icon="alert" title="Page not found" /> },
        ],
      },
    ],
  },
  // Served from the domain root, or a sub-path like /swastham-adminpanel/ on GitHub Pages.
], { basename: import.meta.env.BASE_URL.replace(/\/$/, "") || undefined });

export default function App() {
  return (
    <Boot>
      <RouterProvider router={router} />
    </Boot>
  );
}
