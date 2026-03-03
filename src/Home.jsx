// src/Home.jsx
import { useEffect, useState } from "react";
import decidioLogo from "./images/logo.jpeg";
import decidioGraphic from "./images/graphic.jpg";
import "./Home.css"

function Home() {
  const [sessions, setSessions] = useState([]);
  const [error, setError] = useState("");

  // Fetch the session list from the backend
  useEffect(() => {
    const fetchSessions = async () => {
      try {
        // Grab session from websocket updates
        const res = await fetch("http://localhost:5000/sessions");
        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        const data = await res.json();

        // Originally the project was made with a Default session
        // this was removed later in the semester
        // Filter out "default" if the server returns it
        const filtered = data.filter((s) => s !== "default");
        setSessions(filtered);
        setError("");
      }
      catch (err) {
        // This should only show up if the server & websocket isnt running
        console.error("Error fetching sessions:", err);
        setError("Could not load sessions from server.");
      }
    };

    fetchSessions();

    // Check 5 seconds for new sessions to appear on /home automatically
    const interval = setInterval(fetchSessions, 5000);
    return () => clearInterval(interval);
  }, []);

  // Navigate to a session 
  // Force full reload so backend connects properly
  const goToSession = (sessionId) => {
    window.location.href = `http://localhost:5173/?session=${sessionId}`;
  };

  return (
    <div className="pageWrapper">
      <div className="container">

        {/* Centered Images */}
        <img
          src={decidioGraphic}  // <-- put your image in /public/logo.png
          alt={"Decido Graphic"}
          className="homeImage"
        />

        <br></br>

        <img
          src={decidioLogo}
          alt="Decidio Logo"
          className="homeImage"
        />

        <h1>Membership Visualization Models</h1>

        {/* Make error message red*/}
        {error && <p style={{ color: "red" }}>{error}</p>}

        {sessions.length === 0 ? (
          <p>No active sessions found. Create one from the REPL.</p>
        ) : (
          <div className="buttonContainer">
            {sessions.map((s) => (
              <button
                key={s}
                onClick={() => goToSession(s)}
                className="sessionButton"
              >
                {s}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default Home;
