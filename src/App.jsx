import React from "react";
import { Routes, Route, Navigate, Link, useLocation } from "react-router-dom";
import Home from "./pages/Home.jsx";
import Game from "./pages/Game.jsx";
import Help from "./pages/Help.jsx";

function Topbar() {
  const loc = useLocation();
  return (
    <div className="navbar bg-base-100/80 backdrop-blur border-b border-base-300 sticky top-0 z-50">
      <div className="navbar-start">
        <Link to="/" className="btn btn-ghost text-xl font-black">
          🏁 MiniGTA
        </Link>
      </div>

      <div className="navbar-center hidden md:flex">
        <ul className="menu menu-horizontal px-1 font-semibold">
          <li><Link className={loc.pathname==="/" ? "active" : ""} to="/">Home</Link></li>
          <li><Link className={loc.pathname==="/game" ? "active" : ""} to="/game">Game</Link></li>
          <li><Link className={loc.pathname==="/help" ? "active" : ""} to="/help">Help</Link></li>
        </ul>
      </div>

      <div className="navbar-end gap-2">
        <ThemePicker />
        <Link to="/game" className="btn btn-primary btn-sm md:btn-md">Play</Link>
      </div>
    </div>
  );
}

function ThemePicker(){
  const themes = ["night","dark","light","cyberpunk","dracula"];
  const [theme, setTheme] = React.useState(() => localStorage.getItem("theme") || "night");

  React.useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("theme", theme);
  }, [theme]);

  return (
    <select
      className="select select-bordered select-sm md:select-md"
      value={theme}
      onChange={(e)=>setTheme(e.target.value)}
      title="Theme"
    >
      {themes.map(t => <option key={t} value={t}>{t}</option>)}
    </select>
  );
}

export default function App(){
  return (
    <div className="min-h-full">
      <Topbar />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/game" element={<Game />} />
        <Route path="/help" element={<Help />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  );
}
