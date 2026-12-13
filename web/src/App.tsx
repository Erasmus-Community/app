import React, { createContext, useContext, useEffect, useState } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Link,
  NavLink,
  Navigate,
  useNavigate,
  useLocation,
} from "react-router-dom";
import { apiClient } from "./shared/api/client";
import { DialogProvider } from "./shared/ui";
import type { MeResponse, AuthContextValue } from "./features/auth/types";
import Login from "./features/auth/Login";
import Register from "./features/auth/Register";
import Waitlist from "./features/auth/Waitlist";
import Landing from "./features/auth/Landing";
import Terms from "./features/auth/Terms";
import Account from "./features/profile/Account";
import ParticipantProfile from "./features/profile/ParticipantProfile";
import RegisterOrganization from "./features/organization/RegisterOrganization";
import OrgProfile from "./features/organization/OrgProfile";
import ProjectDetail from "./features/projects/ProjectDetail";
import AlumniMap from "./features/map/AlumniMap";
import ParticipantMap from "./features/map/ParticipantMap";
import OrgHeatmap from "./features/map/OrgHeatmap";
import PartnersPage from "./features/partners/PartnersPage";
import OpportunitiesBoard from "./features/opportunities/OpportunitiesBoard";
import ParticipantsDirectory from "./features/participants/ParticipantsDirectory";
import UpcomingProjects from "./features/upcoming/UpcomingProjects";
import FlightsMap from "./features/upcoming/FlightsMap";
import ExploreHub from "./features/explore/ExploreHub";
import MockOrganizationsDirectory from "./features/explore/OrganizationsDirectory";
import MockOrganizationProfile from "./features/explore/OrganizationProfile";
import MockParticipantsDirectory from "./features/explore/ParticipantsDirectory";
import MockParticipantProfile from "./features/explore/ParticipantProfile";
import ProposalsPage from "./features/proposals/ProposalsPage";
import ProposalBuilder from "./features/proposals/ProposalBuilder";
import ProposalDetail from "./features/proposals/ProposalDetail";

const AuthContext = createContext<AuthContextValue>({
  me: null,
  setMe: () => {},
  loading: true,
});
export const useAuth = () => useContext(AuthContext);

const MAP_ROUTE = "/app/alumni-map";
const isMapRoute = (pathname: string) =>
  pathname === MAP_ROUTE ||
  /^\/app\/participants\/\d+\/map$/.test(pathname) ||
  /^\/app\/organizations\/\d+\/heatmap$/.test(pathname) ||
  /^\/app\/upcoming\/\d+\/flights$/.test(pathname);

function NavToggleButton({
  visible,
  onToggle,
}: {
  visible: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      onClick={onToggle}
      aria-label={visible ? "Hide navigation" : "Show navigation"}
      className="fixed top-3 right-3 z-50 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-0 bg-white/90 shadow-md backdrop-blur-sm transition-all hover:bg-white"
      title={visible ? "Hide navigation" : "Show navigation"}
    >
      {visible ? (
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M1 1l12 12M13 1L1 13" stroke="#1f4e9c" strokeWidth="2" strokeLinecap="round" />
        </svg>
      ) : (
        <svg width="16" height="14" viewBox="0 0 16 14" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M1 1h14M1 7h14M1 13h14" stroke="#1f4e9c" strokeWidth="2" strokeLinecap="round" />
        </svg>
      )}
    </button>
  );
}

