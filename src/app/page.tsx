"use client";

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

export default function Dashboard() {
  const router = useRouter();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  
  // Modal States
  const [showGoalModal, setShowGoalModal] = useState(false);
  const [showGlobalSettingsModal, setShowGlobalSettingsModal] = useState(false);
  const [showManualWeightModal, setShowManualWeightModal] = useState(false);
  const [showMeasurementModal, setShowMeasurementModal] = useState(false);
  const [showSleepModal, setShowSleepModal] = useState(false);
  const [sleepEditForm, setSleepEditForm] = useState<{
    date: string;
    dateFormatted: string;
    dayFull: string;
    hours: string;
    isManual: boolean;
  }>({
    date: '',
    dateFormatted: '',
    dayFull: '',
    hours: '',
    isManual: false
  });
  const [savingSleep, setSavingSleep] = useState(false);
  const [hoveredSleepDay, setHoveredSleepDay] = useState<number | null>(null);
  
  // State
  const [settings, setSettings] = useState<any>({});
  const [manualWeightForm, setManualWeightForm] = useState({ date: new Date().toISOString().split('T')[0], weight: '' });
  const [measurementForm, setMeasurementForm] = useState({
    date: new Date().toISOString().split('T')[0],
    chest: '',
    waist: '',
    biceps: ''
  });
  const [goalForm, setGoalForm] = useState({
    chest: '',
    chestStart: '',
    waist: '',
    waistStart: '',
    biceps: '',
    bicepsStart: '',
    strength: '',
    stepGoal: ''
  });

  // Floating Popover / Tooltip State
  const [hoverTooltip, setHoverTooltip] = useState<{
    visible: boolean;
    x: number;
    y: number;
    title: string;
    headerLine?: string;
    rows?: string[];
    emptyText?: string;
  } | null>(null);

  const [syncingWithings, setSyncingWithings] = useState(false);

  // Discord Bot Update Alerts State
  const [discordConfig, setDiscordConfig] = useState<{
    enabled: boolean;
    hasToken: boolean;
    tokenPreview: string;
    channelId: string;
    currentVersion: string;
    buildSha: string;
    lastAlertAt: string | null;
    lastAlertStatus: string | null;
    botOnline?: boolean;
    botTag?: string | null;
    gatewayError?: string | null;
  }>({
    enabled: false,
    hasToken: false,
    tokenPreview: '',
    channelId: '',
    currentVersion: '',
    buildSha: '',
    lastAlertAt: null,
    lastAlertStatus: null,
  });
  const [discordTokenInput, setDiscordTokenInput] = useState('');
  const [discordChannelInput, setDiscordChannelInput] = useState('');
  const [discordBusy, setDiscordBusy] = useState(false);
  const [discordFeedback, setDiscordFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!showGlobalSettingsModal) return;
    fetch('/api/discord')
      .then((r) => r.json())
      .then((cfg) => {
        if (cfg && !cfg.error) {
          setDiscordConfig(cfg);
          setDiscordChannelInput(cfg.channelId || '');
        }
      })
      .catch(() => {});
  }, [showGlobalSettingsModal]);

  useEffect(() => {
    document.title = "Your HealthHUD";
    async function loadData() {
      try {
        // Check setup status first
        const setupRes = await fetch('/api/setup');
        const setupData = await setupRes.json();
        setSettings(setupData);
        
        if (!setupData.setupComplete) {
          router.push('/setup');
          return;
        }

        // Fetch dashboard data
        const res = await fetch('/api/dashboard');
        const json = await res.json();
        setData(json);
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    }
    loadData();
    
    // Refresh data every 60 seconds
    const interval = setInterval(loadData, 60000);
    return () => clearInterval(interval);
  }, [router]);

  if (loading) {
    return (
      <div
        className="bg-gray-900 min-h-screen flex flex-col items-center justify-center text-white text-2xl gap-3"
        style={{ backgroundColor: '#111827', color: '#ffffff', minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', fontFamily: 'Arial, sans-serif' }}
      >
        <div>Loading HealthHUD...</div>
        <a href="/kiosk" style={{ fontSize: '13px', color: '#93c5fd', marginTop: '12px', textDecoration: 'underline' }}>
          Using a Fire Tablet or older browser? Open Kiosk Display
        </a>
      </div>
    );
  }

  if (!data) {
    return (
      <div
        className="bg-gray-900 min-h-screen flex flex-col items-center justify-center text-white text-2xl gap-3"
        style={{ backgroundColor: '#111827', color: '#ffffff', minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', fontFamily: 'Arial, sans-serif' }}
      >
        <div>Error loading data.</div>
        <a href="/kiosk" style={{ fontSize: '13px', color: '#93c5fd', marginTop: '12px', textDecoration: 'underline' }}>
          Try Kiosk Display
        </a>
      </div>
    );
  }

  const handleOpenGoalModal = () => {
      const chestM = data?.measurements?.find((m: any) => m.name === 'Chest');
      const waistM = data?.measurements?.find((m: any) => m.name.includes('Waist'));
      const bicepsM = data?.measurements?.find((m: any) => m.name === 'Biceps');
      setGoalForm({
          chest: chestM?.goal || '',
          chestStart: chestM?.start || '',
          waist: waistM?.goal || '',
          waistStart: waistM?.start || '',
          biceps: bicepsM?.goal || '',
          bicepsStart: bicepsM?.start || '',
          strength: data?.consistency?.strengthTarget || '',
          stepGoal: data?.vitals?.stepGoal || '10000'
      });
      setShowGoalModal(true);
  };

  const handleSaveGoals = async () => {
      await fetch('/api/setup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
              goals: {
                  Chest: { target: parseFloat(goalForm.chest), start: parseFloat(goalForm.chestStart) },
                  Waist: { target: parseFloat(goalForm.waist), start: parseFloat(goalForm.waistStart) },
                  Biceps: { target: parseFloat(goalForm.biceps), start: parseFloat(goalForm.bicepsStart) },
                  StrengthSessions: parseInt(goalForm.strength),
                  StepGoal: parseInt(goalForm.stepGoal) || 10000
              }
          })
      });
      setShowGoalModal(false);
      window.location.reload();
  };

  const handleSaveManualWeight = async () => {
      await fetch('/api/weight', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
              date: manualWeightForm.date,
              weightLbs: manualWeightForm.weight
          })
      });
      setShowManualWeightModal(false);
      window.location.reload();
  };

  const handleOpenMeasurementModal = () => {
      setMeasurementForm({
          date: new Date().toISOString().split('T')[0],
          chest: data?.measurements?.find((m: any) => m.name === 'Chest')?.current || '',
          waist: data?.measurements?.find((m: any) => m.name.includes('Waist'))?.current || '',
          biceps: data?.measurements?.find((m: any) => m.name === 'Biceps')?.current || ''
      });
      setShowMeasurementModal(true);
  };

  const handleSaveMeasurement = async () => {
      await fetch('/api/measurements', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(measurementForm)
      });
      setShowMeasurementModal(false);
      window.location.reload();
  };

  const handleOpenSleepEditModal = (d: any) => {
      setSleepEditForm({
          date: d.dateIso,
          dateFormatted: d.date,
          dayFull: d.dayFull,
          hours: d.hours > 0 ? String(d.hours) : '',
          isManual: Boolean(d.isManual)
      });
      setHoveredSleepDay(null);
      setShowSleepModal(true);
  };

  const handleSaveSleep = async (e?: React.FormEvent) => {
      if (e) e.preventDefault();
      if (!sleepEditForm.date) return;
      const hoursNum = parseFloat(sleepEditForm.hours);
      if (isNaN(hoursNum) || hoursNum < 0 || hoursNum > 24) {
          alert('Please enter a valid number of sleep hours (0-24).');
          return;
      }

      setSavingSleep(true);
      try {
          const res = await fetch('/api/sleep', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                  date: sleepEditForm.date,
                  sleepHours: hoursNum,
                  isManual: true
              })
          });
          const result = await res.json();
          if (result.ok) {
              const dashRes = await fetch('/api/dashboard');
              const dashJson = await dashRes.json();
              setData(dashJson);
              setShowSleepModal(false);
          } else {
              alert(result.error || 'Failed to save sleep record.');
          }
      } catch (err: any) {
          console.error(err);
          alert('Error saving sleep record.');
      } finally {
          setSavingSleep(false);
      }
  };

  const handleResetManualSleep = async () => {
      if (!sleepEditForm.date) return;
      setSavingSleep(true);
      try {
          const res = await fetch(`/api/sleep?date=${sleepEditForm.date}`, {
              method: 'DELETE'
          });
          const result = await res.json();
          if (result.ok) {
              const dashRes = await fetch('/api/dashboard');
              const dashJson = await dashRes.json();
              setData(dashJson);
              setShowSleepModal(false);
          } else {
              alert(result.error || 'Failed to reset manual sleep record.');
          }
      } catch (err: any) {
          console.error(err);
          alert('Error resetting sleep record.');
      } finally {
          setSavingSleep(false);
      }
  };

  return (
    <div className="bg-gray-900 min-h-screen flex flex-col items-center justify-center p-4 md:p-8 font-sans text-white">
      {/* Global Settings Button */}
      <button 
          onClick={() => setShowGlobalSettingsModal(true)}
          className="absolute top-4 right-4 z-50 text-gray-500 hover:text-white transition-colors"
          title="Global Settings"
      >
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-8 h-8">
            <path strokeLinecap="round" strokeLinejoin="round" d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.325.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 011.37.49l1.296 2.247a1.125 1.125 0 01-.26 1.431l-1.003.827c-.293.241-.438.613-.43.992a7.723 7.723 0 010 .255c-.008.378.137.75.43.991l1.004.827c.424.35.534.955.26 1.43l-1.298 2.247a1.125 1.125 0 01-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.47 6.47 0 01-.22.128c-.331.183-.581.495-.644.869l-.213 1.281c-.09.543-.56.94-1.11.94h-2.594c-.55 0-1.019-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 01-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 01-1.369-.49l-1.297-2.247a1.125 1.125 0 01.26-1.431l1.004-.827c.292-.24.437-.613.43-.991a6.932 6.932 0 010-.255c.007-.38-.138-.751-.43-.992l-1.004-.827a1.125 1.125 0 01-.26-1.43l1.297-2.247a1.125 1.125 0 011.37-.491l1.216.456c.327.123.723.062 1.076-.124.072-.044.146-.086.22-.128.332-.183.582-.495.644-.869l.214-1.28Z" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0Z" />
          </svg>
      </button>
      {/* Dashboard Container */}
      <div className="w-full max-w-7xl flex flex-col lg:grid lg:grid-cols-2 lg:grid-rows-2 gap-4 lg:gap-0 border-8 border-gray-700 bg-gray-500 relative shadow-2xl lg:h-[calc(100vh-6rem)] lg:min-h-[700px] overflow-hidden">
        
        {/* Center Divider Lines (Desktop Only) */}
        <div className="hidden lg:flex absolute inset-0 pointer-events-none items-center justify-center z-50">
            <div className="w-full h-2 bg-gray-700"></div>
            <div className="h-full w-2 bg-gray-700 absolute"></div>
        </div>

        {/* Top Left: Vitals (Orange) */}
        <div className="border-4 lg:border-0 border-[#333] flex flex-col justify-between p-2.5 sm:p-3 lg:p-3.5 pb-1 lg:pb-2 relative" style={{ backgroundColor: '#ef9c3f', textShadow: '1px 1px 2px rgba(0,0,0,0.2)' }}>
            {/* Quick Action: Manual Weight Entry (+) at top-right corner */}
            {settings?.allowManualWeight !== false && (
                <button 
                    onClick={() => setShowManualWeightModal(true)}
                    className="absolute top-2.5 right-2.5 lg:top-3.5 lg:right-3.5 z-10 text-xl font-black bg-orange-700/50 hover:bg-orange-700 text-white rounded-md w-7 h-7 flex items-center justify-center opacity-85 hover:opacity-100 transition-all leading-none shadow-sm"
                    title="Manual Weight Entry"
                >
                    +
                </button>
            )}

            {/* Top Section: Weight Header & Interactive Sparkline */}
            <div className="text-center">
                <h2 className="text-lg lg:text-xl font-semibold mb-0">Vitals</h2>
                <h1 className="text-4xl lg:text-5xl xl:text-6xl font-black uppercase leading-none tracking-tight">{data.vitals.weightLbs} lbs</h1>
                
                {/* Smooth Glowing Weight Sparkline */}
                {(() => {
                    const history = data.vitals.weightHistory || [];
                    const validWeights = history.filter((d: any) => typeof d.weight === 'number' && d.weight > 0);
                    
                    const svgW = 700;
                    const svgH = 30;
                    const padY = 4;
                    const usableH = svgH - (padY * 2);

                    let minW = validWeights.length > 0 ? Math.min(...validWeights.map((d: any) => d.weight)) : 0;
                    let maxW = validWeights.length > 0 ? Math.max(...validWeights.map((d: any) => d.weight)) : 1;
                    if (minW === maxW) {
                        minW -= 1;
                        maxW += 1;
                    }
                    const range = maxW - minW;

                    // Each day's node is centered at exactly (idx + 0.5) / 7 of svgW,
                    // perfectly matching the 7-column step rings grid directly underneath it!
                    const coords = history.map((d: any, idx: number) => {
                        const x = ((idx + 0.5) / 7) * svgW;
                        if (d.weight === null || d.weight === undefined) {
                            return { ...d, x, y: null };
                        }
                        const y = padY + (1 - (d.weight - minW) / range) * usableH;
                        return { ...d, x, y };
                    });

                    const recordedCoords = coords.filter((c: any) => c.y !== null);

                    let linePath = '';
                    let areaPath = '';

                    if (recordedCoords.length === 1) {
                        const pt = recordedCoords[0];
                        linePath = `M ${pt.x - 35} ${pt.y} L ${pt.x + 35} ${pt.y}`;
                        areaPath = `M ${pt.x - 35} ${pt.y} L ${pt.x + 35} ${pt.y} L ${pt.x + 35} ${svgH} L ${pt.x - 35} ${svgH} Z`;
                    } else if (recordedCoords.length > 1) {
                        linePath = `M ${recordedCoords[0].x} ${recordedCoords[0].y}`;
                        for (let i = 1; i < recordedCoords.length; i++) {
                            const prev = recordedCoords[i - 1];
                            const curr = recordedCoords[i];
                            const cpX = (prev.x + curr.x) / 2;
                            linePath += ` C ${cpX} ${prev.y}, ${cpX} ${curr.y}, ${curr.x} ${curr.y}`;
                        }
                        const first = recordedCoords[0];
                        const last = recordedCoords[recordedCoords.length - 1];
                        areaPath = `${linePath} L ${last.x} ${svgH} L ${first.x} ${svgH} Z`;
                    }

                    return (
                        <div className="w-full px-1 lg:px-2 my-0.5">
                            <svg viewBox={`0 0 ${svgW} ${svgH + 2}`} className="w-full h-8 lg:h-9 overflow-visible">
                                <defs>
                                    <linearGradient id="vitalsWeightGrad" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="0%" stopColor="#2dd4bf" stopOpacity="0.45" />
                                        <stop offset="100%" stopColor="#2dd4bf" stopOpacity="0.0" />
                                    </linearGradient>
                                    <filter id="vitalsNeonGlow" x="-20%" y="-20%" width="140%" height="140%">
                                        <feGaussianBlur stdDeviation="2.5" result="blur" />
                                        <feMerge>
                                            <feMergeNode in="blur" />
                                            <feMergeNode in="SourceGraphic" />
                                        </feMerge>
                                    </filter>
                                </defs>

                                {/* Dashed Baseline spanning Monday to Sunday centers */}
                                <line x1={(0.5 / 7) * svgW} y1={svgH} x2={(6.5 / 7) * svgW} y2={svgH} stroke="rgba(0,0,0,0.18)" strokeWidth="1.5" strokeDasharray="4 4" />
                                {areaPath && <path d={areaPath} fill="url(#vitalsWeightGrad)" />}
                                {linePath && <path d={linePath} fill="none" stroke="#2dd4bf" strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round" filter="url(#vitalsNeonGlow)" />}

                                {coords.map((c: any, idx: number) => {
                                    const hasWeight = c.y !== null;
                                    return (
                                        <g 
                                            key={idx}
                                            className="cursor-pointer"
                                            onMouseEnter={(e) => {
                                                setHoverTooltip({
                                                    visible: true,
                                                    x: e.clientX,
                                                    y: e.clientY,
                                                    title: `${c.dayFull} Weigh-in`,
                                                    rows: [
                                                        hasWeight ? `${c.date} - ${c.weight.toFixed(1)} LBS` : `${c.date} - No weigh-in recorded`
                                                    ]
                                                });
                                            }}
                                            onMouseMove={(e) => {
                                                setHoverTooltip(prev => prev ? { ...prev, x: e.clientX, y: e.clientY } : null);
                                            }}
                                            onMouseLeave={() => setHoverTooltip(null)}
                                        >
                                            {/* Larger hit target for effortless hover */}
                                            <circle cx={c.x} cy={hasWeight ? c.y : svgH} r="20" fill="transparent" />
                                            {hasWeight ? (
                                                <circle cx={c.x} cy={c.y} r="3.5" className="fill-white stroke-[#0d9488] stroke-2" filter="url(#vitalsNeonGlow)" />
                                            ) : (
                                                <circle cx={c.x} cy={svgH} r="2" fill="rgba(0,0,0,0.25)" />
                                            )}
                                        </g>
                                    );
                                })}
                            </svg>
                        </div>
                    );
                })()}

                {/* Single Context Pill Badge */}
                <div className="flex items-center justify-center space-x-2 text-xs my-0.5">
                    {data.vitals.weightTrend ? (
                        <div className={`px-2 py-0.5 rounded text-[10px] lg:text-[11px] font-bold tracking-wider bg-black/40 ${
                            parseFloat(data.vitals.weightTrend) < 0 ? 'text-green-400' : 
                            parseFloat(data.vitals.weightTrend) > 0 ? 'text-red-400' : 'text-gray-400'
                        }`}>
                            {parseFloat(data.vitals.weightTrend) < 0 ? '↓' : parseFloat(data.vitals.weightTrend) > 0 ? '↑' : '-'} {Math.abs(parseFloat(data.vitals.weightTrend)).toFixed(1)} LBS vs Last Wk
                        </div>
                    ) : (
                        <div className="px-2 py-0.5 rounded text-[10px] font-bold tracking-widest bg-black/30 text-white/70 italic">
                            WEIGH DAILY TO UNLOCK TREND
                        </div>
                    )}
                    <span className="text-[11px] lg:text-xs font-semibold text-orange-100 opacity-90">
                        7D Avg: {data.vitals.weightSevenDayAvg || data.vitals.weightLbs} lbs
                    </span>
                </div>
            </div>
            
            {/* Middle Section: 7 Mon-Sun Step Goal Vessels (Liquid Bottom-to-Top Fill + Neon Glow) */}
            <div className="w-full my-0.5 py-1 border-t border-orange-700/30 px-1 lg:px-2">
                <div className="grid grid-cols-7 w-full text-center">
                    {(data.vitals.stepsByDay || []).map((d: any, idx: number) => {
                        const isGoalMet = d.completed;
                        const pct = Math.min(100, Math.max(0, d.percent || 0));
                        const stepGoal = data.vitals.stepGoal || 10000;

                        return (
                            <div 
                                key={idx}
                                className="flex flex-col items-center cursor-pointer group"
                                onMouseEnter={(e) => {
                                    setHoverTooltip({
                                        visible: true,
                                        x: e.clientX,
                                        y: e.clientY,
                                        title: `${d.dayFull} Steps`,
                                        headerLine: 'Date - Steps - Goal Progress',
                                        rows: [
                                            `${d.date} - ${d.steps.toLocaleString()} / ${stepGoal.toLocaleString()} steps (${pct}%)`,
                                            isGoalMet ? '⭐ Daily Step Goal Achieved (100%)' : `${(stepGoal - d.steps).toLocaleString()} steps to target`
                                        ]
                                    });
                                }}
                                onMouseMove={(e) => {
                                    setHoverTooltip(prev => prev ? { ...prev, x: e.clientX, y: e.clientY } : null);
                                }}
                                onMouseLeave={() => setHoverTooltip(null)}
                            >
                                {/* Circle Vessel */}
                                <div 
                                    className={`relative w-6 h-6 sm:w-7 sm:h-7 rounded-full overflow-hidden transition-all flex items-center justify-center ${
                                        isGoalMet 
                                            ? 'border-2 border-green-400 shadow-[0_0_12px_#4ade80] ring-1 ring-green-300/90 bg-black/60 scale-105' 
                                            : pct > 0 
                                                ? 'border-2 border-orange-200/50 bg-black/40 shadow-inner group-hover:border-orange-100' 
                                                : 'border-2 border-black/30 bg-black/25'
                                    }`}
                                >
                                    {/* Bottom-to-Top Liquid Fill */}
                                    <div 
                                        className={`absolute bottom-0 left-0 right-0 transition-all duration-700 ease-out ${
                                            isGoalMet 
                                                ? 'bg-gradient-to-t from-green-500 to-emerald-400' 
                                                : 'bg-gradient-to-t from-amber-500/90 to-yellow-300/90'
                                        }`}
                                        style={{ height: `${pct}%` }}
                                    />

                                    {/* Center Glyph: Crisp checkmark when completed */}
                                    {isGoalMet && (
                                        <span className="relative z-10 text-[10px] text-black font-black select-none drop-shadow">✓</span>
                                    )}
                                </div>
                                <span className={`text-[9px] lg:text-[10px] font-bold mt-0.5 tracking-tight transition-colors select-none ${
                                    isGoalMet 
                                        ? 'text-green-300 font-extrabold drop-shadow-[0_0_6px_rgba(74,222,128,0.7)]' 
                                        : pct > 0 
                                                ? 'text-white' 
                                                : 'text-orange-200/60'
                                }`}>
                                    {d.day}
                                </span>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* Bottom Section: 3 Balanced Centered Step Tiles */}
            <div className="grid grid-cols-3 text-center items-start pt-1.5 pb-1 border-t border-orange-700/30 px-1">
                {/* Tile 1: Today's Steps */}
                <div className="flex flex-col items-center">
                    <p className="uppercase text-[8px] lg:text-[9px] tracking-wider text-orange-200 font-semibold mb-0">Today's Steps</p>
                    <p className="text-lg lg:text-xl font-bold leading-tight">
                        {(data.vitals.steps.todaySteps ?? 0).toLocaleString()}
                    </p>
                </div>

                {/* Tile 2: Average Daily Steps (Center Tile) */}
                <div className="flex flex-col items-center border-x border-orange-700/40 px-1">
                    <p className="uppercase text-[8px] lg:text-[9px] tracking-wider text-orange-200 font-semibold mb-0">Avg Daily Steps</p>
                    <p className="text-lg lg:text-xl font-bold leading-tight">
                        {(data.vitals.steps.thisWeekDailyAvg ?? 0).toLocaleString()}
                        <span className="text-[9px] font-normal opacity-80 ml-0.5">/d</span>
                    </p>
                    <p className={`text-[8px] lg:text-[9px] font-bold mt-0.5 leading-tight ${
                        (data.vitals.steps.dailyAvgDifference ?? 0) >= 0 ? 'text-green-300' : 'text-red-200'
                    }`}>
                        {(data.vitals.steps.dailyAvgDifference ?? 0) > 0 ? '+' : ''}
                        {(data.vitals.steps.dailyAvgDifference ?? 0).toLocaleString()} vs Last Wk ({(data.vitals.steps.lastWeekDailyAvg ?? 0).toLocaleString()})
                    </p>
                </div>

                {/* Tile 3: This Week's Steps (Total) */}
                <div className="flex flex-col items-center">
                    <p className="uppercase text-[8px] lg:text-[9px] tracking-wider text-orange-200 font-semibold mb-0">This Week's Steps</p>
                    <p className="text-lg lg:text-xl font-bold leading-tight">
                        {(data.vitals.steps.thisWeekTotalSteps ?? 0).toLocaleString()}
                    </p>
                    <p className={`text-[8px] lg:text-[9px] font-bold mt-0.5 leading-tight ${
                        (data.vitals.steps.difference ?? 0) >= 0 ? 'text-green-300' : 'text-red-200'
                    }`}>
                        {(data.vitals.steps.difference ?? 0) > 0 ? '+' : ''}
                        {(data.vitals.steps.difference ?? 0).toLocaleString()} vs Last Wk ({(data.vitals.steps.lastWeekTotalSteps ?? 0).toLocaleString()})
                    </p>
                </div>
            </div>
        </div>

        {/* Top Right: Consistency Tracker (Pink) */}
        <div className="border-4 lg:border-0 lg:border-l-4 border-[#333] flex flex-col justify-between p-4 lg:p-6" style={{ backgroundColor: '#d99596', textShadow: '1px 1px 2px rgba(0,0,0,0.2)' }}>
            <div className="text-center mt-2 lg:mt-4">
                <h2 className="text-2xl lg:text-3xl mb-2 lg:mb-4 font-semibold">Consistency Tracker</h2>
                <p 
                    className="text-lg lg:text-xl xl:text-2xl uppercase tracking-wide mb-2 lg:mb-4 cursor-pointer hover:opacity-90 inline-block"
                    onMouseEnter={(e) => {
                        const strengthList = data.consistency.strengthWorkouts || [];
                        const rows = strengthList.map((w: any) => {
                            return `${w.date} - ${w.name || 'Strength'} - ${w.durationFormatted || '0:00'}`;
                        });
                        setHoverTooltip({
                            visible: true,
                            x: e.clientX,
                            y: e.clientY,
                            title: 'Strength Sessions',
                            headerLine: 'Date - Strength - Duration',
                            rows,
                            emptyText: data.consistency.strengthSessions > 0
                                ? `${data.consistency.strengthSessions} strength session(s) logged this week`
                                : 'No strength workouts recorded this week'
                        });
                    }}
                    onMouseMove={(e) => {
                        setHoverTooltip(prev => prev ? { ...prev, x: e.clientX, y: e.clientY } : null);
                    }}
                    onMouseLeave={() => setHoverTooltip(null)}
                >
                    Strength: {data.consistency.strengthSessions} / {data.consistency.strengthTarget} Sessions
                </p>
                <p className="text-lg lg:text-xl xl:text-2xl uppercase font-bold tracking-wide mb-4 lg:mb-6">Wkly Daily Burn: {Math.round(data.consistency.dailyBurnAvg)} Kcals</p>
            </div>
            
            <div className="w-full px-2 lg:px-6 mb-2 lg:mb-4">
                <div className="flex justify-between items-end space-x-1 lg:space-x-2">
                    {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((day, idx) => {
                        const fullDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
                        const dayWorkouts = data.consistency.strengthWorkoutsByDay?.[idx] || [];
                        return (
                            <div 
                                key={idx} 
                                className="flex flex-col items-center flex-1 cursor-pointer group py-1"
                                onMouseEnter={(e) => {
                                    const rows = dayWorkouts.map((w: any) => {
                                        return `${w.date} - ${w.name || 'Strength'} - ${w.durationFormatted || '0:00'}`;
                                    });
                                    setHoverTooltip({
                                        visible: true,
                                        x: e.clientX,
                                        y: e.clientY,
                                        title: `${fullDays[idx]} Strength Sessions`,
                                        headerLine: 'Date - Strength - Duration',
                                        rows,
                                        emptyText: data.consistency.strengthDays[idx] ? 'Strength workout logged for this day' : 'No strength workout recorded'
                                    });
                                }}
                                onMouseMove={(e) => {
                                    setHoverTooltip(prev => prev ? { ...prev, x: e.clientX, y: e.clientY } : null);
                                }}
                                onMouseLeave={() => setHoverTooltip(null)}
                            >
                                <div className={`w-full h-2.5 rounded-sm mb-1 lg:mb-2 shadow-sm shadow-black/30 transition-all group-hover:scale-y-125 ${data.consistency.strengthDays[idx] ? 'bg-green-400' : 'bg-red-500'}`}></div>
                                <span className="text-xs lg:text-sm font-bold opacity-90 drop-shadow-md group-hover:opacity-100">{day}</span>
                            </div>
                        );
                    })}
                </div>
            </div>

            <div className="flex justify-between text-center pb-0 lg:pb-2 px-1 lg:px-2">
                <div 
                    className="flex-1 cursor-pointer hover:bg-black/15 transition-all rounded p-1"
                    onMouseEnter={(e) => {
                        const cardioList = data.consistency.cardioWorkouts || [];
                        const rows = cardioList.map((w: any) => {
                            const hrStr = w.avgHeartRate ? `${w.avgHeartRate}` : '-';
                            return `${w.date} - ${w.name || 'Cardio'} - ${w.durationFormatted || '0:00'} - ${hrStr}`;
                        });
                        setHoverTooltip({
                            visible: true,
                            x: e.clientX,
                            y: e.clientY,
                            title: 'Cardio Sessions',
                            headerLine: 'Date - Cardio - Duration - HR',
                            rows,
                            emptyText: data.consistency.cardioSessions > 0
                                ? `${data.consistency.cardioSessions} cardio session(s) logged this week`
                                : 'No cardio sessions recorded this week'
                        });
                    }}
                    onMouseMove={(e) => {
                        setHoverTooltip(prev => prev ? { ...prev, x: e.clientX, y: e.clientY } : null);
                    }}
                    onMouseLeave={() => setHoverTooltip(null)}
                >
                    <p className="text-[10px] lg:text-xs mb-1 opacity-90">Cardio Sessions ⓘ</p>
                    <p className="text-3xl lg:text-4xl font-bold leading-none">{data.consistency.cardioSessions}</p>
                </div>
                <div className="flex-1 border-x border-[#333]/30">
                    <p className="text-[10px] lg:text-xs mb-1 opacity-90">Cardio Minutes</p>
                    <p className="text-3xl lg:text-4xl font-bold leading-none">{data.consistency.cardioMinutes}</p>
                </div>
                <div className="flex-1">
                    <p className="text-[10px] lg:text-xs mb-1 opacity-90">Cardio Avg HR</p>
                    <p className="text-3xl lg:text-4xl font-bold leading-none">{data.consistency.heartRateAvg ? `${Math.round(data.consistency.heartRateAvg)}` : '-'}</p>
                </div>
            </div>
        </div>

        {/* Bottom Left: Recharge & Sleep (Green) */}
        <div className="border-4 lg:border-0 lg:border-t-4 border-[#333] flex flex-col justify-between p-2.5 sm:p-3 lg:p-4 pb-2" style={{ backgroundColor: '#7a9e64', textShadow: '1px 1px 2px rgba(0,0,0,0.2)' }}>
            <div className="text-center pt-0">
                <h2 className="text-lg lg:text-xl mb-0.5 font-semibold">Recharge & Sleep</h2>
                <h3 className="uppercase text-green-200 tracking-wide text-[10px] lg:text-xs mb-0">Last Night</h3>
                <h1 className="text-4xl lg:text-5xl font-bold my-0.5 leading-none">{data.recovery.sleepHours} HRS</h1>
                <p className="text-xs lg:text-sm font-medium mb-0">7D AVG: {data.recovery.sevenDayAvg} HRS</p>
            </div>
            
            {/* Bar Chart Area */}
            {(() => {
                const sleepList = data.recovery.sleepData || [];
                const avgNum = parseFloat(data.recovery.sevenDayAvg) || 0;
                const maxScale = Math.max(8, ...sleepList.map((d: any) => (d.hours || 0) * 1.15), avgNum * 1.15);

                return (
                    <div className="mt-auto pt-1 relative">
                        {/* The Chart bounds */}
                        <div className="relative h-28 lg:h-32 px-1 lg:px-2 border-b-2 border-white/40 flex justify-between items-stretch space-x-1 lg:space-x-2">
                            {/* 7D Average Line spanning across all columns (h-0 ensures border-t-2 sits at the exact percentage height) */}
                            {avgNum > 0 && (
                                <div 
                                    className="absolute left-0 right-0 h-0 border-t-2 border-dashed border-white/90 z-20 pointer-events-none transition-all duration-300" 
                                    style={{ bottom: `${(avgNum / maxScale) * 100}%` }}
                                >
                                    <span className="absolute left-1 top-0 -translate-y-1/2 text-[8px] lg:text-[9px] leading-none font-black text-white bg-green-950/95 border border-white/75 px-1.5 py-0.5 rounded shadow-md whitespace-nowrap">
                                        AVG: {avgNum.toFixed(1)} HRS
                                    </span>
                                </div>
                            )}

                            {sleepList.length > 0 ? sleepList.map((d: any, i: number) => {
                                const isManual = Boolean(d.isManual);
                                const hasSleep = typeof d.hours === 'number' && d.hours > 0;
                                const isHovered = hoveredSleepDay === i;

                                // Align popover so it never overflows off left or right edges
                                const popoverAlign = i === 0 
                                    ? 'left-0 translate-x-0' 
                                    : i === 6 
                                        ? 'right-0 translate-x-0 left-auto' 
                                        : 'left-1/2 -translate-x-1/2';

                                return (
                                    <div 
                                        key={i} 
                                        className="relative flex-1 h-full cursor-pointer group"
                                        onClick={() => handleOpenSleepEditModal(d)}
                                        onMouseEnter={() => setHoveredSleepDay(i)}
                                        onMouseLeave={() => setHoveredSleepDay(null)}
                                    >
                                        {/* Pop-up Window on hover */}
                                        {isHovered && (
                                            <div 
                                                className={`absolute bottom-full mb-2.5 z-50 w-44 ${popoverAlign} bg-gray-950/95 border-2 ${isManual ? 'border-sky-400 shadow-[0_0_15px_rgba(56,189,248,0.4)]' : 'border-green-400/90 shadow-2xl'} rounded-lg p-2.5 text-center text-white backdrop-blur-md pointer-events-auto transition-all`}
                                                onClick={(e) => e.stopPropagation()}
                                                onMouseEnter={() => setHoveredSleepDay(i)}
                                                onMouseLeave={() => setHoveredSleepDay(null)}
                                            >
                                                <div className="text-[10px] font-bold text-green-300 uppercase tracking-wider mb-1">
                                                    {d.dayFull} ({d.date})
                                                </div>
                                                <div className="mb-2">
                                                    {hasSleep ? (
                                                        <div>
                                                            <div className="text-xl font-black text-white leading-tight">
                                                                {d.hours} <span className="text-xs text-green-200 font-normal">HRS</span>
                                                            </div>
                                                            <div className="mt-1">
                                                                {isManual ? (
                                                                    <span className="inline-block text-[9px] px-1.5 py-0.5 rounded bg-sky-950/90 text-sky-300 font-bold border border-sky-500/50">
                                                                        ✎ Manual Log
                                                                    </span>
                                                                ) : (
                                                                    <span className="inline-block text-[9px] px-1.5 py-0.5 rounded bg-black/70 text-gray-300 font-semibold border border-white/10">
                                                                        Apple Health Sync
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <div className="py-0.5">
                                                            <p className="text-xs font-bold text-red-300">No sleep logged</p>
                                                            <p className="text-[9px] text-gray-400 mt-0.5 leading-tight">No data transmitted</p>
                                                        </div>
                                                    )}
                                                </div>
                                                <button
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        handleOpenSleepEditModal(d);
                                                    }}
                                                    className="w-full py-1.5 px-2 text-[10px] font-bold bg-green-600 hover:bg-green-500 text-white rounded transition-colors shadow flex items-center justify-center space-x-1 cursor-pointer"
                                                >
                                                    <span>✎</span>
                                                    <span>{hasSleep ? 'Edit Sleep' : 'Log Sleep'}</span>
                                                </button>
                                            </div>
                                        )}

                                        {/* Bar Element with accurate percentage height relative to chart height */}
                                        {hasSleep ? (
                                            <div 
                                                className={`absolute bottom-0 left-0 right-0 transition-all duration-300 rounded-t-sm flex items-end justify-center pb-1 group-hover:brightness-125 ${
                                                    isManual ? 'shadow-sm ring-1 ring-sky-400/40' : 'bg-black'
                                                }`}
                                                style={{ 
                                                    height: `${(d.hours / maxScale) * 100}%`,
                                                    ...(isManual ? {
                                                        background: 'repeating-linear-gradient(135deg, #090e17 0px, #090e17 5px, #1e293b 5px, #1e293b 10px)',
                                                        borderTop: '2px solid #38bdf8'
                                                    } : {})
                                                }}
                                            >
                                                {isManual && (
                                                    <span className="absolute -top-1.5 -right-0.5 text-[8px] text-sky-300 font-black leading-none drop-shadow" title="Manually edited">✎</span>
                                                )}
                                                <span className={`text-[10px] lg:text-[11px] font-bold opacity-90 drop-shadow ${isManual ? 'text-sky-100' : 'text-white'}`}>
                                                    {d.hours}
                                                </span>
                                            </div>
                                        ) : (
                                            /* Empty day bar placeholder (subtle dash at bottom baseline) */
                                            <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-black/25 group-hover:bg-white/40 transition-colors rounded-sm" />
                                        )}
                                    </div>
                                );
                            }) : (
                                <div className="w-full text-center text-xs lg:text-sm opacity-50 pb-4">No sleep data yet. Send data to Apple Health Webhook.</div>
                            )}
                        </div>

                        {/* Days below the line */}
                        <div className="flex justify-between items-end space-x-1 lg:space-x-2 px-1 lg:px-2 mt-1">
                            {sleepList.map((d: any, idx: number) => (
                                <div 
                                    key={idx} 
                                    className="flex flex-col items-center flex-1 cursor-pointer group py-0.5"
                                    onClick={() => handleOpenSleepEditModal(d)}
                                    onMouseEnter={() => setHoveredSleepDay(idx)}
                                    onMouseLeave={() => setHoveredSleepDay(null)}
                                >
                                    <span className={`text-[10px] lg:text-xs font-bold transition-colors ${
                                        d.isManual ? 'text-sky-200 font-black' : 'opacity-80 group-hover:opacity-100 group-hover:text-white'
                                    }`}>
                                        {d.day}
                                    </span>
                                    {d.isManual && (
                                        <span className="w-1.5 h-1.5 rounded-full bg-sky-400 mt-0.5 shadow-[0_0_4px_#38bdf8]" title="Manual log" />
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                );
            })()}
        </div>

        {/* Bottom Right: Manual Measurements (Blue) */}
        <div className="border-4 lg:border-0 lg:border-t-4 lg:border-l-4 border-[#333] flex flex-col justify-between p-3 lg:p-6" style={{ backgroundColor: '#75a3ed', textShadow: '1px 1px 2px rgba(0,0,0,0.2)' }}>
            <div className="text-center pt-2 relative">
                <h2 className="text-lg lg:text-2xl mb-2 lg:mb-4 font-semibold">Thicc Boy Measurements</h2>
                {/* Actions: Log Measurement (+) & Adjust Goals (⚙️) */}
                <div className="absolute top-0 right-0 lg:right-2 flex items-center space-x-2">
                    <button 
                        onClick={handleOpenMeasurementModal} 
                        className="text-xl lg:text-2xl font-black bg-blue-700/50 hover:bg-blue-700 text-white rounded-md w-7 h-7 flex items-center justify-center opacity-85 hover:opacity-100 transition-all leading-none shadow-sm" 
                        title="Log New Measurement"
                    >
                        +
                    </button>
                    <button 
                        onClick={handleOpenGoalModal} 
                        className="text-xl lg:text-2xl opacity-75 hover:opacity-100 transition-opacity" 
                        title="Adjust Goals"
                    >
                        ⚙️
                    </button>
                </div>
            </div>
            
            <div className="w-full px-1 lg:px-6 mt-1 lg:mt-2">
                {/* Table Headers */}
                <div className="grid grid-cols-4 gap-1 lg:gap-2 mb-1 lg:mb-2 text-center text-[10px] lg:text-sm font-bold uppercase tracking-wider text-blue-100">
                    <div></div>
                    <div>Current</div>
                    <div>Goal</div>
                    <div>to Goal</div>
                </div>
                
                {data.measurements.map((row: any, i: number) => {
                    const percentToGoal = row.progressPercent !== undefined ? row.progressPercent : 0; 
                    return (
                        <div key={i} className="mb-2 lg:mb-3 bg-blue-400 border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.3)]">
                            <div className="grid grid-cols-4 gap-0 text-black">
                                <div className="p-1 lg:p-2 border-r-2 border-black font-bold text-white text-xs lg:text-lg flex items-center justify-center bg-[#75a3ed]">{row.name}</div>
                                <div className="p-1 lg:p-2 border-r-2 border-black text-center font-bold text-white bg-[#75a3ed] flex items-center justify-center text-xs lg:text-lg">{row.current || '-'}</div>
                                <div className="p-1 lg:p-2 border-r-2 border-black text-center font-bold text-white bg-[#75a3ed] flex items-center justify-center text-xs lg:text-lg">{row.goal || '-'}</div>
                                <div className="p-1 lg:p-2 text-center font-bold text-white bg-[#75a3ed] flex items-center justify-center text-xs lg:text-lg">{row.diff}</div>
                            </div>
                            {/* Distinct Progress Bar underneath stats */}
                            <div 
                                className="w-full h-1.5 lg:h-2.5 bg-blue-900 border-t-2 border-black flex relative" 
                                title={`Start: ${row.start}", Current: ${row.current}", Goal: ${row.goal}" (${percentToGoal}% complete)`}
                            >
                                <div className="h-full bg-green-400 transition-all duration-500 border-r-2 border-black" style={{ width: `${percentToGoal}%` }}></div>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>

      </div>
      
      {/* Last Synced Indicators */}
      <div className="w-full max-w-7xl mt-4 lg:mt-6 flex flex-col lg:flex-row justify-between text-xs text-gray-500 font-medium tracking-wide space-y-2 lg:space-y-0 text-center lg:text-left">
          <div>Apple Health: <span className="text-gray-400">{data.lastSynced?.appleHealth ? new Date(data.lastSynced.appleHealth).toLocaleString() : 'Never'}</span>
              {data.lastSynced?.appleHealthStatus && (
                  <span className={`block text-[10px] mt-1 ${data.lastSynced.appleHealthStatus.startsWith('OK') ? 'text-green-500' : 'text-red-400'}`}>{data.lastSynced.appleHealthStatus}</span>
              )}
          </div>
          <div className="flex flex-col items-center lg:items-end">
              <div className="flex items-center space-x-2">
                  <span>Withings Sync Attempt: <span className="text-gray-400">{data.lastSynced?.withings ? new Date(data.lastSynced.withings).toLocaleString() : 'Never'}</span></span>
                  <button 
                      onClick={async () => {
                          setSyncingWithings(true);
                          try {
                              await fetch('/api/cron/withings');
                              const res = await fetch('/api/dashboard');
                              const json = await res.json();
                              setData(json);
                          } catch (e) {
                              console.error(e);
                          } finally {
                              setSyncingWithings(false);
                          }
                      }}
                      disabled={syncingWithings}
                      className="text-[10px] bg-gray-800 hover:bg-gray-700 text-green-400 px-2 py-0.5 rounded border border-gray-700 transition-colors disabled:opacity-50"
                      title="Check Withings scale for new weigh-in now"
                  >
                      {syncingWithings ? 'Syncing...' : 'Sync Now 🔄'}
                  </button>
              </div>
              <div className="text-[11px] text-gray-400 mt-1">
                  Last Weight Data Line Added: <span className="text-orange-300 font-semibold">{data.lastSynced?.withingsLastDataAt ? new Date(data.lastSynced.withingsLastDataAt).toLocaleString() : 'No weight data recorded yet'}</span>
              </div>
              {data.lastSynced?.withingsStatus && (
                  <span className={`block text-[10px] mt-0.5 ${data.lastSynced.withingsStatus.startsWith('OK') ? 'text-green-500' : 'text-red-400'}`}>{data.lastSynced.withingsStatus}</span>
              )}
          </div>
      </div>

      {/* Global Settings Modal */}
      {showGlobalSettingsModal && (
          <div className="fixed inset-0 bg-black/80 z-[100] flex items-center justify-center p-4">
              <div className="bg-gray-800 text-white rounded-lg shadow-2xl border-2 border-gray-600 p-6 lg:p-8 max-w-3xl w-full max-h-[90vh] overflow-y-auto">
                  <div className="flex justify-between items-center mb-6">
                      <h2 className="text-2xl font-bold">Global Configuration</h2>
                      <button onClick={() => setShowGlobalSettingsModal(false)} className="text-gray-400 hover:text-white text-3xl leading-none">&times;</button>
                  </div>
                  
                  <div className="space-y-8">
                      {/* Section 1: Apple Health Setup */}
                      <div className="bg-gray-900 p-4 rounded border border-gray-700 shadow-inner">
                          <h3 className="text-xl font-semibold mb-2 text-blue-300">Apple Health (Auto Export)</h3>
                          <p className="text-sm text-gray-400 mb-4">
                              To sync steps, calories, sleep, and workouts, download the iOS app <strong>Health Auto Export</strong>.
                          </p>
                          <div className="text-sm bg-black/50 p-4 rounded font-mono break-all border border-black shadow">
                              <span className="text-gray-500">// Webhook URL</span><br/>
                              <span className="text-green-400">{typeof window !== 'undefined' ? window.location.origin : 'http://<YOUR_IP>:3000'}/api/ingest/apple-health</span><br/><br/>
                              <span className="text-gray-500">// Format Configuration</span><br/>
                              <span>Export Format: JSON</span><br/>
                              <span>Period: Daily</span><br/><br/>
                              <span className="text-gray-500">// Metrics to Toggle</span><br/>
                              <span>Step Count, Active Energy, Sleep Analysis, Resting Heart Rate, Workouts</span>
                          </div>
                      </div>

                      {/* Section 2: Withings Auth */}
                      <div className="bg-gray-900 p-4 rounded border border-gray-700 shadow-inner">
                          <h3 className="text-xl font-semibold mb-2 text-green-300">Withings Weight Sync</h3>
                          <p className="text-sm text-gray-400 mb-4">
                              Withings OAuth2 handles automatic daily weight pulls. Re-authenticate only if syncing completely breaks.
                          </p>
                          <div className="text-sm bg-black/50 p-4 rounded font-mono break-all border border-black shadow mb-4">
                              <span className="text-gray-500">// Required Withings Callback URI</span><br/>
                              <span className="text-yellow-400">{typeof window !== 'undefined' ? window.location.origin : 'http://<YOUR_IP>:3000'}/api/setup/withings-callback</span>
                          </div>
                          <div className="flex flex-col sm:flex-row space-y-2 sm:space-y-0 sm:space-x-4">
                              <button onClick={() => { if(confirm("Are you sure you want to re-authenticate Withings? This will wipe your current tokens.")) router.push('/setup?step=2') }} className="bg-red-600/80 hover:bg-red-600 font-bold text-white px-4 py-2 rounded text-sm transition-colors border border-red-800">
                                  Re-Authenticate Withings
                              </button>
                              <a href="https://developer.withings.com" target="_blank" rel="noreferrer" className="text-sm flex items-center underline text-blue-400 hover:text-blue-300">
                                  Open Withings Dev Portal &rarr;
                              </a>
                          </div>
                      </div>

                      {/* Section 2.5: Feature Toggles */}
                      <div className="bg-gray-900 p-4 rounded border border-gray-700 shadow-inner">
                          <h3 className="text-xl font-semibold mb-2 text-orange-300">Feature Toggles</h3>
                          <label className="flex items-center space-x-3 cursor-pointer">
                              <input 
                                  type="checkbox" 
                                  className="w-5 h-5 text-orange-500 rounded focus:ring-orange-500 border-gray-600 bg-gray-700"
                                  checked={settings?.allowManualWeight !== false}
                                  onChange={async (e) => {
                                      const newVal = e.target.checked;
                                      setSettings({ ...settings, allowManualWeight: newVal });
                                      await fetch('/api/setup', {
                                          method: 'POST',
                                          headers: { 'Content-Type': 'application/json' },
                                          body: JSON.stringify({ allowManualWeight: newVal })
                                      });
                                  }}
                              />
                              <span className="text-gray-300 text-sm font-medium">Enable Manual Weight Entry Button on Dashboard</span>
                          </label>
                      </div>

                      {/* Section 2.7: Step Goal Setting */}
                      <div className="bg-gray-900 p-4 rounded border border-gray-700 shadow-inner">
                          <h3 className="text-xl font-semibold mb-2 text-yellow-300">Daily Step Goal Target</h3>
                          <p className="text-sm text-gray-400 mb-3">Set your daily target to power the 7-day glowing progress rings in Vitals.</p>
                          <div className="flex items-center space-x-3">
                              <input 
                                  type="number" 
                                  step="500"
                                  defaultValue={data?.vitals?.stepGoal || 10000}
                                  onBlur={async (e) => {
                                      const val = parseInt(e.target.value);
                                      if (!isNaN(val) && val > 0) {
                                          await fetch('/api/setup', {
                                              method: 'POST',
                                              headers: { 'Content-Type': 'application/json' },
                                              body: JSON.stringify({ goals: { StepGoal: val } })
                                          });
                                          const res = await fetch('/api/dashboard');
                                          const json = await res.json();
                                          setData(json);
                                      }
                                  }}
                                  className="w-48 bg-black/50 border border-gray-600 p-2.5 rounded text-white text-sm outline-none focus:border-yellow-400"
                                  placeholder="e.g. 10000"
                              />
                              <span className="text-xs text-gray-400">steps / day</span>
                          </div>
                      </div>

                      {/* Section 2.8: Discord Bot Update Alerts */}
                      <div className="bg-gray-900 p-4 rounded border border-indigo-700/60 shadow-inner">
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                              <h3 className="text-xl font-semibold text-indigo-300">Discord Bot Update Alerts</h3>
                              <div className="flex items-center space-x-2">
                                  {discordConfig.hasToken && (
                                      <span className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${
                                          discordConfig.botOnline
                                              ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-300'
                                              : 'bg-gray-800 border-gray-600 text-gray-300'
                                      }`}>
                                          {discordConfig.botOnline ? `🟢 ${discordConfig.botTag || 'Bot'} • /version Ready` : '⚪ Bot Connecting...'}
                                      </span>
                                  )}
                                  {discordConfig.currentVersion && (
                                      <span className="text-[11px] font-mono bg-black/50 border border-indigo-500/40 text-indigo-200 px-2 py-0.5 rounded">
                                          Live: {discordConfig.currentVersion}{discordConfig.buildSha ? ` (${discordConfig.buildSha})` : ''}
                                      </span>
                                  )}
                              </div>
                          </div>
                          <p className="text-sm text-gray-400 mb-3">
                              Connect your own custom Discord Bot so your channel gets pinged automatically whenever Watchtower deploys a new HealthHUD build. Stored locally in <code className="text-indigo-200">/data/discord-bot.json</code> (never pushed to GitHub).
                          </p>

                          <label className="flex items-center space-x-3 cursor-pointer mb-3">
                              <input
                                  type="checkbox"
                                  className="w-5 h-5 text-indigo-500 rounded focus:ring-indigo-500 border-gray-600 bg-gray-700"
                                  checked={discordConfig.enabled}
                                  onChange={(e) => setDiscordConfig({ ...discordConfig, enabled: e.target.checked })}
                              />
                              <span className="text-gray-200 text-sm font-medium">Notify Discord automatically when HealthHUD updates</span>
                          </label>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
                              <div>
                                  <label className="block text-xs font-semibold text-gray-300 mb-1">
                                      Bot Token {discordConfig.hasToken && <span className="text-green-400 font-normal">(Saved: {discordConfig.tokenPreview})</span>}
                                  </label>
                                  <input
                                      type="password"
                                      value={discordTokenInput}
                                      onChange={(e) => setDiscordTokenInput(e.target.value)}
                                      placeholder={discordConfig.hasToken ? 'Leave blank to keep saved token' : 'Paste Bot Token from Discord Dev Portal'}
                                      className="w-full bg-black/50 border border-gray-600 p-2.5 rounded text-white text-sm outline-none focus:border-indigo-400 font-mono"
                                  />
                              </div>
                              <div>
                                  <label className="block text-xs font-semibold text-gray-300 mb-1">Target Channel ID</label>
                                  <input
                                      type="text"
                                      value={discordChannelInput}
                                      onChange={(e) => setDiscordChannelInput(e.target.value)}
                                      placeholder="e.g. 1234567890123456789"
                                      className="w-full bg-black/50 border border-gray-600 p-2.5 rounded text-white text-sm outline-none focus:border-indigo-400 font-mono"
                                  />
                              </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-3">
                              <button
                                  disabled={discordBusy}
                                  onClick={async () => {
                                      setDiscordBusy(true);
                                      setDiscordFeedback(null);
                                      try {
                                          const res = await fetch('/api/discord', {
                                              method: 'POST',
                                              headers: { 'Content-Type': 'application/json' },
                                              body: JSON.stringify({
                                                  action: 'save',
                                                  enabled: discordConfig.enabled,
                                                  botToken: discordTokenInput,
                                                  channelId: discordChannelInput,
                                              }),
                                          });
                                          const json = await res.json();
                                          if (json.config) setDiscordConfig(json.config);
                                          if (json.ok) setDiscordTokenInput('');
                                          setDiscordFeedback({ ok: Boolean(json.ok), text: json.message || 'Saved.' });
                                      } catch {
                                          setDiscordFeedback({ ok: false, text: 'Error saving Discord settings.' });
                                      } finally {
                                          setDiscordBusy(false);
                                      }
                                  }}
                                  className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold px-4 py-2 rounded text-sm transition-colors"
                              >
                                  {discordBusy ? 'Working...' : 'Save Bot Config'}
                              </button>
                              <button
                                  disabled={discordBusy}
                                  onClick={async () => {
                                      setDiscordBusy(true);
                                      setDiscordFeedback(null);
                                      try {
                                          const res = await fetch('/api/discord', {
                                              method: 'POST',
                                              headers: { 'Content-Type': 'application/json' },
                                              body: JSON.stringify({
                                                  action: 'test',
                                                  enabled: true,
                                                  botToken: discordTokenInput,
                                                  channelId: discordChannelInput,
                                              }),
                                          });
                                          const json = await res.json();
                                          if (json.config) setDiscordConfig(json.config);
                                          if (json.ok) setDiscordTokenInput('');
                                          setDiscordFeedback({ ok: Boolean(json.ok), text: json.message || 'Test complete.' });
                                      } catch {
                                          setDiscordFeedback({ ok: false, text: 'Network error sending test ping.' });
                                      } finally {
                                          setDiscordBusy(false);
                                      }
                                  }}
                                  className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold px-4 py-2 rounded text-sm transition-colors"
                              >
                                  Send Test Ping 🔔
                              </button>
                          </div>

                          {discordFeedback && (
                              <div className={`mt-3 text-xs font-semibold px-3 py-2 rounded border ${
                                  discordFeedback.ok
                                      ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-300'
                                      : 'bg-red-950/70 border-red-500/50 text-red-300'
                              }`}>
                                  {discordFeedback.text}
                              </div>
                          )}

                          {discordConfig.lastAlertStatus && (
                              <div className="mt-2 text-[11px] text-gray-400">
                                  Last Discord Alert: <span className="text-gray-300">{discordConfig.lastAlertAt ? new Date(discordConfig.lastAlertAt).toLocaleString() : '-'}</span> — <span className={discordConfig.lastAlertStatus.startsWith('OK') ? 'text-green-400' : 'text-red-400'}>{discordConfig.lastAlertStatus}</span>
                              </div>
                          )}
                      </div>

                      {/* Section 3: V2 Features Placeholder */}
                      <div className="bg-gray-900 p-4 rounded border border-gray-700 opacity-60 shadow-inner">
                          <h3 className="text-xl font-semibold mb-2 text-pink-300">V2 Dashboard Themes</h3>
                          <p className="text-sm text-gray-400 mb-2">Toggle between different visual styles. (Coming in V2)</p>
                          <select disabled className="w-full bg-black/50 border border-gray-600 p-3 rounded text-sm outline-none cursor-not-allowed">
                              <option>Default (Clinical Grid)</option>
                              <option>Shonen Anime (RPG Status)</option>
                              <option>Cybernetic Command Center</option>
                          </select>
                      </div>
                  </div>
              </div>
          </div>
      )}

      {/* Goals Modal */}
      {showGoalModal && (
          <div className="fixed inset-0 bg-black/80 z-[100] flex items-center justify-center p-4">
              <div className="bg-blue-900 text-white rounded-lg shadow-[0_0_40px_rgba(59,130,246,0.3)] border-2 border-blue-400 p-6 lg:p-8 max-w-md w-full">
                  <div className="flex justify-between items-center mb-6">
                      <h2 className="text-2xl font-bold">Update Goals</h2>
                      <button onClick={() => setShowGoalModal(false)} className="text-blue-200 hover:text-white text-3xl leading-none">&times;</button>
                  </div>
                  <div className="space-y-4">
                      {/* Chest */}
                      <div className="bg-blue-950/60 p-3.5 rounded-lg border border-blue-800">
                          <span className="text-sm font-bold text-blue-200 block mb-2">Chest Measurement</span>
                          <div className="grid grid-cols-2 gap-3">
                              <div>
                                  <label className="block text-xs text-blue-300 mb-1">Starting Baseline (in)</label>
                                  <input 
                                      type="number" 
                                      step="0.1" 
                                      value={goalForm.chestStart} 
                                      onChange={e => setGoalForm({...goalForm, chestStart: e.target.value})} 
                                      placeholder="e.g. 53" 
                                      className="w-full bg-black/40 border border-blue-600 rounded p-2.5 text-white text-sm outline-none focus:border-blue-300" 
                                  />
                              </div>
                              <div>
                                  <label className="block text-xs text-blue-300 mb-1">Target Goal (in)</label>
                                  <input 
                                      type="number" 
                                      step="0.1" 
                                      value={goalForm.chest} 
                                      onChange={e => setGoalForm({...goalForm, chest: e.target.value})} 
                                      placeholder="e.g. 44" 
                                      className="w-full bg-black/40 border border-blue-600 rounded p-2.5 text-white text-sm outline-none focus:border-blue-300" 
                                  />
                              </div>
                          </div>
                      </div>

                      {/* Waist */}
                      <div className="bg-blue-950/60 p-3.5 rounded-lg border border-blue-800">
                          <span className="text-sm font-bold text-blue-200 block mb-2">Waist Measurement</span>
                          <div className="grid grid-cols-2 gap-3">
                              <div>
                                  <label className="block text-xs text-blue-300 mb-1">Starting Baseline (in)</label>
                                  <input 
                                      type="number" 
                                      step="0.1" 
                                      value={goalForm.waistStart} 
                                      onChange={e => setGoalForm({...goalForm, waistStart: e.target.value})} 
                                      placeholder="e.g. 50" 
                                      className="w-full bg-black/40 border border-blue-600 rounded p-2.5 text-white text-sm outline-none focus:border-blue-300" 
                                  />
                              </div>
                              <div>
                                  <label className="block text-xs text-blue-300 mb-1">Target Goal (in)</label>
                                  <input 
                                      type="number" 
                                      step="0.1" 
                                      value={goalForm.waist} 
                                      onChange={e => setGoalForm({...goalForm, waist: e.target.value})} 
                                      placeholder="e.g. 36" 
                                      className="w-full bg-black/40 border border-blue-600 rounded p-2.5 text-white text-sm outline-none focus:border-blue-300" 
                                  />
                              </div>
                          </div>
                      </div>

                      {/* Biceps */}
                      <div className="bg-blue-950/60 p-3.5 rounded-lg border border-blue-800">
                          <span className="text-sm font-bold text-blue-200 block mb-2">Biceps Measurement</span>
                          <div className="grid grid-cols-2 gap-3">
                              <div>
                                  <label className="block text-xs text-blue-300 mb-1">Starting Baseline (in)</label>
                                  <input 
                                      type="number" 
                                      step="0.1" 
                                      value={goalForm.bicepsStart} 
                                      onChange={e => setGoalForm({...goalForm, bicepsStart: e.target.value})} 
                                      placeholder="e.g. 19" 
                                      className="w-full bg-black/40 border border-blue-600 rounded p-2.5 text-white text-sm outline-none focus:border-blue-300" 
                                  />
                              </div>
                              <div>
                                  <label className="block text-xs text-blue-300 mb-1">Target Goal (in)</label>
                                  <input 
                                      type="number" 
                                      step="0.1" 
                                      value={goalForm.biceps} 
                                      onChange={e => setGoalForm({...goalForm, biceps: e.target.value})} 
                                      placeholder="e.g. 22" 
                                      className="w-full bg-black/40 border border-blue-600 rounded p-2.5 text-white text-sm outline-none focus:border-blue-300" 
                                  />
                              </div>
                          </div>
                      </div>

                      {/* Daily Step Goal */}
                      <div className="bg-blue-950/60 p-3.5 rounded-lg border border-blue-800">
                          <label className="block text-sm font-bold text-blue-200 mb-1">Daily Step Goal (Vitals Track)</label>
                          <input 
                              type="number" 
                              step="500"
                              value={goalForm.stepGoal} 
                              onChange={e => setGoalForm({...goalForm, stepGoal: e.target.value})} 
                              placeholder="e.g. 10000" 
                              className="w-full bg-black/40 border border-blue-600 rounded p-2.5 text-white text-sm outline-none focus:border-blue-300" 
                          />
                      </div>

                      {/* Strength Sessions */}
                      <div className="bg-blue-950/60 p-3.5 rounded-lg border border-blue-800">
                          <label className="block text-sm font-bold text-blue-200 mb-1">Weekly Strength Sessions Goal</label>
                          <input 
                              type="number" 
                              value={goalForm.strength} 
                              onChange={e => setGoalForm({...goalForm, strength: e.target.value})} 
                              placeholder="e.g. 3" 
                              className="w-full bg-black/40 border border-blue-600 rounded p-2.5 text-white text-sm outline-none focus:border-blue-300" 
                          />
                      </div>

                      <button onClick={handleSaveGoals} className="w-full bg-blue-500 hover:bg-blue-400 text-white font-bold py-3.5 rounded mt-4 transition-colors shadow-lg shadow-blue-500/20">
                          Save & Update
                      </button>
                  </div>
              </div>
          </div>
      )}

      {/* Manual Weight Modal */}
      {showManualWeightModal && (
          <div className="fixed inset-0 bg-black/80 z-[100] flex items-center justify-center p-4">
              <div className="bg-orange-900 text-white rounded-lg shadow-[0_0_40px_rgba(239,156,63,0.3)] border-2 border-orange-400 p-6 lg:p-8 max-w-md w-full">
                  <div className="flex justify-between items-center mb-6">
                      <h2 className="text-2xl font-bold text-orange-200">Manual Weight Entry</h2>
                      <button onClick={() => setShowManualWeightModal(false)} className="text-orange-200 hover:text-white text-3xl leading-none">&times;</button>
                  </div>
                  <div className="space-y-5">
                      <div>
                          <label className="block text-sm font-semibold mb-2">Date</label>
                          <input type="date" value={manualWeightForm.date} onChange={e => setManualWeightForm({...manualWeightForm, date: e.target.value})} className="w-full bg-black/40 border border-orange-500 rounded p-3 text-white outline-none focus:border-orange-300" />
                      </div>
                      <div>
                          <label className="block text-sm font-semibold mb-2">Weight (lbs)</label>
                          <input type="number" step="0.1" value={manualWeightForm.weight} onChange={e => setManualWeightForm({...manualWeightForm, weight: e.target.value})} className="w-full bg-black/40 border border-orange-500 rounded p-3 text-white outline-none focus:border-orange-300" placeholder="e.g. 185.2" />
                      </div>
                      <button onClick={handleSaveManualWeight} className="w-full bg-orange-500 hover:bg-orange-400 text-white font-bold py-4 rounded mt-4 transition-colors shadow-lg shadow-orange-500/20">
                          Save Weight Entry
                      </button>
                  </div>
              </div>
          </div>
      )}

      {/* Measurement Entry Modal */}
      {showMeasurementModal && (
          <div className="fixed inset-0 bg-black/80 z-[100] flex items-center justify-center p-4">
              <div className="bg-blue-950 text-white rounded-lg shadow-[0_0_40px_rgba(59,130,246,0.3)] border-2 border-blue-400 p-6 lg:p-8 max-w-md w-full">
                  <div className="flex justify-between items-center mb-6">
                      <div>
                          <h2 className="text-2xl font-bold text-blue-200">Log Measurements</h2>
                          <p className="text-xs text-blue-300/70 mt-1">Record your latest body tape measurements</p>
                      </div>
                      <button onClick={() => setShowMeasurementModal(false)} className="text-blue-200 hover:text-white text-3xl leading-none">&times;</button>
                  </div>
                  <div className="space-y-4">
                      <div>
                          <label className="block text-sm font-semibold mb-1">Date</label>
                          <input type="date" value={measurementForm.date} onChange={e => setMeasurementForm({...measurementForm, date: e.target.value})} className="w-full bg-black/40 border border-blue-500 rounded p-3 text-white outline-none focus:border-blue-300" />
                      </div>
                      <div>
                          <label className="block text-sm font-semibold mb-1">Chest (inches)</label>
                          <input type="number" step="0.1" value={measurementForm.chest} onChange={e => setMeasurementForm({...measurementForm, chest: e.target.value})} className="w-full bg-black/40 border border-blue-500 rounded p-3 text-white outline-none focus:border-blue-300" placeholder="e.g. 44.5" />
                      </div>
                      <div>
                          <label className="block text-sm font-semibold mb-1">Waist - Belly Button (inches)</label>
                          <input type="number" step="0.1" value={measurementForm.waist} onChange={e => setMeasurementForm({...measurementForm, waist: e.target.value})} className="w-full bg-black/40 border border-blue-500 rounded p-3 text-white outline-none focus:border-blue-300" placeholder="e.g. 34.0" />
                      </div>
                      <div>
                          <label className="block text-sm font-semibold mb-1">Biceps (inches)</label>
                          <input type="number" step="0.1" value={measurementForm.biceps} onChange={e => setMeasurementForm({...measurementForm, biceps: e.target.value})} className="w-full bg-black/40 border border-blue-500 rounded p-3 text-white outline-none focus:border-blue-300" placeholder="e.g. 16.0" />
                      </div>
                      <button onClick={handleSaveMeasurement} className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-4 rounded mt-4 transition-colors shadow-lg shadow-blue-500/20">
                          Save Measurements
                      </button>
                  </div>
              </div>
          </div>
      )}

      {/* Edit Sleep Record Modal */}
      {showSleepModal && (
          <div className="fixed inset-0 bg-black/80 z-[100] flex items-center justify-center p-4 backdrop-blur-sm">
              <div className="bg-gray-950 text-white rounded-xl shadow-[0_0_40px_rgba(74,222,128,0.3)] border-2 border-green-500/80 p-6 lg:p-7 max-w-md w-full animate-in fade-in zoom-in-95">
                  <div className="flex justify-between items-start mb-4 border-b border-gray-800 pb-3">
                      <div>
                          <h2 className="text-2xl font-bold text-green-300 flex items-center space-x-2">
                              <span>✎</span>
                              <span>Edit Sleep Record</span>
                          </h2>
                          <p className="text-xs text-gray-400 mt-1">Adjust or add missing sleep hours for this night</p>
                      </div>
                      <button 
                          onClick={() => setShowSleepModal(false)} 
                          className="text-gray-400 hover:text-white text-3xl leading-none transition-colors"
                      >
                          &times;
                      </button>
                  </div>

                  <form onSubmit={handleSaveSleep} className="space-y-4">
                      {/* Locked Date Field */}
                      <div className="bg-gray-900/90 p-3 rounded-lg border border-gray-800">
                          <div className="flex justify-between items-center mb-1">
                              <label className="text-xs font-bold uppercase tracking-wider text-gray-400">Target Date</label>
                              <span className="text-[10px] text-green-400 font-bold bg-green-950/80 px-2 py-0.5 rounded border border-green-800/50">
                                  🔒 Locked to Day
                              </span>
                          </div>
                          <div className="text-lg font-bold text-white">
                              {sleepEditForm.dayFull}, {sleepEditForm.date}
                          </div>
                          <p className="text-[11px] text-gray-400 mt-0.5">
                              {sleepEditForm.hours && parseFloat(sleepEditForm.hours) > 0 
                                  ? `Currently: ${sleepEditForm.hours} hrs (${sleepEditForm.isManual ? 'Manual log' : 'Apple Health'})` 
                                  : 'Currently: No sleep logged'}
                          </p>
                      </div>

                      {/* Sleep Hours Input */}
                      <div>
                          <label className="block text-sm font-bold text-green-200 mb-1.5">
                              Sleep Hours (0 - 24 hrs)
                          </label>
                          <div className="relative">
                              <input 
                                  type="number" 
                                  step="0.1" 
                                  min="0" 
                                  max="24"
                                  autoFocus
                                  value={sleepEditForm.hours} 
                                  onChange={e => setSleepEditForm({ ...sleepEditForm, hours: e.target.value })} 
                                  className="w-full bg-black/60 border-2 border-green-600/70 focus:border-green-400 rounded-lg p-3 text-2xl font-black text-white outline-none transition-colors pr-16" 
                                  placeholder="e.g. 7.5" 
                              />
                              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 font-bold text-sm">
                                  HRS
                              </span>
                          </div>

                          {/* Quick Helper Buttons */}
                          <div className="flex flex-wrap gap-1.5 mt-2.5">
                              {['6.0', '6.5', '7.0', '7.5', '8.0', '8.5', '9.0'].map(val => (
                                  <button
                                      type="button"
                                      key={val}
                                      onClick={() => setSleepEditForm({ ...sleepEditForm, hours: val })}
                                      className={`text-xs px-2.5 py-1 rounded font-bold transition-all ${
                                          sleepEditForm.hours === val 
                                              ? 'bg-green-500 text-black shadow-md' 
                                              : 'bg-gray-800 hover:bg-gray-700 text-gray-300'
                                      }`}
                                  >
                                      {val}h
                                  </button>
                              ))}
                          </div>
                      </div>

                      <div className="bg-sky-950/40 border border-sky-800/50 rounded-lg p-3 text-[11px] text-sky-200/90 leading-relaxed">
                          ⓘ <strong>Manual Log Guarantee:</strong> This entry will be saved with a manual override flag and diagonal shaded styling. Future background Apple Health syncs will never overwrite it.
                      </div>

                      <div className="flex space-x-3 pt-2">
                          <button 
                              type="button"
                              onClick={() => setShowSleepModal(false)}
                              disabled={savingSleep}
                              className="flex-1 bg-gray-800 hover:bg-gray-700 text-white font-bold py-3 rounded-lg transition-colors text-sm"
                          >
                              Cancel
                          </button>
                          <button 
                              type="submit"
                              disabled={savingSleep}
                              className="flex-1 bg-green-600 hover:bg-green-500 text-white font-bold py-3 rounded-lg transition-colors shadow-lg shadow-green-600/30 text-sm flex items-center justify-center space-x-1"
                          >
                              <span>{savingSleep ? 'Saving...' : 'Save Sleep Record'}</span>
                          </button>
                      </div>

                      {/* Optional Reset Button if already manually edited */}
                      {sleepEditForm.isManual && (
                          <div className="pt-2 border-t border-gray-800/80 text-center">
                              <button
                                  type="button"
                                  onClick={handleResetManualSleep}
                                  disabled={savingSleep}
                                  className="text-xs text-red-400 hover:text-red-300 underline font-medium cursor-pointer"
                              >
                                  Reset to Apple Health automatic sync
                              </button>
                          </div>
                      )}
                  </form>
              </div>
          </div>
      )}

      {/* Floating Hover Tooltip / Popover attached to mouse */}
      {hoverTooltip && hoverTooltip.visible && (
          <div 
              className="fixed pointer-events-none z-[9999] bg-gray-950/95 text-white border-2 border-gray-700 shadow-2xl rounded-lg p-3 text-xs w-max min-w-[340px] max-w-lg transition-opacity duration-75 backdrop-blur-md"
              style={{
                  left: typeof window !== 'undefined' ? Math.min(hoverTooltip.x + 16, window.innerWidth - 440) : hoverTooltip.x + 16,
                  top: typeof window !== 'undefined' ? Math.min(hoverTooltip.y + 16, window.innerHeight - 220) : hoverTooltip.y + 16
              }}
          >
              <div className="font-bold text-gray-200 border-b border-gray-800 pb-1.5 mb-2 flex items-center justify-between">
                  <span className="text-orange-400 font-bold whitespace-nowrap">{hoverTooltip.title}</span>
                  {(hoverTooltip.rows?.length || 0) > 0 && (
                      <span className="text-[10px] text-gray-400 bg-gray-800 px-1.5 py-0.5 rounded font-normal ml-3 whitespace-nowrap">
                          {hoverTooltip.rows!.length} {hoverTooltip.rows!.length === 1 ? 'session' : 'sessions'}
                      </span>
                  )}
              </div>
              {(hoverTooltip.rows && hoverTooltip.rows.length > 0) ? (
                  <div className="space-y-1.5">
                      {hoverTooltip.headerLine && (
                          <div className="text-[11px] font-mono font-semibold text-gray-400 bg-gray-900/90 px-3 py-1 rounded border border-gray-800 tracking-tight whitespace-nowrap">
                              {hoverTooltip.headerLine}
                          </div>
                      )}
                      <div className="space-y-1 max-h-56 overflow-y-auto pr-0.5">
                          {hoverTooltip.rows.map((row, i) => (
                              <div key={i} className="bg-gray-900/90 px-3 py-1.5 rounded border border-gray-800 font-mono text-xs text-white whitespace-nowrap">
                                  {row}
                              </div>
                          ))}
                      </div>
                  </div>
              ) : (
                  <div className="text-gray-400 italic text-[11px] py-1">{hoverTooltip.emptyText}</div>
              )}
          </div>
      )}
    </div>
  );
}
