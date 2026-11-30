import { useMemo } from 'react';
import { getGenreHex } from '../lib/genres';
import type { GraphNode, MovieGraphPayload } from '../types/moviegraph';
import type { UniverseFilterMode } from './MovieUniverse3D';

interface FallbackProps {
  graph: MovieGraphPayload;
  selectedNodeId: number | null;
  filterMode: UniverseFilterMode;
  showEdges: boolean;
  onSelectNode: (node: GraphNode) => void;
}

/**
 * Lightweight 2D SVG projection fallback for mobile / non-WebGL / low-performance devices.
 */
export function MovieUniverse2DFallback({
  graph,
  selectedNodeId,
  filterMode,
  showEdges,
  onSelectNode,
}: FallbackProps) {
  const { visibleNodes, visibleEdges, bounds } = useMemo(() => {
    const nodes = graph.nodes.filter((n) => {
      if (n.id === graph.centerMovieId || n.id === selectedNodeId) return true;
      if (filterMode === 'recommended') return n.role === 'recommended' || n.role === 'rated';
      if (filterMode === 'similar') return n.role === 'similar' || n.role === 'center';
      return true;
    });

    const idSet = new Set(nodes.map((n) => n.id));
    const edges = showEdges
      ? graph.edges.filter((e) => idSet.has(e.source) && idSet.has(e.target))
      : [];

    let maxCoord = 12;
    for (const n of nodes) {
      maxCoord = Math.max(maxCoord, Math.abs(n.x), Math.abs(n.y));
    }

    return { visibleNodes: nodes, visibleEdges: edges, bounds: maxCoord * 1.2 };
  }, [graph, selectedNodeId, filterMode, showEdges]);

  const nodeMap = useMemo(() => {
    const m = new Map<number, GraphNode>();
    for (const n of visibleNodes) m.set(n.id, n);
    return m;
  }, [visibleNodes]);

  const mapX = (x: number) => 500 + (x / bounds) * 420;
  const mapY = (y: number) => 340 - (y / bounds) * 280;

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#07090F] flex items-center justify-center">
      <svg
        viewBox="0 0 1000 680"
        className="h-full w-full max-w-6xl select-none"
        role="img"
        aria-label="2D Movie Similarity Constellation"
      >
        <defs>
          <radialGradient id="universeGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#1e1b4b" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#07090f" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="1000" height="680" fill="url(#universeGlow)" />

        {visibleEdges.map((edge, idx) => {
          const a = nodeMap.get(edge.source);
          const b = nodeMap.get(edge.target);
          if (!a || !b) return null;
          const active =
            edge.source === selectedNodeId || edge.target === selectedNodeId;
          return (
            <line
              key={idx}
              x1={mapX(a.x)}
              y1={mapY(a.y)}
              x2={mapX(b.x)}
              y2={mapY(b.y)}
              stroke={
                active
                  ? '#22D3EE'
                  : edge.isRecommendationEdge
                    ? '#F59E0B'
                    : '#334155'
              }
              strokeOpacity={active ? 0.85 : 0.38}
              strokeWidth={active ? 1.8 : 1}
            />
          );
        })}

        {visibleNodes.map((n) => {
          const cx = mapX(n.x);
          const cy = mapY(n.y);
          const isSelected = n.id === selectedNodeId;
          const r = 5 + n.nodeSize * 5.5;
          const fill = isSelected ? '#22D3EE' : getGenreHex(n.primaryGenre);

          return (
            <g
              key={n.id}
              className="cursor-pointer"
              onClick={() => onSelectNode(n)}
            >
              {(n.role === 'recommended' || n.role === 'rated' || isSelected) && (
                <circle
                  cx={cx}
                  cy={cy}
                  r={r + 4}
                  fill="none"
                  stroke={
                    isSelected
                      ? '#22D3EE'
                      : n.role === 'recommended'
                        ? '#F59E0B'
                        : '#8B5CF6'
                  }
                  strokeWidth={1.5}
                />
              )}
              <circle cx={cx} cy={cy} r={r} fill={fill} fillOpacity={0.92} />
              {(isSelected || n.id === graph.centerMovieId || n.role === 'recommended') && (
                <text
                  x={cx}
                  y={cy - r - 6}
                  textAnchor="middle"
                  className="fill-slate-200 text-[10px] font-medium"
                >
                  {n.cleanTitle.slice(0, 26)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