function Nav({ visible, onToggle }: { visible: boolean; onToggle: () => void }) {
  const { me, setMe } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isMap = isMapRoute(location.pathname);

  const logout = async () => {
    await apiClient.delete("/api/v1/session");
    setMe(null);
    navigate("/login");
  };

  return (
    <>
      {isMap && <NavToggleButton visible={visible} onToggle={onToggle} />}
      {visible && (
        <nav className="nav">
          <Link to="/" className="brand">Erasmus+ NGO Hub</Link>
          <NavLink to="/app/alumni-map">Alumni map</NavLink>
          <NavLink to="/app/opportunities">Open calls</NavLink>
          <NavLink to="/app/upcoming" end>Upcoming</NavLink>
          <NavLink to="/app/explore">Explore ✨</NavLink>
          <NavLink to="/app/participants">Participants</NavLink>
          <NavLink to="/app/partners">Partners</NavLink>
          {(me?.user.is_owner || me?.user.admin) && <NavLink to="/app/proposals">Proposals</NavLink>}
          <span className="spacer" />
          {me?.organization ? (
            me.user.is_owner ? (
              <NavLink to={`/app/organizations/${me.organization.id}`} className="muted">
                {me.organization.name}
              </NavLink>
            ) : (
              <span className="muted">{me.organization.name}</span>
            )
          ) : (
            <NavLink to="/app/register-organization" className="muted">
              Register your NGO
            </NavLink>
          )}
          <NavLink to="/app/account">Account</NavLink>
          <a href="#logout" onClick={(e) => { e.preventDefault(); logout(); }}>
            Log out
          </a>
          {isMap && (
            <button
              onClick={onToggle}
              className="ml-2 cursor-pointer border-0 bg-transparent p-0 text-white/70 hover:text-white"
              aria-label="Hide navigation"
            >
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M1 1l12 12M13 1L1 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </button>
          )}
        </nav>
      )}
    </>
  );
}

function PublicNav({ visible, onToggle }: { visible: boolean; onToggle: () => void }) {
  const location = useLocation();
  const isMap = isMapRoute(location.pathname);

  return (
    <>
      {isMap && <NavToggleButton visible={visible} onToggle={onToggle} />}
      {visible && (
        <nav className="nav">
          <Link to="/" className="brand">Erasmus+ NGO Hub</Link>
          <NavLink to="/app/alumni-map">Alumni map</NavLink>
          <span className="spacer" />
          <Link to="/login">Log in</Link>
          <Link to="/register" className="btn px-4 py-1.5 text-sm">Sign up</Link>
          {isMap && (
            <button
              onClick={onToggle}
              className="ml-2 cursor-pointer border-0 bg-transparent p-0 text-white/70 hover:text-white"
              aria-label="Hide navigation"
            >
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M1 1l12 12M13 1L1 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </button>
          )}
        </nav>
      )}
    </>
  );
}

function Protected({
  children,
  navVisible,
  onNavToggle,
}: {
  children: React.ReactNode;
  navVisible: boolean;
  onNavToggle: () => void;
}) {
  const { me, loading } = useAuth();
  const location = useLocation();
  const isMap = isMapRoute(location.pathname);

  if (loading) return null;
  if (!me) return <Navigate to="/login" replace />;
  if (
    me.organization &&
    me.organization.status !== "approved" &&
    !me.user.admin
  ) {
    return <Navigate to="/app/waitlist" replace />;
  }
  return (
    <>
      <Nav visible={navVisible} onToggle={onNavToggle} />
      <main className={isMap ? "" : undefined}>{children}</main>
    </>
  );
}

