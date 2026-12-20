"use client";

import { useState, useEffect } from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

interface ChartCardProps {
  title: string;
  tests?: boolean;
  metric: "players" | "leagues" | "games_started" | "games_completed" | "questions";
}

export default function ChartCard({ title, metric, tests }: ChartCardProps) {
  const [data, setData] = useState<Array<{ date: string; value: number }>>([]);
  const [range, setRange] = useState<"7d" | "30d" | "90d" | "all">("30d");
  const [chartType, setChartType] = useState<"total" | "active">("total");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch(
      `/api/admin/timeseries?tests=${Number(tests)}&metric=${metric}&range=${range}&type=${chartType}`
    )
      .then(r => {
        if (r.status === 401 || r.status === 403) window.location.replace(r.status === 401 ? "/" : "/admin");
        if (!r.ok) throw new Error("Chart unavailable");
        return r.json();
      })
      .then((result) => {
        setData(result.data || []);
      })
      .catch((err) => {
        console.error("Failed to fetch chart data:", err);
        setData([]);
      })
      .finally(() => setLoading(false));
  }, [metric, range, chartType, tests]);

  return (
    <div className="bg-[#3a3163] rounded-lg p-6 border border-[#4a3f78]">
      <div className="flex justify-between items-center mb-4">
        <h3 className="text-lg font-semibold text-amber-400">{title}</h3>
        <div className="flex items-center gap-2">
          <div className="flex rounded overflow-hidden border border-[#4a3f78] text-sm">
            <button
              onClick={() => setChartType("total")}
              className={`px-3 py-1 transition-colors ${
                chartType === "total"
                  ? "bg-amber-500 text-[#120f26] font-medium"
                  : "bg-[#120f26] text-[#b9b1d3] hover:text-white"
              }`}
            >
              Total
            </button>
            <button
              onClick={() => setChartType("active")}
              className={`px-3 py-1 transition-colors ${
                chartType === "active"
                  ? "bg-amber-500 text-[#120f26] font-medium"
                  : "bg-[#120f26] text-[#b9b1d3] hover:text-white"
              }`}
            >
              Active
            </button>
          </div>
          <select
            value={range}
            onChange={(e) => setRange(e.target.value as "7d" | "30d" | "90d" | "all")}
            className="px-3 py-1 bg-[#120f26] border border-[#4a3f78] rounded-lg text-white text-sm focus:outline-none focus:border-amber-500"
          >
            <option value="7d">7 Days</option>
            <option value="30d">30 Days</option>
            <option value="90d">90 Days</option>
            <option value="all">All Time</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="h-[200px] flex items-center justify-center">
          <div className="animate-pulse text-[#b9b1d3]">Loading...</div>
        </div>
      ) : data.length === 0 ? (
        <div className="h-[200px] flex items-center justify-center">
          <div className="text-[#8a82a8]">No data available</div>
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={200}>
          <LineChart data={data}>
            <CartesianGrid strokeDasharray="3 3" stroke="#3a3163" />
            <XAxis
              dataKey="date"
              stroke="#b9b1d3"
              tick={{ fontSize: 12 }}
              tickFormatter={(value) => {
                const date = new Date(value);
                if (range === "7d" || range === "30d" || range === "90d") {
                  return `${date.getMonth() + 1}/${date.getDate()}`;
                } else {
                  return `${date.getMonth() + 1}/${date.getFullYear().toString().slice(2)}`;
                }
              }}
            />
            <YAxis stroke="#b9b1d3" tick={{ fontSize: 12 }} allowDecimals={false} />
            <Tooltip
              contentStyle={{
                backgroundColor: "#120f26",
                border: "1px solid #3a3163",
                borderRadius: "8px",
              }}
              labelStyle={{ color: "#b9b1d3" }}
              itemStyle={{ color: "#f2a33a" }}
            />
            <Line
              type="monotone"
              dataKey="value"
              stroke="#f2a33a"
              strokeWidth={2}
              dot={{ fill: "#f2a33a", r: 3 }}
              activeDot={{ r: 5 }}
            />
          </LineChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
