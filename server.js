// server.js
import express from "express";
import cors from "cors";
import bodyParser from "body-parser";
import { WebSocketServer } from "ws";
import { parse } from "url";

// Initialize Express app 
const app = express();

// Enable CORS for the Vite frontend
app.use(cors({
  origin: "http://localhost:5173", // your Vite dev server
  methods: ["GET", "POST"],
  allowedHeaders: ["Content-Type"],
}));

// Parse incoming text bodies (Lisp commands come in raw text) 
app.use(bodyParser.text());

// In-memory session store 
const sessions = {}; // sessionId -> { nodeState, root, nodeCount, simulationInterval }
const commands = [];

// Probabilities used by the simulation loop
let inviteProbability = 0.85;
let membershipProbability = 0.98;

// Helper to broadcast WebSocket messages to all clients in a session
function broadcast(msg) {
  wss.clients.forEach(client => {
    if (client.readyState === client.OPEN && client.sessionId === msg.sessionId) {
      client.send(JSON.stringify(msg));
    }
  });
}

// HTTP endpoint: receives Lisp commands from the frontend 
app.post("/send", (req, res) => {
  const body = req.body.trim();

  // Split "sessionId | code" format 
  const [sessionIdRaw, ...cmdParts] = body.split("|");
  const sessionId = sessionIdRaw || "default";
  const code = cmdParts.join("|").trim();

  // Initialize new session if needed
  if (!sessions[sessionId]) {
    console.log("New session created:", sessionId);

    sessions[sessionId] = {
      nodeState: {},
      root: null,
      nodeCount: 0,
      simulationInterval: null
    };

    // Notify clients a session was created
    broadcast({ type: "newSession", id: sessionId });
  }

  const session = sessions[sessionId];
  const { nodeState } = session;

  // Parse Lisp-like command format
  // If this is confusing just abuse console.logs()
  const parts = code.replace(/[()]/g, "").split(/\s+/);
  const cmd = parts[0];
  let msg = null;

  try {
    // Add a node directly
    if (cmd === "add-node" && parts[1]) {
      if (session.root === null) session.root = parts[1];
      const id = parts[1];
      nodeState[id] = { inviteReceived: false,
                        membershipAccepted: false,
                        lastActive: Date.now() };
      msg = { type: "addNode",
              sessionId,
              node: { id } };
      broadcast(msg);
    } 
    // Add root node
    else if (cmd === "add-root" && parts[1]) {
      session.root = parts[1];
      const id = parts[1];
      nodeState[id] = { inviteReceived: true,
                        membershipAccepted: true,
                        lastActive: Date.now() };
      msg = {
        type: "addNode",
        sessionId,
        node: { id, 
                inviteReceived: true,
                membershipAccepted: true }
      };
      broadcast(msg);
    } 
    // Mark invite as confirmed received 
    else if (cmd === "invite-received" && parts[1]) {
      const id = parts[1];

      if (!nodeState[id]) return res.send("Invalid node");

      nodeState[id].inviteReceived = true;
      nodeState[id].lastActive = Date.now();
      
      msg = { type: "updateInviteStatus",
              sessionId, id,
              inviteReceived: true };
      broadcast(msg);
    } 
    // Mark membership as active 
    else if (cmd === "membership-active" && parts[1]) {
      const id = parts[1];

      if (!nodeState[id]) return res.send("Invalid node");
      
      nodeState[id].membershipAccepted = true;
      nodeState[id].lastActive = Date.now();

      msg = { type: "updateMembershipStatus",
              sessionId,
              id,
              membershipAccepted: true };
      broadcast(msg);
    }
    // Add link between nodes
    else if (cmd === "add-link" && parts[1] && parts[2]) {
      msg = { type: "addLink",
              sessionId,
              source: parts[1],
              target: parts[2] };
      broadcast(msg);
    } 
    // Add child node and link it to parent 
    else if (cmd === "add-child" && parts[1] && parts[2]) {
      const childId = parts[1];
      const parentId = parts[2];

      nodeState[childId] = { inviteReceived: false,
                             membershipAccepted: false,
                             lastActive: Date.now() };
      //add a new node and link it instantly                       
      broadcast({ type: "addNode",
                  sessionId,
                  node: { id: childId } });
      broadcast({ type: "addLink",
                  sessionId,
                  source: parentId,
                  target: childId });
    }
    // Invite command new memebrs 
    else if (cmd === "invite") {
      const requested = parseInt(parts[1]);
      let member = parts[2];

      // Validate inputs
      if (!requested || requested <= 0) {
        return res.send("Invalid invite count");
      }
      if (member === "root"){
        member = session.root;
      }

      let fromNode;
      let available;

      // Root has infinite invites
      if (member === session.root) {
        fromNode = session.root;
        available = requested;
      }
      // Other members have limited invites
      else {
        if (!nodeState[member]) {
          return res.send("Invalid member");
        }

        fromNode = member;
        available = nodeState[member].invites || 0;
        available = Math.min(requested, available);
        nodeState[member].invites = (nodeState[member].invites || 0) - available;
      }

      // Prevent negatives
      if (nodeState[member] && nodeState[member].invites < 0) {
        nodeState[member].invites = 0;
      }

      // Create new invited nodes 
      for (let i = 0; i < available; i++) {
        session.nodeCount++;
        const newNode = `n${session.nodeCount}`;
        nodeState[newNode] = {
          inviteReceived: false,
          membershipAccepted: false,
          lastActive: Date.now(),
          invites: 0
        };

        //new invites add a node and link instantly
        broadcast({ type: "addNode", 
                    sessionId,
                    node: { id: newNode } });
        broadcast({ type: "addLink",
                    sessionId,
                    source: fromNode,
                    target: newNode });
      }

      return res.send("OK");
    } 
    // Usage event, change activity represented by front end
    else if (cmd === "usage") {
      const member = parts[1];
      const action = parts[2];

      if (nodeState[member]) nodeState[member].lastActive = Date.now();
      
      msg = { type: "usageEvent",
              sessionId,
              member,
              action };
      broadcast(msg);
    }
    // Grant specific number of invites to signed up member
    else if (cmd === "confer") {
      const amount = parseInt(parts[1]);
      const member = parts[2];

      if (nodeState[member]) {
        nodeState[member].invites = (nodeState[member].invites || 0) + amount;
      }

      msg = { type: "conferInvites",
              sessionId,
              member,
              amount };
      broadcast(msg);
    }
    // Mark node as leaving (usage)
    else if (cmd === "leaves") {
      const member = parts[1];

      if (nodeState[member]) {
        nodeState[member].hasLeft = true;
        nodeState[member].lastActive = Date.now();
      }

      msg = { type: "nodeLeft",
              sessionId,
              member };
      broadcast(msg);
    }
    // Clear nodes off of graph 
    else if (cmd === "clear") {
      Object.keys(nodeState).forEach(k => delete nodeState[k]);
      session.root = null;
      session.nodeCount = 0;
      
      msg = { type: "clear",
              sessionId };
      broadcast(msg);
    } 
    // I apoligize this cmd case is so long, it was the best way to 
    //    rapidly test a massive model and all the node, link, state changes
    //    if you hate this ... well XD    good luck 
    // Start autonomous growth    in lisp --> (simulate) 
    else if (cmd === "simulate") {
      if (!session.simulationInterval) {
        console.log(`Starting simulation for ${sessionId}...`);

        // Simulation interval 
        session.simulationInterval = setInterval(() => {
          const s = sessions[sessionId];
          const { nodeState } = s;

          //Compute existing node list
          const existingIds = Object.keys(nodeState);

          // Create a root node if there is none
          if (!s.root || s.nodeCount === 0) {
            s.nodeCount++;
            s.root = `n${s.nodeCount}`;
            nodeState[s.root] = { inviteReceived: true,
                                  membershipAccepted: true,
                                  lastActive: Date.now(),
                                  invites: 0 };
            broadcast({
              type: "addNode",
              sessionId,
              node: { id: s.root,
                      inviteReceived: true,
                      membershipAccepted: true }
            });
            return;   //wait until next tick update for further action
          }

          // Bounds to avoid runaway growth per tick
          const MAX_FIRST_WAVE = 6;     // max invites from chosen fromNode
          const MAX_SECOND_WAVE = 4;    // max invites a conferred node will issue
          const MAX_CONFER = 5;         // max invites conferred to a acceted nodes

          // Choose a "from" node to originate invites (root or random exisitng)
          const exisitngIds = Object.keys(nodeState);

          let fromNode = s.root;
          if (exisitngIds.length > 1){
            const pick = exisitngIds[Math.floor(Math.random() * exisitngIds.length)];
            if (pick) fromNode = pick; 
          }

          //Invite a random number of new nodesw from fromNode

          const numInvites = Math.floor(Math.random() * MAX_FIRST_WAVE) + 1;
          const newlyInvited = [];    //track ids creatd this tick

          for (let i = 0; i < numInvites; i++) {
            s.nodeCount++;
            const newNode = `n${s.nodeCount}`;
            nodeState[newNode] = { inviteReceived: false,
                                   membershipAccepted: false,
                                   lastActive: Date.now(),
                                   invites: 0 };
            
            newlyInvited.push(newNode);
            
            broadcast({ type: "addNode",
                        sessionId,
                        node: { id: newNode } });
            broadcast({ type: "addLink",
                        sessionId,
                        source: fromNode,
                        target: newNode });                      
          }

          // Mark some of the newly invited as "received"
          newlyInvited.forEach(nid => {
            if (!nodeState[nid].inviteReceived && Math.random() < inviteProbability) {
              nodeState[nid].inviteReceived = true;
              nodeState[nid].lastActive = Date.now();

              broadcast({ type: "updateInviteStatus",
                          sessionId,
                          id: nid,
                          inviteReceived: true });       
            }
          });

          // From those that received, mark some as accepted
          const receivedNodes = newlyInvited.filter(nid => nodeState[nid].inviteReceived);
          const newlyAccepted = [];

          receivedNodes.forEach(nid => {
            if (!nodeState[nid].membershipAccepted && Math.random() < membershipProbability) {
              nodeState[nid].membershipAccepted = true;
              nodeState[nid].lastActive = Date.now();
              newlyAccepted.push(nid);

              broadcast({ type: "updateMembershipStatus",
                          sessionId,
                          id: nid,
                          membershipAccepted: true });
            }
          });

          // Confer a random number of invites to some accepted nodes
          newlyAccepted.forEach(nid => {
            // random chance to confer
            if (Math.random() < 0.87) { // 87% chance to grant invites to newly accepted
              const amount = Math.floor(Math.random() * MAX_CONFER) + 1; // 1..MAX_CONFER
              nodeState[nid].invites = (nodeState[nid].invites || 0) + amount;
              nodeState[nid].lastActive = Date.now();

              broadcast({ type: "conferInvites",
                          sessionId,
                          member: nid,
                          amount });
            }
          });

          // Use the invites that newly conferred nodes have to invite further nodes
          //iterate accepted nodes that have invites and allow each to invite up to MAX_SECOND_WAVE this tick
          const conferredMembers = Object.keys(nodeState).filter(id => 
                  nodeState[id].membershipAccepted && (nodeState[id].invites || 0) > 0 && id !== s.root);

          // Shuffle to spread activity
          for (let idx = 0; idx < conferredMembers.length; idx++) {
            const memberId = conferredMembers[idx];

            // allow each member to use up to their invites, but cap per tick
            const canUse = Math.min(nodeState[memberId].invites, Math.floor(Math.random() * MAX_SECOND_WAVE) + 1);

            for (let j = 0; j < canUse; j++) {
              s.nodeCount++;
              const newNode = `n${s.nodeCount}`;

              nodeState[newNode] = {
                inviteReceived: false,
                membershipAccepted: false,
                lastActive: Date.now(),
                invites: 0
              };

              broadcast({ type: "addNode",
                          sessionId,
                          node: { id: newNode } });
              broadcast({ type: "addLink",
                          sessionId,
                          source: memberId,
                          target: newNode });

              // immediately mark some of these as received/accepted with same probabilities
              if (Math.random() < inviteProbability) {
                nodeState[newNode].inviteReceived = true;

                broadcast({ type: "updateInviteStatus",
                            sessionId,
                            id: newNode,
                            inviteReceived: true });

                if (Math.random() < membershipProbability) {
                  nodeState[newNode].membershipAccepted = true;

                  broadcast({ type: "updateMembershipStatus",
                              sessionId,
                              id: newNode,
                              membershipAccepted: true });

                  // grant a small number of invites occasionally
                  if (Math.random() < 0.6) {
                    const amt = Math.floor(Math.random() * 3) + 1; // 1..3
                    nodeState[newNode].invites = (nodeState[newNode].invites || 0) + amt;

                    broadcast({ type: "conferInvites",
                                sessionId,
                                member: newNode,
                                amount: amt });
                  }
                }
              }
              // consume one invite from the member
              nodeState[memberId].invites = Math.max(0, nodeState[memberId].invites - 1);
            }
          }
          
          // 8) Update lastActive on some random existing nodes to simulate activity
          const maybeActive = existingIds[Math.floor(Math.random() * existingIds.length)];

          if (maybeActive && nodeState[maybeActive]) {
            nodeState[maybeActive].lastActive = Date.now();

            broadcast({ type: "usageEvent",
                        sessionId,
                        member: maybeActive,
                        action: "tickActivity" });
          }

        //increase this number for a faster or slower simulation 1000 --> 1 second
        }, 1000);
      }
    } 
    // Update invitation probability
    else if (cmd === "set-invite-rate" && parts[1]) {
      inviteProbability = parseFloat(parts[1]);
      console.log("Updated invite probability:", inviteProbability);
    }
    // Update membership probability 
    else if (cmd === "set-membership-rate" && parts[1]) {
      membershipProbability = parseFloat(parts[1]);
      console.log("Updated membership probability:", membershipProbability);
    }
    // Stop simulation 
    else if (cmd === "stop") {
      if (session.simulationInterval) {
        console.log(`Stopping simulation for ${sessionId}...`);
        clearInterval(session.simulationInterval);
        session.simulationInterval = null;
      }
    }
  } catch (e) {
    console.error("Error parsing command:", e);
  }

  // Default response (will show up in the SBCL terminal)
  res.send(msg ? "OK" : "Processed");
});

// Endpoint: get command history
app.get("/results", (req, res) => {
  res.json(commands);
});

// Endpoint: return all session IDs (needed for multiple model windows)
app.get("/sessions", (req, res) => {
  console.log("Current sessions:", Object.keys(sessions));
  res.json(Object.keys(sessions));
});

// When the HTTP server starts
app.listen(5000, () => console.log("HTTP server running on port 5000"));

// WebSocket server 
const wss = new WebSocketServer({ port: 8080 });

wss.on("connection", (ws, req) => {
  const { query } = parse(req.url, true);
  const sessionId = query.sessionId || "default";
  ws.sessionId = sessionId;
  console.log(`WebSocket client connected for session: ${sessionId}`);

  // Initialize session if created through WebSocket first 
  if (!sessions[sessionId]) {
    sessions[sessionId] = { nodeState: {},
                            root: null,
                            nodeCount: 0,
                            simulationInterval: null };
    console.log("New session initialized via WebSocket:", sessionId);
  }

  // Log when client disconnects 
  ws.on("close", () => {
    console.log(`WebSocket closed for session: ${sessionId}`);
  });
});

