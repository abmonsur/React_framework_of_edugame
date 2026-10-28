import { useLocation, useNavigate } from "react-router-dom";
import { useSession } from "../state/session";
import { useAction } from "../hooks/useAction";
import { ErrorMessage } from "./ScreenFeedback";

export function MainNavigation() {
  const { user, logout, refresh } = useSession(); const navigate = useNavigate(); const { pathname } = useLocation(); const action = useAction();
  return <div className="mp-header-navigation"><nav id="mpMainNavigation" className="mp-navbar-navigation" aria-label="Main navigation">
    <button id="mpHomeNavButton" className={`mp-nav-button ${pathname === "/" ? "active" : ""}`} onClick={() => navigate("/")}>Home</button>
    <button id="mpMyGamesNavButton" className={`mp-nav-button ${pathname === "/games" ? "active" : ""}`} disabled={!user} onClick={() => navigate("/games")}>My Games</button>
    <button id="mpRefreshButton" className="mp-navbar-utility" title="Refresh" disabled={!user || action.pending} onClick={() => void action.run(refresh)}>↻ <span>Refresh</span></button>
    <span id="mpUserBadge" className="mp-user-badge">{user ? `${user.username} (${user.role})` : "Not signed in"}</span>
    {user && <button id="mpLogoutButton" className="mp-navbar-logout" disabled={action.pending} onClick={() => void action.run(logout)}>Log out</button>}
  </nav><ErrorMessage message={action.error} /></div>;
}
