
# Decidio Membership Tracking REPL

### Team Members: 
* Hunter Brickers
* Conrad Suits

##  Common Lisp REPL & Membership Graph System

This project provides a **real-time, session-based visualization system**.<br>This allows Lisp code to dynamically drive a membership graph rendered in a React web interface.<br>
Each session corresponds to an isolated graph, and multiple sessions can be viewed simultaneously in separate browser windows.

---
<br>

## Overview

This system enables **interactive Lisp simulations** to be visualized in real time through a browser.  
It connects three components:

1. **Lisp REPL** — where you issue commands (e.g. `(create-session "A")`, `(defmodel "root")`)  
2. **Node.js Server** — acts as a bridge between Lisp and the web browser via HTTP and WebSockets  
3. **React Frontend** — displays a live, dynamic membership graph for each active session  

Multiple sessions can exist at once, and each browser window displays only the data for its own `sessionId`.

---
<br>

## System Architecture

### 1. **Frontend (React + WebSocket)**
- Built with **React** (Vite environment).
- Connects to the backend WebSocket server using a `sessionId`.
- Displays the membership graph that updates live when Lisp sends commands.
- Supports multiple independent sessions by using URLs like:
  ```
  http://localhost:5173/?session=A
  http://localhost:5173/?session=B
  ```

### 2. **Backend (Express + WebSocket)**
- Provides:
  - HTTP API endpoint (`/send`) for Lisp to send commands.
  - `/sessions` endpoint for listing currently active sessions.
  - WebSocket server (`ws://localhost:8080/ws?sessionId=<id>`) for live updates.
- Maintains **separate in-memory states** per session:
  ```js
  const sessions = {
    "A": { nodeState: {}, root: null, nodeCount: 0, simulationInterval: null },
    "B": { ... },
  };
  ```
- Broadcasts messages only to clients connected under the same `sessionId`.

### 3. **Lisp Integration**
- Lisp sends POST requests to `http://localhost:5000/send`
- Commands are formatted as:
  ```
  <sessionId>|(<lisp-command>)
  ```
  Example:
  ```
  A|(add-child n1)
  ```

---
<br>

## Directory Structure

```
lisp-react/
├── server.js                # Backend logic for Membership telemetry and usage. Maintains node state and telemetry tracking of simulation
├── src/
│   ├── index.html
│   ├── main.jsx                         # Entry point, sets up React Router
│   ├── App.jsx                          # Canvas dimensions setup for the graph of a single session
│   ├── hooks/useWebSocket.js            # Hook for connecting to WebSocket server and broadcasting message to backend
│   ├── hooks/useGraphSimulation.js      # Hook for utilizing D3.js library and updates styles of nodes based on backend data fields
│   └── components/                      # Optional UI subcomponents (graph, controls)
├── package.json
└── README.md
```

---
<br>

## Setup & Installation

### Prerequisites
- Node.js (v18 or later recommended)
- npm (comes with Node)
- Common Lisp (SBCL)
- cURL (for testing POSTs manually)

### Steps

1. **Clone the Repository**
   ```bash
   git clone https://github.com/ASU-CS-Capstone/Decidio-Data-REPL.git
   cd lisp-react
   ```

2. **Install Dependencies**
   ```bash
   npm install
   ```

3. **Project Ports**
   - React (Vite) frontend: **Port 5173**
   - Node HTTP server: **Port 5000**
   - WebSocket server: **Port 8080**

---
<br>

## Running the System

### 1. Start the Backend
In one terminal cd to the lisp-react folder:
```bash
node server.js
```
Output should show:
```
HTTP server running on port 5000
```

### 2. Start the React Frontend
In another terminal while in the lisp-react folder:
```bash
npm run dev
```
You’ll see something like:
```
VITE v5.x  ready in 300 ms
Local:   http://localhost:5173/
```

Visit **[http://localhost:5173](http://localhost:5173)** in your browser.

---

### Easy Start
1. Make Sure You’re in the lisp-react Folder
```
Open a terminal and cd into the project directory:
cd lisp-react
```
2. Run the Startup Script
```
Use the appropriate script for your operating system:
```
Windows:
.\start_dev.bat
```
macOS / Linux:
./start_dev.sh
```
You should see the backend and frontend start automatically.

---
<br>

## How It Works

1. Lisp sends commands to the backend using the `/send` HTTP endpoint.
2. The backend parses the session ID and command.
3. The backend updates the session’s internal state and broadcasts updates over WebSockets.
4. The React frontend receives updates through the `useWebSocket` hook and updates the visualization in real-time.

Each session is isolated — meaning actions from `(create-session "A")` only affect session “A”’s graph.

---
<br>

## Lisp REPL Commands

| Command | Example | Description |
|----------|----------|-------------|
| `(create-session "A")` | Creates a new session named “A” | Starts a new isolated graph session in memory. |
| `(defmodel "root")` | Defines the root node of the current session. | Root node is marked as the initial member. |
| `(add-child n2 n1)` | Adds a child node. | Adds new node `n2` as a child of `n1`. |
| `(invite 3 root)` | Creates 3 new nodes linked to root. | Simulates sending multiple invitations. |
| `(invite-received n2)` | Marks a node’s invite as received. | Updates node state visually. |
| `(membership-active n3)` | Marks a node as active. | Shows membership acceptance visually. |
| `(clear-graph)` | Clears the current session. | Resets the session’s graph entirely. |
| `(simulate)` | Starts random automatic invites and updates. | Used to simulate network growth. |
| `(stop)` | Stops the ongoing simulation loop. | Ends background simulation updates. |
| `(set-invite-rate 0.6)` | Adjusts invite probability. | Controls how often invites succeed. |
| `(set-membership-rate 0.8)` | Adjusts membership acceptance rate. | Controls acceptance probability. |

---
<br>

## Example Workflow

1. **Start servers:**
   - `node server.js`
   - `npm run dev` (frontend)

2. **Visit in browser:**
   NOTE: open the windows first even if you dont have the app running,, it has caused us issues if we try to run the Membership Tracking simulation without having the proper window loaded in a browser before starting the simulation. 
   ```
   http://localhost:5173/?session=A
   ```
   This is where you will eventually see a graph building live.

3. **Open Lisp REPL**  
   and create a new session:
   ```lisp
   (load "REPL-client.lisp")
   (create-session "A")
   (defmodel "root")
   (add-child n1 root)
   ```


4. **Create a second session:**
   ```lisp
   (create-session "B")
   (simulate)
   (stop-simulation)
   ```
   Then open:
   ```
   http://localhost:5173/session/B
   ```

   Each page updates independently.
   NOTE: To switch back and forth between which session should be updated with new nodes or simulation please run;
   ```lisp 
   (switch-session "A")
   ```

---

<br>

## TLDR ...

This system bridges **Lisp**, **Node.js**, **D3.js**, and **React** into one cohesive ecosystem for simulating and visualizing distributed membership networks.  
It’s modular, session-aware, and supports multiple concurrent graphs—each one independently controlled from the Lisp REPL in real time.
