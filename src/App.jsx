import { useRef, useState, useEffect } from "react";
import { useGraphSimulation } from "./hooks/useGraphSimulation";
import { useWebSocket } from "./hooks/useWebSocket";
import * as d3 from "d3";
import "./App.css";

function App() {
  const svgRef = useRef();
  const [data, setData] = useState({ nodes: [], links: [] });
  const [dimensions, setDimensions] = useState({
    width: window.innerWidth,
    height: window.innerHeight // adjust if you have a navbar
  });

  // Resize handling
  useEffect(() => {
    const handleResize = () => {
      setDimensions({
        width: window.innerWidth,
        height: window.innerHeight
      });
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // Initialize simulation and websocket
  useGraphSimulation(svgRef, data, dimensions);
  useWebSocket(setData);

  // Pan buttons
  function panBy(dx, dy) {
    const svg = d3.select(svgRef.current);
    svg.transition().call(svgRef.current.zoom.translateBy, dx, dy);
  }

  return (
    <div className="app-container">
      <div className="graph-area">
        {/* svg tag sets up the canvs for D3 Model*/}
        <svg
          ref={svgRef}
          width={dimensions.width}
          height={dimensions.height}
          className="graph-canvas"
        />
      </div>

      {/* Control panel: 
            You can customize the amount that the buttons pan
            Just change the numbers 
      */}
      <div className="control-panel">
        <button onClick={() => panBy(0, -100)}>↓</button>
        <button onClick={() => panBy(-100, 0)}>→</button>
        <button onClick={() => panBy(100, 0)}>←</button>
        <button onClick={() => panBy(0, 100)}>↑</button>
      </div>
    </div>
  );
}

export default App;
