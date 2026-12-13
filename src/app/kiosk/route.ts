import { NextResponse } from 'next/server';
import { GET as getDashboardJson } from '../api/dashboard/route';
import { GET as getSetupJson } from '../api/setup/route';
import pkg from '../../../package.json';

const KIOSK_VERSION = `v${(pkg as { version?: string }).version || '1.0.0'}`;

export const dynamic = 'force-dynamic';

function esc(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtNum(val: unknown): string {
  const n = Number(val ?? 0);
  if (!Number.isFinite(n)) return '0';
  return Math.round(n).toLocaleString('en-US');
}

function fmtTime(iso: unknown): string {
  if (!iso || typeof iso !== 'string') return 'Never';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return 'Never';
  return d.toLocaleString('en-US', {
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function buildSparklineSvg(history: any[]): string {
  const safeHistory = Array.isArray(history) && history.length === 7
    ? history
    : [0, 1, 2, 3, 4, 5, 6].map(() => ({ weight: null }));

  const validWeights = safeHistory.filter(
    (d: any) => typeof d.weight === 'number' && d.weight > 0
  );

  const svgW = 700;
  const svgH = 30;
  const padY = 4;
  const usableH = svgH - padY * 2;

  let minW = validWeights.length > 0 ? Math.min(...validWeights.map((d: any) => d.weight)) : 0;
  let maxW = validWeights.length > 0 ? Math.max(...validWeights.map((d: any) => d.weight)) : 1;
  if (minW === maxW) {
    minW -= 1;
    maxW += 1;
  }
  const range = maxW - minW;

  const coords = safeHistory.map((d: any, idx: number) => {
    const x = ((idx + 0.5) / 7) * svgW;
    if (d.weight === null || d.weight === undefined || d.weight <= 0) {
      return { x, y: null };
    }
    const y = padY + (1 - (d.weight - minW) / range) * usableH;
    return { x, y };
  });

  const recorded = coords.filter((c) => c.y !== null) as { x: number; y: number }[];
  let linePath = '';
  let areaPath = '';

  if (recorded.length === 1) {
    const pt = recorded[0];
    linePath = `M ${pt.x - 35} ${pt.y} L ${pt.x + 35} ${pt.y}`;
    areaPath = `M ${pt.x - 35} ${pt.y} L ${pt.x + 35} ${pt.y} L ${pt.x + 35} ${svgH} L ${pt.x - 35} ${svgH} Z`;
  } else if (recorded.length > 1) {
    linePath = `M ${recorded[0].x} ${recorded[0].y}`;
    for (let i = 1; i < recorded.length; i++) {
      const prev = recorded[i - 1];
      const curr = recorded[i];
      const cpX = (prev.x + curr.x) / 2;
      linePath += ` C ${cpX} ${prev.y}, ${cpX} ${curr.y}, ${curr.x} ${curr.y}`;
    }
    const first = recorded[0];
    const last = recorded[recorded.length - 1];
    areaPath = `${linePath} L ${last.x} ${svgH} L ${first.x} ${svgH} Z`;
  }

  const x1 = ((0.5 / 7) * svgW).toFixed(2);
  const x2 = ((6.5 / 7) * svgW).toFixed(2);

  const dots = coords
    .map((c) =>
      c.y !== null
        ? `<circle cx="${c.x.toFixed(2)}" cy="${c.y.toFixed(2)}" r="4" fill="#ffffff" stroke="#0d9488" stroke-width="2" />`
        : `<circle cx="${c.x.toFixed(2)}" cy="${svgH}" r="2.2" fill="rgba(0,0,0,0.28)" />`
    )
    .join('');

  return `
    <svg viewBox="0 0 ${svgW} ${svgH + 4}" preserveAspectRatio="none" class="spark-svg">
      <defs>
        <linearGradient id="kioskWeightGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#2dd4bf" stop-opacity="0.45" />
          <stop offset="100%" stop-color="#2dd4bf" stop-opacity="0.0" />
        </linearGradient>
      </defs>
      <line x1="${x1}" y1="${svgH}" x2="${x2}" y2="${svgH}" stroke="rgba(0,0,0,0.2)" stroke-width="1.5" stroke-dasharray="4 4" />
      ${areaPath ? `<path d="${areaPath}" fill="url(#kioskWeightGrad)" />` : ''}
      ${linePath ? `<path d="${linePath}" fill="none" stroke="#2dd4bf" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />` : ''}
      ${dots}
    </svg>
  `;
}

function renderHudInner(data: any): string {
  const vitals = data?.vitals || {};
  const steps = vitals.steps || {};
  const consistency = data?.consistency || {};
  const recovery = data?.recovery || {};
  const measurements = Array.isArray(data?.measurements) ? data.measurements : [];
  const lastSynced = data?.lastSynced || {};

  // Weight trend badge
  let trendHtml = `<span class="trend-pill trend-muted">WEIGH DAILY TO UNLOCK TREND</span>`;
  if (vitals.weightTrend) {
    const trendVal = parseFloat(vitals.weightTrend);
    const arrow = trendVal < 0 ? '&#8595;' : trendVal > 0 ? '&#8593;' : '-';
    const cls = trendVal < 0 ? 'trend-good' : trendVal > 0 ? 'trend-bad' : 'trend-neutral';
    trendHtml = `<span class="trend-pill ${cls}">${arrow} ${Math.abs(trendVal).toFixed(1)} LBS vs Last Wk</span>`;
  }

  // 7 Step Goal Vessels
  const stepsByDay = Array.isArray(vitals.stepsByDay) ? vitals.stepsByDay : [];
  const vesselsHtml = stepsByDay
    .map((d: any) => {
      const isGoalMet = Boolean(d.completed);
      const pct = Math.min(100, Math.max(0, Number(d.percent) || 0));
      const circleClass = isGoalMet ? 'vessel-met' : pct > 0 ? 'vessel-active' : 'vessel-empty';
      const fillClass = isGoalMet ? 'vessel-fill-met' : 'vessel-fill-progress';
      const labelClass = isGoalMet ? 'vessel-day-met' : pct > 0 ? 'vessel-day-active' : 'vessel-day-empty';
      return `
        <div class="vessel-col">
          <div class="vessel-circle ${circleClass}">
            <div class="vessel-fill ${fillClass}" style="height:${pct}%;"></div>
            ${isGoalMet ? '<span class="vessel-check">&#10003;</span>' : ''}
          </div>
          <div class="vessel-day ${labelClass}">${esc(d.day)}</div>
        </div>
      `;
    })
    .join('');

  // Bottom step deltas
  const dailyDiff = Number(steps.dailyAvgDifference ?? 0);
  const weekDiff = Number(steps.difference ?? 0);
  const dailyDiffStr = `${dailyDiff > 0 ? '+' : ''}${fmtNum(dailyDiff)} vs Last Wk (${fmtNum(steps.lastWeekDailyAvg)})`;
  const weekDiffStr = `${weekDiff > 0 ? '+' : ''}${fmtNum(weekDiff)} vs Last Wk (${fmtNum(steps.lastWeekTotalSteps)})`;

  // Consistency strength battle map
  const strengthDays = Array.isArray(consistency.strengthDays)
    ? consistency.strengthDays
    : [false, false, false, false, false, false, false];
  const dayLetters = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  const strengthBarsHtml = dayLetters
    .map((letter, idx) => {
      const done = Boolean(strengthDays[idx]);
      return `
        <div class="str-col">
          <div class="str-bar ${done ? 'str-done' : 'str-miss'}"></div>
          <div class="str-day">${letter}</div>
        </div>
      `;
    })
    .join('');

  // Sleep chart
  const sleepList = Array.isArray(recovery.sleepData) ? recovery.sleepData : [];
  const avgNum = parseFloat(recovery.sevenDayAvg) || 0;
  const maxScale = Math.max(
    8,
    ...sleepList.map((d: any) => (Number(d.hours) || 0) * 1.15),
    avgNum * 1.15
  );
  const avgPct = avgNum > 0 ? ((avgNum / maxScale) * 100).toFixed(2) : '0';

  const sleepBarsHtml = sleepList
    .map((d: any) => {
      const hours = Number(d.hours) || 0;
      const hasSleep = hours > 0;
      const isManual = Boolean(d.isManual);
      const barPct = hasSleep ? ((hours / maxScale) * 100).toFixed(2) : '0';
      return `
        <div class="sleep-col">
          ${
            hasSleep
              ? `<div class="sleep-bar ${isManual ? 'sleep-bar-manual' : 'sleep-bar-auto'}" style="height:${barPct}%;">
                   ${isManual ? '<span class="sleep-manual-mark">&#9998;</span>' : ''}
                   <span class="sleep-val ${isManual ? 'sleep-val-manual' : ''}">${esc(hours)}</span>
                 </div>`
              : `<div class="sleep-bar-empty"></div>`
          }
        </div>
      `;
    })
    .join('');

  const sleepDaysHtml = sleepList
    .map((d: any) => {
      const isManual = Boolean(d.isManual);
      return `
        <div class="sleep-day-col">
          <span class="sleep-day-txt ${isManual ? 'sleep-day-manual' : ''}">${esc(d.day)}</span>
          ${isManual ? '<span class="sleep-manual-dot"></span>' : ''}
        </div>
      `;
    })
    .join('');

  // Measurements rows
  const measRowsHtml = measurements
    .map((row: any) => {
      const pct = Math.min(100, Math.max(0, Number(row.progressPercent) || 0));
      return `
        <div class="meas-card">
          <div class="meas-row">
            <div class="meas-cell meas-border">${esc(row.name)}</div>
            <div class="meas-cell meas-border">${esc(row.current || '-')}</div>
            <div class="meas-cell meas-border">${esc(row.goal || '-')}</div>
            <div class="meas-cell">${esc(row.diff)}</div>
          </div>
          <div class="meas-track">
            <div class="meas-fill" style="width:${pct}%;"></div>
          </div>
        </div>
      `;
    })
    .join('');

  const updatedNow = new Date().toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });

  return `
    <div class="hud-board">
      <!-- TOP ROW -->
      <div class="hud-row hud-row-top">
        <!-- TOP LEFT: VITALS -->
        <div class="quad quad-vitals">
          <div class="vitals-top">
            <div class="q-title">Vitals</div>
            <div class="hero-weight">${esc(vitals.weightLbs ?? 0)} LBS</div>
            <div class="spark-wrap">
              ${buildSparklineSvg(vitals.weightHistory)}
            </div>
            <div class="trend-row">
              ${trendHtml}
              <span class="avg-wt">7D Avg: ${esc(vitals.weightSevenDayAvg || vitals.weightLbs || 0)} lbs</span>
            </div>
          </div>

          <div class="vessels-wrap">
            ${vesselsHtml}
          </div>

          <div class="steps-grid">
            <div class="step-tile">
              <div class="step-label">Today's Steps</div>
              <div class="step-num">${fmtNum(steps.todaySteps)}</div>
            </div>
            <div class="step-tile step-tile-mid">
              <div class="step-label">Avg Daily Steps</div>
              <div class="step-num">${fmtNum(steps.thisWeekDailyAvg)}<span class="step-unit">/d</span></div>
              <div class="step-delta ${dailyDiff >= 0 ? 'delta-pos' : 'delta-neg'}">${esc(dailyDiffStr)}</div>
            </div>
            <div class="step-tile">
              <div class="step-label">This Week's Steps</div>
              <div class="step-num">${fmtNum(steps.thisWeekTotalSteps)}</div>
              <div class="step-delta ${weekDiff >= 0 ? 'delta-pos' : 'delta-neg'}">${esc(weekDiffStr)}</div>
            </div>
          </div>
        </div>

        <div class="v-divider"></div>

        <!-- TOP RIGHT: CONSISTENCY TRACKER -->
        <div class="quad quad-consistency">
          <div class="cons-top">
            <div class="q-title q-title-lg">Consistency Tracker</div>
            <div class="cons-line">STRENGTH: ${esc(consistency.strengthSessions ?? 0)} / ${esc(consistency.strengthTarget ?? 4)} SESSIONS</div>
            <div class="cons-line cons-burn">WKLY DAILY BURN: ${fmtNum(consistency.dailyBurnAvg)} KCALS</div>
          </div>

          <div class="str-map">
            ${strengthBarsHtml}
          </div>

          <div class="cardio-row">
            <div class="cardio-tile">
              <div class="cardio-label">Cardio Sessions</div>
              <div class="cardio-num">${esc(consistency.cardioSessions ?? 0)}</div>
            </div>
            <div class="cardio-tile cardio-mid">
              <div class="cardio-label">Cardio Minutes</div>
              <div class="cardio-num">${esc(consistency.cardioMinutes ?? 0)}</div>
            </div>
            <div class="cardio-tile">
              <div class="cardio-label">Cardio Avg HR</div>
              <div class="cardio-num">${consistency.heartRateAvg ? Math.round(consistency.heartRateAvg) : '-'}</div>
            </div>
          </div>
        </div>
      </div>

      <div class="h-divider"></div>

      <!-- BOTTOM ROW -->
      <div class="hud-row hud-row-bottom">
        <!-- BOTTOM LEFT: RECHARGE & SLEEP -->
        <div class="quad quad-sleep">
          <div class="sleep-top">
            <div class="q-title">Recharge &amp; Sleep</div>
            <div class="sleep-sub">LAST NIGHT</div>
            <div class="sleep-hero">${esc(recovery.sleepHours ?? 0)} HRS</div>
            <div class="sleep-avg-txt">7D AVG: ${esc(recovery.sevenDayAvg ?? '0.0')} HRS</div>
          </div>

          <div class="sleep-chart-section">
            <div class="sleep-chart-box">
              ${
                avgNum > 0
                  ? `<div class="sleep-avg-line" style="bottom:${avgPct}%;">
                       <span class="sleep-avg-badge">AVG: ${avgNum.toFixed(1)} HRS</span>
                     </div>`
                  : ''
              }
              ${sleepBarsHtml}
            </div>
            <div class="sleep-days-row">
              ${sleepDaysHtml}
            </div>
          </div>
        </div>

        <div class="v-divider"></div>

        <!-- BOTTOM RIGHT: THICC BOY MEASUREMENTS -->
        <div class="quad quad-meas">
          <div class="meas-top">
            <div class="q-title q-title-lg">Thicc Boy Measurements</div>
          </div>

          <div class="meas-body">
            <div class="meas-table">
              <div class="meas-hdr">
                <div class="meas-hdr-cell"></div>
                <div class="meas-hdr-cell">Current</div>
                <div class="meas-hdr-cell">Goal</div>
                <div class="meas-hdr-cell">to Goal</div>
              </div>
              ${measRowsHtml}
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="status-bar" onclick="if(window.kioskRefreshNow){window.kioskRefreshNow();}">
      <div class="status-left">
        <span>Apple Health: <b>${esc(fmtTime(lastSynced.appleHealth))}</b></span>
        <span class="status-sep">|</span>
        <span>Withings: <b>${esc(fmtTime(lastSynced.withingsLastDataAt || lastSynced.withings))}</b></span>
      </div>
      <div class="status-right">
        <span class="live-dot"></span>
        <span>Kiosk ${esc(KIOSK_VERSION)} &bull; Updated ${esc(updatedNow)}</span>
        <span class="status-sep">|</span>
        <a href="/?full=1" class="status-link" onclick="event.stopPropagation();">Interactive HUD</a>
      </div>
    </div>
  `;
}

function renderFullHtml(innerHtml: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>HealthHUD Kiosk</title>
  <noscript><meta http-equiv="refresh" content="60" /></noscript>
  <style>
    * { box-sizing: border-box; -webkit-box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      overflow: hidden;
      background-color: #111827;
      color: #ffffff;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    #hud-root {
      display: -webkit-box;
      display: -webkit-flex;
      display: flex;
      -webkit-box-orient: vertical;
      -webkit-flex-direction: column;
      flex-direction: column;
      width: 100%;
      height: 100vh;
      height: 100%;
      padding: 8px 10px 4px 10px;
      background-color: #111827;
    }
    .hud-board {
      -webkit-box-flex: 1;
      -webkit-flex: 1 1 auto;
      flex: 1 1 auto;
      display: -webkit-box;
      display: -webkit-flex;
      display: flex;
      -webkit-box-orient: vertical;
      -webkit-flex-direction: column;
      flex-direction: column;
      border: 6px solid #374151;
      background-color: #374151;
      min-height: 0;
      overflow: hidden;
    }
    .hud-row {
      -webkit-box-flex: 1;
      -webkit-flex: 1 1 0%;
      flex: 1 1 0%;
      display: -webkit-box;
      display: -webkit-flex;
      display: flex;
      -webkit-box-orient: horizontal;
      -webkit-flex-direction: row;
      flex-direction: row;
      min-height: 0;
      overflow: hidden;
    }
    .h-divider {
      height: 6px;
      background-color: #374151;
      -webkit-flex: 0 0 6px;
      flex: 0 0 6px;
    }
    .v-divider {
      width: 6px;
      background-color: #374151;
      -webkit-flex: 0 0 6px;
      flex: 0 0 6px;
    }
    .quad {
      -webkit-box-flex: 1;
      -webkit-flex: 1 1 0%;
      flex: 1 1 0%;
      min-width: 0;
      min-height: 0;
      display: -webkit-box;
      display: -webkit-flex;
      display: flex;
      -webkit-box-orient: vertical;
      -webkit-flex-direction: column;
      flex-direction: column;
      -webkit-box-pack: justify;
      -webkit-justify-content: space-between;
      justify-content: space-between;
      padding: 10px 14px 8px 14px;
      overflow: hidden;
      text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.22);
    }
    .quad-vitals { background-color: #ef9c3f; }
    .quad-consistency { background-color: #d99596; }
    .quad-sleep { background-color: #7a9e64; }
    .quad-meas { background-color: #75a3ed; }

    .q-title {
      font-size: 17px;
      font-weight: 700;
      text-align: center;
      line-height: 1.15;
    }
    .q-title-lg {
      font-size: 20px;
      margin-bottom: 4px;
    }

    /* VITALS */
    .vitals-top { text-align: center; }
    .hero-weight {
      font-size: 36px;
      font-weight: 900;
      line-height: 1;
      letter-spacing: -0.5px;
      margin-top: 1px;
    }
    .spark-wrap {
      width: 100%;
      padding: 1px 6px 0 6px;
    }
    .spark-svg {
      width: 100%;
      height: 24px;
      display: block;
      overflow: visible;
    }
    .trend-row {
      margin-top: 2px;
      font-size: 12px;
      line-height: 1.2;
    }
    .trend-pill {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 4px;
      background-color: rgba(0, 0, 0, 0.45);
      font-weight: 800;
      font-size: 11.5px;
      letter-spacing: 0.3px;
      margin-right: 6px;
    }
    .trend-good { color: #4ade80; }
    .trend-bad { color: #f87171; }
    .trend-neutral { color: #d1d5db; }
    .trend-muted { color: rgba(255, 255, 255, 0.75); font-style: italic; }
    .avg-wt {
      font-size: 12.5px;
      font-weight: 700;
      color: #fff7ed;
    }

    .vessels-wrap {
      display: -webkit-box;
      display: -webkit-flex;
      display: flex;
      -webkit-flex-direction: row;
      flex-direction: row;
      -webkit-justify-content: space-around;
      justify-content: space-around;
      border-top: 1px solid rgba(154, 52, 18, 0.3);
      padding: 4px 4px 1px 4px;
    }
    .vessel-col {
      -webkit-flex: 1 1 0%;
      flex: 1 1 0%;
      text-align: center;
    }
    .vessel-circle {
      position: relative;
      width: 23px;
      height: 23px;
      margin: 0 auto;
      border-radius: 50%;
      overflow: hidden;
      display: -webkit-box;
      display: -webkit-flex;
      display: flex;
      -webkit-align-items: center;
      align-items: center;
      -webkit-justify-content: center;
      justify-content: center;
    }
    .vessel-met {
      border: 2px solid #4ade80;
      background-color: rgba(0, 0, 0, 0.6);
      box-shadow: 0 0 10px #4ade80;
    }
    .vessel-active {
      border: 2px solid rgba(254, 215, 170, 0.55);
      background-color: rgba(0, 0, 0, 0.4);
    }
    .vessel-empty {
      border: 2px solid rgba(0, 0, 0, 0.3);
      background-color: rgba(0, 0, 0, 0.25);
    }
    .vessel-fill {
      position: absolute;
      bottom: 0;
      left: 0;
      right: 0;
    }
    .vessel-fill-met {
      background: linear-gradient(to top, #22c55e, #34d399);
    }
    .vessel-fill-progress {
      background: linear-gradient(to top, rgba(245, 158, 11, 0.92), rgba(253, 224, 71, 0.92));
    }
    .vessel-check {
      position: relative;
      z-index: 2;
      font-size: 11px;
      font-weight: 900;
      color: #000000;
      text-shadow: none;
    }
    .vessel-day {
      font-size: 10px;
      font-weight: 700;
      margin-top: 2px;
    }
    .vessel-day-met { color: #86efac; }
    .vessel-day-active { color: #ffffff; }
    .vessel-day-empty { color: rgba(254, 215, 170, 0.65); }

    .steps-grid {
      display: -webkit-box;
      display: -webkit-flex;
      display: flex;
      -webkit-flex-direction: row;
      flex-direction: row;
      border-top: 1px solid rgba(154, 52, 18, 0.38);
      padding-top: 5px;
      padding-bottom: 2px;
      text-align: center;
    }
    .step-tile {
      -webkit-flex: 1 1 0%;
      flex: 1 1 0%;
      padding: 0 4px;
    }
    .step-tile-mid {
      border-left: 1px solid rgba(154, 52, 18, 0.45);
      border-right: 1px solid rgba(154, 52, 18, 0.45);
    }
    .step-label {
      font-size: 13px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      color: #ffffff;
      text-shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
      margin-bottom: 2px;
    }
    .step-num {
      font-size: 29px;
      font-weight: 900;
      line-height: 1.05;
      color: #ffffff;
      text-shadow: 0 1px 3px rgba(0, 0, 0, 0.38);
    }
    .step-unit {
      font-size: 14px;
      font-weight: 700;
      opacity: 0.94;
      margin-left: 2px;
    }
    .step-delta {
      display: inline-block;
      font-size: 12.5px;
      font-weight: 800;
      line-height: 1.2;
      margin-top: 3px;
      padding: 2px 6px;
      border-radius: 4px;
      background-color: rgba(0, 0, 0, 0.38);
      text-shadow: none;
    }
    .delta-pos { color: #86efac; }
    .delta-neg { color: #fecaca; }

    /* CONSISTENCY */
    .cons-top { text-align: center; padding-top: 2px; }
    .cons-line {
      font-size: 19px;
      letter-spacing: 0.5px;
      margin-top: 6px;
      font-weight: 700;
    }
    .cons-burn { font-weight: 900; }
    .str-map {
      display: -webkit-box;
      display: -webkit-flex;
      display: flex;
      -webkit-flex-direction: row;
      flex-direction: row;
      padding: 0 8px;
    }
    .str-col {
      -webkit-flex: 1 1 0%;
      flex: 1 1 0%;
      margin: 0 3px;
      text-align: center;
    }
    .str-bar {
      height: 12px;
      border-radius: 3px;
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.3);
      margin-bottom: 4px;
    }
    .str-done { background-color: #4ade80; }
    .str-miss { background-color: #ef4444; }
    .str-day {
      font-size: 13px;
      font-weight: 700;
      opacity: 0.95;
    }
    .cardio-row {
      display: -webkit-box;
      display: -webkit-flex;
      display: flex;
      -webkit-flex-direction: row;
      flex-direction: row;
      text-align: center;
      border-top: 1px solid rgba(51, 51, 51, 0.25);
      padding-top: 8px;
      padding-bottom: 4px;
    }
    .cardio-tile {
      -webkit-flex: 1 1 0%;
      flex: 1 1 0%;
      padding: 0 4px;
    }
    .cardio-mid {
      border-left: 1px solid rgba(51, 51, 51, 0.38);
      border-right: 1px solid rgba(51, 51, 51, 0.38);
    }
    .cardio-label {
      font-size: 16px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      color: #ffffff;
      text-shadow: 0 1px 2px rgba(0, 0, 0, 0.38);
      margin-bottom: 4px;
    }
    .cardio-num {
      font-size: 46px;
      font-weight: 900;
      line-height: 1;
      text-shadow: 0 1px 3px rgba(0, 0, 0, 0.35);
    }

    /* SLEEP */
    .sleep-top { text-align: center; }
    .sleep-sub {
      font-size: 10px;
      letter-spacing: 0.8px;
      color: #bbf7d0;
      margin-top: 2px;
    }
    .sleep-hero {
      font-size: 38px;
      font-weight: 800;
      line-height: 1.05;
      margin-top: 2px;
    }
    .sleep-avg-txt {
      font-size: 13px;
      font-weight: 600;
      margin-top: 2px;
    }
    .sleep-chart-section {
      display: -webkit-box;
      display: -webkit-flex;
      display: flex;
      -webkit-box-orient: vertical;
      -webkit-flex-direction: column;
      flex-direction: column;
      -webkit-box-flex: 1;
      -webkit-flex: 1 1 auto;
      flex: 1 1 auto;
      -webkit-justify-content: flex-end;
      justify-content: flex-end;
      min-height: 0;
      padding-top: 6px;
    }
    .sleep-chart-box {
      position: relative;
      width: 100%;
      height: 100px;
      border-bottom: 2px solid rgba(255, 255, 255, 0.45);
      display: -webkit-box;
      display: -webkit-flex;
      display: flex;
      -webkit-flex-direction: row;
      flex-direction: row;
      -webkit-align-items: stretch;
      align-items: stretch;
      padding: 0 4px;
    }
    .sleep-avg-line {
      position: absolute;
      left: 0;
      right: 0;
      height: 0;
      border-top: 2px dashed rgba(255, 255, 255, 0.9);
      z-index: 20;
      pointer-events: none;
    }
    .sleep-avg-badge {
      position: absolute;
      left: 4px;
      top: 0;
      -webkit-transform: translateY(-50%);
      transform: translateY(-50%);
      background-color: rgba(5, 46, 22, 0.95);
      border: 1px solid rgba(255, 255, 255, 0.78);
      color: #ffffff;
      font-size: 9px;
      font-weight: 900;
      line-height: 1;
      padding: 3px 6px;
      border-radius: 4px;
      white-space: nowrap;
      text-shadow: none;
    }
    .sleep-col {
      position: relative;
      -webkit-flex: 1 1 0%;
      flex: 1 1 0%;
      height: 100%;
      margin: 0 3px;
    }
    .sleep-bar {
      position: absolute;
      bottom: 0;
      left: 0;
      right: 0;
      border-radius: 3px 3px 0 0;
      display: -webkit-box;
      display: -webkit-flex;
      display: flex;
      -webkit-align-items: flex-end;
      align-items: flex-end;
      -webkit-justify-content: center;
      justify-content: center;
      padding-bottom: 3px;
    }
    .sleep-bar-auto {
      background-color: #000000;
    }
    .sleep-bar-manual {
      background: repeating-linear-gradient(135deg, #090e17 0px, #090e17 5px, #1e293b 5px, #1e293b 10px);
      border-top: 2px solid #38bdf8;
    }
    .sleep-manual-mark {
      position: absolute;
      top: -6px;
      right: 1px;
      font-size: 9px;
      font-weight: 900;
      color: #7dd3fc;
    }
    .sleep-val {
      font-size: 11px;
      font-weight: 700;
      color: #ffffff;
    }
    .sleep-val-manual { color: #e0f2fe; }
    .sleep-bar-empty {
      position: absolute;
      bottom: 0;
      left: 0;
      right: 0;
      height: 5px;
      background-color: rgba(0, 0, 0, 0.25);
      border-radius: 2px;
    }
    .sleep-days-row {
      display: -webkit-box;
      display: -webkit-flex;
      display: flex;
      -webkit-flex-direction: row;
      flex-direction: row;
      padding: 4px 4px 0 4px;
    }
    .sleep-day-col {
      -webkit-flex: 1 1 0%;
      flex: 1 1 0%;
      text-align: center;
    }
    .sleep-day-txt {
      font-size: 11px;
      font-weight: 700;
      opacity: 0.88;
      display: block;
    }
    .sleep-day-manual { color: #bae6fd; opacity: 1; }
    .sleep-manual-dot {
      display: block;
      width: 5px;
      height: 5px;
      border-radius: 50%;
      background-color: #38bdf8;
      margin: 2px auto 0 auto;
    }

    /* MEASUREMENTS */
    .meas-top { text-align: center; }
    .meas-body {
      -webkit-box-flex: 1;
      -webkit-flex: 1 1 auto;
      flex: 1 1 auto;
      display: -webkit-box;
      display: -webkit-flex;
      display: flex;
      -webkit-box-orient: vertical;
      -webkit-flex-direction: column;
      flex-direction: column;
      -webkit-box-pack: center;
      -webkit-justify-content: center;
      justify-content: center;
      -webkit-align-items: center;
      align-items: center;
      width: 100%;
    }
    .meas-table {
      width: 96%;
      max-width: 560px;
      margin: 0 auto;
    }
    .meas-hdr {
      display: -webkit-box;
      display: -webkit-flex;
      display: flex;
      -webkit-flex-direction: row;
      flex-direction: row;
      margin-bottom: 6px;
      text-align: center;
    }
    .meas-hdr-cell {
      -webkit-flex: 1 1 0%;
      flex: 1 1 0%;
      font-size: 13px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: #eff6ff;
    }
    .meas-card {
      border: 2px solid #000000;
      background-color: #75a3ed;
      box-shadow: 2px 2px 0 rgba(0, 0, 0, 0.32);
      margin-bottom: 10px;
    }
    .meas-card:last-child {
      margin-bottom: 0;
    }
    .meas-row {
      display: -webkit-box;
      display: -webkit-flex;
      display: flex;
      -webkit-flex-direction: row;
      flex-direction: row;
    }
    .meas-cell {
      -webkit-flex: 1 1 0%;
      flex: 1 1 0%;
      padding: 8px 6px;
      text-align: center;
      font-size: 19px;
      font-weight: 900;
      color: #ffffff;
    }
    .meas-border {
      border-right: 2px solid #000000;
    }
    .meas-track {
      width: 100%;
      height: 10px;
      background-color: #1e3a8a;
      border-top: 2px solid #000000;
      overflow: hidden;
    }
    .meas-fill {
      height: 100%;
      background-color: #4ade80;
      border-right: 2px solid #000000;
    }

    /* BOTTOM STATUS STRIP */
    .status-bar {
      -webkit-flex: 0 0 24px;
      flex: 0 0 24px;
      display: -webkit-box;
      display: -webkit-flex;
      display: flex;
      -webkit-flex-direction: row;
      flex-direction: row;
      -webkit-justify-content: space-between;
      justify-content: space-between;
      -webkit-align-items: center;
      align-items: center;
      padding: 4px 4px 0 4px;
      font-size: 11px;
      color: #9ca3af;
      cursor: pointer;
    }
    .status-bar b { color: #d1d5db; font-weight: 600; }
    .status-sep { margin: 0 6px; color: #4b5563; }
    .live-dot {
      display: inline-block;
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background-color: #4ade80;
      margin-right: 5px;
      vertical-align: middle;
    }
    .status-link {
      color: #93c5fd;
      text-decoration: none;
      font-weight: 600;
    }

    /* Larger Fire HD 10 / 1080p screens */
    @media (min-height: 740px) {
      .quad { padding: 14px 20px 10px 20px; }
      .q-title { font-size: 20px; }
      .q-title-lg { font-size: 24px; }
      .hero-weight { font-size: 48px; }
      .spark-svg { height: 30px; }
      .vessel-circle { width: 28px; height: 28px; }
      .step-label { font-size: 15px; }
      .step-num { font-size: 34px; }
      .step-unit { font-size: 16px; }
      .step-delta { font-size: 14px; padding: 2px 7px; }
      .cons-line { font-size: 23px; margin-top: 8px; }
      .cardio-label { font-size: 18px; }
      .cardio-num { font-size: 54px; }
      .sleep-hero { font-size: 48px; }
      .sleep-chart-box { height: 135px; }
      .meas-hdr-cell { font-size: 15px; }
      .meas-cell { padding: 11px 8px; font-size: 23px; }
      .meas-card { margin-bottom: 12px; }
      .meas-track { height: 12px; }
    }

    /* Compact Fire 7 / DPR-scaled Fire HD (<= 620px CSS height) */
    @media (max-height: 620px) {
      .quad { padding: 5px 10px 4px 10px; }
      .q-title { font-size: 15px; }
      .q-title-lg { font-size: 18px; }
      .hero-weight { font-size: 30px; }
      .spark-svg { height: 18px; }
      .vessels-wrap { padding: 2px 4px 1px 4px; }
      .vessel-circle { width: 20px; height: 20px; }
      .vessel-day { font-size: 9.5px; }
      .step-label { font-size: 12px; }
      .step-num { font-size: 25px; }
      .step-unit { font-size: 13px; }
      .step-delta { font-size: 11.5px; padding: 1px 5px; }
      .cons-line { font-size: 16px; margin-top: 4px; }
      .cardio-row { padding-top: 6px; }
      .cardio-label { font-size: 14px; }
      .cardio-num { font-size: 40px; }
      .sleep-hero { font-size: 32px; }
      .sleep-chart-box { height: 82px; }
      .meas-hdr-cell { font-size: 12px; }
      .meas-cell { padding: 7px 4px; font-size: 17px; }
      .meas-card { margin-bottom: 7px; }
      .meas-track { height: 9px; }
    }
  </style>
</head>
<body>
  <div id="hud-root">${innerHtml}</div>

  <!-- Pure ES5 auto-refresh (compatible with Fire OS 5/6/7/8 and Chromium 45+) -->
  <script>
    (function () {
      var refreshCount = 0;
      var inFlight = false;

      function refreshKiosk() {
        if (inFlight) return;
        refreshCount += 1;
        // Full reload every 6 hours (360 cycles) to keep low-RAM tablets fresh
        if (refreshCount >= 360) {
          window.location.reload();
          return;
        }
        inFlight = true;
        try {
          var xhr = new XMLHttpRequest();
          xhr.open('GET', '/kiosk?partial=1&t=' + new Date().getTime(), true);
          xhr.timeout = 15000;
          xhr.onreadystatechange = function () {
            if (xhr.readyState === 4) {
              inFlight = false;
              if (xhr.status === 200 && xhr.responseText && xhr.responseText.indexOf('hud-board') !== -1) {
                var root = document.getElementById('hud-root');
                if (root) root.innerHTML = xhr.responseText;
              }
            }
          };
          xhr.onerror = function () { inFlight = false; };
          xhr.ontimeout = function () { inFlight = false; };
          xhr.send();
        } catch (e) {
          inFlight = false;
        }
      }

      window.kioskRefreshNow = refreshKiosk;
      setInterval(refreshKiosk, 60000);
    })();
  </script>
</body>
</html>`;
}

function renderSetupNoticeHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="refresh" content="30" />
  <title>HealthHUD Kiosk Setup</title>
  <style>
    body {
      margin: 0;
      background: #111827;
      color: #ffffff;
      font-family: Arial, Helvetica, sans-serif;
      display: -webkit-box;
      display: -webkit-flex;
      display: flex;
      -webkit-align-items: center;
      align-items: center;
      -webkit-justify-content: center;
      justify-content: center;
      min-height: 100vh;
      text-align: center;
      padding: 24px;
    }
    .box {
      max-width: 520px;
      background: #1f2937;
      border: 2px solid #374151;
      border-radius: 10px;
      padding: 28px;
    }
    h1 { margin: 0 0 10px 0; font-size: 26px; color: #ef9c3f; }
    p { margin: 8px 0; font-size: 15px; color: #d1d5db; line-height: 1.5; }
    a { color: #60a5fa; }
  </style>
</head>
<body>
  <div class="box">
    <h1>HealthHUD Kiosk Ready</h1>
    <p>Initial setup has not been completed yet.</p>
    <p>Open <b>/setup</b> from a desktop or phone browser to finish connecting Withings &amp; Apple Health. This display will automatically load once setup is complete.</p>
  </div>
</body>
</html>`;
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const isPartial = url.searchParams.get('partial') === '1';

    const setupRes = await getSetupJson();
    const setupData = await setupRes.json();

    if (!setupData?.setupComplete) {
      return new NextResponse(renderSetupNoticeHtml(), {
        status: 200,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
        },
      });
    }

    const dashRes = await getDashboardJson();
    if (!dashRes.ok) {
      throw new Error(`Dashboard data returned HTTP ${dashRes.status}`);
    }
    const data = await dashRes.json();
    const innerHtml = renderHudInner(data);

    return new NextResponse(isPartial ? innerHtml : renderFullHtml(innerHtml), {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
      },
    });
  } catch (error) {
    console.error('Kiosk Render Error:', error);
    const errHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="refresh" content="15"><style>body{margin:0;background:#111827;color:#fff;font-family:Arial,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;text-align:center;}</style></head><body><div><h2>HealthHUD Kiosk</h2><p>Waiting for dashboard data... retrying in 15s.</p></div></body></html>`;
    return new NextResponse(errHtml, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store, max-age=0',
      },
    });
  }
}
