import { motion } from 'motion/react'
import { useId, useMemo, useState } from 'react'
import { sankey, sankeyLinkHorizontal, type SankeyGraph, type SankeyLink, type SankeyNode } from 'd3-sankey'
import { formatMoney } from '@/lib/format'
import { EASE } from '@/lib/cn'
import { useSize } from './useSize'

export interface FlowNode {
  id: string
  label: string
  color: string
}

export interface FlowLink {
  source: string
  target: string
  value: number
}

type N = SankeyNode<FlowNode, object>
type L = SankeyLink<FlowNode, object>

/** Money flow: income sources → budget → where it went. Ribbons pour in left to right. */
export function Sankey({ nodes, links, height = 360 }: { nodes: FlowNode[]; links: FlowLink[]; height?: number }) {
  const [ref, { width }] = useSize()
  const gid = useId().replace(/:/g, '')
  const [hover, setHover] = useState<string | null>(null)

  const graph = useMemo(() => {
    if (!width || !links.length) return null
    const layout = sankey<FlowNode, object>()
      .nodeId((d) => d.id)
      .nodeWidth(10)
      .nodePadding(20)
      .nodeSort(null)
      .extent([
        [1, 8],
        [width - 1, height - 8],
      ])
    return layout({ nodes: nodes.map((n) => ({ ...n })), links: links.map((l) => ({ ...l })) } as SankeyGraph<FlowNode, object>)
  }, [width, height, nodes, links])

  const signature = links.map((l) => `${l.source}${l.target}${l.value}`).join()
  const linkPath = sankeyLinkHorizontal()
  const isLit = (l: L) => !hover || (l.source as N).id === hover || (l.target as N).id === hover

  return (
    <div ref={ref} className="relative w-full" style={{ height }}>
      {graph && (
        <svg width={width} height={height} key={signature}>
          <defs>
            {graph.links.map((l, i) => (
              <linearGradient key={i} id={`${gid}-g${i}`} gradientUnits="userSpaceOnUse" x1={(l.source as N).x1} x2={(l.target as N).x0}>
                <stop offset="0%" stopColor={(l.source as N).color} />
                <stop offset="100%" stopColor={(l.target as N).color} />
              </linearGradient>
            ))}
          </defs>

          {graph.links.map((l, i) => {
            const depth = (l.source as N).depth ?? 0
            return (
              <motion.path
                key={i}
                d={linkPath(l as never) ?? ''}
                fill="none"
                stroke={`url(#${gid}-g${i})`}
                strokeWidth={Math.max(1, l.width ?? 1)}
                initial={{ pathLength: 0, opacity: 0 }}
                animate={{ pathLength: 1, opacity: isLit(l) ? 0.42 : 0.08 }}
                transition={{ pathLength: { duration: 0.9, ease: EASE, delay: 0.25 + depth * 0.55 + i * 0.03 }, opacity: { duration: 0.25, delay: hover === null && !graph ? 0.25 : 0 } }}
              />
            )
          })}

          {graph.nodes.map((n, i) => {
            const h = Math.max(1, (n.y1 ?? 0) - (n.y0 ?? 0))
            const right = (n.x0 ?? 0) > width / 2
            const middle = (n.depth ?? 0) === 1
            return (
              <g key={n.id} onPointerEnter={() => setHover(n.id)} onPointerLeave={() => setHover(null)} className="cursor-default">
                <motion.rect
                  x={n.x0}
                  width={(n.x1 ?? 0) - (n.x0 ?? 0)}
                  rx={2.5}
                  fill={n.color}
                  initial={{ y: (n.y0 ?? 0) + h / 2, height: 0 }}
                  animate={{ y: n.y0, height: h }}
                  transition={{ type: 'spring', stiffness: 160, damping: 22, delay: 0.1 + (n.depth ?? 0) * 0.5 + i * 0.02 }}
                />
                <motion.g initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 + (n.depth ?? 0) * 0.5 }}>
                  {(() => {
                    const lx = middle ? (n.x1 ?? 0) + 8 : right ? (n.x0 ?? 0) - 8 : (n.x1 ?? 0) + 8
                    const ly = ((n.y0 ?? 0) + (n.y1 ?? 0)) / 2
                    const anchor = right && !middle ? 'end' : 'start'
                    const value = formatMoney(n.value ?? 0, { decimals: false })
                    // Thin nodes get a single line so neighbours never collide
                    if (h < 28)
                      return (
                        <text x={lx} y={ly} dy="0.35em" textAnchor={anchor} className="text-[11.5px]">
                          <tspan className="fill-fg font-medium">{n.label}</tspan>
                          <tspan className="money fill-fg-muted font-mono text-[10.5px] tnum" dx={6}>
                            {value}
                          </tspan>
                        </text>
                      )
                    return (
                      <>
                        <text x={lx} y={ly} dy="-0.15em" textAnchor={anchor} className="fill-fg text-[12px] font-medium">
                          {n.label}
                        </text>
                        <text x={lx} y={ly} dy="1.05em" textAnchor={anchor} className="money fill-fg-muted font-mono text-[10.5px] tnum">
                          {value}
                        </text>
                      </>
                    )
                  })()}
                </motion.g>
              </g>
            )
          })}
        </svg>
      )}
    </div>
  )
}
