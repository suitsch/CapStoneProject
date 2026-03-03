import { useEffect } from "react";

export function useWebSocket(setData) {
  useEffect(() => {
    // Get sessionId from URL parameter (?session=A)
    const params = new URLSearchParams(window.location.search);
    const sessionId = params.get("session") || "default";

    console.log("Connecting to session:", sessionId);

    const ws = new WebSocket(`ws://localhost:8080/ws?sessionId=${sessionId}`);

    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);

      if (msg.sessionId !== sessionId) return;

      setData((prev) => {
        let updated = { nodes: [...prev.nodes], links: [...prev.links] };

        // --- Handle messages ---
        if (msg.type === "addNode") {
          // Add new node if it doesn't exist
          if (!updated.nodes.find((n) => n.id === msg.node.id)) {
            // Ensure invite and membership fields are present
            const node = {
              id: msg.node.id,
              inviteReceived: !!msg.node.inviteReceived,
              membershipAccepted: !!msg.node.membershipAccepted,
              invites: msg.node.invites || 0,
              lastActive: Date.now()
            };
            updated.nodes.push(node);
          } 
          else {
            // update properties if already exists (e.g., server sent flags)
            updated.nodes = updated.nodes.map(n => {
              if (n.id === msg.node.id) {
                return {
                  ...n,
                  inviteReceived: typeof msg.node.inviteReceived === "boolean" ? msg.node.inviteReceived : n.inviteReceived,
                  membershipAccepted: typeof msg.node.membershipAccepted === "boolean" ? msg.node.membershipAccepted : n.membershipAccepted,
                  invites: typeof msg.node.invites === "number" ? msg.node.invites : (n.invites || 0)
                };
              }
              return n;
            });
          }
        }
        else if (msg.type === "addLink") {
          updated.links.push({ source: msg.source, target: msg.target });

          // If the source node had pending invites (ghost lines), consume one
          updated.nodes = updated.nodes.map(n => {
            if (n.id === msg.source && n.invites && n.invites > 0) {
              return { ...n, invites: n.invites - 1 };
            }
            return n;
          });
        }
        else if (msg.type === "clear") {
          //removes all nodes and links from the graph
          updated = { nodes: [], links: [] };
        }
        else if (msg.type === "updateInviteStatus") {
          // Find the node and update its inviteReceived flag
          updated.nodes = updated.nodes.map((n) => {
            if (n.id === msg.id) {
              return { ...n, inviteReceived: msg.inviteReceived };
            }
            return n;
          });
        }
        else if (msg.type === "updateMembershipStatus") {
          // Find the node and update its membershipAccepted flag
          updated.nodes = updated.nodes.map((n) => {
            if (n.id === msg.id) {
              return { ...n, membershipAccepted: msg.membershipAccepted }
            }
            return n;
          });
        }
        else if (msg.type === "nodeLeft") {
          // mark node as left
          updated.nodes = updated.nodes.map(n => n.id === msg.member ? { ...n, hasLeft: true, lastActive: Date.now() } : n);
        }
        else if (msg.type === "usageEvent") {
          //telemetry for logging events and activity 
          updated.nodes = updated.nodes.map(n => n.id === msg.member ? { ...n, lastActive: Date.now() } : n);
        }
        else if (msg.type === "conferInvites") {
          //granting invites to non root node, signed up members
          const memberId = msg.member;
          const amount = Number(msg.amount) || 0;

          updated.nodes = updated.nodes.map(n => {
            if (n.id === memberId) {
              return { ...n, invites: (n.invites || 0) + amount, lastActive: Date.now() };
            }
            return n;
          });
        }
        //return whatver deterministic message to the server.js
        return updated;
      });
    };

    ws.onopen = () => console.log(`WebSocket open for session ${sessionId}`);
    ws.onclose = () => console.log(`WebSocket closed for session ${sessionId}`);

    return () => ws.close();
  }, [setData]);
}