function AppRoutes() {
  const { me, loading } = useAuth();
  const location = useLocation();
  const isMap = isMapRoute(location.pathname);

  const [navVisible, setNavVisible] = useState(!isMap);
  useEffect(() => { setNavVisible(!isMap); }, [isMap]);
  const toggleNav = () => setNavVisible((v) => !v);

  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/terms" element={<Terms />} />
      <Route path="/app" element={<Navigate to="/app/alumni-map" replace />} />
      <Route path="/app/waitlist" element={<Waitlist />} />
      <Route
        path="/app/account"
        element={
          <Protected navVisible={navVisible} onNavToggle={toggleNav}>
            <Account />
          </Protected>
        }
      />
      <Route
        path="/app/register-organization"
        element={
          <Protected navVisible={navVisible} onNavToggle={toggleNav}>
            <RegisterOrganization />
          </Protected>
        }
      />
      <Route
        path="/app/organizations/:id"
        element={
          <Protected navVisible={navVisible} onNavToggle={toggleNav}>
            <OrgProfile />
          </Protected>
        }
      />
      <Route
        path="/app/projects/:id"
        element={
          <Protected navVisible={navVisible} onNavToggle={toggleNav}>
            <ProjectDetail />
          </Protected>
        }
      />
      <Route
        path="/app/alumni-map"
        element={
          loading ? null : me ? (
            <Protected navVisible={navVisible} onNavToggle={toggleNav}>
              <AlumniMap />
            </Protected>
          ) : (
            <>
              <PublicNav visible={navVisible} onToggle={toggleNav} />
              <AlumniMap />
            </>
          )
        }
      />
      <Route
        path="/app/partners"
        element={
          <Protected navVisible={navVisible} onNavToggle={toggleNav}>
            <PartnersPage />
          </Protected>
        }
      />
      <Route
        path="/app/opportunities"
        element={
          <Protected navVisible={navVisible} onNavToggle={toggleNav}>
            <OpportunitiesBoard />
          </Protected>
        }
      />
      <Route
        path="/app/upcoming"
        element={
          <Protected navVisible={navVisible} onNavToggle={toggleNav}>
            <UpcomingProjects />
          </Protected>
        }
      />
      <Route
        path="/app/upcoming/:id/flights"
        element={
          <Protected navVisible={navVisible} onNavToggle={toggleNav}>
            <FlightsMap />
          </Protected>
        }
      />
      <Route
        path="/app/explore"
        element={
          <Protected navVisible={navVisible} onNavToggle={toggleNav}>
            <ExploreHub />
          </Protected>
        }
      />
      <Route
        path="/app/explore/organizations"
        element={
          <Protected navVisible={navVisible} onNavToggle={toggleNav}>
            <MockOrganizationsDirectory />
          </Protected>
        }
      />
      <Route
        path="/app/explore/organizations/:id"
        element={
          <Protected navVisible={navVisible} onNavToggle={toggleNav}>
            <MockOrganizationProfile />
          </Protected>
        }
      />
      <Route
        path="/app/explore/participants"
        element={
          <Protected navVisible={navVisible} onNavToggle={toggleNav}>
            <MockParticipantsDirectory />
          </Protected>
        }
      />
      <Route
        path="/app/explore/participants/:id"
        element={
          <Protected navVisible={navVisible} onNavToggle={toggleNav}>
            <MockParticipantProfile />
          </Protected>
        }
      />
      <Route
        path="/app/participants"
        element={
          <Protected navVisible={navVisible} onNavToggle={toggleNav}>
            <ParticipantsDirectory />
          </Protected>
        }
      />
      <Route
        path="/app/participants/:id"
        element={
          <Protected navVisible={navVisible} onNavToggle={toggleNav}>
            <ParticipantProfile />
          </Protected>
        }
      />
      <Route
        path="/app/participants/:id/map"
        element={
          loading ? null : me ? (
            <Protected navVisible={navVisible} onNavToggle={toggleNav}>
              <ParticipantMap />
            </Protected>
          ) : (
            <>
              <PublicNav visible={navVisible} onToggle={toggleNav} />
              <ParticipantMap />
            </>
          )
        }
      />
      <Route
        path="/app/organizations/:id/heatmap"
        element={
          <Protected navVisible={navVisible} onNavToggle={toggleNav}>
            <OrgHeatmap />
          </Protected>
        }
      />
      <Route
        path="/app/proposals"
        element={
          <Protected navVisible={navVisible} onNavToggle={toggleNav}>
            <ProposalsPage />
          </Protected>
        }
      />
      <Route
        path="/app/proposals/new"
        element={
          <Protected navVisible={navVisible} onNavToggle={toggleNav}>
            <ProposalBuilder />
          </Protected>
        }
      />
      <Route
        path="/app/proposals/:id"
        element={
          <Protected navVisible={navVisible} onNavToggle={toggleNav}>
            <ProposalDetail />
          </Protected>
        }
      />
      <Route
        path="/app/proposals/:id/edit"
        element={
          <Protected navVisible={navVisible} onNavToggle={toggleNav}>
            <ProposalBuilder />
          </Protected>
        }
      />
      <Route path="*" element={<Navigate to="/app/alumni-map" replace />} />
    </Routes>
  );
}

export default function App() {
  const [me, setMe] = useState<MeResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiClient
      .get<MeResponse>("/api/v1/me")
      .then(setMe)
      .catch(() => setMe(null))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AuthContext.Provider value={{ me, setMe, loading }}>
      <DialogProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </DialogProvider>
    </AuthContext.Provider>
  );
}
