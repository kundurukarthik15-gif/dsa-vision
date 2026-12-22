import { memo } from 'react';
import { Handle, Position, type NodeProps } from 'reactflow';

export interface TreeNodeData {
  kind: 'tree-node';
  value?: string | number | boolean | null;
  highlight: string;
  label?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Maps VEP HighlightStateEnum values to inline CSS styles.
 * Supports inserted, removed, active, visited, comparing, swapped, selected, success, error, and idle.
 */
const getHighlightStyle = (highlight: string): React.CSSProperties => {
  switch (highlight) {
    case 'active':
      return {
        backgroundColor: '#fef08a',
        borderColor: '#ea580c',
        borderWidth: '2px',
        borderStyle: 'solid',
        opacity: 1,
      };
    case 'comparing':
      return {
        backgroundColor: '#bfdbfe',
        borderColor: '#2563eb',
        borderWidth: '2px',
        borderStyle: 'solid',
        opacity: 1,
      };
    case 'visited':
      return {
        backgroundColor: '#f3f4f6',
        borderColor: '#9ca3af',
        borderWidth: '2px',
        borderStyle: 'solid',
        opacity: 0.75,
      };
    case 'swapped':
      return {
        backgroundColor: '#bbf7d0',
        borderColor: '#16a34a',
        borderWidth: '2px',
        borderStyle: 'solid',
        opacity: 1,
      };
    case 'selected':
      return {
        backgroundColor: '#e0e7ff',
        borderColor: '#6366f1',
        borderWidth: '2px',
        borderStyle: 'solid',
        opacity: 1,
      };
    case 'inserted':
      return {
        backgroundColor: '#d1fae5',
        borderColor: '#059669',
        borderWidth: '3px',
        borderStyle: 'solid',
        opacity: 1,
      };
    case 'removed':
      return {
        backgroundColor: '#ffe4e6',
        borderColor: '#e11d48',
        borderWidth: '2px',
        borderStyle: 'dashed',
        opacity: 0.6,
      };
    case 'success':
      return {
        backgroundColor: '#bbf7d0',
        borderColor: '#16a34a',
        borderWidth: '4px',
        borderStyle: 'solid',
        opacity: 1,
      };
    case 'error':
      return {
        backgroundColor: '#fecaca',
        borderColor: '#dc2626',
        borderWidth: '2px',
        borderStyle: 'solid',
        opacity: 1,
      };
    case 'idle':
    default:
      return {
        backgroundColor: '#ffffff',
        borderColor: '#9ca3af',
        borderWidth: '2px',
        borderStyle: 'solid',
        opacity: 1,
      };
  }
};

/**
 * TreeNode component for rendering hierarchical/tree nodes.
 *
 * Handle IDs:
 * - `top` (Target, Position.Top): Incoming edge from parent node.
 * - `left` (Source, Position.Bottom, 25%): Outgoing edge to left child.
 * - `right` (Source, Position.Bottom, 75%): Outgoing edge to right child.
 */
const TreeNode = ({ data }: NodeProps<TreeNodeData>) => {
  const highlightStyle = getHighlightStyle(data.highlight);
  const displayValue =
    data.value !== undefined && data.value !== null ? String(data.value) : '—';

  return (
    <div
      style={{
        width: 60,
        height: 60,
        boxSizing: 'border-box',
        borderRadius: '50%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
        fontFamily: 'sans-serif',
        color: '#1f2937',
        boxShadow: '0 1px 3px rgba(0, 0, 0, 0.1)',
        ...highlightStyle,
      }}
    >
      {/* Top target handle: incoming connection from parent */}
      <Handle
        type="target"
        position={Position.Top}
        id="top"
        style={{
          background: '#64748b',
          width: 8,
          height: 8,
          borderRadius: '50%',
        }}
      />

      {/* Node value */}
      <span
        style={{
          fontSize: '18px',
          fontWeight: 700,
          lineHeight: 1.2,
          userSelect: 'none',
        }}
      >
        {displayValue}
      </span>

      {/* Optional sub-label */}
      {data.label && (
        <span
          style={{
            fontSize: '10px',
            color: '#4b5563',
            marginTop: '2px',
            maxWidth: '48px',
            textAlign: 'center',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            userSelect: 'none',
          }}
        >
          {data.label}
        </span>
      )}

      {/* Bottom-left source handle: outgoing connection to left child */}
      <Handle
        type="source"
        position={Position.Bottom}
        id="left"
        style={{
          left: '25%',
          background: '#64748b',
          width: 8,
          height: 8,
          borderRadius: '50%',
        }}
      />

      {/* Bottom-right source handle: outgoing connection to right child */}
      <Handle
        type="source"
        position={Position.Bottom}
        id="right"
        style={{
          left: '75%',
          background: '#64748b',
          width: 8,
          height: 8,
          borderRadius: '50%',
        }}
      />
    </div>
  );
};

export default memo(TreeNode);
