import React from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { formatINR } from '../utils/geo';
import type { WalletTrendSummary } from '../utils/walletTrend';

interface WalletTrendChartProps {
  trend: WalletTrendSummary;
  title?: string;
  subtitle?: string;
  earningsLabel?: string;
  spendingLabel?: string;
}

function formatCompactInr(value: number): string {
  if (!Number.isFinite(value) || value === 0) return '₹0';
  if (Math.abs(value) >= 100000) return `₹${(value / 100000).toFixed(1)}L`;
  if (Math.abs(value) >= 1000) return `₹${(value / 1000).toFixed(1)}k`;
  return `₹${Math.round(value)}`;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    dataKey?: string;
    value?: number;
    payload?: { label: string; net: number };
  }>;
  earningsLabel: string;
  spendingLabel: string;
}

const TrendTooltip: React.FC<CustomTooltipProps> = ({
  active,
  payload,
  earningsLabel,
  spendingLabel,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const earnings = Number(payload.find((p) => p.dataKey === 'earnings')?.value ?? 0);
  const spending = Number(payload.find((p) => p.dataKey === 'spending')?.value ?? 0);
  const meta = payload[0]?.payload;
  const net = meta?.net ?? earnings - spending;

  return (
    <div className="rounded-xl border border-slate-200/90 dark:border-slate-700/90 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-3 py-2.5 shadow-lg text-xs">
      <div className="font-bold text-slate-800 dark:text-slate-100 mb-1.5">
        {meta?.label || 'Day'}
      </div>
      <div className="space-y-1 font-mono tabular-nums">
        <div className="flex items-center justify-between gap-4 text-emerald-700 dark:text-emerald-400">
          <span className="inline-flex items-center gap-1.5 font-sans font-semibold">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            {earningsLabel}
          </span>
          <span className="font-bold">+{formatINR(earnings)}</span>
        </div>
        <div className="flex items-center justify-between gap-4 text-rose-700 dark:text-rose-400">
          <span className="inline-flex items-center gap-1.5 font-sans font-semibold">
            <span className="w-2 h-2 rounded-full bg-rose-500" />
            {spendingLabel}
          </span>
          <span className="font-bold">-{formatINR(spending)}</span>
        </div>
        <div className="pt-1 mt-1 border-t border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between gap-4 text-slate-700 dark:text-slate-200">
          <span className="font-sans font-medium">Net</span>
          <span className="font-bold">
            {net >= 0 ? '+' : '-'}
            {formatINR(Math.abs(net))}
          </span>
        </div>
      </div>
    </div>
  );
};

export const WalletTrendChart = React.memo<WalletTrendChartProps>(
  ({
    trend,
    title = '7-Day Earnings & Spending',
    subtitle = 'Live daily cash flow across your wallet',
    earningsLabel = 'Earnings',
    spendingLabel = 'Spending',
  }) => {
    const netPositive = trend.netChange >= 0;
    const gradientIdEarn = React.useId().replace(/:/g, '');
    const gradientIdSpend = React.useId().replace(/:/g, '');

    return (
      <section
        data-testid="wallet-7day-trend-chart"
        aria-label={title}
        className="shine-card-3d rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-[0_14px_30px_-20px_rgba(15,23,42,0.3)]"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                  netPositive
                    ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400'
                    : 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400'
                }`}
              >
                {netPositive ? (
                  <TrendingUp className="w-4 h-4" />
                ) : (
                  <TrendingDown className="w-4 h-4" />
                )}
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                  {title}
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {subtitle}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums text-[11px]">
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/70 dark:border-emerald-800/60 px-2.5 py-1 text-emerald-800 dark:text-emerald-300 font-bold">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              {earningsLabel} +{formatINR(trend.totalEarnings)}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200/70 dark:border-rose-800/60 px-2.5 py-1 text-rose-800 dark:text-rose-300 font-bold">
              <span className="w-2 h-2 rounded-full bg-rose-500" />
              {spendingLabel} -{formatINR(trend.totalSpending)}
            </span>
          </div>
        </div>

        <div className="relative h-[195px] sm:h-[220px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={trend.points}
              margin={{ top: 8, right: 10, left: -8, bottom: 0 }}
            >
              <defs>
                <linearGradient id={`earn-${gradientIdEarn}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id={`spend-${gradientIdSpend}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 4"
                vertical={false}
                stroke="rgba(148, 163, 184, 0.25)"
              />
              <XAxis
                dataKey="shortLabel"
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 11, fill: '#64748b' }}
                dy={6}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tickFormatter={formatCompactInr}
                tick={{ fontSize: 11, fill: '#64748b' }}
                width={52}
              />
              <Tooltip
                cursor={{ stroke: 'rgba(99, 102, 241, 0.35)', strokeWidth: 1.5 }}
                content={
                  <TrendTooltip
                    earningsLabel={earningsLabel}
                    spendingLabel={spendingLabel}
                  />
                }
              />
              <Area
                type="monotone"
                dataKey="earnings"
                name={earningsLabel}
                stroke="#10b981"
                strokeWidth={2.5}
                fill={`url(#earn-${gradientIdEarn})`}
                activeDot={{ r: 5, fill: '#10b981', stroke: '#ffffff', strokeWidth: 2 }}
              />
              <Area
                type="monotone"
                dataKey="spending"
                name={spendingLabel}
                stroke="#f43f5e"
                strokeWidth={2.2}
                fill={`url(#spend-${gradientIdSpend})`}
                activeDot={{ r: 5, fill: '#f43f5e', stroke: '#ffffff', strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>

          {!trend.hasActivity && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-white/90 dark:bg-slate-900/90 px-3 py-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 shadow-xs">
                No wallet activity recorded in the last 7 days
              </span>
            </div>
          )}
        </div>
      </section>
    );
  }
);
WalletTrendChart.displayName = 'WalletTrendChart';
