import { useEffect, useRef } from "react";
import * as d3 from "d3";

export function useGraphSimulation(svgRef, data, dimensions) {
  // Important references used by D3 that will show up in the browser
  const simulationRef = useRef();
  const nodeGroupRef = useRef();
  const linkGroupRef = useRef();
  const labelGroupRef = useRef();
  const containerRef = useRef();
  const inviteGroupRef = useRef();

  // The SVG is just your camera. The world is much larger than the screen.
  //I doubt you will need to change the number. This already contains a massive sized model
  const WORLD_SCALE = 10; // increase to 8, 10, etc for even more room
  const WORLD_WIDTH = dimensions.width * WORLD_SCALE;
  const WORLD_HEIGHT = dimensions.height * WORLD_SCALE;

  // --- Helper: Style updater for nodes ---
  function updateNodeStyles(selection) {
    const maxInactive = 90; // seconds before marking node as fully inactive

    selection
      .attr("fill", (d) => {
        const elapsed = (Date.now() - d.lastActive) / 1000;
        const t = Math.min(elapsed / maxInactive, 1); // fade factor 0→1

        // Membership accepted → fully black (except if inactive too long → yellow)
        if (d.membershipAccepted) {
          return d3.interpolateRgb("black", "yellow")(t);
        }
        if (d.inviteReceived) {
          // white → light gray but *starts fully white*
          return d3.interpolateRgb("white", "#cccccc")(t);
        }

        // Invite received but not yet member → stays white
        return d3.interpolateRgb("white", "#e0e0e0")(t);
      })
      .attr("stroke", "black") // always black stroke, but solid vs dotted changes below
      .attr("stroke-opacity", 1)
      .attr("stroke-dasharray", (d) => {
        // Invite received → solid outline; otherwise dotted
        if (d.inviteReceived || d.membershipAccepted) return null;
        return "4"; // dotted
      })
      .attr("stroke-width", 2)
      .attr("fill", (d) => {
        const elapsed = (Date.now() - d.lastActive) / 1000;
        const t = Math.min(elapsed / maxInactive, 1); // 0 → 1 fade factor

        if (d.membershipAccepted) {
          // Active = black → Inactive = light yellow
          return d3.interpolateRgb("black", "yellow")(t);
        }

        if (d.inviteReceived) {
          // white → light grey
          return d3.interpolateRgb("white", "#cccccc")(t);
        }

        // non-invited nodes can fade from white → light grey as well
        return d3.interpolateRgb("white", "#e0e0e0")(t);
      })
      .attr("opacity", 1);   // <-- important to keep fully opaque

  }


  // Initialize once
  useEffect(() => {
    const svg = d3.select(svgRef.current);

    // A parent group for all graph elements
    const container = svg.append("g").attr("class", "graph-container");
    containerRef.current = container;

    // Groups for links, nodes, labels
    linkGroupRef.current = container.append("g")
                                    .attr("stroke", "#888")
                                    .attr("stroke-opacity", 0.6);
    inviteGroupRef.current = container.append("g")
                                      .attr("class", "invites-group");
    nodeGroupRef.current = container.append("g");
    labelGroupRef.current = container.append("g");
    

    // Zoom behavior
    const zoom = d3.zoom()
      .scaleExtent([0.5, 4])
      .on("zoom", (event) => {
        container.attr("transform", event.transform);
      });

    svg.call(zoom);
    svgRef.current.zoom = zoom; // expose for panning control buttons

    simulationRef.current = d3.forceSimulation()
      .force("link", d3.forceLink().id(d => d.id).distance(100))
      .force("charge", d3.forceManyBody().strength(-200))
      .force("center", d3.forceCenter(WORLD_WIDTH / 2, WORLD_HEIGHT / 2));

    // INITIAL CAMERA CENTERING 
    // Start the view in the middle of the world
    svg.call(zoom.transform, d3.zoomIdentity.translate(
      -WORLD_WIDTH / 2 + dimensions.width / 2,
      -WORLD_HEIGHT / 2 + dimensions.height / 2
    ));

    return () => simulationRef.current.stop();
  }, []);

  // Update graph when data or dimensions change
  useEffect(() => {
    if (!simulationRef.current) return;

    // Map links to node objects
    const resolvedLinks = data.links.map(l => ({
      source: data.nodes.find(n => n.id === l.source),
      target: data.nodes.find(n => n.id === l.target),
    }))
    .filter(l => l.source && l.target);

    // NODES 
    const nodes = nodeGroupRef.current.selectAll("circle").data(data.nodes, d => d.id);

    // ENTER (new nodes)
    nodes.enter()
      .append("circle")
      .attr("r", 15)
      .each((d) => {
        // Initialize data fields only if they’re not provided by the server
        if (typeof d.inviteReceived === "undefined") d.inviteReceived = false;
        if (typeof d.membershipAccepted === "undefined") d.membershipAccepted = false;
        d.lastActive = Date.now();
      })
      .call(d3.drag()
        .on("start", (event, d) => {
          if (!event.active) simulationRef.current.alphaTarget(0.3).restart();
          d.fx = d.x;
          d.fy = d.y;
        })
        .on("drag", (event, d) => {
          d.fx = event.x;
          d.fy = event.y;
        })
        .on("end", (event, d) => {
          if (!event.active) simulationRef.current.alphaTarget(0);
          d.fx = null;
          d.fy = null;
        })
      )
      .call(updateNodeStyles);

    // UPDATE (existing nodes)
    nodes.call(updateNodeStyles);

    // EXIT (removed nodes)
    nodes.exit().remove();

    // LINKS 
    const links = linkGroupRef.current.selectAll("line")
                        .data(resolvedLinks, d => d.source.id + "-" + d.target.id);
    links.enter().append("line")
                 .attr("class", "real-link")
                 .attr("stroke-width", 2);
    links.exit().remove();

    // LABELS
    const labels = labelGroupRef.current.selectAll("text").data(data.nodes, d => d.id);
    labels.enter()
      .append("text")
      .attr("dy", -20)
      .attr("text-anchor", "middle")
      .text(d => d.id);
    labels.exit().remove();

    // INVITE GHOST LINES 
    // Build synthetic data array for invite dashes (one entry per invite for each node)
    const inviteDashesData = [];
    data.nodes.forEach((node) => {
      const count = node.invites || 0;
      for (let i = 0; i < count; i++) {
        inviteDashesData.push({
          parentId: node.id,
          idx: i,
          parentNode: node,
          count
        });
      }
    });

    const inviteLines = inviteGroupRef.current.selectAll("line.invite-dash")
      .data(inviteDashesData, d => d.parentId + "-" + d.idx);
    // ENTER
    inviteLines.enter()
      .append("line")
      .attr("class", "invite-dash")
      .attr("stroke-width", 2)
      .attr("stroke-dasharray", "6,4")
      .attr("stroke-opacity", 0.9)
      .attr("pointer-events", "none")
      .attr("fill", "none");
    // EXIT
    inviteLines.exit().remove();

    // TICK UPDATES 
    // Keeps track of edges lables and node positions
    simulationRef.current.nodes(data.nodes).on("tick", () => {
      //clamp nodes to WORLD not to visible SVG (not doing it this way gave us problems)
      data.nodes.forEach(d => {
        d.x = Math.max(15, Math.min(WORLD_WIDTH - 15, d.x));
        d.y = Math.max(15, Math.min(WORLD_HEIGHT - 15, d.y));
      });

      // Update nodes
      nodeGroupRef.current.selectAll("circle")
        .attr("cx", d => d.x)
        .attr("cy", d => d.y)
        .call(updateNodeStyles);


      // Update links
      linkGroupRef.current.selectAll("line.real-link")
        .attr("x1", d => d.source.x)
        .attr("y1", d => d.source.y)
        .attr("x2", d => d.target.x)
        .attr("y2", d => d.target.y);

      // Update labels
      labelGroupRef.current.selectAll("text")
        .attr("x", d => d.x)
        .attr("y", d => d.y);

      // Update invite dashed lines positions
      inviteGroupRef.current.selectAll("line.invite-dash")
      .each(function(d){
        // d.parentNode is the node data object; ensure it has x,y
        const p = d.parentNode;
        if (!p || typeof p.x === "undefined") return;

        // distribute around a small radius (change radius for smaller lines)
        const radius = 70; // distance where ghost line points
        // angle distribution: spread evenly around - but offset so lines don't overlap
        const angle = (d.idx + 0.5) * (Math.PI * 2 / Math.max(1, d.count));
        const tx = p.x + Math.cos(angle) * radius;
        const ty = p.y + Math.sin(angle) * radius;

        d3.select(this)
          .attr("x1", p.x)
          .attr("y1", p.y)
          .attr("x2", tx)
          .attr("y2", ty)
          .attr("stroke", "#333");
      });

    });

    // Update links in simulation
    simulationRef.current.force("link").links(resolvedLinks);

    // Keep force center at WORLD center
    simulationRef.current.force("center", d3.forceCenter(WORLD_WIDTH / 2, WORLD_HEIGHT / 2));

    simulationRef.current.alpha(1).restart();
  }, [data, dimensions]);

  return simulationRef;
}
