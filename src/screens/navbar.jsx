import { useNavigate } from "react-router-dom"; // for programmatic navigation
import logo from "../images/logo.jpeg";
import gragphic from "../images/graphic.jpg"
import "./navbar.css"

export default function Navbar() {
  const navigate = useNavigate();

  const goHome = () => {
    navigate("/home"); // navigate directly to /home
  };

  return (
    <nav className="nav">
      <div className="logo">
        <img src={gragphic} alt="Graphic" />
        <img src={logo} alt="Logo" />
      </div>
      <div className="hamburger" onClick={goHome}>
        <span></span>
        <span></span>
        <span></span>
      </div>
    </nav>
  );
}