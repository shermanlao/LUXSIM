"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocalizedText } from "@/components/AppLangProvider";
import { officialAdminDayLabel, pairOfficialAdminStatus } from "@/lib/official-admin-lang";

type PeriodCounts = { visitors: number; pageViews: number };
type DailyCounts = { date: string; visitors: number; pageViews: number };
type TrafficSummary = {
  timeZone: string;
  todayDate: string;
  today: PeriodCounts;
  last7Days: PeriodCounts;
  last30Days: PeriodCounts;
  daily: DailyCounts[];
};

async function readError(res: Response, fallback: string) {
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  return data.error || fallback;
}

function formatCount(value: number) {
  return value.toLocaleString("en-HK");
}

export function TrafficAdminClient() {
  const { lang, tx } = useLocalizedText();
  const [data, setData] = useState<TrafficSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setError(null);
    const res = await fetch("/api/admin/traffic");
    if (!res.ok) {
      setError(await readError(res, "Failed to load traffic"));
      setLoading(false);
      return;
    }
    setData((await res.json()) as TrafficSummary);
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  if (loading && !data) {
    return <p className="text-[var(--muted)]">{tx("Loading… / 載入中…")}</p>;
  }

  const maxViews = Math.max(1, ...(data?.daily.map((row) => row.pageViews) ?? [1]));
  const periods = data
    ? [
        { key: "today", title: tx("Today / 今天"), note: officialAdminDayLabel(data.todayDate, lang), counts: data.today },
        { key: "7d", title: tx("Last 7 days / 最近 7 天"), note: tx("Including today / 包括今天"), counts: data.last7Days },
        { key: "30d", title: tx("Last 30 days / 最近 30 天"), note: tx("Including today / 包括今天"), counts: data.last30Days },
      ]
    : [];

  return (
    <div>
      <h1 className="display text-4xl mb-2">{tx("Traffic / 流量")}</h1>
      <p className="text-[var(--muted)] mb-6">
        {tx("Visitors and page views for this LUXSIM site. Dates use Hong Kong time (UTC+8). Background API calls, autosave, and static files are not counted. / 此 LUXSIM 網站的訪客與瀏覽次數。日期使用香港時間（UTC+8）。背景 API 呼叫、自動儲存與靜態檔不會計算在內。")}
      </p>
      {error && <p className="text-sm text-red-700 mb-4">{tx(pairOfficialAdminStatus(error))}</p>}

      {data && (
        <>
          <section className="traffic-period-grid mb-6">
            {periods.map((period) => (
              <article key={period.key} className="panel p-5">
                <h2 className="traffic-period__title">{period.title}</h2>
                <p className="traffic-period__note">{period.note}</p>
                <div className="traffic-metric">
                  <p className="traffic-metric__value">{formatCount(period.counts.visitors)}</p>
                  <p className="traffic-metric__label">{tx("Visitors / 訪客")}</p>
                </div>
                <div className="traffic-metric">
                  <p className="traffic-metric__value">{formatCount(period.counts.pageViews)}</p>
                  <p className="traffic-metric__label">{tx("Page views / 瀏覽次數")}</p>
                </div>
              </article>
            ))}
          </section>

          <section className="panel p-5">
            <h2 className="traffic-period__title">{tx("Last 14 days / 最近 14 天")}</h2>
            <p className="text-sm text-[var(--muted)] mb-4">
              {tx("Daily unique visitors and page views, Hong Kong time. / 每日不重複訪客與瀏覽次數，香港時間。")}
            </p>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>{tx("Date / 日期")}</th>
                    <th>{tx("Visitors / 訪客")}</th>
                    <th>{tx("Page views / 瀏覽次數")}</th>
                    <th>{tx("Views / 次數")}</th>
                  </tr>
                </thead>
                <tbody>
                  {[...data.daily].reverse().map((row) => (
                    <tr key={row.date}>
                      <td>{officialAdminDayLabel(row.date, lang)}</td>
                      <td>{formatCount(row.visitors)}</td>
                      <td>{formatCount(row.pageViews)}</td>
                      <td>
                        <span
                          className="traffic-bar"
                          style={{ width: `${Math.round((row.pageViews / maxViews) * 100)}%` }}
                          title={tx(`${formatCount(row.pageViews)} page views / ${formatCount(row.pageViews)} 次瀏覽`)}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
