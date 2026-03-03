import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import './index.css';
import App from './App.jsx';
import Navbar from './screens/navbar.jsx';
import Home from "./Home.jsx";

// Wrapper component to conditionally show Navbar
//If you dont do this the navbar will be present on anypage (/home included)
function LayoutWithNavbar({ children }) {
  const location = useLocation();
  // Do not show Navbar on /home
  return (
    <>
      {location.pathname !== "/home" && <Navbar />}
      {children}
    </>
  );
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <LayoutWithNavbar>
        <Routes>
          <Route path="/home" element={<Home />} />
          <Route path="/" element={<App />} />
        </Routes>
      </LayoutWithNavbar>
    </BrowserRouter>
  </StrictMode>,
);
