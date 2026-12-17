// ============================================================================
// Gráfico de Evolução Clínica SVG Nativo Responsivo (Zero dependência de React internals)
// Exibe curvas comparativas com pontos, valores, tooltip interativo e legenda
// para Peso & IMC, Circunferências (cm) e Biomarcadores de Exames.
// ============================================================================

import React, { useState } from 'react';

export interface EvolutionSeriesConfig {
  key: string;
  label: string;
  unit: string;
  color: string;
}

export const EvolutionLineChart: React.FC<{
  data: Array<Record<string, string | number | null | undefined>>;
  series: EvolutionSeriesConfig[];
}> = ({ data, series }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const numericValues: number[] = [];
  for (const row of data) {
    for (const s of series) {
      const v = row[s.key];
      if (typeof v === 'number' && !Number.isNaN(v)) {
        numericValues.push(v);
      }
    }
  }

  if (data.length === 0 || numericValues.length === 0) {
    return (
      <p className="py-10 text-center text-xs text-[#6B5F55] dark:text-[#B8AE9F]">
        Sem dados numéricos suficientes para este indicador ainda.
      </p>
    );
  }

  const rawMin = Math.min(...numericValues);
  const rawMax = Math.max(...numericValues);
  const pad = rawMax === rawMin ? Math.max(2, rawMax * 0.1) : (rawMax - rawMin) * 0.18;
  const minY = Math.max(0, Math.floor((rawMin - pad) * 10) / 10);
  const maxY = Math.ceil((rawMax + pad) * 10) / 10;
  const rangeY = Math.max(1, maxY - minY);

  const width = 640;
  const height = 230;
  const left = 46;
  const right = 24;
  const top = 20;
  const bottom = 36;
  const plotW = width - left - right;
  const plotH = height - top - bottom;

  const getX = (idx: number) =>
    data.length === 1 ? left + plotW / 2 : left + (idx / (data.length - 1)) * plotW;

  const getY = (val: number) => top + plotH - ((val - minY) / rangeY) * plotH;

  const ticksY = [0, 0.33, 0.66, 1].map((t) => Number((minY + rangeY * t).toFixed(1)));

  return (
    <div className="space-y-3">
      {/* Legenda */}
      <div className="flex flex-wrap items-center gap-4 text-xs">
        {series.map((s) => (
          <div key={s.key} className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.color }} />
            <span className="font-medium text-[#1C1816] dark:text-[#F5EFE6]">
              {s.label} ({s.unit})
            </span>
          </div>
        ))}
      </div>

      <div className="relative w-full overflow-hidden rounded-xl bg-[#FAF6F0]/70 dark:bg-[#13110F] p-2">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-56 overflow-visible select-none"
          role="img"
          aria-label="Gráfico de evolução clínica do paciente"
        >
          {/* Linhas horizontais de grade + ticks Y */}
          {ticksY.map((tick) => {
            const y = getY(tick);
            return (
              <g key={tick}>
                <line
                  x1={left}
                  x2={width - right}
                  y1={y}
                  y2={y}
                  stroke="#DDD1C2"
                  strokeOpacity={0.65}
                  strokeDasharray="4 4"
                />
                <text
                  x={left - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-[#6B5F55] dark:fill-[#B8AE9F] text-[11px]"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* Rótulos X (datas) */}
          {data.map((row, idx) => (
            <text
              key={`x-${idx}`}
              x={getX(idx)}
              y={height - 10}
              textAnchor="middle"
              className="fill-[#6B5F55] dark:fill-[#B8AE9F] text-[11px] font-medium"
            >
              {String(row.date ?? '')}
            </text>
          ))}

          {/* Séries de linha e pontos */}
          {series.map((s) => {
            const pts = data
              .map((row, idx) => {
                const v = row[s.key];
                if (typeof v !== 'number' || Number.isNaN(v)) return null;
                return { idx, val: v, x: getX(idx), y: getY(v) };
              })
              .filter(Boolean) as Array<{ idx: number; val: number; x: number; y: number }>;

            if (pts.length === 0) return null;

            const pathD = pts
              .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
              .join(' ');

            return (
              <g key={s.key}>
                {pts.length > 1 && (
                  <path
                    d={pathD}
                    fill="none"
                    stroke={s.color}
                    strokeWidth={2.75}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
                {pts.map((pt) => (
                  <g
                    key={`${s.key}-${pt.idx}`}
                    onMouseEnter={() => setHoveredIdx(pt.idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={hoveredIdx === pt.idx ? 6 : 4.5}
                      fill={s.color}
                      stroke="#FFFFFF"
                      strokeWidth={1.8}
                    />
                    <text
                      x={pt.x}
                      y={pt.y - 9}
                      textAnchor="middle"
                      className="fill-[#1C1816] dark:fill-[#F5EFE6] text-[10.5px] font-semibold"
                    >
                      {pt.val}
                    </text>
                  </g>
                ))}
              </g>
            );
          })}
        </svg>

        {hoveredIdx !== null && data[hoveredIdx] && (
          <div className="mt-1 flex flex-wrap items-center justify-center gap-3 rounded-lg bg-white/90 dark:bg-black/40 px-3 py-1.5 text-xs">
            <span className="font-bold">Data {String(data[hoveredIdx].date)}:</span>
            {series.map((s) => (
              <span key={s.key}>
                {s.label}: <strong>{data[hoveredIdx][s.key] ?? '—'}</strong> {s.unit}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
