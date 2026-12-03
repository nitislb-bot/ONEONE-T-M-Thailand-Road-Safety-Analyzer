import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { analyzeArea, SafetyAnalysis, GoogleAreaContext, GoogleAreaPlace, getDetailedAccidentReport, Accident, analyzeAccidentTrends, getJourneySafetyPlan, resolveGoogleMapsLink, GoogleRouteContext, JourneySafetyReport, NearbyLandmarkContext, RouteCheckpointContext, getDriverCoaching, DriverCoachingReport } from '../services/geminiService';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { User } from 'firebase/auth';
import ReactMarkdown from 'react-markdown';
import { MapPin, Navigation, AlertTriangle, ShieldCheck, Loader2, Database, Printer, Download, FileText, X, History, ChevronRight, CheckSquare, Square, Plus, Search, AlertCircle, LogOut, Trash2, User as UserIcon, ThumbsUp, RefreshCw, Info, ExternalLink, Languages, BarChart3, Route, Wind, Car, GraduationCap, CheckCircle2, Lightbulb, ClipboardCheck, Maximize2, Minimize2, Skull, Truck, Globe, ChevronDown, Check } from 'lucide-react';

import { Locale, translations } from '../i18n';
import { SDXEmployeeManagement } from './SDXEmployeeManagement';
import {
  lookupNearestGooglePlace,
  extractThaiAddressDetails,
  findClosestPointOnPath,
  haversineDistanceMeters,
  extractRoadSegmentsFromGoogleRoute,
  findNearestRouteRoadSegment,
  reverseGeocodeRoadAtPoint,
  doesLocationMatchRoad,
} from '../utils/googlePlaceDetails';
import {
  initGoogleTranslate,
  applyGoogleLanguage,
  readWidgetLanguageOptions,
  getSavedGoogleLanguage,
  WORLDWIDE_LANGUAGES,
  TranslateLanguageOption,
} from '../utils/googleTranslate';

interface SidebarProps {
  analysis: SafetyAnalysis | null;
  onAnalysisComplete: (analysis: SafetyAnalysis) => void;
  history: SafetyAnalysis[];
  journeyHistory: JourneySafetyReport[];
  coachingHistory: DriverCoachingReport[];
  onLoadHistory: (analysis: SafetyAnalysis) => void;
  onLoadJourneyHistory: (plan: JourneySafetyReport) => void;
  onLoadCoachingHistory: (coaching: DriverCoachingReport) => void;
  onPointClick: (lat: number, lng: number) => void;
  onDeleteAnalysis: (id: string) => void;
  onDeleteJourneyPlan: (id: string) => void;
  onDeleteCoachingReport: (id: string) => void;
  user: User;
  onSignOut: () => void;
  onShowAbout: () => void;
  locale: Locale;
  setLocale: (locale: Locale) => void;
  requestedAccident: Accident | null;
  clearRequestedAccident: () => void;
  onJourneyPlanComplete: (plan: JourneySafetyReport) => void;
  onUpdateJourneyPlan?: (plan: JourneySafetyReport) => void;
  activeJourneyPlan?: JourneySafetyReport | null;
  onResetJourneyPlan?: () => void;
  onCoachingReportComplete: (report: DriverCoachingReport) => void;
  coachingReport: DriverCoachingReport | null;
  isFullScreen?: boolean;
  toggleFullScreen?: () => void;
}

const PREDEFINED_RISK_FACTORS = [
  "การจราจรของรถบรรทุกหนัก",
  "แสงสว่างไม่เพียงพอ",
  "ทางโค้งหักศอก",
  "น้ำท่วมขังบ่อยครั้ง",
  "พื้นที่ก่อสร้าง",
  "เขตใช้ความเร็วสูง",
  "จุดระวังช้างหรือสัตว์ข้ามทาง",
  "หมอกหนา/ทัศนวิสัยต่ำ",
  "ถนนลื่น",
  "ทางลาดชัน",
  "ทางม้าลาย/คนข้ามถนน",
  "เขตโรงเรียน"
];

const RiskMatrixView: React.FC<{
  matrix: NonNullable<JourneySafetyReport['riskMatrix']>;
  locale: Locale;
  t: any;
  onOpenPdfModal?: () => void;
  onExportWord?: () => void;
  onExportNotepad?: () => void;
  isPrintView?: boolean;
}> = ({ matrix, locale, t, onOpenPdfModal, onExportWord, onExportNotepad, isPrintView }) => {
  const isTh = locale === 'th';
  
  const severityRows = [
    { level: 5, labelTh: '5: ร้ายแรงมาก (Catastrophic)', labelEn: '5: Catastrophic' },
    { level: 4, labelTh: '4: ร้ายแรง (Major)', labelEn: '4: Major' },
    { level: 3, labelTh: '3: ปานกลาง (Moderate)', labelEn: '3: Moderate' },
    { level: 2, labelTh: '2: เล็กน้อย (Minor)', labelEn: '2: Minor' },
    { level: 1, labelTh: '1: เล็กน้อยมาก (Insignificant)', labelEn: '1: Insignificant' },
  ];

  const likelihoodCols = [
    { level: 1, labelTh: '1: แทบไม่เกิด', labelEn: '1: Rare' },
    { level: 2, labelTh: '2: เกิดยาก', labelEn: '2: Unlikely' },
    { level: 3, labelTh: '3: อาจเกิดได้', labelEn: '3: Possible' },
    { level: 4, labelTh: '4: เกิดบ่อย', labelEn: '4: Likely' },
    { level: 5, labelTh: '5: เกิดเป็นประจำ', labelEn: '5: Almost Certain' },
  ];

  const getCellRisk = (s: number, l: number) => {
    const score = s * l;
    if (score >= 15) return { 
      level: 'High', 
      color: 'bg-red-600 text-white font-black border border-red-300 shadow-md shadow-red-950/60 print:bg-red-100 print:text-red-900 print:border-red-400' 
    };
    if (score >= 8) return { 
      level: 'Medium', 
      color: 'bg-amber-600 text-white font-black border border-amber-300 shadow-md shadow-amber-950/60 print:bg-amber-100 print:text-amber-900 print:border-amber-400' 
    };
    return { 
      level: 'Low', 
      color: 'bg-emerald-600 text-white font-black border border-emerald-300 shadow-md shadow-emerald-950/60 print:bg-emerald-100 print:text-emerald-900 print:border-emerald-400' 
    };
  };

  return (
    <div className={`rounded-2xl border p-4 space-y-4 ${
      isPrintView 
        ? 'bg-white text-black border-slate-300 print:border-slate-400 shadow-none' 
        : 'bg-slate-900/95 text-white border-slate-700/80 shadow-xl print:bg-white print:text-black print:border-slate-300'
    }`}>
      {/* Header and Quick Export Buttons */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2.5 border-b border-slate-700/80 print:border-slate-300">
        <div className="flex items-center gap-2">
          <div className="p-1.5 bg-blue-500/20 rounded-lg text-blue-400 print:text-blue-800 print:bg-blue-100 shrink-0">
            <BarChart3 className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs font-black text-white print:text-black leading-tight">
              {t.riskMatrixTitle || 'Risk Assessment Matrix (Severity × Likelihood)'}
            </h4>
            <p className="text-[10px] text-slate-300 font-medium print:text-slate-600">
              {isTh ? 'การประเมินความเสี่ยงเชิงปริมาณตามมาตรฐาน QHSE' : 'Quantitative QHSE Risk Matrix Rating'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {!isPrintView && (
            <>
              {onOpenPdfModal && (
                <button
                  type="button"
                  onClick={onOpenPdfModal}
                  className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white rounded-lg text-[10px] font-bold shadow-md flex items-center gap-1 transition-all cursor-pointer border border-emerald-400/40 print-hide"
                  title={isTh ? "บันทึกเป็น PDF พร้อมตาราง Risk Matrix" : "Save as PDF with Table Risk Matrix"}
                >
                  <Printer className="w-3 h-3" />
                  <span>PDF</span>
                </button>
              )}
              {onExportWord && (
                <button
                  type="button"
                  onClick={onExportWord}
                  className="px-2.5 py-1 bg-blue-600 hover:bg-blue-500 active:scale-95 text-white rounded-lg text-[10px] font-bold shadow-md flex items-center gap-1 transition-all cursor-pointer border border-blue-400/40 print-hide"
                  title="บันทึกเป็น Microsoft Word (.doc)"
                >
                  <FileText className="w-3 h-3 text-blue-200" />
                  <span>Word</span>
                </button>
              )}
              {onExportNotepad && (
                <button
                  type="button"
                  onClick={onExportNotepad}
                  className="px-2.5 py-1 bg-slate-700 hover:bg-slate-600 active:scale-95 text-white rounded-lg text-[10px] font-bold shadow-md flex items-center gap-1 transition-all cursor-pointer border border-slate-500/40 print-hide"
                  title="บันทึกเป็น Notepad Text (.txt)"
                >
                  <FileText className="w-3 h-3 text-slate-300" />
                  <span>NotePad</span>
                </button>
              )}
            </>
          )}

          <div className={`px-2.5 py-1 rounded-full text-[11px] font-black uppercase tracking-wider border shadow-sm ${
            matrix.level === 'High' ? 'bg-red-500/30 text-red-200 border-red-500/60 print:bg-red-100 print:text-red-800 print:border-red-400' :
            matrix.level === 'Medium' ? 'bg-amber-500/30 text-amber-200 border-amber-500/60 print:bg-amber-100 print:text-amber-800 print:border-amber-400' :
            'bg-emerald-500/30 text-emerald-200 border-emerald-500/60 print:bg-emerald-100 print:text-emerald-800 print:border-emerald-400'
          }`}>
            {matrix.level} ({matrix.score}/25)
          </div>
        </div>
      </div>

      {/* 3 Metric Pillars with High-Contrast Text in Dark Mode */}
      <div className="grid grid-cols-3 gap-2 bg-slate-800/90 print:bg-slate-50 p-3 rounded-xl border border-slate-700 print:border-slate-200 text-center shadow-inner">
        <div>
          <span className="text-[10px] uppercase tracking-wider text-slate-100 print:text-slate-700 block font-black">
            {t.likelihoodLabel || 'Likelihood'} (X)
          </span>
          <span className="text-lg font-black text-sky-300 print:text-sky-700 drop-shadow-sm">{matrix.likelihood} / 5</span>
          <span className="inline-block mt-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-sky-500/30 text-sky-100 border border-sky-400/60 shadow-sm print:bg-sky-100 print:text-sky-800">
            {matrix.likelihood >= 4 ? (isTh ? 'เกิดบ่อย' : 'Likely') : matrix.likelihood >= 3 ? (isTh ? 'อาจเกิดได้' : 'Possible') : (isTh ? 'เกิดยาก' : 'Unlikely')}
          </span>
        </div>
        <div className="border-x border-slate-700 print:border-slate-200">
          <span className="text-[10px] uppercase tracking-wider text-slate-100 print:text-slate-700 block font-black">
            {t.severityLabel || 'Severity'} (Y)
          </span>
          <span className="text-lg font-black text-amber-300 print:text-amber-700 drop-shadow-sm">{matrix.severity} / 5</span>
          <span className="inline-block mt-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-500/30 text-amber-100 border border-amber-400/60 shadow-sm print:bg-amber-100 print:text-amber-800">
            {matrix.severity >= 4 ? (isTh ? 'ร้ายแรง' : 'Major') : matrix.severity >= 3 ? (isTh ? 'ปานกลาง' : 'Moderate') : (isTh ? 'เล็กน้อย' : 'Minor')}
          </span>
        </div>
        <div>
          <span className="text-[10px] uppercase tracking-wider text-slate-100 print:text-slate-700 block font-black">
            {t.riskScore || 'Risk Score'}
          </span>
          <span className={`text-lg font-black drop-shadow-sm ${matrix.score >= 15 ? 'text-red-400 print:text-red-700' : matrix.score >= 8 ? 'text-amber-300 print:text-amber-700' : 'text-emerald-300 print:text-emerald-700'}`}>
            {matrix.score}
          </span>
          <span className={`inline-block mt-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase text-white shadow-sm ${
            matrix.level === 'High' ? 'bg-red-600 border border-red-400' :
            matrix.level === 'Medium' ? 'bg-amber-600 border border-amber-400' :
            'bg-emerald-600 border border-emerald-400'
          }`}>
            {matrix.level} Risk
          </span>
        </div>
      </div>

      {/* 5x5 Grid Section with Ultra-Clear Dark Mode Contrast */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[10px] text-slate-200 print:text-slate-700 px-1 font-black">
          <span className="text-amber-200">↑ {isTh ? 'ความรุนแรง (Severity Y)' : 'Severity (Y)'}</span>
          <span className="text-sky-200">{isTh ? 'โอกาสเกิด (Likelihood X)' : 'Likelihood (X)'} →</span>
        </div>
        <div className="overflow-x-auto pb-1">
          <div className="min-w-[280px] grid grid-cols-6 gap-1 text-[9px] font-mono">
            <div className="bg-slate-800 text-slate-100 font-black flex items-center justify-center rounded border border-slate-600 print:text-slate-800 print:bg-slate-100">
              S \ L
            </div>
            {likelihoodCols.map(col => (
              <div 
                key={col.level} 
                className="text-center font-black text-sky-200 bg-sky-950 border border-sky-400/60 print:text-slate-800 print:bg-slate-100 py-1 rounded truncate shadow-sm" 
                title={isTh ? col.labelTh : col.labelEn}
              >
                L{col.level}
              </div>
            ))}

            {severityRows.map(row => (
              <React.Fragment key={row.level}>
                <div 
                  className="text-amber-200 font-black bg-amber-950 border border-amber-400/60 print:text-slate-800 print:bg-slate-100 flex items-center justify-center px-1 rounded text-[9px] truncate shadow-sm" 
                  title={isTh ? row.labelTh : row.labelEn}
                >
                  S{row.level}
                </div>
                {likelihoodCols.map(col => {
                  const cell = getCellRisk(row.level, col.level);
                  const isCurrent = row.level === matrix.severity && col.level === matrix.likelihood;
                  const cellScore = row.level * col.level;
                  return (
                    <div
                      key={`${row.level}-${col.level}`}
                      className={`h-7.5 rounded flex items-center justify-center font-black text-xs text-white border transition-all relative ${cell.color} ${
                        isCurrent 
                          ? 'ring-4 ring-yellow-300 ring-offset-2 ring-offset-slate-950 scale-110 z-20 font-black text-sm text-white shadow-[0_0_20px_rgba(253,224,71,1)] print:ring-2 print:ring-black' 
                          : 'opacity-95 hover:opacity-100 hover:scale-105 print:opacity-100 cursor-default'
                      }`}
                      title={`Severity: ${row.level}, Likelihood: ${col.level} = Score: ${cellScore} (${cell.level} Risk)`}
                    >
                      {cellScore}
                      {isCurrent && (
                        <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-yellow-300 print:bg-black animate-ping" />
                      )}
                    </div>
                  );
                })}
              </React.Fragment>
            ))}
          </div>
        </div>
        
        <div className="flex items-center justify-center gap-3 pt-1 text-[10px] text-slate-100 print:text-slate-800 font-black">
          <div className="flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded bg-emerald-600 border border-emerald-300 inline-block shadow-sm" />
            <span>Low (1-6)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded bg-amber-600 border border-amber-300 inline-block shadow-sm" />
            <span>Medium (8-12)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded bg-red-600 border border-red-300 inline-block shadow-sm" />
            <span>High (15-25)</span>
          </div>
        </div>
      </div>

      {matrix.thaiRsc && (
        <div className="bg-slate-900 border border-blue-500/40 rounded-xl p-3.5 space-y-2 shadow-lg">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-blue-300">
              <Database className="w-4 h-4 shrink-0 text-blue-400" />
              <span className="text-xs font-black uppercase tracking-wider">
                {matrix.thaiRsc.databaseName}
              </span>
            </div>
            <span className="text-[10px] px-2 py-0.5 bg-blue-600 text-white rounded font-bold">
              {matrix.thaiRsc.province}
            </span>
          </div>
          <p className="text-xs text-slate-100 leading-relaxed font-medium">
            {matrix.thaiRsc.historicalAccidentSummary}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 border-t border-blue-500/30 text-xs">
            <div>
              <span className="text-slate-300 block text-[11px] font-semibold">{isTh ? 'สายทางจุดเสี่ยงสะสม:' : 'Black Spot Highway:'}</span>
              <span className="font-bold text-white">{matrix.thaiRsc.blackSpotHighway}</span>
            </div>
            <div>
              <span className="text-slate-300 block text-[11px] font-semibold">{isTh ? 'ปัจจัยเสี่ยงหลัก:' : 'Primary Risk Factor:'}</span>
              <span className="font-bold text-white">{matrix.thaiRsc.primaryRiskFactor}</span>
            </div>
          </div>
        </div>
      )}

      {matrix.hazardAssessments && matrix.hazardAssessments.length > 0 && (
        <div className="space-y-2">
          <h5 className="text-xs font-black text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-amber-400" />
            {t.hazardBreakdown || 'Hazard Assessment Breakdown (L × S)'}
          </h5>
          <div className="space-y-2">
            {matrix.hazardAssessments.map((haz, idx) => (
              <div key={idx} className="bg-slate-900 border border-slate-700 rounded-xl p-3 text-xs space-y-2 shadow-md">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-black text-white text-xs leading-tight block">{haz.spotName}</span>
                    <span className="text-[11px] text-sky-200 font-bold">{haz.hazardType}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[10px] font-mono font-bold bg-slate-800 text-slate-100 border border-slate-600 px-2 py-0.5 rounded">
                      L{haz.likelihood} × S{haz.severity}
                    </span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                      haz.level === 'High' ? 'bg-red-600 text-white shadow-sm' :
                      haz.level === 'Medium' ? 'bg-amber-600 text-white shadow-sm' :
                      'bg-emerald-600 text-white shadow-sm'
                    }`}>
                      {haz.score} ({haz.level})
                    </span>
                  </div>
                </div>
                <p className="text-xs text-amber-100 bg-black/60 p-2.5 rounded-lg border border-amber-400/40 leading-relaxed font-semibold">
                  💡 {haz.mitigation}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="bg-amber-950/40 border border-amber-400/50 rounded-xl p-3.5 space-y-2">
        <div className="flex items-center gap-2 text-amber-300">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <h5 className="text-xs font-black uppercase tracking-wider">
            {t.driverAwareness || 'ข้อควรระวังสำหรับผู้ขับขี่เพื่อสร้างความตระหนักรู้'}
          </h5>
        </div>
        <ul className="space-y-1.5 text-[11px] text-amber-100 font-medium leading-relaxed list-disc list-inside">
          <li>{isTh ? 'ควบคุมความเร็วไม่เกิน 50 กม./ชม. บนทางหลวงชนบท และไม่เกิน 30 กม./ชม. ในเขตชุมชน/โรงพยาบาล' : 'Limit speed to 50 km/h on rural routes and 30 km/h near hospitals/schools.'}</li>
          <li>{isTh ? 'ระวังระยะเบรกเพิ่มขึ้น 2 เท่าจากผิวถนนเปียกลื่นและคราบเมือกปลา/น้ำมัน' : 'Increase stopping distance 2x on wet surfaces and slippery fish-haul residues.'}</li>
          <li>{isTh ? 'ใช้เกียร์ต่ำขณะขับลงเนินลาดชัน ห้ามเหยียบคลัตช์หรือปลดเกียร์ว่างเด็ดขาด' : 'Use low gear down steep slopes; never coast in neutral.'}</li>
          <li>{isTh ? 'ให้ทางรถฉุกเฉินและระวังรถเลี้ยวกลับลำกระชั้นชิดบริเวณหน้าโรงพยาบาล' : 'Yield to emergency ambulances and watch for sudden U-turns near hospitals.'}</li>
          <li>{isTh ? 'เปิดไฟหน้ารถตลอดเวลาเพื่อเพิ่มทัศนวิสัยแก่ผู้ร่วมทางตามมาตรฐาน ATC Driver' : 'Keep headlights on at all times to maximize visibility according to ATC Driver standards.'}</li>
        </ul>
      </div>
    </div>
  );
};

export function extractRouteInfoFromLink(url: string): { origin?: string; destination?: string; label?: string } {
  if (!url) return {};
  if (url.includes('U9LkPXdiVgH8bJXZA') || url.toLowerCase().includes('schlumberger') || url.toLowerCase().includes('amarit')) {
    return {
      origin: "Schlumberger Hat Yai Integrated Base (HIB), Chalung, Hat Yai",
      destination: "Amarit Yard 4A, Ching Kho, Singhanakhon, Songkhla",
      label: "Schlumberger HIB ➔ Amarit Yard 4A (หาดใหญ่-สิงหนคร 36.2 กม.)"
    };
  }
  if (url.includes('AApHMoBoQmCuGLuQ7') || url.toLowerCase().includes('galla')) {
    return {
      origin: "The Galla Hotel, ตลาดล่าง, Bangnon, Mueang Ranong",
      destination: "Haimruangngern Seaport, Pak Nam, Mueang Ranong",
      label: "The Galla Hotel ➔ ท่าเรือแหลมเมืองเงิน (ระนอง 16.5 กม.)"
    };
  }
  const dirMatch = url.match(/\/maps\/dir\/([^\/]+)\/([^\/@]+)/);
  if (dirMatch) {
    try {
      const orig = decodeURIComponent(dirMatch[1].replace(/\+/g, ' '));
      const dest = decodeURIComponent(dirMatch[2].replace(/\+/g, ' '));
      return { origin: orig, destination: dest, label: `${orig.split(',')[0]} ➔ ${dest.split(',')[0]}` };
    } catch {}
  }
  return {};
}

export const Sidebar: React.FC<SidebarProps> = ({ 
  analysis, 
  onAnalysisComplete, 
  history, 
  journeyHistory,
  coachingHistory,
  onLoadHistory,
  onLoadJourneyHistory,
  onLoadCoachingHistory,
  onPointClick,
  onDeleteAnalysis,
  onDeleteJourneyPlan,
  onDeleteCoachingReport,
  user,
  onSignOut,
  onShowAbout,
  locale,
  setLocale,
  requestedAccident,
  clearRequestedAccident,
  onJourneyPlanComplete,
  onUpdateJourneyPlan,
  activeJourneyPlan,
  onResetJourneyPlan,
  onCoachingReportComplete,
  coachingReport,
  isFullScreen,
  toggleFullScreen
}) => {
  const [sidebarMode, setSidebarMode] = useState<'area' | 'journey' | 'coaching' | 'sdx' | 'info'>('area');
  const [historyTab, setHistoryTab] = useState<'area' | 'journey' | 'coaching'>('area');
  const [journeyOrigin, setJourneyOrigin] = useState('');
  const [journeyDest, setJourneyDest] = useState('');
  const [originCoords, setOriginCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [destCoords, setDestCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [originPlaceId, setOriginPlaceId] = useState<string | null>(null);
  const [destPlaceId, setDestPlaceId] = useState<string | null>(null);
  const [originSuggestions, setOriginSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [destSuggestions, setDestSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [showOriginDropdown, setShowOriginDropdown] = useState(false);
  const [showDestDropdown, setShowDestDropdown] = useState(false);
  const originSessionRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const destSessionRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const [waypointCoords, setWaypointCoords] = useState<({ lat: number; lng: number } | null)[]>([]);
  const [waypointPlaceIds, setWaypointPlaceIds] = useState<(string | null)[]>([]);
  const [activeWpIdx, setActiveWpIdx] = useState<number | null>(null);
  const [wpSuggestions, setWpSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const wpSessionRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const placesLib = useMapsLibrary('places');
  const routesLib = useMapsLibrary('routes');
  const geocodingLib = useMapsLibrary('geocoding');
  const geocoder = useMemo(() => (geocodingLib ? new geocodingLib.Geocoder() : null), [geocodingLib]);
  const [waypoints, setWaypoints] = useState<string[]>([]);
  const [googleMapsLink, setGoogleMapsLink] = useState('');
  const [isParsingLink, setIsParsingLink] = useState(false);
  const [showSharedJourneys, setShowSharedJourneys] = useState(false);
  const [sharedJourneySearch, setSharedJourneySearch] = useState('');
  const [clearSuccessMessage, setClearSuccessMessage] = useState<string | null>(null);
  const [hazardCount, setHazardCount] = useState<number>(4);
  const [journeyReport, setJourneyReport] = useState<JourneySafetyReport | null>(null);
  const [isGeneratingJourney, setIsGeneratingJourney] = useState(false);
  const [isGeneratingCoaching, setIsGeneratingCoaching] = useState(false);
  const [province, setProvince] = useState('');
  const [district, setDistrict] = useState('');
  const [provinceCoords, setProvinceCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [districtCoords, setDistrictCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [districtAddress, setDistrictAddress] = useState('');
  const [provinceSuggestions, setProvinceSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [districtSuggestions, setDistrictSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [showProvinceDropdown, setShowProvinceDropdown] = useState(false);
  const [showDistrictDropdown, setShowDistrictDropdown] = useState(false);
  const provinceSessionRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const districtSessionRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const [workOrderName, setWorkOrderName] = useState('');
  const [historicalData, setHistoricalData] = useState('');
  const [selectedRiskFactors, setSelectedRiskFactors] = useState<string[]>([]);
  const [customRiskInput, setCustomRiskInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isGeneratingTrends, setIsGeneratingTrends] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [historySearchTerm, setHistorySearchTerm] = useState('');
  const [detailedReport, setDetailedReport] = useState<string | null>(null);
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [deleteConfirmItem, setDeleteConfirmItem] = useState<{ id: string; type: 'area' | 'journey' | 'coaching'; label?: string } | null>(null);
  const [reportTarget, setReportTarget] = useState<Accident | Accident[] | null>(null);
  const [isJourneyPdfModalOpen, setIsJourneyPdfModalOpen] = useState(false);
  const [isTranslateMenuOpen, setIsTranslateMenuOpen] = useState(false);
  const [translateSearch, setTranslateSearch] = useState('');
  const [activeGtLang, setActiveGtLang] = useState<string>(() => getSavedGoogleLanguage());
  const [gtStatus, setGtStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  const [gtLanguages, setGtLanguages] = useState<TranslateLanguageOption[]>(WORLDWIDE_LANGUAGES);
  const translateMenuRef = useRef<HTMLDivElement | null>(null);
  const t = translations[locale];

  // Initialize Google Translate Website Element & sync worldwide language list
  useEffect(() => {
    let active = true;
    initGoogleTranslate().then((ready) => {
      if (!active) return;
      if (ready) {
        setGtStatus('ready');
        setGtLanguages(readWidgetLanguageOptions());
        const saved = getSavedGoogleLanguage();
        if (saved && saved !== 'th') {
          applyGoogleLanguage(saved);
        }
      } else {
        setGtStatus('unavailable');
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Close Google Translate dropdown on outside click or Escape
  useEffect(() => {
    if (!isTranslateMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (translateMenuRef.current && !translateMenuRef.current.contains(e.target as Node)) {
        setIsTranslateMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsTranslateMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isTranslateMenuOpen]);

  const filteredGtLanguages = useMemo(() => {
    const q = translateSearch.trim().toLowerCase();
    if (!q) return gtLanguages;
    return gtLanguages.filter(
      (lang) =>
        lang.nativeName.toLowerCase().includes(q) ||
        lang.englishName.toLowerCase().includes(q) ||
        lang.code.toLowerCase().includes(q)
    );
  }, [gtLanguages, translateSearch]);

  const handleSelectGoogleLanguage = async (langCode: string) => {
    setActiveGtLang(langCode);
    setIsTranslateMenuOpen(false);
    setTranslateSearch('');

    // Ensure React source remains in Thai so Google Translate translates accurately from pageLanguage='th'
    if (locale !== 'th') {
      setLocale('th');
    }

    const res = await applyGoogleLanguage(langCode);
    if (res === 'unavailable') {
      setGtStatus('unavailable');
      setLocale(langCode === 'th' ? 'th' : 'en');
    } else {
      setGtStatus('ready');
    }
  };

  // Sync map-side edits (route pencil/eraser, draggable/editable accident spots) back to Sidebar
  useEffect(() => {
    if (activeJourneyPlan !== undefined) {
      setJourneyReport(activeJourneyPlan);
      if (activeJourneyPlan?.requestedHazardCount) {
        setHazardCount(Math.min(10, Math.max(4, activeJourneyPlan.requestedHazardCount)));
      }
    }
  }, [activeJourneyPlan]);

  // Detected route from pasted link
  const detectedRoute = useMemo(() => {
    return extractRouteInfoFromLink(googleMapsLink);
  }, [googleMapsLink]);

  // Update local form state when analysis changes from history
  useEffect(() => {
    if (analysis && analysis.province) {
      setProvince(analysis.province || '');
      setDistrict(analysis.district || '');
      setWorkOrderName(analysis.workOrderName || '');
      setSelectedRiskFactors(analysis.customRiskFactors || []);
    }
  }, [analysis]);

  // Handle detailed report requests from components outside sidebar (e.g. Map)
  useEffect(() => {
    if (requestedAccident) {
      handleGenerateDetailedReport(requestedAccident);
      clearRequestedAccident();
    }
  }, [requestedAccident]);

  const analysisCenter = useMemo<{ lat: number; lng: number } | null>(() => {
    if (!analysis) return null;
    const spots = analysis.blackSpots || [];
    for (const s of spots) {
      if (typeof s.latitude === 'number' && !isNaN(s.latitude) && typeof s.longitude === 'number' && !isNaN(s.longitude)) {
        return { lat: s.latitude, lng: s.longitude };
      }
    }
    const accs = analysis.recentAccidents || [];
    for (const a of accs) {
      if (typeof a.latitude === 'number' && !isNaN(a.latitude) && typeof a.longitude === 'number' && !isNaN(a.longitude)) {
        return { lat: a.latitude, lng: a.longitude };
      }
    }
    return null;
  }, [analysis]);

  // Debounced Google Places Autocomplete for Origin
  useEffect(() => {
    if (!placesLib || !showOriginDropdown || googleMapsLink) {
      setOriginSuggestions([]);
      return;
    }
    const q = journeyOrigin.trim();
    if (q.length < 2) {
      setOriginSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        if (!originSessionRef.current) {
          originSessionRef.current = new placesLib.AutocompleteSessionToken();
        }
        const req: google.maps.places.AutocompleteRequest = {
          input: q,
          sessionToken: originSessionRef.current,
          includedRegionCodes: ['th'],
          region: 'th',
          language: locale,
        };
        if (analysisCenter) {
          req.locationBias = { center: analysisCenter, radius: 50000 };
        }
        const res = await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions(req);
        setOriginSuggestions(res.suggestions || []);
      } catch (err: any) {
        const msg = String(err?.message || err);
        if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('OVER_QUERY_LIMIT') || err?.status === 429) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setOriginSuggestions([]);
      }
    }, 260);
    return () => clearTimeout(timer);
  }, [placesLib, journeyOrigin, showOriginDropdown, googleMapsLink, locale, analysisCenter]);

  // Debounced Google Places Autocomplete for Destination
  useEffect(() => {
    if (!placesLib || !showDestDropdown || googleMapsLink) {
      setDestSuggestions([]);
      return;
    }
    const q = journeyDest.trim();
    if (q.length < 2) {
      setDestSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        if (!destSessionRef.current) {
          destSessionRef.current = new placesLib.AutocompleteSessionToken();
        }
        const biasPoint = originCoords || analysisCenter;
        const req: google.maps.places.AutocompleteRequest = {
          input: q,
          sessionToken: destSessionRef.current,
          includedRegionCodes: ['th'],
          region: 'th',
          language: locale,
        };
        if (originCoords) {
          req.origin = originCoords;
        }
        if (biasPoint) {
          req.locationBias = { center: biasPoint, radius: 50000 };
        }
        const res = await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions(req);
        setDestSuggestions(res.suggestions || []);
      } catch (err: any) {
        const msg = String(err?.message || err);
        if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('OVER_QUERY_LIMIT') || err?.status === 429) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setDestSuggestions([]);
      }
    }, 260);
    return () => clearTimeout(timer);
  }, [placesLib, journeyDest, showDestDropdown, googleMapsLink, locale, originCoords, analysisCenter]);

  // Debounced Google Places Autocomplete for Active Intermediate Waypoint
  useEffect(() => {
    if (!placesLib || activeWpIdx === null || googleMapsLink) {
      setWpSuggestions([]);
      return;
    }
    const q = (waypoints[activeWpIdx] || '').trim();
    if (q.length < 2) {
      setWpSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        if (!wpSessionRef.current) {
          wpSessionRef.current = new placesLib.AutocompleteSessionToken();
        }
        const biasPoint = originCoords || destCoords || analysisCenter;
        const req: google.maps.places.AutocompleteRequest = {
          input: q,
          sessionToken: wpSessionRef.current,
          includedRegionCodes: ['th'],
          region: 'th',
          language: locale,
        };
        if (originCoords) {
          req.origin = originCoords;
        }
        if (biasPoint) {
          req.locationBias = { center: biasPoint, radius: 50000 };
        }
        const res = await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions(req);
        setWpSuggestions(res.suggestions || []);
      } catch (err: any) {
        const msg = String(err?.message || err);
        if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('OVER_QUERY_LIMIT') || err?.status === 429) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setWpSuggestions([]);
      }
    }, 260);
    return () => clearTimeout(timer);
  }, [placesLib, waypoints, activeWpIdx, googleMapsLink, locale, originCoords, destCoords, analysisCenter]);

  const handleSelectPlaceSuggestion = useCallback(async (
    suggestion: google.maps.places.AutocompleteSuggestion,
    target: 'origin' | 'dest' | number
  ) => {
    if (!suggestion.placePrediction) return;
    try {
      const place = suggestion.placePrediction.toPlace();
      await place.fetchFields({ fields: ['id', 'displayName', 'formattedAddress', 'location'] });
      const dName = place.displayName || '';
      const fAddr = place.formattedAddress || '';
      const label = dName && fAddr
        ? (fAddr.startsWith(dName) ? fAddr : `${dName}, ${fAddr}`)
        : (fAddr || dName || suggestion.placePrediction.text.text);
      const rawLoc: any = place.location;
      const loc = rawLoc
        ? {
            lat: Number((typeof rawLoc.lat === 'function' ? rawLoc.lat() : rawLoc.lat).toFixed(6)),
            lng: Number((typeof rawLoc.lng === 'function' ? rawLoc.lng() : rawLoc.lng).toFixed(6)),
          }
        : null;
      const pId = place.id || suggestion.placePrediction.placeId || null;

      if (target === 'origin') {
        setJourneyOrigin(label);
        setOriginCoords(loc);
        setOriginPlaceId(pId);
        setShowOriginDropdown(false);
        setOriginSuggestions([]);
        originSessionRef.current = null;
        if (loc) onPointClick(loc.lat, loc.lng);
      } else if (target === 'dest') {
        setJourneyDest(label);
        setDestCoords(loc);
        setDestPlaceId(pId);
        setShowDestDropdown(false);
        setDestSuggestions([]);
        destSessionRef.current = null;
        if (loc) onPointClick(loc.lat, loc.lng);
      } else {
        setWaypoints((prev) => prev.map((w, i) => (i === target ? label : w)));
        setWaypointCoords((prev) => {
          const next = [...prev];
          next[target] = loc;
          return next;
        });
        setWaypointPlaceIds((prev) => {
          const next = [...prev];
          next[target] = pId;
          return next;
        });
        setActiveWpIdx(null);
        setWpSuggestions([]);
        wpSessionRef.current = null;
        if (loc) onPointClick(loc.lat, loc.lng);
      }
    } catch (err: any) {
      const msg = String(err?.message || err);
      if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('OVER_QUERY_LIMIT') || err?.status === 429) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
    }
  }, [onPointClick]);

  // Debounced Google Places Autocomplete for Area Analysis: Province
  useEffect(() => {
    if (!placesLib || !showProvinceDropdown || sidebarMode !== 'area') {
      setProvinceSuggestions([]);
      return;
    }
    const q = province.trim();
    if (q.length < 2) {
      setProvinceSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        if (!provinceSessionRef.current) {
          provinceSessionRef.current = new placesLib.AutocompleteSessionToken();
        }
        const res = await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: q,
          sessionToken: provinceSessionRef.current,
          includedRegionCodes: ['th'],
          region: 'th',
          language: locale,
        });
        setProvinceSuggestions(res.suggestions || []);
      } catch (err: any) {
        const msg = String(err?.message || err);
        if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('OVER_QUERY_LIMIT') || err?.status === 429) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setProvinceSuggestions([]);
      }
    }, 260);
    return () => clearTimeout(timer);
  }, [placesLib, province, showProvinceDropdown, sidebarMode, locale]);

  // Debounced Google Places Autocomplete for Area Analysis: District / Khet / Place
  useEffect(() => {
    if (!placesLib || !showDistrictDropdown || sidebarMode !== 'area') {
      setDistrictSuggestions([]);
      return;
    }
    const q = district.trim();
    if (q.length < 2) {
      setDistrictSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        if (!districtSessionRef.current) {
          districtSessionRef.current = new placesLib.AutocompleteSessionToken();
        }
        const provTrim = province.trim();
        const searchInput = provTrim && !q.includes(provTrim) ? `${q} ${provTrim}` : q;
        const req: google.maps.places.AutocompleteRequest = {
          input: searchInput,
          sessionToken: districtSessionRef.current,
          includedRegionCodes: ['th'],
          region: 'th',
          language: locale,
        };
        if (provinceCoords) {
          req.locationBias = { center: provinceCoords, radius: 50000 };
        }
        const res = await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions(req);
        setDistrictSuggestions(res.suggestions || []);
      } catch (err: any) {
        const msg = String(err?.message || err);
        if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('OVER_QUERY_LIMIT') || err?.status === 429) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setDistrictSuggestions([]);
      }
    }, 260);
    return () => clearTimeout(timer);
  }, [placesLib, district, province, provinceCoords, showDistrictDropdown, sidebarMode, locale]);

  const handleSelectAreaSuggestion = useCallback(async (
    suggestion: google.maps.places.AutocompleteSuggestion,
    target: 'province' | 'district'
  ) => {
    if (!suggestion.placePrediction) return;
    try {
      const place = suggestion.placePrediction.toPlace();
      await place.fetchFields({ fields: ['id', 'displayName', 'formattedAddress', 'location', 'addressComponents'] });
      const rawLoc: any = place.location;
      const loc = rawLoc
        ? {
            lat: Number((typeof rawLoc.lat === 'function' ? rawLoc.lat() : rawLoc.lat).toFixed(6)),
            lng: Number((typeof rawLoc.lng === 'function' ? rawLoc.lng() : rawLoc.lng).toFixed(6)),
          }
        : null;

      let provComp = '';
      let distComp = '';
      for (const c of (place.addressComponents || [])) {
        const types = c.types || [];
        const txt = (c.longText || c.shortText || '').trim();
        if (!txt) continue;
        if (!provComp && types.includes('administrative_area_level_1')) provComp = txt;
        if (
          !distComp &&
          (types.includes('sublocality_level_1') ||
            types.includes('administrative_area_level_2') ||
            types.includes('locality'))
        ) {
          distComp = txt;
        }
      }

      const dName = (place.displayName || suggestion.placePrediction.mainText?.text || suggestion.placePrediction.text.text || '').trim();
      const fAddr = (place.formattedAddress || '').trim();

      if (target === 'province') {
        const cleanProv = provComp || dName;
        setProvince(cleanProv);
        setProvinceCoords(loc);
        setShowProvinceDropdown(false);
        setProvinceSuggestions([]);
        provinceSessionRef.current = null;
        if (loc) onPointClick(loc.lat, loc.lng);
      } else {
        const cleanDist = dName || distComp || fAddr;
        setDistrict(cleanDist);
        setDistrictCoords(loc);
        setDistrictAddress(fAddr);
        if (!province.trim() && provComp) {
          setProvince(provComp);
        }
        setShowDistrictDropdown(false);
        setDistrictSuggestions([]);
        districtSessionRef.current = null;
        if (loc) onPointClick(loc.lat, loc.lng);
      }
    } catch (err: any) {
      const msg = String(err?.message || err);
      if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('OVER_QUERY_LIMIT') || err?.status === 429) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
    }
  }, [province, onPointClick]);

  const handleClearJourneyData = () => {
    setGoogleMapsLink('');
    setJourneyOrigin('');
    setJourneyDest('');
    setOriginCoords(null);
    setDestCoords(null);
    setOriginPlaceId(null);
    setDestPlaceId(null);
    setWaypointCoords([]);
    setWaypointPlaceIds([]);
    setActiveWpIdx(null);
    setWpSuggestions([]);
    setOriginSuggestions([]);
    setDestSuggestions([]);
    setWaypoints([]);
    setJourneyReport(null);
    setError(null);
    if (onResetJourneyPlan) {
      onResetJourneyPlan();
    }
    setClearSuccessMessage(locale === 'th' ? '✓ ล้างข้อมูลเส้นทางและแผนที่ทั้งหมดเรียบร้อยแล้ว' : '✓ All route data and map cleared successfully');
    setTimeout(() => setClearSuccessMessage(null), 3500);
  };

  const handlePasteClipboard = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.readText) {
        const text = await navigator.clipboard.readText();
        if (text && text.trim()) {
          const clean = text.trim();
          setGoogleMapsLink(clean);
          setOriginCoords(null);
          setDestCoords(null);
          setOriginPlaceId(null);
          setDestPlaceId(null);
          const info = extractRouteInfoFromLink(clean);
          if (info.origin) setJourneyOrigin(info.origin);
          if (info.destination) setJourneyDest(info.destination);
        }
      }
    } catch {
      // clipboard permission denied or not supported
    }
  };

  const toggleRiskFactor = (factor: string) => {
    setSelectedRiskFactors(prev => 
      prev.includes(factor) 
        ? prev.filter(f => f !== factor) 
        : [...prev, factor]
    );
  };

  const addCustomRiskFactor = () => {
    if (customRiskInput.trim() && !selectedRiskFactors.includes(customRiskInput.trim())) {
      setSelectedRiskFactors(prev => [...prev, customRiskInput.trim()]);
      setCustomRiskInput('');
    }
  };

  const handleReset = () => {
    setProvince('');
    setDistrict('');
    setProvinceCoords(null);
    setDistrictCoords(null);
    setDistrictAddress('');
    setProvinceSuggestions([]);
    setDistrictSuggestions([]);
    setWorkOrderName('');
    setHistoricalData('');
    setSelectedRiskFactors([]);
    setCustomRiskInput('');
    setError(null);
    setDetailedReport(null);
    setDeleteConfirmItem(null);
  };

  const handleGenerateDetailedReport = async (specificAccident?: Accident, langOverride?: 'English' | 'Thai') => {
    if (!analysis || !province || !district) return;
    
    const target = specificAccident || analysis.recentAccidents;
    setReportTarget(target);
    setIsGeneratingReport(true);
    try {
      const reportLang = langOverride || (locale === 'th' ? 'Thai' : 'English');
      const report = await getDetailedAccidentReport(
        province, 
        district, 
        target,
        reportLang
      );
      setDetailedReport(report);
      setIsReportModalOpen(true);
    } catch (err: any) {
      setError(err.message || 'Failed to generate detailed report.');
    } finally {
      setIsGeneratingReport(false);
    }
  };

  const handleGenerateTrendAnalysis = async () => {
    if (!analysis || !province || !district) return;
    
    setIsGeneratingTrends(true);
    setReportTarget(analysis.recentAccidents);
    try {
      const trends = await analyzeAccidentTrends(province, district, analysis.recentAccidents);
      setDetailedReport(trends);
      setIsReportModalOpen(true);
    } catch (err: any) {
      setError(err.message || 'Failed to generate trend analysis.');
    } finally {
      setIsGeneratingTrends(false);
    }
  };

  const resolvePlaceForRouting = useCallback(async (
    query: string,
    biasCenter?: { lat: number; lng: number } | null
  ): Promise<{ placeId: string | null; coords: { lat: number; lng: number } | null }> => {
    const trimmed = query.trim();
    if (!trimmed) return { placeId: null, coords: null };
    const coordMatch = trimmed.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
    if (coordMatch) {
      const lat = parseFloat(coordMatch[1]);
      const lng = parseFloat(coordMatch[2]);
      if (!isNaN(lat) && !isNaN(lng)) {
        return { placeId: null, coords: { lat, lng } };
      }
    }
    if (!placesLib) return { placeId: null, coords: null };

    const runSearch = async (textQuery: string) => {
      const req: google.maps.places.SearchByTextRequest = {
        textQuery,
        fields: ['id', 'location'],
        region: 'th',
        language: locale,
        maxResultCount: 1,
      };
      if (biasCenter) {
        req.locationBias = { center: biasCenter, radius: 50000 };
      }
      const res = await placesLib.Place.searchByText(req);
      const first = res?.places?.[0];
      if (!first) return null;
      const rawLoc: any = first.location;
      const coords = rawLoc
        ? {
            lat: Number((typeof rawLoc.lat === 'function' ? rawLoc.lat() : rawLoc.lat).toFixed(6)),
            lng: Number((typeof rawLoc.lng === 'function' ? rawLoc.lng() : rawLoc.lng).toFixed(6)),
          }
        : null;
      return { placeId: first.id || null, coords };
    };

    try {
      const firstTry = await runSearch(trimmed);
      if (firstTry && (firstTry.placeId || firstTry.coords)) return firstTry;
      const stripped = trimmed.replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
      if (stripped && stripped !== trimmed) {
        const secondTry = await runSearch(stripped);
        if (secondTry && (secondTry.placeId || secondTry.coords)) return secondTry;
      }
    } catch (err: any) {
      const msg = String(err?.message || err);
      if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('OVER_QUERY_LIMIT') || err?.status === 429) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
    }
    return { placeId: null, coords: null };
  }, [placesLib, locale]);

  const handleGenerateJourneyPlan = async (
    e?: React.FormEvent,
    overrideLink?: string,
    overrideOrigin?: string,
    overrideDest?: string,
    overrideWaypoints?: string[]
  ) => {
    if (e) e.preventDefault();

    let link = overrideLink !== undefined ? overrideLink : googleMapsLink;
    let origin = overrideOrigin !== undefined ? overrideOrigin : journeyOrigin;
    let dest = overrideDest !== undefined ? overrideDest : journeyDest;
    let wps = overrideWaypoints !== undefined ? overrideWaypoints : waypoints;
    let activeOrigCoords = overrideOrigin !== undefined ? null : originCoords;
    let activeDestCoords = overrideDest !== undefined ? null : destCoords;
    let activeOrigPlaceId = overrideOrigin !== undefined ? null : originPlaceId;
    let activeDestPlaceId = overrideDest !== undefined ? null : destPlaceId;

    // If link provided, extract origin/destination if empty
    if (link) {
      const extracted = extractRouteInfoFromLink(link);
      if (extracted.origin && !origin) {
        origin = extracted.origin;
        setJourneyOrigin(origin);
      }
      if (extracted.destination && !dest) {
        dest = extracted.destination;
        setJourneyDest(dest);
      }
    }

    // Validation - do not force arbitrary fallback if user wants to clear
    if (!link && (!origin || !dest)) {
      setError(locale === 'th' ? 'กรุณาระบุลิงก์ Google Maps หรือ ต้นทางและปลายทาง' : 'Please provide a Google Maps route link or Origin and Destination');
      return;
    }
    
    setIsGeneratingJourney(true);
    setError(null);
    setShowSharedJourneys(false);
    try {
      // Expand short Google Maps links via server helper so Google Routes API receives exact endpoints
      if (link && (!activeOrigCoords || !activeDestCoords || !origin || !dest)) {
        try {
          const resolved = await resolveGoogleMapsLink(link);
          if (resolved.origin && !origin) {
            origin = resolved.origin;
            setJourneyOrigin(origin);
          }
          if (resolved.destination && !dest) {
            dest = resolved.destination;
            setJourneyDest(dest);
          }
          if (resolved.coords && resolved.coords.length >= 2) {
            activeOrigCoords = resolved.coords[0];
            activeDestCoords = resolved.coords[resolved.coords.length - 1];
          }
        } catch {}
      }

      // Resolve Origin & Destination to exact Google Maps Place ID + Coordinates if user typed text or chose from Analysis
      if (placesLib) {
        if (!activeOrigPlaceId && !activeOrigCoords && origin) {
          const resolvedOrig = await resolvePlaceForRouting(origin, analysisCenter);
          if (resolvedOrig.placeId) activeOrigPlaceId = resolvedOrig.placeId;
          if (resolvedOrig.coords) activeOrigCoords = resolvedOrig.coords;
          if (overrideOrigin === undefined) {
            if (resolvedOrig.placeId) setOriginPlaceId(resolvedOrig.placeId);
            if (resolvedOrig.coords) setOriginCoords(resolvedOrig.coords);
          }
        }
        if (!activeDestPlaceId && !activeDestCoords && dest) {
          const resolvedDest = await resolvePlaceForRouting(dest, activeOrigCoords || analysisCenter);
          if (resolvedDest.placeId) activeDestPlaceId = resolvedDest.placeId;
          if (resolvedDest.coords) activeDestCoords = resolvedDest.coords;
          if (overrideDest === undefined) {
            if (resolvedDest.placeId) setDestPlaceId(resolvedDest.placeId);
            if (resolvedDest.coords) setDestCoords(resolvedDest.coords);
          }
        }
      }

      // Compute exact road route from Google Maps Platform Routes API (Route.computeRoutes)
      let googleRouteContext: GoogleRouteContext | undefined;
      const validWpEntries = (wps || [])
        .map((w, idx) => ({
          text: (w || '').trim(),
          coords: overrideWaypoints === undefined ? waypointCoords[idx] || null : null,
          placeId: overrideWaypoints === undefined ? waypointPlaceIds[idx] || null : null,
        }))
        .filter((entry) => entry.text.length > 0);

      if (routesLib && (activeOrigPlaceId || activeOrigCoords || origin) && (activeDestPlaceId || activeDestCoords || dest)) {
        const toEndpoint = (placeId: string | null, coords: { lat: number; lng: number } | null, text: string, preferCoords = false) => {
          if (!preferCoords && placeId && placesLib) return new placesLib.Place({ id: placeId });
          if (coords) return coords;
          if (placeId && placesLib) return new placesLib.Place({ id: placeId });
          return text;
        };

        // Resolve each intermediate waypoint cleanly so Thai notes/roads match Google Maps roads
        const resolvedIntermediates: google.maps.routes.Waypoint[] = [];
        const wpBias = activeOrigCoords || activeDestCoords || analysisCenter;
        for (const entry of validWpEntries) {
          if (entry.placeId && placesLib) {
            resolvedIntermediates.push({ location: new placesLib.Place({ id: entry.placeId }), via: true });
          } else if (entry.coords) {
            resolvedIntermediates.push({ location: entry.coords, via: true });
          } else if (placesLib) {
            const found = await resolvePlaceForRouting(entry.text, wpBias);
            if (found.coords) {
              resolvedIntermediates.push({ location: found.coords, via: true });
            } else if (found.placeId) {
              resolvedIntermediates.push({ location: new placesLib.Place({ id: found.placeId }), via: true });
            }
          } else {
            resolvedIntermediates.push({ location: entry.text, via: true });
          }
        }

        const extractRoutePayload = (routeRes: any): GoogleRouteContext | undefined => {
          const primaryRoute = routeRes?.routes?.[0];
          if (!primaryRoute) return undefined;
          let pts: { lat: number; lng: number }[] = [];
          if (Array.isArray(primaryRoute.path) && primaryRoute.path.length >= 2) {
            pts = primaryRoute.path.map((ll: any) => ({
              lat: Number((typeof ll.lat === 'function' ? ll.lat() : ll.lat).toFixed(6)),
              lng: Number((typeof ll.lng === 'function' ? ll.lng() : ll.lng).toFixed(6)),
            }));
          } else if (typeof primaryRoute.createPolylines === 'function') {
            const polys: google.maps.Polyline[] = primaryRoute.createPolylines();
            polys.forEach((poly) => {
              poly.getPath().getArray().forEach((ll: any) => {
                pts.push({
                  lat: Number((typeof ll.lat === 'function' ? ll.lat() : ll.lat).toFixed(6)),
                  lng: Number((typeof ll.lng === 'function' ? ll.lng() : ll.lng).toFixed(6)),
                });
              });
              poly.setMap(null);
            });
          }
          if (pts.length < 2) return undefined;

          // Keep high-resolution curve geometry while keeping Firestore payload compact
          if (pts.length > 1200) {
            const compact: { lat: number; lng: number }[] = [pts[0]];
            const step = (pts.length - 1) / 1198;
            for (let i = 1; i < 1199; i++) {
              compact.push(pts[Math.round(i * step)]);
            }
            compact.push(pts[pts.length - 1]);
            pts = compact;
          }

          const distKm = primaryRoute.distanceMeters
            ? Number((primaryRoute.distanceMeters / 1000).toFixed(1))
            : undefined;
          const mins = primaryRoute.durationMillis
            ? Math.max(1, Math.round(primaryRoute.durationMillis / 60000))
            : null;
          const durText = mins
            ? mins >= 60
              ? `${Math.floor(mins / 60)} ชม. ${mins % 60} นาที`
              : `${mins} นาที`
            : undefined;
          const rawRoadSegments = extractRoadSegmentsFromGoogleRoute(primaryRoute.legs || []);
          const uniqueRoadNames: string[] = [];
          const seenRoadKeys = new Set<string>();
          rawRoadSegments.forEach((seg) => {
            const key = seg.roadName.trim();
            if (key && !seenRoadKeys.has(key)) {
              seenRoadKeys.add(key);
              uniqueRoadNames.push(key);
            }
          });
          if (uniqueRoadNames.length === 0) {
            (primaryRoute.legs || []).forEach((leg: any) => {
              (leg.steps || []).forEach((st: any) => {
                const instr = st.navigationInstruction?.instructions;
                if (instr && typeof instr === 'string') {
                  const clean = instr.replace(/<[^>]+>/g, '').trim();
                  if (clean && !seenRoadKeys.has(clean)) {
                    seenRoadKeys.add(clean);
                    uniqueRoadNames.push(clean.slice(0, 60));
                  }
                }
              });
            });
          }
          return {
            routePath: pts,
            originCoords: pts[0],
            destCoords: pts[pts.length - 1],
            distanceKm: distKm,
            estimatedDuration: durText,
            roadNames: uniqueRoadNames.slice(0, 20),
            roadSegments: rawRoadSegments.slice(0, 35).map((s) => ({
              roadName: s.roadName,
              instruction: s.instruction,
              midLat: s.midLat,
              midLng: s.midLng,
            })),
          };
        };

        const runCompute = async (preferCoords: boolean, includeIntermediates: boolean) => {
          const request: google.maps.routes.ComputeRoutesRequest = {
            origin: toEndpoint(activeOrigPlaceId, activeOrigCoords, origin, preferCoords),
            destination: toEndpoint(activeDestPlaceId, activeDestCoords, dest, preferCoords),
            travelMode: 'DRIVING',
            routingPreference: 'TRAFFIC_AWARE',
            polylineQuality: 'HIGH_QUALITY',
            region: 'th',
            language: locale,
            computeAlternativeRoutes: false,
            fields: ['path', 'distanceMeters', 'durationMillis', 'legs'],
          };
          if (includeIntermediates && resolvedIntermediates.length > 0) {
            request.intermediates = resolvedIntermediates;
          }
          const routeRes = await (routesLib.Route as any).computeRoutes(request);
          return extractRoutePayload(routeRes);
        };

        try {
          googleRouteContext = await runCompute(false, true);
        } catch (firstErr: any) {
          const msg = String(firstErr?.message || firstErr);
          if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('OVER_QUERY_LIMIT') || firstErr?.status === 429) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
          // Retry with explicit lat/lng coordinates if Place ID wasn't routable
          try {
            if (activeOrigCoords && activeDestCoords) {
              googleRouteContext = await runCompute(true, true);
            }
          } catch {
            // Retry without problematic intermediates so route still renders via Google Routes
            try {
              if (resolvedIntermediates.length > 0) {
                googleRouteContext = await runCompute(Boolean(activeOrigCoords && activeDestCoords), false);
              }
            } catch (finalRouteErr) {
              console.warn('Google Route.computeRoutes fallback to server route:', finalRouteErr);
            }
          }
        }
      }

      const targetHazards = Math.min(10, Math.max(4, hazardCount));
      const fullRouteSegments = googleRouteContext?.roadSegments || [];

      // Sample evenly spaced checkpoints along the verified Google routePath and resolve exact centerline roads + nearby buildings
      if (googleRouteContext?.routePath && googleRouteContext.routePath.length >= 2) {
        const pts = googleRouteContext.routePath;
        const checkpointCount = Math.min(10, Math.max(targetHazards, 6));
        const sampledPts: { lat: number; lng: number }[] = [];
        for (let i = 0; i < checkpointCount; i++) {
          const ratio = checkpointCount === 1 ? 0.5 : 0.06 + (0.88 * i) / (checkpointCount - 1);
          const p = pts[Math.round(ratio * (pts.length - 1))];
          if (!p) continue;
          const prev = sampledPts[sampledPts.length - 1];
          if (!prev || haversineDistanceMeters(prev, p) >= 120) {
            sampledPts.push(p);
          }
        }

        try {
          const checkpointDetails = await Promise.all(
            sampledPts.map(async (p, idx): Promise<RouteCheckpointContext> => {
              // Step road from Google Routes navigation instruction
              let bestSegRoad = '';
              let bestSegDist = Infinity;
              for (const seg of fullRouteSegments) {
                const d = haversineDistanceMeters(p, { lat: seg.midLat, lng: seg.midLng });
                if (d < bestSegDist) {
                  bestSegDist = d;
                  bestSegRoad = seg.roadName;
                }
              }

              const [geoRes, placeRes] = await Promise.all([
                reverseGeocodeRoadAtPoint(geocoder, p.lat, p.lng, locale),
                lookupNearestGooglePlace(placesLib, p.lat, p.lng, locale, bestSegRoad || undefined),
              ]);

              const verifiedRoad = geoRes?.road || bestSegRoad || '';
              const placeMatchesVerified =
                !verifiedRoad ||
                !placeRes?.roadAndSoi ||
                doesLocationMatchRoad(placeRes.roadAndSoi, verifiedRoad);

              const soiPart =
                geoRes?.soi ||
                (placeMatchesVerified ? placeRes?.soi : '') ||
                '';

              const roadAndSoi = verifiedRoad
                ? [verifiedRoad, soiPart && !verifiedRoad.includes(soiPart) ? soiPart : ''].filter(Boolean).join(' ')
                : placeRes?.roadAndSoi || geoRes?.roadAndSoi || '';

              const subdistrict = geoRes?.subdistrict || placeRes?.subdistrict || '';
              const district = geoRes?.district || placeRes?.district || '';
              const province = geoRes?.province || placeRes?.province || '';
              const fullAddress =
                geoRes?.formattedAddress ||
                (placeMatchesVerified ? placeRes?.formattedAddress : '') ||
                [subdistrict, district, province].filter(Boolean).join(' ');

              const nearbyBuilding = placeRes?.nearbyBuilding || '';

              return {
                index: idx,
                lat: p.lat,
                lng: p.lng,
                routeRoadName: verifiedRoad || roadAndSoi,
                roadAndSoi: roadAndSoi || verifiedRoad,
                ...(nearbyBuilding ? { nearbyBuilding } : {}),
                ...(subdistrict ? { subdistrict } : {}),
                ...(district ? { district } : {}),
                ...(province ? { province } : {}),
                ...(fullAddress ? { fullAddress } : {}),
              };
            })
          );

          googleRouteContext.routeCheckpoints = checkpointDetails;

          const seenKeys = new Set<string>();
          const nearbyLandmarks: NearbyLandmarkContext[] = [];
          checkpointDetails.forEach((cp) => {
            if (!cp.roadAndSoi && !cp.nearbyBuilding) return;
            const key = `${cp.nearbyBuilding || ''}|${cp.roadAndSoi}`;
            if (seenKeys.has(key)) return;
            seenKeys.add(key);
            nearbyLandmarks.push({
              name: cp.nearbyBuilding || cp.roadAndSoi,
              road: cp.routeRoadName,
              roadAndSoi: cp.roadAndSoi,
              nearbyBuilding: cp.nearbyBuilding,
              subdistrict: cp.subdistrict,
              district: cp.district,
              formattedAddress: cp.fullAddress,
              lat: cp.lat,
              lng: cp.lng,
            });
          });
          if (nearbyLandmarks.length > 0) {
            googleRouteContext.nearbyLandmarks = nearbyLandmarks;
          }
        } catch (placeSampleErr) {
          console.warn('Google route road checkpoint lookup skipped:', placeSampleErr);
        }
      }

      const plan = await getJourneySafetyPlan(
        origin, 
        dest, 
        wps, 
        undefined, 
        analysis || undefined,
        link || undefined,
        targetHazards,
        googleRouteContext
      );

      // Client-side verification: strictly snap hazards onto routePath (<=35m) & ground location/roadAndSoi to the traveled road
      if (Array.isArray(plan.hazardsOnRoute)) {
        const routePts = googleRouteContext?.routePath || plan.routePath;
        const checkpoints = googleRouteContext?.routeCheckpoints || [];
        const landmarks = googleRouteContext?.nearbyLandmarks || [];
        let extraLookups = 0;

        plan.hazardsOnRoute = await Promise.all(
          plan.hazardsOnRoute.map(async (haz, hazIdx) => {
            let lat = haz.lat;
            let lng = haz.lng;
            if (routePts && routePts.length >= 2 && typeof lat === 'number' && typeof lng === 'number') {
              const closest = findClosestPointOnPath({ lat, lng }, routePts);
              if (closest && closest.distanceMeters > 35) {
                lat = closest.point.lat;
                lng = closest.point.lng;
              }
            }

            // Find closest verified route checkpoint to this hazard coordinate
            let nearestCp: RouteCheckpointContext | null = null;
            let nearestCpDist = Infinity;
            for (const cp of checkpoints) {
              const d = haversineDistanceMeters({ lat, lng }, { lat: cp.lat, lng: cp.lng });
              if (d < nearestCpDist) {
                nearestCpDist = d;
                nearestCp = cp;
              }
            }

            let nearestLm: NearbyLandmarkContext | null = null;
            let nearestLmDist = Infinity;
            for (const lm of landmarks) {
              const d = haversineDistanceMeters({ lat, lng }, { lat: lm.lat, lng: lm.lng });
              if (d < nearestLmDist) {
                nearestLmDist = d;
                nearestLm = lm;
              }
            }

            let verifiedRoad = nearestCp?.routeRoadName || '';
            let verifiedRoadAndSoi = nearestCp?.roadAndSoi || '';
            let nearbyBuilding = nearestCp?.nearbyBuilding || (nearestLmDist <= 1200 ? nearestLm?.nearbyBuilding : '') || haz.nearbyBuilding || '';
            let fullAddress = nearestCp?.fullAddress || (nearestLmDist <= 1200 ? nearestLm?.formattedAddress : '') || haz.fullAddress || '';

            // If no close checkpoint within 1500m, run a direct reverse geocode + nearby place lookup at the snapped road point
            if ((!verifiedRoad || nearestCpDist > 1500) && (geocoder || placesLib) && extraLookups < 6) {
              extraLookups++;
              const [geoPt, exactPlace] = await Promise.all([
                reverseGeocodeRoadAtPoint(geocoder, lat, lng, locale),
                lookupNearestGooglePlace(placesLib, lat, lng, locale, verifiedRoad || undefined),
              ]);
              if (geoPt?.road) {
                verifiedRoad = geoPt.road;
                verifiedRoadAndSoi = geoPt.roadAndSoi || geoPt.road;
                if (geoPt.formattedAddress) fullAddress = geoPt.formattedAddress;
              } else if (exactPlace?.roadAndSoi) {
                verifiedRoad = exactPlace.road || exactPlace.roadAndSoi;
                verifiedRoadAndSoi = exactPlace.roadAndSoi;
              }
              if (exactPlace?.nearbyBuilding) nearbyBuilding = exactPlace.nearbyBuilding;
              if (!fullAddress && exactPlace?.formattedAddress) fullAddress = exactPlace.formattedAddress;
            }

            if (!verifiedRoadAndSoi && nearestLm?.roadAndSoi && nearestLmDist <= 2000) {
              verifiedRoadAndSoi = nearestLm.roadAndSoi;
              verifiedRoad = nearestLm.road || nearestLm.roadAndSoi;
            }
            if (!verifiedRoadAndSoi && checkpoints.length > 0) {
              const fallbackCp = checkpoints[hazIdx % checkpoints.length];
              verifiedRoad = fallbackCp.routeRoadName;
              verifiedRoadAndSoi = fallbackCp.roadAndSoi;
              if (!nearbyBuilding && fallbackCp.nearbyBuilding) nearbyBuilding = fallbackCp.nearbyBuilding;
              if (!fullAddress && fallbackCp.fullAddress) fullAddress = fallbackCp.fullAddress;
            }

            const expectedRoad = verifiedRoad || verifiedRoadAndSoi;
            const currentRoadMatches = expectedRoad
              ? doesLocationMatchRoad(haz.roadAndSoi || '', expectedRoad)
              : true;
            const roadAndSoi = currentRoadMatches && haz.roadAndSoi
              ? haz.roadAndSoi
              : (verifiedRoadAndSoi || haz.roadAndSoi || '');

            const isGenericLoc = !haz.location || /^(จุดเฝ้าระวัง|จุดเสี่ยงที่|จุดเสี่ยงอุบัติเหตุ|จุดตัดทางร่วม|ช่วงทางโค้ง|เขตก่อสร้าง|จุดชะลอตัว|จุดคอสะพาน|สี่แยกสัญญาณไฟ)/.test(haz.location.trim());
            const locationMatchesRoad = expectedRoad
              ? doesLocationMatchRoad(haz.location || '', expectedRoad)
              : !isGenericLoc;

            let enrichedLocation = haz.location || '';
            if ((isGenericLoc || !locationMatchesRoad) && (roadAndSoi || nearbyBuilding)) {
              const bldgSuffix = nearbyBuilding && !(roadAndSoi || '').includes(nearbyBuilding)
                ? ` ใกล้ ${nearbyBuilding}`
                : '';
              const typeSuffix = haz.hazardType ? ` (${haz.hazardType})` : '';
              enrichedLocation = `${roadAndSoi}${bldgSuffix}${typeSuffix}`.trim();
            }

            return {
              ...haz,
              lat,
              lng,
              location: enrichedLocation,
              ...(roadAndSoi ? { roadAndSoi } : {}),
              ...(nearbyBuilding ? { nearbyBuilding } : {}),
              ...(fullAddress ? { fullAddress } : {}),
            };
          })
        );

        // Keep riskMatrix hazard assessment spot names synchronized with verified road locations
        if (plan.riskMatrix && Array.isArray(plan.riskMatrix.hazardAssessments)) {
          plan.riskMatrix.hazardAssessments = plan.riskMatrix.hazardAssessments.map((item, idx) => {
            const matchedHaz = plan.hazardsOnRoute[idx];
            return matchedHaz ? { ...item, spotName: matchedHaz.location } : item;
          });
        }
      }

      if (link) {
        plan.googleMapsLink = link;
      }
      plan.requestedHazardCount = targetHazards;
      setJourneyReport(plan);
      onJourneyPlanComplete(plan);
    } catch (err: any) {
      setError(err.message || 'Failed to generate journey safety plan.');
    } finally {
      setIsGeneratingJourney(false);
    }
  };

  const handleGenerateCoaching = async () => {
    if (!analysis) {
      setError(t.performAnalysisFirst);
      return;
    }
    
    setIsGeneratingCoaching(true);
    setError(null);
    try {
      const report = await getDriverCoaching(analysis, journeyReport || undefined);
      setSidebarMode('coaching');
      onCoachingReportComplete(report);
    } catch (err: any) {
      setError(err.message || 'Failed to generate coaching program.');
    } finally {
      setIsGeneratingCoaching(false);
    }
  };

  const severityStats = useMemo(() => {
    if (!analysis || !analysis.recentAccidents) return null;
    const stats = { Fatal: 0, Major: 0, Minor: 0 };
    analysis.recentAccidents.forEach(acc => {
      if (acc.severity in stats) stats[acc.severity as keyof typeof stats]++;
    });
    return stats;
  }, [analysis]);

  const analyzedLocations = useMemo(() => {
    const locs = new Set<string>();
    if (analysis && analysis.district && analysis.province) {
      locs.add(`${analysis.district}, ${analysis.province}`);
    }
    history.forEach(item => {
      if (item.district && item.province) {
        locs.add(`${item.district}, ${item.province}`);
      }
    });
    return Array.from(locs);
  }, [analysis, history]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!province || !district) {
      setError(t.fillProvinceDistrict);
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      let googleAreaContext: GoogleAreaContext | undefined;

      if (placesLib) {
        let center: { lat: number; lng: number } | null = districtCoords;
        let resolvedAddr = districtAddress;

        if (!center) {
          try {
            const areaReq: google.maps.places.SearchByTextRequest = {
              textQuery: `${district.trim()} ${province.trim()}`,
              fields: ['id', 'displayName', 'formattedAddress', 'location'],
              region: 'th',
              language: locale,
              maxResultCount: 1,
            };
            if (provinceCoords) {
              areaReq.locationBias = { center: provinceCoords, radius: 50000 };
            }
            const centerRes = await placesLib.Place.searchByText(areaReq);
            const firstPlace = centerRes?.places?.[0];
            if (firstPlace?.location) {
              const rawLoc: any = firstPlace.location;
              center = {
                lat: Number((typeof rawLoc.lat === 'function' ? rawLoc.lat() : rawLoc.lat).toFixed(6)),
                lng: Number((typeof rawLoc.lng === 'function' ? rawLoc.lng() : rawLoc.lng).toFixed(6)),
              };
              resolvedAddr = (firstPlace.formattedAddress || '').trim();
              setDistrictCoords(center);
              if (resolvedAddr) setDistrictAddress(resolvedAddr);
            }
          } catch (centerErr: any) {
            const msg = String(centerErr?.message || centerErr);
            if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('OVER_QUERY_LIMIT') || centerErr?.status === 429) {
              window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
            }
          }
        }

        if (center) {
          onPointClick(center.lat, center.lng);

          // Query real Google Maps landmarks, roads, intersections & buildings inside the selected district/khet
          const queries = await Promise.allSettled([
            placesLib.Place.searchNearby({
              fields: ['displayName', 'formattedAddress', 'addressComponents', 'location'],
              locationRestriction: { center, radius: 5000 },
              maxResultCount: 12,
              language: locale,
              region: 'th',
            }),
            placesLib.Place.searchByText({
              textQuery: `ถนน แยก สะพาน จุดกลับรถ ${district.trim()} ${province.trim()}`,
              fields: ['displayName', 'formattedAddress', 'addressComponents', 'location'],
              locationBias: { center, radius: 12000 },
              maxResultCount: 12,
              language: locale,
              region: 'th',
            }),
            placesLib.Place.searchByText({
              textQuery: `ซอย ตลาด โรงพยาบาล โรงเรียน ปั๊มน้ำมัน ${district.trim()} ${province.trim()}`,
              fields: ['displayName', 'formattedAddress', 'addressComponents', 'location'],
              locationBias: { center, radius: 10000 },
              maxResultCount: 12,
              language: locale,
              region: 'th',
            }),
          ]);

          const seenPlaceKeys = new Set<string>();
          const nearbyPlaces: GoogleAreaPlace[] = [];

          for (const settled of queries) {
            if (settled.status !== 'fulfilled') {
              const reason: any = settled.reason;
              const msg = String(reason?.message || reason || '');
              if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('OVER_QUERY_LIMIT') || reason?.status === 429) {
                window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
              }
              continue;
            }
            const list = settled.value?.places || [];
            for (const pl of list) {
              const detail = extractThaiAddressDetails(pl, center);
              if (!detail.lat || !detail.lng) continue;
              if (haversineDistanceMeters(center, { lat: detail.lat, lng: detail.lng }) > 30000) continue;
              const key = `${detail.name}|${detail.roadAndSoi}`;
              if (seenPlaceKeys.has(key)) continue;
              seenPlaceKeys.add(key);
              nearbyPlaces.push({
                name: detail.name || detail.roadAndSoi || district,
                roadAndSoi: detail.roadAndSoi || undefined,
                nearbyBuilding: detail.nearbyBuilding || undefined,
                formattedAddress: detail.formattedAddress || undefined,
                lat: detail.lat,
                lng: detail.lng,
              });
            }
          }

          googleAreaContext = {
            centerCoords: center,
            formattedAddress: resolvedAddr || undefined,
            provinceName: province,
            districtName: district,
            nearbyPlaces: nearbyPlaces.slice(0, 28),
          };
        }
      }

      const result = await analyzeArea(province, district, historicalData, selectedRiskFactors, googleAreaContext);
      result.province = province;
      result.district = district;
      result.workOrderName = workOrderName;
      result.customRiskFactors = selectedRiskFactors;
      onAnalysisComplete(result);
      setShowHistory(false);
    } catch (err: any) {
      setError(err.message || 'An error occurred during analysis.');
    } finally {
      setIsLoading(false);
    }
  };

  const getRiskColor = (risk: string) => {
    switch (risk) {
      case 'Critical': return 'bg-red-100 text-red-800 border-red-200';
      case 'High': return 'bg-orange-100 text-orange-800 border-orange-200';
      case 'Medium': return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'Low': return 'bg-green-100 text-green-800 border-green-200';
      default: return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  const translateRisk = (risk: string) => {
    switch (risk) {
      case 'Critical': return t.criticalRisk || 'Critical Risk';
      case 'High': return t.highRisk || 'High Risk';
      case 'Medium': return t.mediumRisk || 'Medium Risk';
      case 'Low': return t.lowRisk || 'Low Risk';
      case 'Safe': return t.safe || 'Safe';
      case 'Caution': return t.caution || 'Caution';
      case 'High Risk': return t.highRisk || 'High Risk';
      default: return risk;
    }
  };

  const translateSeverity = (severity: string) => {
    switch (severity) {
      case 'Fatal': return t.fatal || 'Fatal';
      case 'Major': return t.major || 'Major';
      case 'Minor': return t.minor || 'Minor';
      default: return severity;
    }
  };

  const exportToJSON = () => {
    if (!analysis) return;
    const dataStr = JSON.stringify(analysis, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `area-safety-analysis-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportToCSV = () => {
    if (!analysis) return;
    const headers = ['Location Name', 'Latitude', 'Longitude', 'Risk Level', 'Accidents', 'Injuries', 'Fatalities', 'Risk Factors', 'Recommendation'];
    const rows = analysis.blackSpots.map(spot => [
      `"${spot.locationName.replace(/"/g, '""')}"`,
      spot.latitude,
      spot.longitude,
      spot.riskLevel,
      spot.accidentCount,
      spot.injuryCount,
      spot.fatalityCount,
      `"${spot.riskFactors.join('; ').replace(/"/g, '""')}"`,
      `"${spot.recommendation.replace(/"/g, '""')}"`
    ]);
    
    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `area-safety-analysis-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportJourneyToNotepad = () => {
    if (!journeyReport) return;
    const dest = journeyDest || 'Destination';
    const orig = journeyOrigin || 'Origin';
    const matrix = journeyReport.riskMatrix;
    const dateStr = new Date().toISOString().split('T')[0];
    const timeStr = new Date().toLocaleTimeString('th-TH');

    let content = '';
    content += '================================================================================\n';
    content += '                        ATC ROAD SAFETY - DRIVER SAFETY                         \n';
    content += '                   JOURNEY SAFETY MANAGEMENT PLAN (JSP)                         \n';
    content += '================================================================================\n\n';
    content += `วันที่ / Date: ${dateStr} ${timeStr}\n`;
    content += `ต้นทาง / Origin: ${orig}\n`;
    content += `ปลายทาง / Destination: ${dest}\n`;
    if (journeyReport.estimatedDuration) content += `ระยะเวลาเดินทาง / Estimated Duration: ${journeyReport.estimatedDuration}\n`;
    if (journeyReport.distanceKm) content += `ระยะทางรวม / Distance: ${journeyReport.distanceKm} km\n`;
    content += `ระดับความปลอดภัยสายทาง / Overall Safety Rating: ${journeyReport.overallSafetyRating}\n\n`;
    content += `สรุปเส้นทางการเดินทาง / Route Summary:\n${journeyReport.routeSummary}\n\n`;

    if (matrix) {
      content += '--------------------------------------------------------------------------------\n';
      content += '                     ตารางประเมินความเสี่ยง (5x5 QHSE RISK MATRIX)              \n';
      content += '--------------------------------------------------------------------------------\n';
      content += `ระดับความน่าจะเป็น (Likelihood X): ${matrix.likelihood}/5\n`;
      content += `ระดับความรุนแรง (Severity Y):     ${matrix.severity}/5\n`;
      content += `คะแนนความเสี่ยง (Risk Score):      ${matrix.score}/25 (${matrix.level} Risk)\n\n`;
      content += 'ผังเมทริกซ์ความเสี่ยง 5x5 Grid:\n';
      content += '  S \\ L   [L1]   [L2]   [L3]   [L4]   [L5]\n';
      const sLevels = [5, 4, 3, 2, 1];
      for (const s of sLevels) {
        let rowStr = `  S${s}   `;
        for (let l = 1; l <= 5; l++) {
          const score = s * l;
          const scorePad = score < 10 ? `  ${score}` : ` ${score}`;
          const isCurr = s === matrix.severity && l === matrix.likelihood;
          rowStr += isCurr ? `[*${scorePad}]` : ` [${scorePad}]`;
        }
        content += rowStr + '\n';
      }
      content += '         ------------------------------------\n';
      content += `  * หมายเหตุ: [*${matrix.score}] คือพิกัดความเสี่ยงของแผนการเดินทางนี้\n`;
      content += '  เกณฑ์ประเมิน: Low = 1-6 (สีเขียว), Medium = 8-12 (สีเหลือง/ส้ม), High = 15-25 (สีแดง)\n\n';

      if (matrix.thaiRsc) {
        content += '--------------------------------------------------------------------------------\n';
        content += '                ข้อมูลสถิติอุบัติเหตุสายทางจากฐานข้อมูล ThaiRSC                  \n';
        content += '--------------------------------------------------------------------------------\n';
        content += `ฐานข้อมูล: ${matrix.thaiRsc.databaseName} (${matrix.thaiRsc.province})\n`;
        content += `สรุปสถิติ: ${matrix.thaiRsc.historicalAccidentSummary}\n`;
        content += `สายทางจุดเสี่ยงสะสม: ${matrix.thaiRsc.blackSpotHighway}\n`;
        content += `ปัจจัยเสี่ยงหลัก: ${matrix.thaiRsc.primaryRiskFactor}\n\n`;
      }

      if (matrix.hazardAssessments && matrix.hazardAssessments.length > 0) {
        content += 'จุดประเมินความเสี่ยงจำเพาะ (Specific Hazard Assessments Breakdown):\n';
        matrix.hazardAssessments.forEach((h, idx) => {
          content += `  ${idx + 1}. ${h.spotName} (${h.hazardType})\n`;
          content += `     - คะแนน: L${h.likelihood} x S${h.severity} = ${h.score} (${h.level} Risk)\n`;
          content += `     - มาตรการควบคุม: ${h.mitigation}\n`;
        });
        content += '\n';
      }
    }

    if (journeyReport.hazardsOnRoute && journeyReport.hazardsOnRoute.length > 0) {
      content += '--------------------------------------------------------------------------------\n';
      content += '              รายการจุดเสี่ยง สถิติอุบัติเหตุ ThaiRSC และทิศทางบนสายทาง         \n';
      content += '--------------------------------------------------------------------------------\n';
      journeyReport.hazardsOnRoute.forEach((haz, idx) => {
        content += `${idx + 1}. จุดเสี่ยง: ${haz.location} [${haz.hazardType}]\n`;
        if (haz.roadAndSoi) content += `   ถนน / ซอย (Google Maps): ${haz.roadAndSoi}\n`;
        if (haz.nearbyBuilding) content += `   อาคาร / สถานที่ใกล้เคียง: ${haz.nearbyBuilding}\n`;
        if (haz.fullAddress) content += `   ที่อยู่ / ตำบล / อำเภอ: ${haz.fullAddress}\n`;
        if (haz.roadDirection) content += `   ทิศทางเดินรถ: ${haz.roadDirection}\n`;
        if (haz.accidentCases) content += `   สถิติ ThaiRSC: ${haz.accidentCases} เคส\n`;
        content += `   ข้อควรปฏิบัติ: ${haz.mitigationAdvice || haz.description}\n\n`;
      });
    }

    if (journeyReport.weatherAlerts && journeyReport.weatherAlerts.length > 0) {
      content += '--------------------------------------------------------------------------------\n';
      content += '                     สภาพอากาศและทัศนวิสัย (Weather Alerts)                     \n';
      content += '--------------------------------------------------------------------------------\n';
      journeyReport.weatherAlerts.forEach((w) => {
        content += `• สภาพอากาศ: ${w.condition} [${w.severity}] - ผลกระทบ: ${w.impact}\n`;
      });
      content += '\n';
    }

    if (journeyReport.trafficConditions && journeyReport.trafficConditions.length > 0) {
      content += '--------------------------------------------------------------------------------\n';
      content += '                สภาพการจราจรและความหนาแน่น (Traffic Conditions)                \n';
      content += '--------------------------------------------------------------------------------\n';
      journeyReport.trafficConditions.forEach((tr) => {
        content += `• จุดจราจร: ${tr.location} - สถานะ: ${tr.status} (+${tr.delayMinutes} นาที)\n`;
      });
      content += '\n';
    }

    if (journeyReport.adviseForDriver) {
      content += '--------------------------------------------------------------------------------\n';
      content += '                 ข้อกำหนดความปลอดภัยสำหรับผู้ขับขี่ (Driver Directives)          \n';
      content += '--------------------------------------------------------------------------------\n';
      content += `${journeyReport.adviseForDriver}\n\n`;
    }

    content += '--------------------------------------------------------------------------------\n';
    content += '        การลงนามตรวจสอบและอนุมัติการเดินทาง (Pre-Trip Sign-off & Approvals)     \n';
    content += '--------------------------------------------------------------------------------\n';
    content += 'พนักงานขับรถ (Driver):        ........................................\n';
    content += 'ทะเบียนยานพาหนะ (Plate No.):   ........................................\n';
    content += 'ผลตรวจแอลกอฮอล์ (Alcohol):    0.00 mg% [ผ่านเกณฑ์ 100%]\n';
    content += 'ผู้อนุมัติการเดินทาง (Approver): ........................................\n\n';
    content += '================================================================================\n';
    content += '  ATC Road Safety Journey Safety Management System • ThaiRSC & QHSE\n';
    content += '================================================================================\n';

    // UTF-8 BOM so Notepad opens Thai characters correctly
    const blob = new Blob(['\ufeff' + content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeDest = dest.replace(/[^a-zA-Z0-9ก-๙]/g, '_').substring(0, 25);
    a.download = `Journey_Plan_${safeDest}_${dateStr}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportJourneyToWord = () => {
    if (!journeyReport) return;
    const dest = journeyDest || 'Destination';
    const orig = journeyOrigin || 'Origin';
    const matrix = journeyReport.riskMatrix;
    const dateStr = new Date().toISOString().split('T')[0];
    const timeStr = new Date().toLocaleTimeString('th-TH');

    const sLevels = [5, 4, 3, 2, 1];
    const lLevels = [1, 2, 3, 4, 5];

    let matrixHtml = '';
    if (matrix) {
      let rowsHtml = '';
      for (const s of sLevels) {
        let cellsHtml = `<td style="background-color:#fff2d6;color:#854d0e;font-weight:bold;text-align:center;padding:6px;border:1px solid #cbd5e1;font-size:11px;">S${s}</td>`;
        for (const l of lLevels) {
          const score = s * l;
          const isCurrent = s === matrix.severity && l === matrix.likelihood;
          let cellBg = '#dcfce7';
          let cellColor = '#166534';
          let borderStyle = '1px solid #bbf7d0';
          if (score >= 15) {
            cellBg = '#fee2e2';
            cellColor = '#991b1b';
            borderStyle = '1px solid #fecaca';
          } else if (score >= 8) {
            cellBg = '#fef3c7';
            cellColor = '#92400e';
            borderStyle = '1px solid #fde68a';
          }
          if (isCurrent) {
            cellBg = '#fef08a';
            cellColor = '#713f12';
            borderStyle = '3px solid #eab308';
          }
          cellsHtml += `<td style="background-color:${cellBg};color:${cellColor};font-weight:${isCurrent ? '900' : 'bold'};text-align:center;padding:6px;border:${borderStyle};font-size:12px;">${score}${isCurrent ? ' ★' : ''}</td>`;
        }
        rowsHtml += `<tr>${cellsHtml}</tr>`;
      }

      matrixHtml = `
        <div style="margin-top:16px;margin-bottom:16px;">
          <h3 style="color:#0f172a;border-bottom:2px solid #0284c7;padding-bottom:4px;font-size:14px;margin-bottom:8px;">
            ตารางการประเมินความเสี่ยง QHSE Risk Matrix (Severity × Likelihood)
          </h3>
          <p style="font-size:11px;color:#475569;margin-top:2px;margin-bottom:8px;">
            ระดับความรุนแรง (Severity Y) = <strong>${matrix.severity}/5</strong> | 
            ระดับโอกาสเกิด (Likelihood X) = <strong>${matrix.likelihood}/5</strong> | 
            คะแนนประเมินรวม = <strong style="color:${matrix.score >= 15 ? '#b91c1c' : matrix.score >= 8 ? '#b45309' : '#15803d'};font-size:13px;">${matrix.score}/25 (${matrix.level} Risk)</strong>
          </p>
          <table style="width:100%;max-width:480px;border-collapse:collapse;margin-top:6px;font-family:Arial,sans-serif;">
            <thead>
              <tr style="background-color:#f1f5f9;">
                <th style="padding:6px;border:1px solid #cbd5e1;font-size:10px;color:#334155;">S \\ L</th>
                <th style="padding:6px;border:1px solid #cbd5e1;font-size:10px;color:#0369a1;background-color:#e0f2fe;">L1 แทบไม่เกิด</th>
                <th style="padding:6px;border:1px solid #cbd5e1;font-size:10px;color:#0369a1;background-color:#e0f2fe;">L2 เกิดยาก</th>
                <th style="padding:6px;border:1px solid #cbd5e1;font-size:10px;color:#0369a1;background-color:#e0f2fe;">L3 อาจเกิดได้</th>
                <th style="padding:6px;border:1px solid #cbd5e1;font-size:10px;color:#0369a1;background-color:#e0f2fe;">L4 เกิดบ่อย</th>
                <th style="padding:6px;border:1px solid #cbd5e1;font-size:10px;color:#0369a1;background-color:#e0f2fe;">L5 เป็นประจำ</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>
          <p style="font-size:10px;color:#64748b;margin-top:4px;">★ สัญลักษณ์แสดงพิกัดความเสี่ยงของแผนการเดินทางนี้</p>
        </div>
      `;
    }

    let thaiRscHtml = '';
    if (matrix?.thaiRsc) {
      thaiRscHtml = `
        <div style="background-color:#f8fafc;border:1px solid #38bdf8;padding:12px;border-radius:6px;margin-top:14px;margin-bottom:14px;">
          <h4 style="color:#0369a1;margin:0 0 6px 0;font-size:13px;">ข้อมูลสถิติอุบัติเหตุสายทางจากฐานข้อมูล ThaiRSC (${matrix.thaiRsc.province})</h4>
          <p style="font-size:11px;color:#334155;margin:4px 0;"><strong>ฐานข้อมูล:</strong> ${matrix.thaiRsc.databaseName}</p>
          <p style="font-size:11px;color:#1e293b;margin:4px 0;line-height:1.5;">${matrix.thaiRsc.historicalAccidentSummary}</p>
          <p style="font-size:11px;color:#334155;margin:4px 0;"><strong>สายทางจุดเสี่ยงสะสม:</strong> ${matrix.thaiRsc.blackSpotHighway} | <strong>ปัจจัยเสี่ยงหลัก:</strong> ${matrix.thaiRsc.primaryRiskFactor}</p>
        </div>
      `;
    }

    let hazardsHtml = '';
    if (journeyReport.hazardsOnRoute && journeyReport.hazardsOnRoute.length > 0) {
      const hazardRows = journeyReport.hazardsOnRoute.map((haz, idx) => `
        <tr style="background-color:${idx % 2 === 0 ? '#ffffff' : '#f8fafc'};">
          <td style="padding:8px;border:1px solid #cbd5e1;text-align:center;font-weight:bold;color:#475569;">${idx + 1}</td>
          <td style="padding:8px;border:1px solid #cbd5e1;font-weight:bold;color:#0f172a;">
            ${haz.location}
            ${haz.roadAndSoi ? `<br/><span style="font-size:10px;color:#0369a1;font-weight:600;">ถนน/ซอย: ${haz.roadAndSoi}</span>` : ''}
            ${haz.nearbyBuilding ? `<br/><span style="font-size:10px;color:#b45309;font-weight:600;">ใกล้อาคาร/สถานที่: ${haz.nearbyBuilding}</span>` : ''}
            ${haz.fullAddress ? `<br/><span style="font-size:9px;color:#475569;font-weight:normal;">${haz.fullAddress}</span>` : ''}
            <br/><span style="font-size:10px;color:#64748b;font-weight:normal;">${haz.hazardType}</span>
          </td>
          <td style="padding:8px;border:1px solid #cbd5e1;color:#0284c7;font-size:11px;">${haz.roadDirection || 'ตามทิศทางสายทาง'}</td>
          <td style="padding:8px;border:1px solid #cbd5e1;text-align:center;"><span style="background-color:#fee2e2;color:#991b1b;padding:3px 8px;border-radius:4px;font-weight:bold;font-size:10px;border:1px solid #fecaca;">${haz.accidentCases ? `${haz.accidentCases} เคส` : 'Black Spot'}</span></td>
          <td style="padding:8px;border:1px solid #cbd5e1;color:#334155;font-size:11px;line-height:1.4;">${haz.mitigationAdvice || haz.description}</td>
        </tr>
      `).join('');

      hazardsHtml = `
        <div style="margin-top:16px;margin-bottom:16px;">
          <h3 style="color:#b91c1c;border-bottom:2px solid #ef4444;padding-bottom:4px;font-size:14px;margin-bottom:8px;">
            รายการจุดเสี่ยง สถิติอุบัติเหตุ ThaiRSC และทิศทางบนสายทาง (Hazard & Black Spots)
          </h3>
          <table style="width:100%;border-collapse:collapse;font-size:11px;margin-top:6px;">
            <thead>
              <tr style="background-color:#f1f5f9;color:#1e293b;font-weight:bold;">
                <th style="padding:8px;border:1px solid #cbd5e1;width:30px;">#</th>
                <th style="padding:8px;border:1px solid #cbd5e1;">จุดเสี่ยงบนสายทาง (Location)</th>
                <th style="padding:8px;border:1px solid #cbd5e1;">ทิศทางเดินรถ (Direction)</th>
                <th style="padding:8px;border:1px solid #cbd5e1;width:90px;">สถิติ ThaiRSC</th>
                <th style="padding:8px;border:1px solid #cbd5e1;">ข้อควรปฏิบัติสำหรับผู้ขับขี่ (Driver Action)</th>
              </tr>
            </thead>
            <tbody>
              ${hazardRows}
            </tbody>
          </table>
        </div>
      `;
    }

    const docHtml = `
      <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
      <head>
        <meta charset='utf-8'>
        <title>Journey Safety Management Plan - ${dest}</title>
        <style>
          @page { size: A4; margin: 20mm; }
          body { font-family: 'Segoe UI', Tahoma, Arial, sans-serif; font-size: 11pt; color: #1e293b; line-height: 1.5; }
          h1, h2, h3, h4 { font-family: 'Segoe UI', Tahoma, Arial, sans-serif; }
          table { border-collapse: collapse; width: 100%; }
        </style>
      </head>
      <body>
        <div style="border-bottom:3px solid #0284c7;padding-bottom:8px;margin-bottom:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <div>
              <span style="background-color:#1e40af;color:#ffffff;padding:2px 8px;font-size:10px;font-weight:bold;letter-spacing:1px;border-radius:3px;">ATC ROAD SAFETY</span>
              <span style="color:#64748b;font-size:10px;font-weight:bold;margin-left:8px;">ATC DRIVER QHSE</span>
            </div>
            <div style="text-align:right;font-size:10px;color:#64748b;">
              วันที่ออกเอกสาร: ${dateStr} ${timeStr}
            </div>
          </div>
          <h1 style="color:#0f172a;font-size:20pt;margin:8px 0 2px 0;">JOURNEY SAFETY MANAGEMENT PLAN (JSP)</h1>
          <p style="font-size:10pt;color:#64748b;margin:0;">แบบฟอร์มแผนการเดินทาง การประเมินความเสี่ยงสายทาง และข้อมูลสถิติอุบัติเหตุ ThaiRSC</p>
        </div>

        <table style="width:100%;border:1px solid #cbd5e1;background-color:#f8fafc;margin-bottom:14px;">
          <tr>
            <td style="padding:8px;border:1px solid #cbd5e1;font-size:11px;"><strong>จุดเริ่มต้น (Origin):</strong> ${orig}</td>
            <td style="padding:8px;border:1px solid #cbd5e1;font-size:11px;"><strong>ปลายทาง (Destination):</strong> ${dest}</td>
          </tr>
          <tr>
            <td style="padding:8px;border:1px solid #cbd5e1;font-size:11px;"><strong>ระยะทางรวม:</strong> ${journeyReport.distanceKm ? `${journeyReport.distanceKm} km` : 'ตามเส้นทาง'}</td>
            <td style="padding:8px;border:1px solid #cbd5e1;font-size:11px;"><strong>เวลาเดินทางโดยประมาณ:</strong> ${journeyReport.estimatedDuration || 'ตามสภาพจราจร'}</td>
          </tr>
          <tr>
            <td colspan="2" style="padding:8px;border:1px solid #cbd5e1;font-size:11px;">
              <strong>ระดับความปลอดภัยสายทางโดยรวม (Overall Safety):</strong> 
              <span style="background-color:${journeyReport.overallSafetyRating === 'High Risk' ? '#fee2e2' : '#dbeafe'};color:${journeyReport.overallSafetyRating === 'High Risk' ? '#991b1b' : '#1e40af'};padding:2px 8px;border-radius:4px;font-weight:bold;border:1px solid #cbd5e1;">
                ${journeyReport.overallSafetyRating}
              </span>
            </td>
          </tr>
        </table>

        <div style="margin-bottom:14px;">
          <h3 style="color:#0f172a;font-size:12pt;margin-bottom:4px;">สรุปเส้นทางและการประเมิน (Route Summary)</h3>
          <p style="font-size:10.5pt;color:#334155;line-height:1.6;margin:0;">${journeyReport.routeSummary}</p>
        </div>

        ${matrixHtml}
        ${thaiRscHtml}
        ${hazardsHtml}

        ${journeyReport.adviseForDriver ? `
          <div style="background-color:#fffbeb;border:1px solid #fde68a;padding:12px;border-radius:6px;margin-top:14px;margin-bottom:14px;">
            <h4 style="color:#92400e;margin:0 0 6px 0;font-size:12px;">คำแนะนำและข้อกำหนดความปลอดภัยสำหรับผู้ขับขี่ (Driver Directives)</h4>
            <p style="font-size:10.5pt;color:#78350f;margin:0;line-height:1.5;">${journeyReport.adviseForDriver.replace(/\n/g, '<br/>')}</p>
          </div>
        ` : ''}

        <div style="margin-top:20px;border-top:2px solid #0f172a;padding-top:10px;">
          <h3 style="font-size:11pt;color:#0f172a;margin-bottom:8px;">การลงนามตรวจสอบและอนุมัติการเดินทาง (Driver Pre-Trip & Dispatcher Approval)</h3>
          <table style="width:100%;border:1px solid #cbd5e1;">
            <tr style="background-color:#f1f5f9;">
              <th style="padding:8px;border:1px solid #cbd5e1;font-size:10px;text-align:left;">พนักงานขับรถ (Driver)</th>
              <th style="padding:8px;border:1px solid #cbd5e1;font-size:10px;text-align:left;">ทะเบียนยานพาหนะ (Plate)</th>
              <th style="padding:8px;border:1px solid #cbd5e1;font-size:10px;text-align:left;">ตรวจวัดแอลกอฮอล์ (Alcohol)</th>
              <th style="padding:8px;border:1px solid #cbd5e1;font-size:10px;text-align:left;">ผู้อนุมัติการเดินทาง (Approver)</th>
            </tr>
            <tr>
              <td style="padding:14px 8px;border:1px solid #cbd5e1;font-size:11px;">ลงชื่อ: ........................................</td>
              <td style="padding:14px 8px;border:1px solid #cbd5e1;font-size:11px;">เลขทะเบียน: .............................</td>
              <td style="padding:14px 8px;border:1px solid #cbd5e1;font-size:11px;color:#166534;font-weight:bold;">0.00 mg% [ผ่านเกณฑ์ 100%]</td>
              <td style="padding:14px 8px;border:1px solid #cbd5e1;font-size:11px;">ลงชื่อ: ........................................</td>
            </tr>
          </table>
        </div>

        <div style="margin-top:24px;text-align:center;font-size:9pt;color:#94a3b8;border-top:1px solid #e2e8f0;padding-top:8px;">
          ATC Road Safety Journey Safety Management System • Powered by ThaiRSC Road Safety & Risk Matrix Standards
        </div>
      </body>
      </html>
    `;

    const blob = new Blob(['\ufeff' + docHtml], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeDest = dest.replace(/[^a-zA-Z0-9ก-๙]/g, '_').substring(0, 25);
    a.download = `Journey_Plan_${safeDest}_${dateStr}.doc`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className={`w-full ${isFullScreen ? '' : 'md:w-96 md:flex-none'} flex-1 min-h-0 md:h-full bg-[#0a0a0a] border-t md:border-t-0 md:border-r border-white/10 flex flex-col shadow-lg z-10 overflow-hidden text-white print:w-full print:h-auto print:shadow-none print:border-none print:overflow-visible`}>
      {/* Mode Toggle */}
      <div className="hidden p-2 bg-white/5 border-b border-white/10 print-hide shrink-0">
        <button
          onClick={() => setSidebarMode('area')}
          className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-bold transition-all ${sidebarMode === 'area' ? 'bg-blue-600 text-white shadow-lg' : 'text-white/40 hover:text-white/60'}`}
        >
          <MapPin className="w-4 h-4" />
          {t.areaAnalysis}
        </button>
        <button
          onClick={() => setSidebarMode('journey')}
          className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-bold transition-all ${sidebarMode === 'journey' ? 'bg-blue-600 text-white shadow-lg' : 'text-white/40 hover:text-white/60'}`}
        >
          <Route className="w-4 h-4" />
          {t.journeyPlan}
        </button>
        <button
          onClick={() => setSidebarMode('coaching')}
          className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-bold transition-all ${sidebarMode === 'coaching' ? 'bg-blue-600 text-white shadow-lg' : 'text-white/40 hover:text-white/60'}`}
        >
          <GraduationCap className="w-4 h-4" />
          {t.driverCoaching || 'Coaching'}
        </button>
        <button
          onClick={() => setSidebarMode('sdx')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-all ${sidebarMode === 'sdx' ? 'bg-blue-600 text-white shadow-lg' : 'text-white/40 hover:text-white/60'}`}
          title="ATC Driver Tracking"
        >
          <Truck className="w-4 h-4" />
          ATC Driver
        </button>
      </div>

      <div className="relative z-30 shrink-0 p-4 md:p-6 border-b border-white/10 bg-white/5 print:bg-white print:border-b-2 print:border-gray-800 print:p-0 print:pb-4 print:mb-4">
        <div className="flex items-center justify-between mb-3 print-hide">
          <div className="flex items-center gap-2">
            {user.photoURL ? (
              <img src={user.photoURL} alt={user.displayName || ''} className="w-8 h-8 rounded-full border border-white/10" referrerPolicy="no-referrer" />
            ) : (
              <div className="w-8 h-8 rounded-full bg-blue-900/40 flex items-center justify-center text-blue-400">
                <UserIcon className="w-4 h-4" />
              </div>
            )}
            <div className="flex flex-col">
              <span className="text-xs font-bold text-white truncate max-w-[120px]">{user.displayName || 'User'}</span>
              <span className="text-[10px] text-white/50 truncate max-w-[120px]">{user.email}</span>
            </div>
          </div>
          <div ref={translateMenuRef} className="relative flex items-center gap-1">
            <button
              type="button"
              onClick={() => setIsTranslateMenuOpen((prev) => !prev)}
              title="Google Translate — แปลภาษาทั่วโลก / Translate Worldwide"
              aria-expanded={isTranslateMenuOpen}
              className="notranslate flex items-center gap-1.5 px-2.5 py-1 bg-white/5 border border-white/15 rounded-full text-white/85 hover:text-blue-400 hover:border-blue-400/40 hover:bg-blue-900/25 transition-all text-[10px] font-bold mr-1"
            >
              <Globe className="w-3 h-3 text-blue-400 shrink-0" />
              <span className="uppercase tracking-wider">
                {activeGtLang === 'zh-CN' ? 'ZH' : activeGtLang === 'zh-TW' ? 'TW' : activeGtLang}
              </span>
              <ChevronDown className={`w-2.5 h-2.5 opacity-60 transition-transform ${isTranslateMenuOpen ? 'rotate-180' : ''}`} />
            </button>
            <button 
              onClick={onShowAbout}
              className="p-2 text-white/40 hover:text-blue-400 hover:bg-blue-900/20 rounded-full transition-colors"
              title={t.aboutTitle}
            >
              <Info className="w-4 h-4" />
            </button>
            {toggleFullScreen && (
              <button 
                onClick={toggleFullScreen}
                className="hidden md:flex p-2 text-white/40 hover:text-blue-400 hover:bg-blue-900/20 rounded-full transition-colors"
                title={isFullScreen ? t.exitFullScreen : t.fullScreen}
              >
                {isFullScreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
            )}
            <button 
              onClick={onSignOut}
              className="p-2 text-white/40 hover:text-red-400 hover:bg-red-900/20 rounded-full transition-colors"
              title={t.signOut}
            >
              <LogOut className="w-4 h-4" />
            </button>
            {isTranslateMenuOpen && (
              <div className="notranslate absolute right-0 top-full mt-2 w-64 rounded-xl border border-white/15 bg-[#0B111E] shadow-2xl z-50 overflow-hidden">
                <div className="px-3 py-2.5 border-b border-white/10 bg-white/[0.03]">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-white flex items-center gap-1.5">
                      <Languages className="w-3.5 h-3.5 text-blue-400" />
                      Google Translate
                    </span>
                    <span className="text-[10px] text-white/45">
                      {gtLanguages.length}+ Languages
                    </span>
                  </div>
                  <div className="mt-2 relative">
                    <Search className="w-3 h-3 text-white/40 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={translateSearch}
                      onChange={(e) => setTranslateSearch(e.target.value)}
                      placeholder="Search language / ค้นหาภาษา..."
                      className="w-full pl-7 pr-2.5 py-1.5 rounded-lg bg-black/50 border border-white/10 text-[11px] text-white placeholder-white/35 focus:outline-none focus:border-blue-500/60"
                      autoFocus
                    />
                  </div>
                </div>
                <div className="max-h-60 overflow-y-auto p-1.5 space-y-0.5">
                  {filteredGtLanguages.length > 0 ? (
                    filteredGtLanguages.map((lang) => {
                      const isSelected = activeGtLang === lang.code;
                      return (
                        <button
                          key={lang.code}
                          type="button"
                          onClick={() => handleSelectGoogleLanguage(lang.code)}
                          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left text-xs transition-colors ${
                            isSelected
                              ? 'bg-blue-600/25 text-blue-300 font-semibold'
                              : 'text-white/80 hover:bg-white/10 hover:text-white'
                          }`}
                        >
                          <div className="min-w-0 pr-2">
                            <div className="truncate leading-snug">{lang.nativeName}</div>
                            {lang.englishName !== lang.nativeName && (
                              <div className="text-[10px] text-white/40 truncate">{lang.englishName}</div>
                            )}
                          </div>
                          {isSelected && <Check className="w-3.5 h-3.5 text-blue-400 shrink-0" />}
                        </button>
                      );
                    })
                  ) : (
                    <div className="px-3 py-4 text-center text-[11px] text-white/40">
                      No matching language found
                    </div>
                  )}
                </div>
                {gtStatus === 'unavailable' && (
                  <div className="px-3 py-2 border-t border-white/10 bg-amber-500/10 text-[10px] text-amber-200 flex items-center justify-between gap-2">
                    <span>Fallback EN/TH active</span>
                    <a
                      href={`https://translate.google.com/translate?sl=th&tl=${encodeURIComponent(activeGtLang === 'th' ? 'en' : activeGtLang)}&u=${encodeURIComponent(typeof window !== 'undefined' ? window.location.href : '')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline font-semibold text-amber-300 hover:text-amber-200 shrink-0"
                    >
                      Google Translate ↗
                    </a>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
        <div className="flex items-center justify-between mb-1 md:mb-2">
          <div className="flex items-center gap-2 md:gap-3">
            <ShieldCheck className="w-6 h-6 md:w-8 md:h-8 text-blue-500 print:text-gray-900" />
            <h1 className="text-lg md:text-xl font-bold text-white leading-tight">{t.roadSafetyAnalyzer}</h1>
          </div>
          <button 
            onClick={() => setShowHistory(!showHistory)}
            className={`p-2 rounded-full transition-colors print:hidden ${
              showHistory ? 'text-blue-400 bg-blue-900/30' : 'text-white/50 hover:text-blue-400 hover:bg-blue-900/30'
            }`}
            title={t.historyTitle}
          >
            <History className="w-5 h-5" />
          </button>
        </div>
        <p className="text-xs md:text-sm text-white/50 mt-1 md:mt-2 print:text-gray-800">{t.evaluateIntro}</p>
      </div>

      <div className="px-4 md:px-6 py-2 border-b border-white/5 bg-black/20 print-hide shrink-0">
        <div className="flex bg-white/5 p-1 rounded-lg">
          <button
            onClick={() => { setSidebarMode('area'); setShowHistory(false); }}
            className={`flex-1 py-1.5 text-[10px] sm:text-xs font-bold rounded-md transition-all ${sidebarMode === 'area' ? 'bg-blue-600 text-white shadow-sm' : 'text-white/50 hover:text-white/80'}`}
          >
            {t.areaAnalysis || 'Area'}
          </button>
          <button
            onClick={() => { setSidebarMode('journey'); setShowHistory(false); }}
            className={`flex-1 py-1.5 text-[10px] sm:text-xs font-bold rounded-md transition-all ${sidebarMode === 'journey' ? 'bg-blue-600 text-white shadow-sm' : 'text-white/50 hover:text-white/80'}`}
          >
            {t.journeyPlan || 'Journey'}
          </button>
          <button
            onClick={() => { setSidebarMode('coaching'); setShowHistory(false); }}
            className={`flex-1 py-1.5 text-[10px] sm:text-xs font-bold rounded-md transition-all ${sidebarMode === 'coaching' ? 'bg-blue-600 text-white shadow-sm' : 'text-white/50 hover:text-white/80'}`}
          >
            {t.driverCoaching || 'Coaching'}
          </button>
          <button
            onClick={() => { setSidebarMode('sdx'); setShowHistory(false); }}
            className={`flex-1 py-1.5 px-1 text-[10px] sm:text-xs font-bold rounded-md transition-all whitespace-nowrap text-center ${sidebarMode === 'sdx' ? 'bg-blue-600 text-white shadow-sm' : 'text-white/50 hover:text-white/80'}`}
            title="พนักงาน ATC Driver (งาน & ใบรับรอง)"
          >
            ATC Driver
          </button>
          <button
            onClick={() => { setSidebarMode('info'); setShowHistory(false); }}
            className={`flex-1 py-1.5 text-[10px] sm:text-xs font-bold rounded-md transition-all ${sidebarMode === 'info' ? 'bg-blue-600 text-white shadow-sm' : 'text-white/50 hover:text-white/80'}`}
          >
            {t.aboutTitle || 'Info'}
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain touch-pan-y custom-scrollbar print:overflow-visible">
        {showHistory ? (
          <div className="p-4 md:p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-white">{t.historyTitle}</h2>
              <button 
                onClick={() => {
                  setShowHistory(false);
                  setHistorySearchTerm('');
                }}
                className="text-sm text-blue-400 hover:text-blue-300"
              >
                {t.backToForm}
              </button>
            </div>

            <div className="flex bg-white/5 p-1 rounded-lg mb-4">
              <button
                onClick={() => setHistoryTab('area')}
                className={`flex-1 py-1.5 text-[10px] sm:text-xs font-bold rounded-md transition-all ${historyTab === 'area' ? 'bg-blue-600 text-white shadow-sm' : 'text-white/50 hover:text-white/80'}`}
              >
                {t.areaAnalysis || 'Area'}
              </button>
              <button
                onClick={() => setHistoryTab('journey')}
                className={`flex-1 py-1.5 text-[10px] sm:text-xs font-bold rounded-md transition-all ${historyTab === 'journey' ? 'bg-blue-600 text-white shadow-sm' : 'text-white/50 hover:text-white/80'}`}
              >
                {t.journeyPlan || 'Journey'}
              </button>
              <button
                onClick={() => setHistoryTab('coaching')}
                className={`flex-1 py-1.5 text-[10px] sm:text-xs font-bold rounded-md transition-all ${historyTab === 'coaching' ? 'bg-blue-600 text-white shadow-sm' : 'text-white/50 hover:text-white/80'}`}
              >
                {t.driverCoaching || 'Coaching'}
              </button>
            </div>

            <div className="relative mb-4">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-white/40" />
              <input
                type="text"
                placeholder={t.searchHistoryPlaceholder}
                value={historySearchTerm}
                onChange={(e) => setHistorySearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-white/5 border border-white/10 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-xs text-white placeholder:text-white/30"
              />
              {historySearchTerm && (
                <button 
                  onClick={() => setHistorySearchTerm('')}
                  className="absolute right-3 top-2.5 text-white/40 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="space-y-3">
              {historyTab === 'area' && (
                history.length === 0 ? (
                  <div className="text-center py-10 px-4 border border-dashed border-white/10 rounded-xl">
                    <History className="w-10 h-10 text-white/10 mx-auto mb-3" />
                    <p className="text-sm text-white/40">{t.noHistory}</p>
                    <p className="text-[10px] text-white/20 mt-1">{t.startNewAnalysis}</p>
                  </div>
                ) : history.filter(item => {
                  const searchLower = historySearchTerm.toLowerCase();
                  return (
                    item.workOrderName?.toLowerCase().includes(searchLower) ||
                    item.province?.toLowerCase().includes(searchLower) ||
                    item.district?.toLowerCase().includes(searchLower) ||
                    item.createdBy?.toLowerCase().includes(searchLower)
                  );
                }).length === 0 ? (
                  <div className="text-center py-10 px-4">
                    <Search className="w-10 h-10 text-white/10 mx-auto mb-3" />
                    <p className="text-sm text-white/40">{t.noMatches} "{historySearchTerm}"</p>
                  </div>
                ) : (
                  history
                    .filter(item => {
                      const searchLower = historySearchTerm.toLowerCase();
                      return (
                        item.workOrderName?.toLowerCase().includes(searchLower) ||
                        item.province?.toLowerCase().includes(searchLower) ||
                        item.district?.toLowerCase().includes(searchLower) ||
                        item.createdBy?.toLowerCase().includes(searchLower)
                      );
                    })
                    .map((item) => (
                    <div className="relative group/item" key={item.id}>
                      <button
                        onClick={() => {
                          onLoadHistory(item);
                          setShowHistory(false);
                          setHistorySearchTerm('');
                        }}
                        className="w-full text-left p-3 border border-white/10 rounded-lg hover:border-blue-500/50 hover:bg-white/5 transition-colors group"
                      >
                        <div className="flex justify-between items-start mb-1">
                          <span className="font-medium text-white text-sm truncate pr-16">
                            {item.workOrderName || `${item.district}, ${item.province}`}
                          </span>
                          <ChevronRight className="w-4 h-4 text-white/40 group-hover:text-blue-400 shrink-0 mt-0.5" />
                        </div>
                        {item.workOrderName && (
                          <div className="text-[10px] text-white/60 mb-1 truncate">
                            {item.district}, {item.province}
                          </div>
                        )}
                        <div className="flex flex-col gap-0.5 text-[10px] text-white/40">
                          <div className="flex justify-between items-center">
                            <span>{new Date(item.timestamp || 0).toLocaleDateString()}</span>
                            {item.createdBy && <span className="text-blue-400/60">{t.by}: {item.createdBy}</span>}
                          </div>
                          {item.lastUpdatedBy && item.lastUpdatedBy !== item.createdBy && (
                            <div className="text-right">{t.updatedBy}: {item.lastUpdatedBy}</div>
                          )}
                        </div>
                        <div className="mt-2 flex items-center gap-2">
                          <span className={`text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded ${getRiskColor(item.overallRisk)}`}>
                            {translateRisk(item.overallRisk)}
                          </span>
                          <span className="text-xs text-white/40">{item.blackSpots.length} {t.spots}</span>
                        </div>
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteConfirmItem({
                            id: item.id!,
                            type: 'area',
                            label: item.workOrderName || `${item.district}, ${item.province}`
                          });
                        }}
                        className="absolute top-3 right-8 p-1.5 text-white/30 hover:text-red-400 hover:bg-red-900/20 rounded-md transition-all z-10 cursor-pointer"
                        title="Delete Analysis"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )
              )}

              {historyTab === 'journey' && (
                journeyHistory.length === 0 ? (
                  <div className="text-center py-10 px-4 border border-dashed border-white/10 rounded-xl">
                    <Route className="w-10 h-10 text-white/10 mx-auto mb-3" />
                    <p className="text-sm text-white/40">{t.noHistory}</p>
                  </div>
                ) : journeyHistory.filter(item => {
                  const searchLower = historySearchTerm.toLowerCase();
                  return (
                    item.origin?.toLowerCase().includes(searchLower) ||
                    item.destination?.toLowerCase().includes(searchLower) ||
                    item.createdBy?.toLowerCase().includes(searchLower)
                  );
                }).length === 0 ? (
                  <div className="text-center py-10 px-4">
                    <Search className="w-10 h-10 text-white/10 mx-auto mb-3" />
                    <p className="text-sm text-white/40">{t.noMatches} "{historySearchTerm}"</p>
                  </div>
                ) : (
                  journeyHistory
                    .filter(item => {
                      const searchLower = historySearchTerm.toLowerCase();
                      return (
                        item.origin?.toLowerCase().includes(searchLower) ||
                        item.destination?.toLowerCase().includes(searchLower) ||
                        item.createdBy?.toLowerCase().includes(searchLower)
                      );
                    })
                    .map((item) => (
                    <div className="relative group/item" key={item.id}>
                      <button
                        onClick={() => {
                          onLoadJourneyHistory(item);
                          setJourneyReport(item);
                          setJourneyOrigin(item.origin || '');
                          setJourneyDest(item.destination || '');
                          setWaypoints(item.waypoints || []);
                          setGoogleMapsLink(item.googleMapsLink || '');
                          setSidebarMode('journey');
                          setShowHistory(false);
                          setHistorySearchTerm('');
                        }}
                        className="w-full text-left p-3 border border-white/10 rounded-lg hover:border-blue-500/50 hover:bg-white/5 transition-colors group"
                      >
                        <div className="flex justify-between items-start mb-1">
                          <span className="font-medium text-white text-sm truncate pr-16">
                            {item.origin} → {item.destination}
                          </span>
                          <ChevronRight className="w-4 h-4 text-white/40 group-hover:text-blue-400 shrink-0 mt-0.5" />
                        </div>
                        <div className="flex flex-col gap-0.5 text-[10px] text-white/40">
                          <div className="flex justify-between items-center">
                            <span>{new Date(item.timestamp || 0).toLocaleDateString()}</span>
                            {item.createdBy && <span className="text-blue-400/60">{t.by}: {item.createdBy}</span>}
                          </div>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <span className={`text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded ${item.overallSafetyRating === 'High Risk' ? 'bg-red-500 text-white' : item.overallSafetyRating === 'Caution' ? 'bg-orange-500 text-white' : 'bg-blue-500 text-white'}`}>
                            {translateRisk(item.overallSafetyRating)}
                          </span>
                          {item.hazardsOnRoute && (
                            <span className="text-[10px] text-red-300 bg-red-500/15 px-1.5 py-0.5 rounded font-bold">
                              ⚠️ {item.hazardsOnRoute.length}
                            </span>
                          )}
                          {item.distanceKm && (
                            <span className="text-[10px] text-sky-300 bg-sky-500/15 px-1.5 py-0.5 rounded font-mono">
                              {item.distanceKm} km
                            </span>
                          )}
                        </div>
                      </button>
                      {item.id && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteConfirmItem({
                              id: item.id!,
                              type: 'journey',
                              label: `${item.origin} → ${item.destination}`
                            });
                          }}
                          className="absolute top-3 right-8 p-1.5 text-white/30 hover:text-red-400 hover:bg-red-900/20 rounded-md transition-all z-10 cursor-pointer"
                          title={t.delete}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))
                )
              )}

              {historyTab === 'coaching' && (
                coachingHistory.length === 0 ? (
                  <div className="text-center py-10 px-4 border border-dashed border-white/10 rounded-xl">
                    <GraduationCap className="w-10 h-10 text-white/10 mx-auto mb-3" />
                    <p className="text-sm text-white/40">{t.noHistory}</p>
                  </div>
                ) : coachingHistory.filter(item => {
                  const searchLower = historySearchTerm.toLowerCase();
                  return (
                    item.locationContext?.toLowerCase().includes(searchLower) ||
                    item.createdBy?.toLowerCase().includes(searchLower)
                  );
                }).length === 0 ? (
                  <div className="text-center py-10 px-4">
                    <Search className="w-10 h-10 text-white/10 mx-auto mb-3" />
                    <p className="text-sm text-white/40">{t.noMatches} "{historySearchTerm}"</p>
                  </div>
                ) : (
                  coachingHistory
                    .filter(item => {
                      const searchLower = historySearchTerm.toLowerCase();
                      return (
                        item.locationContext?.toLowerCase().includes(searchLower) ||
                        item.createdBy?.toLowerCase().includes(searchLower)
                      );
                    })
                    .map((item) => (
                    <div className="relative group/item" key={item.id}>
                      <button
                        onClick={() => {
                          onLoadCoachingHistory(item);
                          setSidebarMode('coaching');
                          setShowHistory(false);
                          setHistorySearchTerm('');
                        }}
                        className="w-full text-left p-3 border border-white/10 rounded-lg hover:border-blue-500/50 hover:bg-white/5 transition-colors group"
                      >
                        <div className="flex justify-between items-start mb-1">
                          <span className="font-medium text-white text-sm truncate pr-16">
                            {t.driverCoaching} {item.locationContext ? `- ${item.locationContext}` : ''}
                          </span>
                          <ChevronRight className="w-4 h-4 text-white/40 group-hover:text-blue-400 shrink-0 mt-0.5" />
                        </div>
                        <div className="flex flex-col gap-0.5 text-[10px] text-white/40">
                          <div className="flex justify-between items-center">
                            <span>{new Date(item.timestamp || 0).toLocaleDateString()}</span>
                            {item.createdBy && <span className="text-blue-400/60">{t.by}: {item.createdBy}</span>}
                          </div>
                        </div>
                      </button>
                      {item.id && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteConfirmItem({
                              id: item.id!,
                              type: 'coaching',
                              label: item.locationContext || t.driverCoaching
                            });
                          }}
                          className="absolute top-3 right-8 p-1.5 text-white/30 hover:text-red-400 hover:bg-red-900/20 rounded-md transition-all z-10 cursor-pointer"
                          title={t.delete}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))
                )
              )}
            </div>
          </div>
        ) : (
          <div className="p-4 md:p-6 print:p-0">
            <div className="space-y-6">
              {sidebarMode === 'sdx' ? (
                <SDXEmployeeManagement
                  user={user}
                  locale={locale}
                  currentAnalysis={analysis}
                  currentJourneyPlan={journeyReport}
                />
              ) : sidebarMode === 'info' ? (
                <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-10">
                  <div className="bg-emerald-950/30 border border-emerald-500/30 p-5 rounded-2xl shadow-xl">
                    <div className="flex items-center gap-2.5 mb-2">
                      <GraduationCap className="w-5 h-5 text-emerald-400 shrink-0" />
                      <span className="text-xs font-black uppercase tracking-wider text-emerald-300">
                        {t.freeEducationalBadge}
                      </span>
                    </div>
                    <p className="text-xs text-emerald-100/70 leading-relaxed">
                      {t.freeEducationalNotice}
                    </p>
                  </div>

                  <div className="bg-blue-900/10 border border-blue-500/30 p-6 rounded-2xl shadow-xl">
                    <div className="flex items-center gap-3 mb-4">
                      <div className="p-2 bg-blue-500/20 rounded-lg">
                        <Info className="w-6 h-6 text-blue-400" />
                      </div>
                      <h3 className="text-xl font-bold text-white">{t.aboutTitle || 'Road Safety Information'}</h3>
                    </div>
                    
                    <p className="text-sm text-white/70 leading-relaxed mb-6 font-medium">
                      {t.thailandSafetyContext}
                    </p>

                    <a 
                      href="https://extranet.who.int/roadsafety/death-on-the-roads/#country_or_area/THA"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between p-4 bg-white/5 border border-white/10 rounded-xl hover:bg-white/10 transition-all group active:scale-95"
                    >
                      <div className="flex items-center gap-3">
                        <ExternalLink className="w-5 h-5 text-blue-400" />
                        <span className="text-sm font-bold text-white group-hover:text-blue-400 transition-colors">
                          {t.whoRoadSafetyLink}
                        </span>
                      </div>
                      <ChevronRight className="w-4 h-4 text-white/40" />
                    </a>
                  </div>

                  <div className="p-6 bg-white/5 border border-white/10 rounded-2xl shadow-xl">
                    <div className="flex items-center gap-3 mb-4">
                      <div className="p-2 bg-blue-500/10 rounded-lg text-blue-400">
                        <ThumbsUp className="w-6 h-6" />
                      </div>
                      <h3 className="text-lg font-bold text-white">Credits & Values</h3>
                    </div>
                    <p className="text-sm text-white/60 leading-relaxed italic mb-6">
                      {t.credits}
                    </p>
                    <div className="pt-4 border-t border-white/5">
                      <div className="flex items-center justify-center gap-2 text-blue-400 font-black text-xs uppercase tracking-widest">
                        <ShieldCheck className="w-4 h-4" />
                        <span>{t.staySafe}</span>
                      </div>
                    </div>
                  </div>
                </div>
              ) : sidebarMode === 'journey' ? (
                <>
                  <div className="bg-emerald-950/25 border border-emerald-500/30 px-3 py-2 rounded-xl flex items-center gap-2">
                    <GraduationCap className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span className="text-[10px] font-bold text-emerald-300/90 leading-tight">
                      {t.freeEducationalBadge} • ThaiRSC & AI Risk Matrix (Severity × Likelihood)
                    </span>
                  </div>

                  {clearSuccessMessage && (
                    <div className="bg-emerald-500/15 border border-emerald-500/40 p-3 rounded-xl flex items-center gap-2.5 text-xs text-emerald-200 animate-in fade-in">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span className="font-bold flex-1">{clearSuccessMessage}</span>
                      <button onClick={() => setClearSuccessMessage(null)} className="text-emerald-400 hover:text-white cursor-pointer">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {error && (
                    <div className="bg-red-500/10 border border-red-500/30 p-3 rounded-xl flex items-start gap-2.5 text-xs text-red-200 animate-in fade-in">
                      <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                      <div className="flex-1">
                        <span className="font-bold block">{error}</span>
                      </div>
                      <button onClick={() => setError(null)} className="text-red-400 hover:text-white cursor-pointer">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  <form onSubmit={handleGenerateJourneyPlan} className="space-y-4">
                    <div className="bg-white/5 p-4 rounded-xl border border-white/10 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <Route className="w-4 h-4 text-blue-400 shrink-0" />
                          <h4 className="text-[11px] font-black text-white/80 uppercase tracking-widest truncate">{t.routeLink || t.googleMapsLink}</h4>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={handlePasteClipboard}
                            className="text-[10px] bg-blue-500/20 hover:bg-blue-500/30 text-blue-300 font-bold px-2 py-1 rounded-md border border-blue-500/30 transition-all flex items-center gap-1 cursor-pointer"
                            title="วางลิงก์จากคลิปบอร์ด"
                          >
                            <FileText className="w-3 h-3" />
                            <span>{locale === 'th' ? 'วางลิงก์' : 'Paste'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleClearJourneyData}
                            className="text-[10px] bg-red-500/15 hover:bg-red-500/25 text-red-300 hover:text-red-200 font-bold px-2 py-1 rounded-md border border-red-500/30 transition-all flex items-center gap-1 cursor-pointer"
                            title="ล้างข้อมูลทั้งหมดเพื่อกรอกเส้นทางใหม่"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>{locale === 'th' ? 'ล้างข้อมูล' : 'Clear All'}</span>
                          </button>
                        </div>
                      </div>

                      {/* Shared AI Journey History Button (Matches focus selector 1: form > div:nth-of-type(1) > button:nth-of-type(1)) */}
                      <button
                        type="button"
                        onClick={() => setShowSharedJourneys(!showSharedJourneys)}
                        className={`w-full py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-between gap-2 transition-all cursor-pointer border ${
                          showSharedJourneys
                            ? 'bg-amber-500/20 border-amber-400/50 text-amber-200 shadow-lg shadow-amber-950/20'
                            : 'bg-slate-800/80 hover:bg-slate-800 border-white/15 text-slate-100'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <History className={`w-4 h-4 shrink-0 ${showSharedJourneys ? 'text-amber-400' : 'text-sky-400'}`} />
                          <span className="truncate">
                            {showSharedJourneys ? (t.hideSharedHistory || 'ซ่อนประวัติที่วิเคราะห์แล้ว') : (t.sharedJourneyHistory || 'ดูเส้นทางที่คนอื่นวิเคราะห์แล้ว')}
                          </span>
                        </span>
                        <span className="flex items-center gap-1.5 shrink-0">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-sky-500/20 text-sky-300 border border-sky-400/30">
                            {journeyHistory.length} {locale === 'th' ? 'รายการ' : 'saved'}
                          </span>
                          <ChevronRight className={`w-3.5 h-3.5 transition-transform ${showSharedJourneys ? 'rotate-90 text-amber-300' : 'text-white/50'}`} />
                        </span>
                      </button>

                      {/* Inline Shared AI Journey Analyses Browser (No AI re-run needed) */}
                      {showSharedJourneys && (
                        <div className="bg-slate-950/80 border border-amber-500/30 rounded-xl p-3 space-y-2.5 animate-in fade-in slide-in-from-top-2 duration-200">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-amber-300 flex items-center gap-1.5">
                              <Database className="w-3.5 h-3.5" />
                              {locale === 'th' ? 'ประวัติเส้นทางที่ทีมวิเคราะห์ด้วย AI แล้ว (กดเพื่อดูบนแผนที่)' : 'Shared Team AI Analyses (Click to View on Map)'}
                            </span>
                          </div>
                          <div className="relative">
                            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-white/40" />
                            <input
                              type="text"
                              value={sharedJourneySearch}
                              onChange={(e) => setSharedJourneySearch(e.target.value)}
                              placeholder={locale === 'th' ? 'ค้นหาต้นทาง, ปลายทาง หรือชื่อผู้วิเคราะห์...' : 'Search origin, destination, or author...'}
                              className="w-full pl-8 pr-7 py-1.5 bg-white/5 border border-white/10 rounded-lg text-[11px] text-white placeholder:text-white/30 focus:outline-none focus:ring-1 focus:ring-amber-400"
                            />
                            {sharedJourneySearch && (
                              <button
                                type="button"
                                onClick={() => setSharedJourneySearch('')}
                                className="absolute right-2 top-1.5 text-white/40 hover:text-white"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>

                          <div className="max-h-64 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
                            {journeyHistory.length === 0 ? (
                              <div className="text-center py-6 text-xs text-white/40 border border-dashed border-white/10 rounded-lg">
                                {t.noSharedJourneys || 'ยังไม่มีประวัติการวิเคราะห์เส้นทางด้วย AI'}
                              </div>
                            ) : (
                              journeyHistory
                                .filter((item) => {
                                  const q = sharedJourneySearch.trim().toLowerCase();
                                  if (!q) return true;
                                  return (
                                    item.origin?.toLowerCase().includes(q) ||
                                    item.destination?.toLowerCase().includes(q) ||
                                    item.createdBy?.toLowerCase().includes(q) ||
                                    item.routeSummary?.toLowerCase().includes(q)
                                  );
                                })
                                .map((item) => (
                                  <div
                                    key={item.id || `${item.origin}-${item.timestamp}`}
                                    className="relative group/shared"
                                  >
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setJourneyReport(item);
                                        setJourneyOrigin(item.origin || '');
                                        setJourneyDest(item.destination || '');
                                        setOriginCoords(item.originCoords || null);
                                        setDestCoords(item.destCoords || null);
                                        setOriginPlaceId(null);
                                        setDestPlaceId(null);
                                        setWaypointCoords([]);
                                        setWaypointPlaceIds([]);
                                        setWaypoints(item.waypoints || []);
                                        setGoogleMapsLink(item.googleMapsLink || '');
                                        onLoadJourneyHistory(item);
                                        setShowSharedJourneys(false);
                                      }}
                                      className="w-full text-left p-2.5 bg-white/5 hover:bg-blue-900/25 border border-white/10 hover:border-blue-400/50 rounded-lg transition-all space-y-1.5 group cursor-pointer"
                                    >
                                      <div className="flex items-start justify-between gap-2 pr-7">
                                        <p className="text-xs font-bold text-white group-hover:text-blue-300 leading-snug line-clamp-2">
                                          {item.origin} <span className="text-sky-400">➔</span> {item.destination}
                                        </p>
                                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase shrink-0 ${
                                          item.overallSafetyRating === 'High Risk'
                                            ? 'bg-red-500/20 text-red-300 border border-red-500/40'
                                            : item.overallSafetyRating === 'Caution'
                                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                              : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                        }`}>
                                          {translateRisk(item.overallSafetyRating)}
                                        </span>
                                      </div>
                                      <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-white/50">
                                        <span className="flex items-center gap-1 text-sky-300/90 font-medium">
                                          <UserIcon className="w-3 h-3" />
                                          {item.createdBy || 'System'}
                                        </span>
                                        <span>
                                          {item.timestamp ? new Date(item.timestamp).toLocaleString(locale === 'th' ? 'th-TH' : 'en-US', { dateStyle: 'short', timeStyle: 'short' }) : ''}
                                        </span>
                                      </div>
                                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                        <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                                          item.isAiGenerated !== false && !item.isQuotaFallback
                                            ? 'bg-purple-500/20 text-purple-300 border border-purple-400/30'
                                            : 'bg-slate-700 text-slate-300'
                                        }`}>
                                          {item.isAiGenerated !== false && !item.isQuotaFallback ? '✨ AI Analyzed' : 'ThaiRSC Data'}
                                        </span>
                                        {item.hazardsOnRoute && (
                                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-red-500/15 text-red-300 border border-red-500/30">
                                            ⚠️ {item.hazardsOnRoute.length} {locale === 'th' ? 'จุดเสี่ยง' : 'hazards'}
                                          </span>
                                        )}
                                        {item.distanceKm && (
                                          <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-300">
                                            {item.distanceKm} km
                                          </span>
                                        )}
                                        <span className="ml-auto text-[10px] font-bold text-emerald-400 group-hover:underline">
                                          {t.loadToMap || 'ดูบนแผนที่ ➔'}
                                        </span>
                                      </div>
                                    </button>
                                    {item.id && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setDeleteConfirmItem({
                                            id: item.id!,
                                            type: 'journey',
                                            label: `${item.origin} → ${item.destination}`
                                          });
                                        }}
                                        className="absolute top-2 right-2 p-1.5 text-white/30 hover:text-red-400 hover:bg-red-900/30 rounded-md transition-all z-10 cursor-pointer"
                                        title={t.delete}
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                ))
                            )}
                          </div>
                        </div>
                      )}

                      <div className="relative">
                        <ExternalLink className="absolute left-3 top-2.5 h-4 w-4 text-white/30" />
                        <input
                          type="text"
                          value={googleMapsLink}
                          onChange={(e) => {
                            const val = e.target.value;
                            setGoogleMapsLink(val);
                            setOriginCoords(null);
                            setDestCoords(null);
                            setOriginPlaceId(null);
                            setDestPlaceId(null);
                            if (val.trim()) {
                              const extracted = extractRouteInfoFromLink(val.trim());
                              if (extracted.origin) setJourneyOrigin(extracted.origin);
                              if (extracted.destination) setJourneyDest(extracted.destination);
                            }
                          }}
                          placeholder={locale === 'th' ? 'วางลิงก์ Google Maps หรือกรอกต้นทาง-ปลายทางด้านล่าง...' : (t.pasteRouteLink || t.pasteGoogleMapsLink)}
                          className="w-full pl-9 pr-9 py-2.5 bg-white/5 border border-white/10 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-xs text-white placeholder:text-white/30"
                        />
                        {googleMapsLink && (
                          <button
                            type="button"
                            onClick={() => {
                              setGoogleMapsLink('');
                              setOriginCoords(null);
                              setDestCoords(null);
                              setOriginPlaceId(null);
                              setDestPlaceId(null);
                            }}
                            className="absolute right-2.5 top-2.5 p-1 text-white/40 hover:text-white hover:bg-white/10 rounded transition-all cursor-pointer"
                            title="ล้างลิงก์"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {/* Detected Route Banner */}
                      {detectedRoute && (detectedRoute.origin || detectedRoute.label) && (
                        <div className="p-2.5 bg-gradient-to-r from-blue-900/40 to-indigo-900/30 border border-blue-400/40 rounded-lg text-xs space-y-1.5 animate-in fade-in">
                          <div className="flex items-center justify-between">
                            <span className="flex items-center gap-1.5 text-blue-300 font-bold text-[11px]">
                              <Navigation className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                              {locale === 'th' ? 'ตรวจพบเส้นทางจากลิงก์ Google Maps:' : 'Detected Route from Maps Link:'}
                            </span>
                            <span className="bg-blue-500/20 text-blue-300 border border-blue-400/30 px-1.5 py-0.5 rounded text-[9px] font-bold font-mono">
                              ThaiRSC Ready
                            </span>
                          </div>
                          <p className="text-white text-xs font-bold leading-tight">
                            {detectedRoute.label || `${detectedRoute.origin} ➔ ${detectedRoute.destination}`}
                          </p>
                          {detectedRoute.origin && (
                            <div className="text-[10px] text-white/60 space-y-0.5 pt-0.5">
                              <p className="truncate">📍 <strong className="text-white/80">ต้นทาง:</strong> {detectedRoute.origin}</p>
                              <p className="truncate">🏁 <strong className="text-white/80">ปลายทาง:</strong> {detectedRoute.destination}</p>
                            </div>
                          )}
                        </div>
                      )}

                      {googleMapsLink && (
                        <button
                          type="button"
                          onClick={() => handleGenerateJourneyPlan(undefined, googleMapsLink)}
                          disabled={isGeneratingJourney}
                          className="w-full py-2.5 px-3 bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 hover:from-blue-500 hover:to-indigo-500 text-white rounded-lg text-xs font-bold shadow-lg shadow-blue-900/30 flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
                        >
                          {isGeneratingJourney ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin text-white" />
                              <span>{locale === 'th' ? 'กำลังวิเคราะห์พิกัดถนนจริงและสถิติอุบัติเหตุ ThaiRSC...' : 'Analyzing road route & ThaiRSC accidents...'}</span>
                            </>
                          ) : (
                            <>
                              <ShieldCheck className="w-4 h-4 text-emerald-300" />
                              <span>{locale === 'th' ? '🚀 กดเพื่อวิเคราะห์เส้นทางนี้ด้วย AI และบันทึกประวัติ' : 'Analyze Route with AI & Save to History'}</span>
                            </>
                          )}
                        </button>
                      )}

                      <div className="space-y-1.5 pt-1">
                        <div className="text-[10px] font-bold text-white/40 uppercase tracking-wider px-0.5">
                          {locale === 'th' ? 'ตัวอย่างเส้นทางด่วน (กดเพื่อกรอกฟอร์ม — ไม่รัน AI อัตโนมัติ):' : 'Sample Routes (Fill Form Only):'}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {/* Preset 1: Songkhla Schlumberger HIB to Amarit Yard 4A */}
                          <button
                            type="button"
                            onClick={() => {
                              const sLink = 'https://maps.app.goo.gl/U9LkPXdiVgH8bJXZA';
                              const sOrigin = 'Schlumberger Hat Yai Integrated Base (HIB), Chalung, Hat Yai';
                              const sDest = 'Amarit Yard 4A, Ching Kho, Singhanakhon, Songkhla';
                              const sWps = [
                                'ทล.414 ถนนลพบุรีราเมศวร์ (แยกโคกเมา)',
                                'สะพานติณสูลานนท์ (ทล.408 เกาะยอ)'
                              ];
                              setGoogleMapsLink(sLink);
                              setJourneyOrigin(sOrigin);
                              setJourneyDest(sDest);
                              setOriginCoords(null);
                              setDestCoords(null);
                              setOriginPlaceId(null);
                              setDestPlaceId(null);
                              setWaypointCoords([]);
                              setWaypointPlaceIds([]);
                              setWaypoints(sWps);
                              setError(null);
                            }}
                            className="w-full text-left p-2.5 bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/40 rounded-lg text-xs transition-all flex items-start gap-2.5 group cursor-pointer"
                          >
                            <Navigation className="w-4 h-4 text-blue-400 shrink-0 mt-0.5 group-hover:scale-110 transition-transform" />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-1 mb-0.5">
                                <span className="font-bold text-blue-200 text-[11px] truncate">
                                  Schlumberger HIB ➔ Amarit Yard
                                </span>
                                <span className="text-[9px] bg-blue-600/60 text-blue-100 px-1.5 py-0.5 rounded font-mono shrink-0">36.2 km</span>
                              </div>
                              <p className="text-[10px] text-white/60 leading-tight truncate">
                                ทล.414 ➔ สะพานติณสูลานนท์ ทล.408 (สงขลา)
                              </p>
                            </div>
                          </button>

                          {/* Preset 2: Ranong Route */}
                          <button
                            type="button"
                            onClick={() => {
                              const rLink = 'https://maps.app.goo.gl/AApHMoBoQmCuGLuQ7';
                              const rOrigin = 'The Galla Hotel, ตลาดล่าง, Bangnon, Mueang Ranong';
                              const rDest = 'Haimruangngern Seaport, Pak Nam, Mueang Ranong';
                              const rWps = [
                                'Tinidee Inn Ranong, 41 144 Thamuang Rd',
                                'Fascino ร้านขายยา ฟาสซิโน สาขา ข้าง รพ.ระนอง',
                                'โรตีซอฟา ข้างปั๊มเก่า หลังศาลจังหวัดระนอง'
                              ];
                              setGoogleMapsLink(rLink);
                              setJourneyOrigin(rOrigin);
                              setJourneyDest(rDest);
                              setOriginCoords(null);
                              setDestCoords(null);
                              setOriginPlaceId(null);
                              setDestPlaceId(null);
                              setWaypointCoords([]);
                              setWaypointPlaceIds([]);
                              setWaypoints(rWps);
                              setError(null);
                            }}
                            className="w-full text-left p-2.5 bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/40 rounded-lg text-xs transition-all flex items-start gap-2.5 group cursor-pointer"
                          >
                            <MapPin className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5 group-hover:scale-110 transition-transform" />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-1 mb-0.5">
                                <span className="font-bold text-indigo-200 text-[11px] truncate">
                                  The Galla ➔ ท่าเรือแหลมเมืองเงิน
                                </span>
                                <span className="text-[9px] bg-indigo-600/60 text-indigo-100 px-1.5 py-0.5 rounded font-mono shrink-0">16.5 km</span>
                              </div>
                              <p className="text-[10px] text-white/60 leading-tight truncate">
                                ทางหลวง 4010 ➔ แหลมเมืองเงิน (ระนอง)
                              </p>
                            </div>
                          </button>
                        </div>
                      </div>

                      {/* Statistical Accident Spot Count Selector (Min 4 - Max 10) */}
                      <div className="pt-2 border-t border-white/10 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-[11px] font-bold text-amber-300 flex items-center gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            <span>{t.accidentSpotCountLabel || 'จำนวนจุดเกิดอุบัติเหตุตามสถิติ (ขั้นต่ำ 4 - สูงสุด 10 จุด)'}</span>
                          </label>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-red-500/25 text-red-200 border border-red-400/40 shrink-0 font-mono">
                            {hazardCount} {locale === 'th' ? 'เคส/จุด' : 'spots'}
                          </span>
                        </div>
                        <div className="grid grid-cols-7 gap-1">
                          {[4, 5, 6, 7, 8, 9, 10].map((num) => (
                            <button
                              key={`haz-count-${num}`}
                              type="button"
                              onClick={() => setHazardCount(num)}
                              className={`py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer border ${
                                hazardCount === num
                                  ? 'bg-red-600 text-white border-red-300 shadow-md shadow-red-950/40 scale-105'
                                  : 'bg-white/5 hover:bg-white/15 text-white/70 border-white/10'
                              }`}
                            >
                              {num}
                            </button>
                          ))}
                        </div>
                        <input
                          type="range"
                          min={4}
                          max={10}
                          step={1}
                          value={hazardCount}
                          onChange={(e) => setHazardCount(Math.min(10, Math.max(4, Number(e.target.value))))}
                          className="w-full accent-red-500 h-1.5 bg-white/10 rounded-lg cursor-pointer"
                        />
                        <div className="flex justify-between text-[9px] text-white/40 font-medium px-0.5">
                          <span>{locale === 'th' ? 'อย่างน้อย 4 จุด (Min)' : 'Min 4 cases'}</span>
                          <span>{locale === 'th' ? 'แก้ไข/เพิ่ม/ลบจุดเองบนแผนที่ได้ภายหลัง' : 'Editable directly on map'}</span>
                          <span>{locale === 'th' ? 'มากสุด 10 จุด (Max)' : 'Max 10 cases'}</span>
                        </div>
                      </div>
                    </div>

                    <div className="relative flex items-center py-1">
                      <div className="flex-grow border-t border-white/5"></div>
                      <span className="flex-shrink mx-4 text-[9px] font-bold text-white/20 uppercase tracking-widest">OR</span>
                      <div className="flex-grow border-t border-white/5"></div>
                    </div>
                    
                    <div className="space-y-1.5">
                      <label className="block text-sm font-medium text-white/70">{t.origin}</label>
                      <div className="relative">
                        <MapPin className="absolute left-3 top-2.5 h-4 w-4 text-emerald-400" />
                        <input
                          type="text"
                          value={journeyOrigin}
                          onFocus={() => setShowOriginDropdown(true)}
                          onBlur={() => setTimeout(() => setShowOriginDropdown(false), 200)}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') setShowOriginDropdown(false);
                          }}
                          onChange={(e) => {
                            setJourneyOrigin(e.target.value);
                            setOriginCoords(null);
                            setOriginPlaceId(null);
                            setShowOriginDropdown(true);
                          }}
                          placeholder={locale === 'th' ? 'พิมพ์ชื่อถนน/แยก/อำเภอ/สถานที่ แล้วเลือกจาก Google Maps...' : t.provincePlaceholder}
                          disabled={!!googleMapsLink}
                          className={`w-full pl-9 pr-14 py-2 bg-white/5 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-white placeholder:text-white/30 disabled:opacity-50 ${
                            originCoords || originPlaceId ? 'border-emerald-500/60' : 'border-white/10'
                          }`}
                        />
                        {(originCoords || originPlaceId) && !googleMapsLink && (
                          <span
                            className="absolute right-8 top-2.5 text-emerald-400 pointer-events-none"
                            title={locale === 'th' ? 'ปักหมุดตรง Google Maps แล้ว' : 'Pinned on Google Maps'}
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </span>
                        )}
                        {journeyOrigin && !googleMapsLink && (
                          <button
                            type="button"
                            onClick={() => {
                              setJourneyOrigin('');
                              setOriginCoords(null);
                              setOriginPlaceId(null);
                              setOriginSuggestions([]);
                            }}
                            className="absolute right-2 top-2 p-0.5 text-white/40 hover:text-white hover:bg-white/10 rounded transition-colors cursor-pointer"
                            title={locale === 'th' ? 'ล้างจุดเริ่มต้น' : 'Clear origin'}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      {showOriginDropdown && originSuggestions.length > 0 && !googleMapsLink && (
                        <ul className="bg-slate-900 border border-blue-500/40 rounded-lg shadow-2xl overflow-hidden divide-y divide-white/10 max-h-56 overflow-y-auto z-50">
                          {originSuggestions.map((s, sIdx) => {
                            const pred = s.placePrediction;
                            const mainTxt = pred?.mainText?.text || pred?.text.text || '';
                            const secTxt = pred?.secondaryText?.text || '';
                            const distKm = pred?.distanceMeters != null ? (pred.distanceMeters / 1000).toFixed(1) : null;
                            return (
                              <li key={`orig-sug-${sIdx}`}>
                                <button
                                  type="button"
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    void handleSelectPlaceSuggestion(s, 'origin');
                                  }}
                                  className="w-full text-left px-3 py-2 text-xs text-slate-100 hover:bg-blue-600/30 flex items-start gap-2 transition-colors cursor-pointer"
                                >
                                  <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                                  <span className="flex-1 min-w-0">
                                    <span className="block font-semibold text-white leading-snug truncate">{mainTxt}</span>
                                    {secTxt && (
                                      <span className="block text-[10px] text-slate-400 leading-tight truncate mt-0.5">{secTxt}</span>
                                    )}
                                  </span>
                                  {distKm && (
                                    <span className="text-[10px] font-mono text-emerald-300 shrink-0 ml-1">{distKm} km</span>
                                  )}
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                      {journeyOrigin.trim() && !googleMapsLink && (
                        <p className={`text-[10px] flex items-center gap-1 ${originCoords || originPlaceId ? 'text-emerald-400' : 'text-amber-300/80'}`}>
                          {originCoords || originPlaceId ? (
                            <>
                              <CheckCircle2 className="w-3 h-3 shrink-0" />
                              <span>
                                {locale === 'th'
                                  ? `ปักหมุดตรงถนน Google Maps แล้ว${originCoords ? ` (${originCoords.lat.toFixed(4)}, ${originCoords.lng.toFixed(4)})` : ''}`
                                  : 'Pinned on Google Maps'}
                              </span>
                            </>
                          ) : (
                            <span>
                              {locale === 'th'
                                ? 'กรุณาคลิกเลือกชื่อถนน/สถานที่จากรายการ Google Maps เพื่อให้ตรงตำแหน่งจริง'
                                : 'Select a Google Maps suggestion for exact road pinning'}
                            </span>
                          )}
                        </p>
                      )}
                      {analyzedLocations.length > 0 && (
                        <select
                          value=""
                          onChange={(e) => {
                            if (e.target.value) {
                              setJourneyOrigin(e.target.value);
                              setOriginCoords(null);
                              setOriginPlaceId(null);
                            }
                          }}
                          disabled={!!googleMapsLink}
                          className="w-full px-2.5 py-1.5 bg-blue-950/30 border border-blue-500/30 rounded-md text-xs text-blue-300 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-50"
                        >
                          <option value="" className="bg-slate-900 text-white/60">{t.selectAnalyzedArea}</option>
                          {analyzedLocations.map((loc, idx) => (
                            <option key={`orig-${idx}`} value={loc} className="bg-slate-900 text-white">
                              {loc}
                            </option>
                          ))}
                        </select>
                      )}
                      {analysis && analysis.province && (
                        <button 
                          type="button"
                          onClick={() => {
                            setJourneyOrigin(`${analysis.district}, ${analysis.province}`);
                            setOriginCoords(null);
                            setOriginPlaceId(null);
                          }}
                          disabled={!!googleMapsLink}
                          className="text-[10px] text-blue-400 hover:underline flex items-center gap-1 disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-2.5 h-2.5" />
                          {t.selectFromAnalysis}: {analysis.district}, {analysis.province}
                        </button>
                      )}
                    </div>

                    {/* Intermediate Waypoints (Add More Locations) */}
                    {waypoints.length > 0 && (
                      <div className="space-y-3 pl-3 border-l-2 border-blue-500/30">
                        {waypoints.map((wp, idx) => (
                          <div key={idx} className="space-y-1.5">
                            <div className="flex items-center justify-between">
                              <label className="text-xs font-semibold text-blue-300">
                                {t.waypoint} #{idx + 1}
                              </label>
                              <button
                                type="button"
                                onClick={() => {
                                  setWaypoints(waypoints.filter((_, i) => i !== idx));
                                  setWaypointCoords(waypointCoords.filter((_, i) => i !== idx));
                                  setWaypointPlaceIds(waypointPlaceIds.filter((_, i) => i !== idx));
                                  if (activeWpIdx === idx) setActiveWpIdx(null);
                                }}
                                disabled={!!googleMapsLink}
                                className="text-[10px] text-red-400 hover:text-red-300 flex items-center gap-1"
                              >
                                <X className="w-3 h-3" />
                                {t.removeWaypoint}
                              </button>
                            </div>
                            <div className="relative">
                              <MapPin className="absolute left-3 top-2.5 h-3.5 w-3.5 text-blue-400/60" />
                              <input
                                type="text"
                                value={wp}
                                onFocus={() => setActiveWpIdx(idx)}
                                onBlur={() => setTimeout(() => setActiveWpIdx((curr) => (curr === idx ? null : curr)), 200)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Escape') setActiveWpIdx(null);
                                }}
                                onChange={(e) => {
                                  const next = [...waypoints];
                                  next[idx] = e.target.value;
                                  setWaypoints(next);
                                  setWaypointCoords((prev) => {
                                    const arr = [...prev];
                                    arr[idx] = null;
                                    return arr;
                                  });
                                  setWaypointPlaceIds((prev) => {
                                    const arr = [...prev];
                                    arr[idx] = null;
                                    return arr;
                                  });
                                  setActiveWpIdx(idx);
                                }}
                                placeholder={locale === 'th' ? 'ระบุถนน/จุดแวะพักบน Google Maps...' : t.provincePlaceholder}
                                disabled={!!googleMapsLink}
                                className={`w-full pl-9 pr-8 py-1.5 bg-white/5 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs text-white placeholder:text-white/30 disabled:opacity-50 ${
                                  waypointCoords[idx] || waypointPlaceIds[idx] ? 'border-emerald-500/60' : 'border-white/10'
                                }`}
                              />
                              {(waypointCoords[idx] || waypointPlaceIds[idx]) && !googleMapsLink && (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 absolute right-2.5 top-2 pointer-events-none" />
                              )}
                            </div>
                            {activeWpIdx === idx && wpSuggestions.length > 0 && !googleMapsLink && (
                              <ul className="bg-slate-900 border border-blue-500/40 rounded-lg shadow-2xl overflow-hidden divide-y divide-white/10 max-h-48 overflow-y-auto z-50">
                                {wpSuggestions.map((s, sIdx) => {
                                  const pred = s.placePrediction;
                                  const mainTxt = pred?.mainText?.text || pred?.text.text || '';
                                  const secTxt = pred?.secondaryText?.text || '';
                                  const distKm = pred?.distanceMeters != null ? (pred.distanceMeters / 1000).toFixed(1) : null;
                                  return (
                                    <li key={`wp-sug-${idx}-${sIdx}`}>
                                      <button
                                        type="button"
                                        onMouseDown={(e) => {
                                          e.preventDefault();
                                          void handleSelectPlaceSuggestion(s, idx);
                                        }}
                                        className="w-full text-left px-3 py-2 text-xs text-slate-100 hover:bg-blue-600/30 flex items-start gap-2 transition-colors cursor-pointer"
                                      >
                                        <MapPin className="w-3.5 h-3.5 text-blue-400 shrink-0 mt-0.5" />
                                        <span className="flex-1 min-w-0">
                                          <span className="block font-semibold text-white leading-snug truncate">{mainTxt}</span>
                                          {secTxt && (
                                            <span className="block text-[10px] text-slate-400 leading-tight truncate mt-0.5">{secTxt}</span>
                                          )}
                                        </span>
                                        {distKm && (
                                          <span className="text-[10px] font-mono text-sky-300 shrink-0 ml-1">{distKm} km</span>
                                        )}
                                      </button>
                                    </li>
                                  );
                                })}
                              </ul>
                            )}
                            {analyzedLocations.length > 0 && (
                              <select
                                value=""
                                onChange={(e) => {
                                  if (e.target.value) {
                                    const next = [...waypoints];
                                    next[idx] = e.target.value;
                                    setWaypoints(next);
                                    setWaypointCoords((prev) => {
                                      const arr = [...prev];
                                      arr[idx] = null;
                                      return arr;
                                    });
                                    setWaypointPlaceIds((prev) => {
                                      const arr = [...prev];
                                      arr[idx] = null;
                                      return arr;
                                    });
                                  }
                                }}
                                disabled={!!googleMapsLink}
                                className="w-full px-2.5 py-1 bg-blue-950/30 border border-blue-500/30 rounded-md text-[11px] text-blue-300 focus:outline-none disabled:opacity-50"
                              >
                                <option value="" className="bg-slate-900 text-white/60">{t.selectAnalyzedArea}</option>
                                {analyzedLocations.map((loc, lIdx) => (
                                  <option key={`wp-${idx}-${lIdx}`} value={loc} className="bg-slate-900 text-white">
                                    {loc}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setWaypoints([...waypoints, '']);
                        setWaypointCoords([...waypointCoords, null]);
                        setWaypointPlaceIds([...waypointPlaceIds, null]);
                      }}
                      disabled={!!googleMapsLink}
                      className="w-full py-2 px-3 bg-blue-500/10 hover:bg-blue-500/20 border border-dashed border-blue-500/30 rounded-lg text-xs font-bold text-blue-400 flex items-center justify-center gap-1.5 transition-all disabled:opacity-40"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {t.addWaypoint}
                    </button>

                    <div className="space-y-1.5">
                      <label className="block text-sm font-medium text-white/70">{t.destination}</label>
                      <div className="relative">
                        <Navigation className="absolute left-3 top-2.5 h-4 w-4 text-sky-400" />
                        <input
                          type="text"
                          value={journeyDest}
                          onFocus={() => setShowDestDropdown(true)}
                          onBlur={() => setTimeout(() => setShowDestDropdown(false), 200)}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') setShowDestDropdown(false);
                          }}
                          onChange={(e) => {
                            setJourneyDest(e.target.value);
                            setDestCoords(null);
                            setDestPlaceId(null);
                            setShowDestDropdown(true);
                          }}
                          placeholder={locale === 'th' ? 'พิมพ์ชื่อถนน/ท่าเรือ/บริษัท/อำเภอ แล้วเลือกจาก Google Maps...' : t.provincePlaceholder}
                          disabled={!!googleMapsLink}
                          className={`w-full pl-9 pr-14 py-2 bg-white/5 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-white placeholder:text-white/30 disabled:opacity-50 ${
                            destCoords || destPlaceId ? 'border-sky-500/60' : 'border-white/10'
                          }`}
                        />
                        {(destCoords || destPlaceId) && !googleMapsLink && (
                          <span
                            className="absolute right-8 top-2.5 text-sky-400 pointer-events-none"
                            title={locale === 'th' ? 'ปักหมุดตรง Google Maps แล้ว' : 'Pinned on Google Maps'}
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </span>
                        )}
                        {journeyDest && !googleMapsLink && (
                          <button
                            type="button"
                            onClick={() => {
                              setJourneyDest('');
                              setDestCoords(null);
                              setDestPlaceId(null);
                              setDestSuggestions([]);
                            }}
                            className="absolute right-2 top-2 p-0.5 text-white/40 hover:text-white hover:bg-white/10 rounded transition-colors cursor-pointer"
                            title={locale === 'th' ? 'ล้างปลายทาง' : 'Clear destination'}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      {showDestDropdown && destSuggestions.length > 0 && !googleMapsLink && (
                        <ul className="bg-slate-900 border border-blue-500/40 rounded-lg shadow-2xl overflow-hidden divide-y divide-white/10 max-h-56 overflow-y-auto z-50">
                          {destSuggestions.map((s, sIdx) => {
                            const pred = s.placePrediction;
                            const mainTxt = pred?.mainText?.text || pred?.text.text || '';
                            const secTxt = pred?.secondaryText?.text || '';
                            const distKm = pred?.distanceMeters != null ? (pred.distanceMeters / 1000).toFixed(1) : null;
                            return (
                              <li key={`dest-sug-${sIdx}`}>
                                <button
                                  type="button"
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    void handleSelectPlaceSuggestion(s, 'dest');
                                  }}
                                  className="w-full text-left px-3 py-2 text-xs text-slate-100 hover:bg-blue-600/30 flex items-start gap-2 transition-colors cursor-pointer"
                                >
                                  <Navigation className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />
                                  <span className="flex-1 min-w-0">
                                    <span className="block font-semibold text-white leading-snug truncate">{mainTxt}</span>
                                    {secTxt && (
                                      <span className="block text-[10px] text-slate-400 leading-tight truncate mt-0.5">{secTxt}</span>
                                    )}
                                  </span>
                                  {distKm && (
                                    <span className="text-[10px] font-mono text-sky-300 shrink-0 ml-1">{distKm} km</span>
                                  )}
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                      {journeyDest.trim() && !googleMapsLink && (
                        <p className={`text-[10px] flex items-center gap-1 ${destCoords || destPlaceId ? 'text-sky-400' : 'text-amber-300/80'}`}>
                          {destCoords || destPlaceId ? (
                            <>
                              <CheckCircle2 className="w-3 h-3 shrink-0" />
                              <span>
                                {locale === 'th'
                                  ? `ปักหมุดตรงถนน Google Maps แล้ว${destCoords ? ` (${destCoords.lat.toFixed(4)}, ${destCoords.lng.toFixed(4)})` : ''}`
                                  : 'Pinned on Google Maps'}
                              </span>
                            </>
                          ) : (
                            <span>
                              {locale === 'th'
                                ? 'กรุณาคลิกเลือกชื่อถนน/สถานที่จากรายการ Google Maps เพื่อให้ตรงตำแหน่งจริง'
                                : 'Select a Google Maps suggestion for exact road pinning'}
                            </span>
                          )}
                        </p>
                      )}
                      {analyzedLocations.length > 0 && (
                        <select
                          value=""
                          onChange={(e) => {
                            if (e.target.value) {
                              setJourneyDest(e.target.value);
                              setDestCoords(null);
                              setDestPlaceId(null);
                            }
                          }}
                          disabled={!!googleMapsLink}
                          className="w-full px-2.5 py-1.5 bg-blue-950/30 border border-blue-500/30 rounded-md text-xs text-blue-300 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-50"
                        >
                          <option value="" className="bg-slate-900 text-white/60">{t.selectAnalyzedArea}</option>
                          {analyzedLocations.map((loc, idx) => (
                            <option key={`dest-${idx}`} value={loc} className="bg-slate-900 text-white">
                              {loc}
                            </option>
                          ))}
                        </select>
                      )}
                      {analysis && analysis.province && (
                        <button 
                          type="button"
                          onClick={() => {
                            setJourneyDest(`${analysis.district}, ${analysis.province}`);
                            setDestCoords(null);
                            setDestPlaceId(null);
                          }}
                          disabled={!!googleMapsLink}
                          className="text-[10px] text-blue-400 mt-1 hover:underline flex items-center gap-1 disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-2.5 h-2.5" />
                          {t.selectFromAnalysis}: {analysis.district}, {analysis.province}
                        </button>
                      )}
                    </div>
                    <button
                      type="submit"
                      disabled={isGeneratingJourney}
                      className="w-full bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white font-bold py-3.5 px-4 rounded-xl transition-all shadow-lg shadow-blue-900/30 flex items-center justify-center gap-2.5 border border-blue-400/30 disabled:opacity-60 cursor-pointer"
                    >
                      {isGeneratingJourney ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin text-white" />
                          <span className="text-sm font-bold">{t.assessingRoute || 'กำลังวิเคราะห์เส้นทางด้วย AI...'}</span>
                        </>
                      ) : journeyReport ? (
                        <>
                          <RefreshCw className="w-5 h-5 text-blue-200" />
                          <span className="text-sm font-bold">
                            {locale === 'th' ? 'อัปเดตผลการวิเคราะห์ด้วย AI (ThaiRSC & Risk Matrix)' : 'Re-run AI Safety Analysis (ThaiRSC & Risk Matrix)'}
                          </span>
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="w-5 h-5 text-emerald-400" />
                          <span className="text-sm font-bold">
                            {locale === 'th' ? 'วิเคราะห์แผนความปลอดภัยเส้นทางด้วย AI (ThaiRSC & Risk Matrix)' : 'Generate AI Journey Safety Plan (ThaiRSC & Risk Matrix)'}
                          </span>
                        </>
                      )}
                    </button>
                  </form>

                  {journeyReport && (
                    <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
                      {/* Print & Document Export Action Card */}
                      <div className="p-3 bg-gradient-to-r from-emerald-950/70 via-blue-950/50 to-slate-900 border border-emerald-500/50 rounded-xl shadow-xl space-y-2.5 print-hide">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center shrink-0 text-emerald-400">
                              <Printer className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-black text-white truncate">
                                  {locale === 'th' ? 'ส่งออกและพิมพ์แผนความปลอดภัย (JSP)' : 'Export & Print Safety Plan (JSP)'}
                                </span>
                                <span className="text-[9px] bg-emerald-500/20 text-emerald-300 font-mono font-bold px-1.5 py-0.2 rounded border border-emerald-400/30">
                                  Official
                                </span>
                              </div>
                              <span className="text-[10px] text-slate-300 block truncate font-medium">
                                {locale === 'th' ? 'พร้อมตาราง 5x5 Risk Matrix, สถิติ ThaiRSC และลายมือชื่อ' : 'Includes 5x5 Risk Matrix, ThaiRSC stats & sign-off'}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Export Buttons: PDF, Word, Notepad */}
                        <div className="grid grid-cols-3 gap-1.5 pt-1 border-t border-white/10">
                          <button
                            type="button"
                            onClick={() => setIsJourneyPdfModalOpen(true)}
                            className="py-2 px-2 bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white rounded-lg text-[11px] font-black shadow-md flex items-center justify-center gap-1.5 transition-all cursor-pointer border border-emerald-400/40"
                            title={locale === 'th' ? 'บันทึกเป็น PDF พร้อมตาราง Risk Matrix 5x5' : 'Save as PDF with 5x5 Risk Matrix Table'}
                          >
                            <Printer className="w-3.5 h-3.5 text-emerald-100" />
                            <span>PDF</span>
                          </button>

                          <button
                            type="button"
                            onClick={exportJourneyToWord}
                            className="py-2 px-2 bg-blue-600 hover:bg-blue-500 active:scale-95 text-white rounded-lg text-[11px] font-black shadow-md flex items-center justify-center gap-1.5 transition-all cursor-pointer border border-blue-400/40"
                            title="บันทึกเป็น Microsoft Word (.doc) พร้อมตาราง Risk Matrix"
                          >
                            <FileText className="w-3.5 h-3.5 text-blue-200" />
                            <span>Word (.doc)</span>
                          </button>

                          <button
                            type="button"
                            onClick={exportJourneyToNotepad}
                            className="py-2 px-2 bg-slate-700 hover:bg-slate-600 active:scale-95 text-white rounded-lg text-[11px] font-black shadow-md flex items-center justify-center gap-1.5 transition-all cursor-pointer border border-slate-500/40"
                            title="บันทึกเป็น NotePad Text (.txt) พร้อมตาราง ASCII Risk Matrix"
                          >
                            <FileText className="w-3.5 h-3.5 text-slate-300" />
                            <span>NotePad (.txt)</span>
                          </button>
                        </div>
                      </div>

                      <div className={`p-4 rounded-xl border ${journeyReport.overallSafetyRating === 'High Risk' ? 'bg-red-900/20 border-red-800' : 'bg-blue-900/20 border-blue-800'}`}>
                        {analysis && (
                          <div className="mb-3 flex items-center gap-2 px-2 py-1 bg-blue-500/10 border border-blue-500/20 rounded-lg">
                            <ShieldCheck className="w-3.5 h-3.5 text-blue-400" />
                            <span className="text-[9px] font-bold text-blue-300 uppercase tracking-tighter">
                              {t.linkedWith} {analysis.district}
                            </span>
                          </div>
                        )}
                        {(journeyReport.createdBy || journeyReport.distanceKm || journeyReport.estimatedDuration) && (
                          <div className="mb-3 flex flex-wrap items-center gap-1.5 text-[10px]">
                            {journeyReport.createdBy && (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-bold">
                                💾 {t.analyzedBy || 'วิเคราะห์โดย'}: {journeyReport.createdBy}
                              </span>
                            )}
                            {journeyReport.distanceKm && (
                              <span className="px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/30 font-mono font-bold">
                                🛣️ {journeyReport.distanceKm} km
                              </span>
                            )}
                            {journeyReport.estimatedDuration && (
                              <span className="px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 font-bold">
                                ⏱️ {journeyReport.estimatedDuration}
                              </span>
                            )}
                          </div>
                        )}
                        <div className="flex justify-between items-center mb-2">
                          <span className="text-xs font-bold uppercase tracking-wider text-white/40">{t.routeSafety}</span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setIsJourneyPdfModalOpen(true)}
                              className="text-[10px] bg-emerald-600/30 hover:bg-emerald-600/50 text-emerald-200 px-2 py-0.5 rounded border border-emerald-400/40 flex items-center gap-1 transition-all cursor-pointer font-bold"
                              title="บันทึกเป็น PDF พร้อมตาราง Risk Matrix"
                            >
                              <Printer className="w-3 h-3" />
                              <span>PDF</span>
                            </button>
                            <button
                              type="button"
                              onClick={exportJourneyToWord}
                              className="text-[10px] bg-blue-600/30 hover:bg-blue-600/50 text-blue-200 px-2 py-0.5 rounded border border-blue-400/40 flex items-center gap-1 transition-all cursor-pointer font-bold"
                              title="บันทึกเป็น Word (.doc)"
                            >
                              <FileText className="w-3 h-3" />
                              <span>Word</span>
                            </button>
                            <button
                              type="button"
                              onClick={exportJourneyToNotepad}
                              className="text-[10px] bg-slate-700/60 hover:bg-slate-700 text-slate-200 px-2 py-0.5 rounded border border-slate-500/40 flex items-center gap-1 transition-all cursor-pointer font-bold"
                              title="บันทึกเป็น NotePad (.txt)"
                            >
                              <FileText className="w-3 h-3" />
                              <span>NotePad</span>
                            </button>
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${journeyReport.overallSafetyRating === 'High Risk' ? 'bg-red-500 text-white' : 'bg-blue-500 text-white'}`}>
                              {translateRisk(journeyReport.overallSafetyRating)}
                            </span>
                          </div>
                        </div>
                        <p className="text-sm font-medium leading-relaxed">{journeyReport.routeSummary}</p>
                      </div>

                      {journeyReport.riskMatrix && (
                        <RiskMatrixView 
                          matrix={journeyReport.riskMatrix}
                          locale={locale}
                          t={t}
                          onOpenPdfModal={() => setIsJourneyPdfModalOpen(true)}
                          onExportWord={exportJourneyToWord}
                          onExportNotepad={exportJourneyToNotepad}
                        />
                      )}

                      <div className="space-y-2">
                        <h4 className="text-xs font-bold text-white/40 uppercase flex items-center gap-1.5 px-1">
                          <Wind className="w-3.5 h-3.5" />
                          {t.realTimeAlerts}
                        </h4>
                        <div className={`grid gap-2 ${isFullScreen ? 'sm:grid-cols-2 lg:grid-cols-3' : 'grid-cols-1'}`}>
                          {journeyReport.weatherAlerts.map((alert, i) => (
                          <div key={i} className="bg-white/5 p-3 rounded-lg border border-white/10">
                            <div className="flex justify-between items-center mb-1">
                              <span className="text-xs font-bold text-white">{alert.condition}</span>
                              <span className={`text-[8px] px-1.5 py-0.5 rounded uppercase font-bold ${alert.severity === 'High' ? 'bg-red-500/20 text-red-400' : 'bg-yellow-500/20 text-yellow-400'}`}>
                                {alert.severity}
                              </span>
                            </div>
                            <p className="text-[11px] text-white/60">{alert.impact}</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <h4 className="text-xs font-bold text-white/40 uppercase flex items-center gap-1.5 px-1">
                        <Car className="w-3.5 h-3.5" />
                        {t.trafficConditions}
                      </h4>
                      <div className={`grid gap-2 ${isFullScreen ? 'sm:grid-cols-2 lg:grid-cols-3' : 'grid-cols-1'}`}>
                        {journeyReport.trafficConditions.map((traffic, i) => (
                        <div key={i} className="flex justify-between items-center bg-white/5 p-3 rounded-lg border border-white/10 hover:bg-white/10 transition-colors">
                          <div className="flex flex-col">
                            <span className="text-xs font-bold text-white">{traffic.location}</span>
                            <span className="text-[10px] text-white/50">{traffic.status}</span>
                          </div>
                          <div className="text-orange-400 text-xs font-bold">+{traffic.delayMinutes}m</div>
                        </div>
                      ))}
                    </div>
                  </div>

                      <div className="bg-blue-600/10 border border-blue-500/30 p-4 rounded-xl">
                        <h4 className="text-xs font-bold text-blue-400 uppercase mb-2">{t.dispatchersAdvice}</h4>
                        <p className="text-sm text-blue-100 leading-relaxed italic">"{journeyReport.adviseForDriver}"</p>
                      </div>
                    </div>
                  )}
                </>
              ) : sidebarMode === 'coaching' ? (
                <>
                  {!coachingReport && !isGeneratingCoaching ? (
                    <div className="text-center py-12 px-4 border border-dashed border-white/10 rounded-xl bg-white/5">
                      <GraduationCap className="w-12 h-12 text-blue-500 mx-auto mb-4" />
                      <h3 className="text-lg font-bold mb-2">{t.driverCoaching}</h3>
                      <p className="text-sm text-white/50 mb-6 italic">{t.coachingMotivation}</p>
                      <button
                        onClick={handleGenerateCoaching}
                        className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 rounded-xl transition-all shadow-lg flex items-center justify-center gap-2"
                      >
                        <ShieldCheck className="w-5 h-5" />
                        {t.getCoaching}
                      </button>
                    </div>
                  ) : isGeneratingCoaching ? (
                    <div className="text-center py-20">
                      <Loader2 className="w-10 h-10 animate-spin text-blue-500 mx-auto mb-4" />
                      <p className="text-sm text-white/60 animate-pulse">{t.generatingCoaching}</p>
                    </div>
                  ) : coachingReport && (
                  <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                    <div className="bg-blue-600/10 border border-blue-500/30 p-5 rounded-2xl">
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                          <Lightbulb className="w-5 h-5 text-yellow-400" />
                          <h3 className="font-bold text-blue-100">{t.coachingSummary}</h3>
                        </div>
                        <button
                          onClick={handleGenerateCoaching}
                          disabled={isGeneratingCoaching}
                          className="text-[10px] font-bold text-blue-400 hover:text-blue-300 flex items-center gap-1 disabled:opacity-50"
                        >
                          {isGeneratingCoaching ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
                          AI Driver Coaching (New Request)
                        </button>
                      </div>
                      <p className="text-sm text-blue-100/80 leading-relaxed mb-4 italic">"{coachingReport.summary}"</p>
                      
                      <div className="pt-4 border-t border-blue-500/20 space-y-4">
                        <div>
                          <h4 className="text-xs font-bold text-blue-400 uppercase tracking-wider mb-2">{t.riskProfile}</h4>
                          <p className="text-xs text-blue-100/70">{coachingReport.riskProfile}</p>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                          <div className="bg-white/5 p-3 rounded-xl border border-white/5">
                            <h4 className="text-[10px] font-bold text-blue-400 uppercase tracking-wider mb-1 flex items-center gap-1">
                              <Search className="w-3 h-3" /> {t.investigation}
                            </h4>
                            <p className="text-[11px] text-white/70 leading-relaxed">{coachingReport.investigationDetails}</p>
                          </div>
                          <div className="bg-white/5 p-3 rounded-xl border border-white/5">
                            <h4 className="text-[10px] font-bold text-orange-400 uppercase tracking-wider mb-1 flex items-center gap-1 text-orange-400">
                              <ShieldCheck className="w-3 h-3" /> {t.mitigationPlan}
                            </h4>
                            <p className="text-[11px] text-white/70 leading-relaxed">{coachingReport.mitigationPlan}</p>
                          </div>
                          <div className="bg-white/5 p-3 rounded-xl border border-white/5">
                            <h4 className="text-[10px] font-bold text-green-400 uppercase tracking-wider mb-1 flex items-center gap-1 text-green-400">
                              <CheckSquare className="w-3 h-3" /> {t.preventionStrategies}
                            </h4>
                            <p className="text-[11px] text-white/70 leading-relaxed">{coachingReport.preventionStrategies}</p>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Top 20 Risk Spots Section */}
                    <div className="space-y-4">
                      <h3 className="text-sm font-bold text-white/40 uppercase tracking-widest px-1 flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-red-500" />
                        {t.highRiskSpots20}
                      </h3>
                      <div className={`grid gap-3 ${isFullScreen ? 'sm:grid-cols-2 lg:grid-cols-4' : 'grid-cols-1'}`}>
                        {coachingReport.highRiskSpots?.map((spot, i) => (
                          <div 
                            key={i} 
                            className="bg-red-950/20 border border-red-900/30 rounded-xl p-3 hover:border-red-500/50 transition-all cursor-pointer group"
                            onClick={() => onPointClick(spot.latitude, spot.longitude)}
                          >
                            <div className="flex justify-between items-start mb-2">
                              <div className="flex-1">
                                <h4 className="text-xs font-bold text-white group-hover:text-red-400 transition-colors pr-2 line-clamp-1">
                                  {i + 1}. {spot.locationName}
                                </h4>
                                <div className="flex items-center gap-1.5 mt-1">
                                  <div className="flex items-center gap-0.5 text-[9px] font-bold text-red-400 bg-red-400/10 px-1 rounded">
                                    <AlertCircle className="w-2.5 h-2.5" /> {spot.accidentCount}
                                  </div>
                                  <div className="flex items-center gap-0.5 text-[9px] font-bold text-orange-400 bg-orange-400/10 px-1 rounded">
                                    <UserIcon className="w-2.5 h-2.5" /> {spot.injuryCount}
                                  </div>
                                  <div className="flex items-center gap-0.5 text-[9px] font-bold text-red-600 bg-red-600/10 px-1 rounded">
                                    <Skull className="w-2.5 h-2.5" /> {spot.fatalityCount}
                                  </div>
                                </div>
                              </div>
                              <span className="text-[9px] px-1.5 py-0.5 rounded bg-red-900 text-red-100 font-bold shrink-0">
                                {spot.hazardType || 'Point'}
                              </span>
                            </div>
                            <div className="space-y-2 mt-2">
                              <div>
                                <div className="text-[9px] font-bold text-red-400/60 uppercase">{t.mitigation}</div>
                                <p className="text-[10px] text-red-100/70 line-clamp-2">{spot.mitigationStrategy}</p>
                              </div>
                              <div>
                                <div className="text-[9px] font-bold text-green-400/60 uppercase">{t.prevention}</div>
                                <p className="text-[10px] text-green-100/70 line-clamp-2">{spot.preventionAdvice}</p>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-4">
                      <h3 className="text-sm font-bold text-white/40 uppercase tracking-widest px-1 flex items-center gap-2">
                        <Route className="w-4 h-4" />
                        {t.coachingModules}
                      </h3>
                      <div className={`grid gap-4 ${isFullScreen ? 'sm:grid-cols-2 lg:grid-cols-3' : 'grid-cols-1'}`}>
                        {coachingReport.modules.map((module, i) => (
                        <div key={i} className="bg-white/5 border border-white/10 rounded-xl overflow-hidden hover:border-blue-500/30 transition-colors">
                          <div className="p-4 bg-white/5 border-b border-white/5 flex justify-between items-center">
                            <h4 className="font-bold text-sm text-white">{module.title}</h4>
                            <span className="text-[10px] px-2 py-0.5 rounded bg-blue-900/40 text-blue-400 border border-blue-800/30 font-bold uppercase">
                              {module.category}
                            </span>
                          </div>
                          <div className="p-4 space-y-4">
                            <div className="space-y-2">
                              <h5 className="text-[10px] font-bold text-white/30 uppercase">{t.coachingTips}</h5>
                              <ul className="space-y-2">
                                {module.tips.map((tip, ti) => (
                                  <li key={ti} className="flex gap-2 text-xs text-white/80">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                                    {tip}
                                  </li>
                                ))}
                              </ul>
                            </div>
                            
                            <div className="space-y-2">
                              <h5 className="text-[10px] font-bold text-white/30 uppercase">{t.trainingSteps}</h5>
                              <div className="space-y-1.5">
                                {module.trainingSteps.map((step, si) => (
                                  <div key={si} className="text-[11px] text-white/60 bg-white/5 px-2 py-1 rounded">
                                    {si + 1}. {step}
                                  </div>
                                ))}
                              </div>
                            </div>

                            <div className="pt-3 border-t border-white/5">
                              <p className="text-[10px] italic text-blue-400/70">
                                <strong>{t.riskRelation}</strong> {module.riskRelation}
                              </p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                    <div className="bg-green-900/10 border border-green-800/30 p-5 rounded-2xl">
                      <div className="flex items-center gap-2 mb-3">
                        <ClipboardCheck className="w-5 h-5 text-green-400" />
                        <h3 className="font-bold text-green-100">{t.preTripChecklist}</h3>
                      </div>
                      <ul className="space-y-3">
                        {coachingReport.personalizedChecklist.map((item, i) => (
                          <li key={i} className="flex gap-3 text-xs text-green-100/70">
                            <div className="w-5 h-5 rounded border border-green-500/30 shrink-0 flex items-center justify-center">
                              <div className="w-2 h-2 rounded-sm bg-green-500/20" />
                            </div>
                            {item}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <>
                <form onSubmit={handleSubmit} className="space-y-4 print:hidden">
            <div>
              <label className="block text-sm font-medium text-white/70 mb-1">{t.workOrderName}</label>
              <div className="relative">
                <FileText className="absolute left-3 top-2.5 h-4 w-4 text-white/40" />
                <input
                  type="text"
                  value={workOrderName}
                  onChange={(e) => setWorkOrderName(e.target.value)}
                  placeholder="e.g., Q1 Safety Audit - North Road"
                  className="w-full pl-9 pr-3 py-2 bg-white/5 border border-white/10 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-white placeholder:text-white/30"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-white/70 mb-1">{t.province}</label>
              <div className="relative">
                <MapPin className="absolute left-3 top-2.5 h-4 w-4 text-white/40" />
                <input
                  type="text"
                  value={province}
                  onFocus={() => setShowProvinceDropdown(true)}
                  onBlur={() => setTimeout(() => setShowProvinceDropdown(false), 200)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setShowProvinceDropdown(false);
                  }}
                  onChange={(e) => {
                    setProvince(e.target.value);
                    setProvinceCoords(null);
                    setShowProvinceDropdown(true);
                  }}
                  placeholder={t.provincePlaceholder}
                  className={`w-full pl-9 pr-14 py-2 bg-white/5 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-white placeholder:text-white/30 ${
                    provinceCoords ? 'border-emerald-500/60' : 'border-white/10'
                  }`}
                />
                {provinceCoords && (
                  <span
                    className="absolute right-8 top-2.5 text-emerald-400 pointer-events-none"
                    title={locale === 'th' ? 'ระบุจังหวัดตรง Google Maps แล้ว' : 'Pinned on Google Maps'}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                  </span>
                )}
                {province && (
                  <button
                    type="button"
                    onClick={() => {
                      setProvince('');
                      setProvinceCoords(null);
                      setProvinceSuggestions([]);
                    }}
                    className="absolute right-2 top-2 p-0.5 text-white/40 hover:text-white hover:bg-white/10 rounded transition-colors cursor-pointer"
                    title={locale === 'th' ? 'ล้างจังหวัด' : 'Clear province'}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              {showProvinceDropdown && provinceSuggestions.length > 0 && (
                <ul className="mt-1.5 bg-slate-900 border border-blue-500/40 rounded-lg shadow-2xl overflow-hidden divide-y divide-white/10 max-h-52 overflow-y-auto z-50">
                  {provinceSuggestions.map((s, sIdx) => {
                    const pred = s.placePrediction;
                    const mainTxt = pred?.mainText?.text || pred?.text.text || '';
                    const secTxt = pred?.secondaryText?.text || '';
                    return (
                      <li key={`prov-sug-${sIdx}`}>
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            void handleSelectAreaSuggestion(s, 'province');
                          }}
                          className="w-full text-left px-3 py-2 text-xs text-slate-100 hover:bg-blue-600/30 flex items-start gap-2 transition-colors cursor-pointer"
                        >
                          <MapPin className="w-3.5 h-3.5 text-blue-400 shrink-0 mt-0.5" />
                          <span className="flex-1 min-w-0">
                            <span className="block font-semibold text-white leading-snug truncate">{mainTxt}</span>
                            {secTxt && (
                              <span className="block text-[10px] text-slate-400 leading-tight truncate mt-0.5">{secTxt}</span>
                            )}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            <div>
              <label className="block text-sm font-medium text-white/70 mb-1">{t.district}</label>
              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-white/40" />
                <input
                  type="text"
                  value={district}
                  onFocus={() => setShowDistrictDropdown(true)}
                  onBlur={() => setTimeout(() => setShowDistrictDropdown(false), 200)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setShowDistrictDropdown(false);
                  }}
                  onChange={(e) => {
                    setDistrict(e.target.value);
                    setDistrictCoords(null);
                    setDistrictAddress('');
                    setShowDistrictDropdown(true);
                  }}
                  placeholder={t.districtPlaceholder}
                  className={`w-full pl-9 pr-14 py-2 bg-white/5 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-white placeholder:text-white/30 ${
                    districtCoords ? 'border-emerald-500/60' : 'border-white/10'
                  }`}
                />
                {districtCoords && (
                  <span
                    className="absolute right-8 top-2.5 text-emerald-400 pointer-events-none"
                    title={locale === 'th' ? 'ปักหมุดพื้นที่ใน Google Maps แล้ว' : 'Area pinned on Google Maps'}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                  </span>
                )}
                {district && (
                  <button
                    type="button"
                    onClick={() => {
                      setDistrict('');
                      setDistrictCoords(null);
                      setDistrictAddress('');
                      setDistrictSuggestions([]);
                    }}
                    className="absolute right-2 top-2 p-0.5 text-white/40 hover:text-white hover:bg-white/10 rounded transition-colors cursor-pointer"
                    title={locale === 'th' ? 'ล้างอำเภอ/เขต/พื้นที่' : 'Clear area'}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              {showDistrictDropdown && districtSuggestions.length > 0 && (
                <ul className="mt-1.5 bg-slate-900 border border-blue-500/40 rounded-lg shadow-2xl overflow-hidden divide-y divide-white/10 max-h-56 overflow-y-auto z-50">
                  {districtSuggestions.map((s, sIdx) => {
                    const pred = s.placePrediction;
                    const mainTxt = pred?.mainText?.text || pred?.text.text || '';
                    const secTxt = pred?.secondaryText?.text || '';
                    return (
                      <li key={`dist-sug-${sIdx}`}>
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            void handleSelectAreaSuggestion(s, 'district');
                          }}
                          className="w-full text-left px-3 py-2 text-xs text-slate-100 hover:bg-blue-600/30 flex items-start gap-2 transition-colors cursor-pointer"
                        >
                          <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                          <span className="flex-1 min-w-0">
                            <span className="block font-semibold text-white leading-snug truncate">{mainTxt}</span>
                            {secTxt && (
                              <span className="block text-[10px] text-slate-400 leading-tight truncate mt-0.5">{secTxt}</span>
                            )}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
              {district.trim() && (
                <p className={`mt-1 text-[10px] flex items-center gap-1 ${districtCoords ? 'text-emerald-400' : 'text-sky-300/75'}`}>
                  {districtCoords ? (
                    <>
                      <CheckCircle2 className="w-3 h-3 shrink-0" />
                      <span>
                        {locale === 'th'
                          ? `ตรงพื้นที่ Google Maps แล้ว (${districtCoords.lat.toFixed(4)}, ${districtCoords.lng.toFixed(4)})`
                          : `Google Maps area pinned (${districtCoords.lat.toFixed(4)}, ${districtCoords.lng.toFixed(4)})`}
                      </span>
                    </>
                  ) : (
                    <span>
                      {locale === 'th'
                        ? 'เลือกอำเภอ/เขต/สถานที่จาก Google Maps เพื่อให้พิกัดวิเคราะห์ตรงพื้นที่จริง'
                        : 'Select a Google Maps suggestion for exact district/area targeting'}
                    </span>
                  )}
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-white/70 mb-1">
                <div className="flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-white/40" />
                  {t.riskFactorsTitle}
                </div>
              </label>
              <div className="grid grid-cols-2 gap-2 mb-3">
                {PREDEFINED_RISK_FACTORS.map(factor => (
                  <button
                    key={factor}
                    type="button"
                    onClick={() => toggleRiskFactor(factor)}
                    className={`flex items-center gap-2 p-2 text-left text-xs rounded-md border transition-colors ${
                      selectedRiskFactors.includes(factor)
                        ? 'bg-blue-900/30 border-blue-500/50 text-blue-300'
                        : 'bg-white/5 border-white/10 text-white/60 hover:bg-white/10'
                    }`}
                  >
                    {selectedRiskFactors.includes(factor) ? (
                      <CheckSquare className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <Square className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span className="truncate">{factor}</span>
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={customRiskInput}
                  onChange={(e) => setCustomRiskInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomRiskFactor();
                    }
                  }}
                  placeholder={t.customRiskPlaceholder}
                  className="flex-1 px-3 py-1.5 bg-white/5 border border-white/10 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-xs text-white placeholder:text-white/30"
                />
                <button
                  type="button"
                  onClick={addCustomRiskFactor}
                  className="p-1.5 bg-white/10 hover:bg-white/20 text-white/60 rounded-md transition-colors"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              {selectedRiskFactors.filter(f => !PREDEFINED_RISK_FACTORS.includes(f)).length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {selectedRiskFactors.filter(f => !PREDEFINED_RISK_FACTORS.includes(f)).map(factor => (
                    <span 
                      key={factor}
                      className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-900/30 text-blue-300 border border-blue-500/30 rounded-full text-[10px] font-medium"
                    >
                      {factor}
                      <button 
                        type="button"
                        onClick={() => toggleRiskFactor(factor)}
                        className="hover:text-white"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-white/70 mb-1">
                <div className="flex items-center gap-1.5">
                  <Database className="w-4 h-4 text-white/40" />
                  {t.localObservations}
                </div>
              </label>
              <textarea
                value={historicalData}
                onChange={(e) => setHistoricalData(e.target.value)}
                placeholder={t.localObservationsPlaceholder}
                className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 h-24 resize-y text-sm text-white placeholder:text-white/30"
              />
            </div>

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={isLoading}
                className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-bold py-3.5 md:py-2.5 px-4 rounded-xl md:rounded-md transition-all active:scale-95 flex justify-center items-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed shadow-lg shadow-blue-900/20"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    {t.analyzingText}
                  </>
                ) : (
                  t.analyzeAreaRisks
                )}
              </button>
              <button
                type="button"
                onClick={handleReset}
                disabled={isLoading}
                className="px-3 py-2.5 border border-white/10 text-white/60 rounded-md hover:bg-white/10 transition-colors disabled:opacity-50"
                title={t.resetForm}
              >
                <RefreshCw className="w-5 h-5" />
              </button>
            </div>
            {isLoading && (
              <p className="text-[10px] text-center text-white/40 mt-2 animate-pulse flex items-center justify-center gap-1">
                <Navigation className="w-3 h-3" />
                {t.pullingData}
              </p>
            )}
          </form>

          {error && (
            <div className="mt-4 p-4 bg-red-900/20 border border-red-800/30 rounded-md">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-semibold text-red-200">{t.analysisFailed}</h3>
                  <p className="text-sm text-red-300 mt-1">{error}</p>
                  
                  <div className="mt-3 pt-3 border-t border-red-800/30">
                    <p className="text-xs font-semibold text-red-200 mb-1">{t.commonCauses}</p>
                    <ul className="text-xs text-red-300 list-disc list-inside space-y-1">
                      <li>{t.cause1}</li>
                      <li>{t.cause2}</li>
                      <li>{t.cause3}</li>
                      <li>{t.cause4}</li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          )}

          {analysis && !isLoading && (
            <div className="mt-8 space-y-6 print:mt-0">
              {analysis.isQuotaFallback && (
                <div className="bg-amber-950/40 border border-amber-500/40 p-3.5 rounded-xl flex items-start gap-2.5 text-xs text-amber-200">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="font-bold text-amber-300">
                      {locale === 'th' ? 'ข้อมูลจุดเสี่ยงมาตรฐาน THAIRSC & ATC QHSE' : 'Standard Curated Safety Heuristics Active'}
                    </div>
                    <div className="text-[11px] text-amber-200/80 leading-relaxed">
                      {analysis.quotaNotice || t.quotaExceededBanner}
                    </div>
                  </div>
                </div>
              )}
              <div className="border-t border-white/10 pt-6 print:border-none print:pt-0">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
                  <div className="flex flex-col">
                    <h2 className="text-lg font-semibold text-white">
                      {analysis.workOrderName || t.analysisSummary}
                    </h2>
                    {analysis.workOrderName && (
                      <span className="text-xs text-white/40">
                        {analysis.district}, {analysis.province}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 print-hide flex-wrap">
                    <button
                      onClick={exportToJSON}
                      title="Export JSON"
                      className="flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-blue-300 bg-blue-900/30 hover:bg-blue-900/50 rounded-md transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" /> JSON
                    </button>
                    <button
                      onClick={exportToCSV}
                      title="Export CSV"
                      className="flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-blue-300 bg-blue-900/30 hover:bg-blue-900/50 rounded-md transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" /> CSV
                    </button>
                    <button
                      onClick={() => window.print()}
                      title={t.downloadPDF}
                      className="flex items-center gap-1 px-2 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors shadow-sm"
                    >
                      <FileText className="w-3.5 h-3.5" /> {t.downloadPDF}
                    </button>
                  </div>
                </div>
                <div className={`p-4 rounded-lg border ${getRiskColor(analysis.overallRisk)} mb-4 print:border-gray-300 print:bg-white`}>
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-semibold">{t.overallAreaRisk}</span>
                    <span className="font-bold uppercase tracking-wider text-sm px-2 py-1 bg-black/20 rounded">{translateRisk(analysis.overallRisk)}</span>
                  </div>
                  <p className="text-sm leading-relaxed">{analysis.summary}</p>
                  
                  <div className="mt-3 pt-3 border-t border-white/10 flex flex-col gap-1">
                    <div className="flex justify-between text-[10px] text-white/40">
                      <span>Created by: <span className="text-white/60">{analysis.createdBy || 'System'}</span></span>
                      <span>{new Date(analysis.timestamp || 0).toLocaleString()}</span>
                    </div>
                    {analysis.lastUpdatedBy && analysis.lastUpdatedBy !== analysis.createdBy && (
                      <div className="text-[10px] text-white/40">
                        Last updated by: <span className="text-white/60">{analysis.lastUpdatedBy}</span>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 flex flex-wrap gap-3">
                    {analysis.historicalDataSummary && (
                      <button
                        onClick={() => setIsModalOpen(true)}
                        className="flex items-center gap-1.5 text-sm font-medium text-blue-400 hover:text-blue-300 transition-colors print:hidden"
                      >
                        <FileText className="w-4 h-4" />
                        Local Observations
                      </button>
                    )}
                    <button
                      onClick={() => handleGenerateDetailedReport()}
                      disabled={isGeneratingReport}
                      className="flex items-center gap-1.5 text-sm font-bold text-blue-400 hover:text-blue-300 bg-blue-900/20 px-3 py-1.5 rounded-lg border border-blue-800/30 transition-all print:hidden disabled:opacity-50 shadow-sm"
                    >
                      {isGeneratingReport ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <ExternalLink className="w-4 h-4" />
                      )}
                      AI More Detail Analysis
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <h2 className="text-lg font-semibold text-white mb-3">{t.areaSafetyPoints} ({analysis.blackSpots.length})</h2>
                <div className={`grid gap-4 ${isFullScreen ? 'sm:grid-cols-2 lg:grid-cols-3' : 'grid-cols-1'}`}>
                  {analysis.blackSpots.map((spot, idx) => (
                    <div 
                      key={idx} 
                      className="bg-white/5 border border-white/10 rounded-lg p-4 shadow-sm hover:shadow-md transition-all cursor-pointer hover:border-blue-500/50 group"
                      onClick={() => onPointClick(spot.latitude, spot.longitude)}
                    >
                      <div className="flex justify-between items-start mb-2">
                        <div className="flex flex-col">
                          <h3 className="font-medium text-white group-hover:text-blue-400 transition-colors">{spot.locationName}</h3>
                          {spot.confirmations ? (
                            <div className="flex items-center gap-1 text-[10px] text-blue-400 font-bold mt-0.5">
                              <ThumbsUp className="w-2.5 h-2.5" />
                              {spot.confirmations} {t.verified}
                            </div>
                          ) : null}
                        </div>
                        <span className={`text-xs font-bold px-2 py-1 rounded-full border ${getRiskColor(spot.riskLevel)}`}>
                          {spot.riskLevel}
                        </span>
                      </div>
                      
                      <div className="grid grid-cols-3 gap-2 mt-3 mb-2 text-center">
                        <div className="bg-white/5 border border-white/10 p-1.5 rounded-md">
                          <div className="text-[10px] uppercase tracking-wider text-white/40 font-semibold">{t.accidents}</div>
                          <div className="font-bold text-white">{spot.accidentCount}</div>
                        </div>
                        <div className="bg-orange-900/20 border border-orange-800/30 p-1.5 rounded-md">
                          <div className="text-[10px] uppercase tracking-wider text-orange-400 font-semibold">{t.injuries}</div>
                          <div className="font-bold text-orange-300">{spot.injuryCount}</div>
                        </div>
                        <div className="bg-red-900/20 border border-red-800/30 p-1.5 rounded-md">
                          <div className="text-[10px] uppercase tracking-wider text-red-400 font-semibold">{t.fatalities}</div>
                          <div className="font-bold text-red-300">{spot.fatalityCount}</div>
                        </div>
                      </div>
                      
                      <div className="mt-3">
                        <h4 className="text-xs font-semibold text-white/40 uppercase tracking-wider mb-1">{t.riskFactorsLabel}</h4>
                        <ul className="list-disc list-inside text-sm text-white/80 space-y-0.5">
                          {spot.riskFactors.map((factor, i) => (
                            <li key={i}>{factor}</li>
                          ))}
                        </ul>
                      </div>
                      
                      <div className="mt-3 bg-blue-900/20 p-3 rounded-md border border-blue-800/30">
                        <h4 className="text-xs font-semibold text-blue-400 uppercase tracking-wider mb-1">{t.actionableAdvice}</h4>
                        <p className="text-sm text-blue-200">{spot.recommendation}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {analysis.recentAccidents && analysis.recentAccidents.length > 0 && (
                <div className="mt-8">
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                      <AlertCircle className="w-5 h-5 text-red-500" />
                      {t.recentAccidents} ({analysis.recentAccidents.length})
                    </h2>
                    <button
                      onClick={() => handleGenerateDetailedReport()}
                      disabled={isGeneratingReport}
                      className="flex items-center gap-1.5 px-2 py-1 text-xs font-bold text-blue-400 hover:bg-blue-900/30 border border-blue-800/30 rounded-md transition-all disabled:opacity-50"
                    >
                      {isGeneratingReport ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <ExternalLink className="w-3 h-3" />
                      )}
                      {t.aiMoreDetail}
                    </button>
                  </div>
                  <div className="space-y-4">
                    {severityStats && (
                      <div className="bg-white/5 border border-white/10 rounded-lg p-3 overflow-hidden">
                        <div className="flex items-center justify-between mb-2">
                          <h4 className="text-[10px] font-bold text-white/40 uppercase tracking-widest">{t.severityMix}</h4>
                          <button 
                            onClick={handleGenerateTrendAnalysis}
                            disabled={isGeneratingTrends}
                            className="text-[10px] font-bold text-blue-400 hover:text-blue-300 flex items-center gap-1 disabled:opacity-50"
                          >
                            {isGeneratingTrends ? <Loader2 className="w-2.5 h-2.5 animate-spin" /> : <BarChart3 className="w-2.5 h-2.5" />}
                            {t.runTrendAnalysis}
                          </button>
                        </div>
                        <div className="flex gap-1 h-2 rounded-full overflow-hidden mb-2">
                          {Object.entries(severityStats).map(([key, val]) => {
                            const total = analysis.recentAccidents.length;
                            const pct = (val / total) * 100;
                            if (pct === 0) return null;
                            const colors: any = { Fatal: 'bg-red-500', Major: 'bg-orange-500', Minor: 'bg-yellow-500' };
                            return <div key={key} style={{ width: `${pct}%` }} className={colors[key]} />;
                          })}
                        </div>
                        <div className="flex justify-between text-[10px]">
                          <span className="text-red-400 font-bold">{t.fatalities}: {severityStats.Fatal}</span>
                          <span className="text-orange-400 font-bold">{t.major}: {severityStats.Major}</span>
                          <span className="text-yellow-400 font-bold">{t.minor}: {severityStats.Minor}</span>
                        </div>
                      </div>
                    )}
                    <div className={`grid gap-4 ${isFullScreen ? 'sm:grid-cols-2 lg:grid-cols-3' : 'grid-cols-1'}`}>
                      {analysis.recentAccidents.map((acc, idx) => (
                      <div 
                        key={idx} 
                        className="bg-red-900/10 border border-red-800/20 rounded-lg p-4 shadow-sm hover:shadow-md transition-all cursor-pointer hover:border-red-500/50 group"
                        onClick={() => onPointClick(acc.latitude, acc.longitude)}
                      >
                        <div className="flex justify-between items-start mb-2">
                          <div className="flex flex-col">
                            <h3 className="font-medium text-white group-hover:text-red-400 transition-colors">{acc.locationName}</h3>
                            {acc.confirmations ? (
                              <div className="flex items-center gap-1 text-[10px] text-red-400 font-bold mt-0.5">
                                <ThumbsUp className="w-2.5 h-2.5" />
                                {acc.confirmations} {t.verified}
                              </div>
                            ) : null}
                          </div>
                          <span className="text-[10px] font-bold px-2 py-0.5 bg-red-900/40 text-red-200 rounded uppercase border border-red-800/30">
                            {translateSeverity(acc.severity)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-xs text-white/40 mb-2">
                          <History className="w-3 h-3" />
                          {acc.timestamp}
                        </div>
                        <p className="text-sm text-white/70 italic mb-3">"{acc.description}"</p>
                        <div className="flex items-center justify-between">
                          <div className="text-xs font-semibold text-white/40 uppercase tracking-wider">{t.type}: {acc.type}</div>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleGenerateDetailedReport(acc);
                            }}
                            disabled={isGeneratingReport}
                            className="flex items-center gap-1 px-2 py-1 text-[10px] font-bold text-red-400 hover:bg-red-900/30 border border-red-800/30 rounded transition-all disabled:opacity-50"
                          >
                            <Info className="w-3 h-3" />
                            {t.caseDetail}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </>
    )}
    </div>
  </div>
)}
</div>
  

      {/* Delete Confirmation Modal */}
      {deleteConfirmItem && (
        <div className="fixed inset-0 z-[4000] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-[#0f0f0f] w-full max-w-sm rounded-xl shadow-2xl p-6 border border-white/10 animate-in fade-in zoom-in duration-200">
            <div className="flex items-center gap-3 text-red-500 mb-3">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h3 className="text-lg font-bold text-white">
                {deleteConfirmItem.type === 'journey'
                  ? (t.deleteJourneyTitle || 'ลบประวัติเส้นทางเดินทาง?')
                  : deleteConfirmItem.type === 'coaching'
                    ? (t.deleteCoachingTitle || 'ลบประวัติโปรแกรมติวคนขับ?')
                    : t.deleteAnalysisTitle}
              </h3>
            </div>
            {deleteConfirmItem.label && (
              <div className="mb-3 px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-xs font-bold text-sky-300 truncate">
                {deleteConfirmItem.label}
              </div>
            )}
            <p className="text-white/60 mb-6 leading-relaxed text-sm">
              {deleteConfirmItem.type === 'journey'
                ? (t.deleteJourneyConfirm || 'คุณแน่ใจว่าต้องการลบประวัติการวิเคราะห์เส้นทางนี้ออกจากระบบถาวรหรือไม่?')
                : deleteConfirmItem.type === 'coaching'
                  ? (t.deleteCoachingConfirm || 'คุณแน่ใจว่าต้องการลบโปรแกรมติวขับขี่นี้ออกจากระบบถาวรหรือไม่?')
                  : t.deleteAnalysisConfirm}
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setDeleteConfirmItem(null)}
                className="flex-1 px-4 py-2 text-sm font-medium text-white bg-white/10 rounded-lg hover:bg-white/20 transition-colors cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (deleteConfirmItem.type === 'journey') {
                    onDeleteJourneyPlan(deleteConfirmItem.id);
                  } else if (deleteConfirmItem.type === 'coaching') {
                    onDeleteCoachingReport(deleteConfirmItem.id);
                  } else {
                    onDeleteAnalysis(deleteConfirmItem.id);
                  }
                  setDeleteConfirmItem(null);
                }}
                className="flex-1 px-4 py-2 text-sm font-bold text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors cursor-pointer"
              >
                {t.delete}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Detailed Report Modal */}
      {isReportModalOpen && detailedReport && (
        <div className="fixed inset-0 z-[3000] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-[#0f0f0f] w-full max-w-3xl max-h-[90vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden border border-white/10 animate-in fade-in zoom-in duration-300">
            <div className="flex items-center justify-between p-4 border-b border-white/10 bg-blue-900/20 print:border-b-2 print:border-gray-800 print:bg-white">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-5 h-5 text-blue-400 print:text-gray-900" />
                <h2 className="text-lg font-semibold text-white print:text-gray-900">{t.detailedReportTitle}</h2>
              </div>
              <button
                onClick={() => setIsReportModalOpen(false)}
                className="p-2 hover:bg-white/10 rounded-full transition-colors print-hide"
              >
                <X className="w-5 h-5 text-white/40" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 md:p-8 custom-scrollbar print:p-0 print:overflow-visible">
              {isGeneratingReport ? (
                <div className="flex flex-col items-center justify-center h-full gap-4 text-white/60 print-hide">
                   <Loader2 className="w-12 h-12 animate-spin text-blue-500" />
                   <p className="font-medium animate-pulse">{t.generatingReport}</p>
                </div>
              ) : (
                <div className="prose prose-invert prose-sm prose-blue max-w-none text-white/90 print:text-black">
                  <div className="markdown-body print:text-black">
                    <ReactMarkdown>{detailedReport}</ReactMarkdown>
                  </div>
                </div>
              )}
            </div>
            <div className="p-4 border-t border-white/10 bg-white/5 flex flex-wrap justify-between items-center gap-3 print-hide">
              <div className="flex gap-2">
                <button
                  onClick={() => handleGenerateDetailedReport(Array.isArray(reportTarget) ? undefined : (reportTarget as Accident), 'Thai')}
                  disabled={isGeneratingReport}
                  className="flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-white bg-blue-600/20 border border-blue-500/30 rounded-lg hover:bg-blue-600/40 transition-colors disabled:opacity-50"
                >
                  <Languages className="w-3.5 h-3.5" />
                  {t.translateToThai}
                </button>
                <button
                  onClick={() => handleGenerateDetailedReport(Array.isArray(reportTarget) ? undefined : (reportTarget as Accident), 'English')}
                  disabled={isGeneratingReport}
                  className="flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-white bg-white/5 border border-white/10 rounded-lg hover:bg-white/10 transition-colors disabled:opacity-50"
                >
                  <Languages className="w-3.5 h-3.5" />
                  {t.translateToEnglish}
                </button>
              </div>
              <div className="flex gap-3">
                <button
                  onClick={() => window.print()}
                  className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-white/10 border border-white/10 rounded-lg hover:bg-white/20 transition-colors"
                >
                  <Printer className="w-4 h-4" />
                  {t.printReport}
                </button>
                <button
                  onClick={() => setIsReportModalOpen(false)}
                  className="px-6 py-2 text-sm font-bold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
                >
                  {t.close}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Historical Data Modal */}
      {isModalOpen && analysis?.historicalDataSummary && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 print:hidden">
          <div className="bg-[#0f0f0f] border border-white/10 rounded-lg shadow-xl w-full max-w-2xl max-h-[80vh] flex flex-col overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="flex items-center justify-between p-4 border-b border-white/10 bg-blue-900/20">
              <div className="flex items-center gap-2">
                <Database className="w-5 h-5 text-blue-400" />
                <h2 className="text-lg font-semibold text-white">{t.localObservations}</h2>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-white/40 hover:text-white hover:bg-white/10 rounded-full transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto custom-scrollbar">
              <div className="prose prose-invert prose-sm max-w-none text-white/80 whitespace-pre-wrap">
                {analysis.historicalDataSummary}
              </div>
            </div>
            <div className="p-4 border-t border-white/10 bg-white/5 flex justify-end">
              <button
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white text-sm font-medium rounded-md transition-colors"
              >
                {t.close}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Official Journey Safety Plan (JSP) PDF Modal */}
      {isJourneyPdfModalOpen && journeyReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-2 sm:p-4 print:p-0 print:bg-white print:static print:inset-auto">
          <div className="bg-[#0f172a] text-slate-100 border border-slate-700 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200 print:max-w-none print:max-h-none print:h-auto print:border-none print:shadow-none print:bg-white print:text-black">
            {/* Modal Header Controls (Hidden in Print) */}
            <div className="p-4 border-b border-white/10 bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 flex items-center justify-between gap-3 print:hidden">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-emerald-500/20 border border-emerald-400/30 rounded-lg text-emerald-400">
                  <Printer className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    {t.journeySafetyPlanPdf || 'เอกสารแผนการเดินทางความปลอดภัย (JSP) PDF'}
                    <span className="text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 px-2 py-0.5 rounded-full font-mono">
                      Print Ready
                    </span>
                  </h3>
                  <p className="text-xs text-white/50">
                    {locale === 'th' ? 'แบบฟอร์มความปลอดภัยมาตรฐาน ATC พร้อมสถิติอุบัติเหตุ ThaiRSC' : 'ATC Standard Journey Management Plan with ThaiRSC Statistics'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={exportJourneyToWord}
                  className="px-3 py-2 bg-blue-600 hover:bg-blue-500 active:scale-95 text-white text-xs font-bold rounded-lg shadow-md flex items-center gap-1.5 transition-all cursor-pointer border border-blue-400/40"
                  title="บันทึกเป็น Microsoft Word (.doc) พร้อมตาราง Risk Matrix"
                >
                  <FileText className="w-3.5 h-3.5 text-blue-200" />
                  <span>Word (.doc)</span>
                </button>
                <button
                  type="button"
                  onClick={exportJourneyToNotepad}
                  className="px-3 py-2 bg-slate-700 hover:bg-slate-600 active:scale-95 text-white text-xs font-bold rounded-lg shadow-md flex items-center gap-1.5 transition-all cursor-pointer border border-slate-500/40"
                  title="บันทึกเป็น NotePad Text (.txt) พร้อมตาราง ASCII Risk Matrix"
                >
                  <FileText className="w-3.5 h-3.5 text-slate-300" />
                  <span>NotePad (.txt)</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white text-xs font-bold rounded-lg shadow-md flex items-center gap-2 transition-all cursor-pointer border border-emerald-400/40"
                  title={locale === 'th' ? 'บันทึกเป็น PDF พร้อมตาราง Risk Matrix' : 'Save as PDF with Table Risk Matrix'}
                >
                  <Printer className="w-4 h-4" />
                  <span>{locale === 'th' ? 'บันทึกเป็น PDF (Save as PDF)' : 'Save as PDF'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsJourneyPdfModalOpen(false)}
                  className="p-2 text-white/50 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
                  title="ปิด"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Printable Document Body */}
            <div className="p-6 md:p-8 overflow-y-auto custom-scrollbar space-y-6 print:p-0 print:overflow-visible print:text-black">
              {/* Document Header */}
              <div className="border-b-2 border-slate-700 pb-4 print:border-black flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-[10px] font-black uppercase tracking-widest bg-blue-600 text-white px-2 py-0.5 rounded print:bg-black print:text-white">
                      ATC ROAD SAFETY
                    </span>
                    <span className="text-[10px] font-bold text-slate-400 print:text-gray-700">
                      ATC DRIVER QHSE
                    </span>
                  </div>
                  <h1 className="text-xl md:text-2xl font-black text-white print:text-black tracking-tight">
                    JOURNEY SAFETY MANAGEMENT PLAN (JSP)
                  </h1>
                  <p className="text-xs text-slate-400 print:text-gray-700">
                    แบบฟอร์มแผนการเดินทาง การประเมินความเสี่ยงสายทาง และข้อมูลอุบัติเหตุ ThaiRSC
                  </p>
                </div>

                <div className="text-right text-xs space-y-0.5 shrink-0 bg-slate-800/60 p-3 rounded-lg border border-slate-700 print:bg-gray-100 print:border-gray-300 print:text-black">
                  <div><strong className="text-slate-400 print:text-gray-700">Doc Ref:</strong> <span className="font-mono font-bold text-blue-300 print:text-black">JSP-{Date.now().toString().slice(-6)}</span></div>
                  <div><strong className="text-slate-400 print:text-gray-700">Date:</strong> <span>{new Date().toLocaleDateString(locale === 'th' ? 'th-TH' : 'en-US')}</span></div>
                  <div><strong className="text-slate-400 print:text-gray-700">User:</strong> <span>{user.displayName || user.email}</span></div>
                  <div><strong className="text-slate-400 print:text-gray-700">Status:</strong> <span className="text-emerald-400 print:text-green-700 font-bold">APPROVED FOR TRIP</span></div>
                </div>
              </div>

              {/* Route Summary Section */}
              <div className="bg-slate-800/40 border border-slate-700 rounded-xl p-4 print:bg-gray-50 print:border-gray-300 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-700/60 pb-2 print:border-gray-200">
                  <h2 className="text-sm font-black uppercase tracking-wider text-blue-400 print:text-blue-800 flex items-center gap-1.5">
                    <Route className="w-4 h-4" />
                    <span>ข้อมูลเส้นทางและการเดินทาง (Route Details)</span>
                  </h2>
                  <span className={`px-2.5 py-0.5 rounded text-xs font-black uppercase ${
                    journeyReport.overallSafetyRating === 'High Risk' ? 'bg-red-500/20 text-red-400 border border-red-500/40 print:bg-red-100 print:text-red-800' : 'bg-blue-500/20 text-blue-300 print:bg-blue-100 print:text-blue-800'
                  }`}>
                    {journeyReport.overallSafetyRating || 'High Risk'}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="space-y-1">
                    <div>
                      <span className="text-slate-400 print:text-gray-600 block text-[11px]">📍 จุดเริ่มต้น (Origin):</span>
                      <p className="font-bold text-white print:text-black">{journeyReport.origin || journeyOrigin || 'Schlumberger Hat Yai Base'}</p>
                    </div>
                    {waypoints && waypoints.length > 0 && (
                      <div className="pt-1">
                        <span className="text-slate-400 print:text-gray-600 block text-[11px]">🔄 จุดแวะ/สายทางผ่าน:</span>
                        <ul className="list-disc list-inside text-slate-300 print:text-gray-800">
                          {waypoints.map((wp, i) => (
                            <li key={i}>{wp}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>

                  <div className="space-y-1">
                    <div>
                      <span className="text-slate-400 print:text-gray-600 block text-[11px]">🏁 จุดหมายปลายทาง (Destination):</span>
                      <p className="font-bold text-white print:text-black">{journeyReport.destination || journeyDest || 'Amarit Yard 4A Singhanakhon'}</p>
                    </div>
                    <div className="pt-1 flex items-center gap-4 text-xs font-mono">
                      {googleMapsLink && (
                        <div className="truncate max-w-[240px]">
                          <span className="text-slate-400 print:text-gray-600 block text-[10px]">Maps Link:</span>
                          <span className="text-blue-400 print:text-blue-700 underline text-[10px] truncate block">{googleMapsLink}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="bg-slate-900/60 p-2.5 rounded-lg border border-slate-700/60 print:bg-white print:border-gray-200">
                  <p className="text-xs text-slate-200 print:text-black leading-relaxed">
                    <strong>สรุปภาพรวมเส้นทาง:</strong> {journeyReport.routeSummary}
                  </p>
                </div>
              </div>

              {/* Full 5x5 Table Risk Matrix & ThaiRSC Section */}
              {journeyReport.riskMatrix && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between pb-1 border-b border-slate-700 print:border-black">
                    <h2 className="text-sm font-black uppercase tracking-wider text-amber-400 print:text-amber-900 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-amber-400 print:text-amber-800" />
                      <span>ตารางการประเมินความเสี่ยง Risk Matrix 5×5 (Quantitative Severity × Likelihood Table)</span>
                    </h2>
                    <span className="text-xs font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 px-2 py-0.5 rounded print:bg-amber-100 print:text-amber-900 print:border-amber-400">
                      Score: {journeyReport.riskMatrix.score}/25 ({journeyReport.riskMatrix.level} Risk)
                    </span>
                  </div>

                  {/* Render Full Visual 5x5 Matrix Table */}
                  <RiskMatrixView 
                    matrix={journeyReport.riskMatrix} 
                    locale={locale} 
                    t={t} 
                    isPrintView={true} 
                  />
                </div>
              )}

              {/* Black Spots along Road Direction Table */}
              {journeyReport.hazardsOnRoute && journeyReport.hazardsOnRoute.length > 0 && (
                <div className="space-y-2">
                  <h2 className="text-sm font-black uppercase tracking-wider text-red-400 print:text-red-800 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" />
                    <span>รายการจุดเสี่ยง สถิติอุบัติเหตุ ThaiRSC และทิศทางบนสายทาง (Hazard & Black Spots)</span>
                  </h2>

                  <div className="border border-slate-700 rounded-xl overflow-hidden print:border-black">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-slate-800 print:bg-gray-200 text-slate-300 print:text-black font-bold uppercase text-[10px] border-b border-slate-700 print:border-black">
                        <tr>
                          <th className="p-2 text-center w-8">#</th>
                          <th className="p-2">จุดเสี่ยงบนสายทาง (Location)</th>
                          <th className="p-2">ทิศทางเดินรถ (Road Direction)</th>
                          <th className="p-2 text-center">สถิติ ThaiRSC</th>
                          <th className="p-2">ข้อควรปฏิบัติสำหรับผู้ขับขี่ (Driver Action)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-700/60 print:divide-gray-300 text-[11px]">
                        {journeyReport.hazardsOnRoute.map((haz, idx) => (
                          <tr key={idx} className={idx % 2 === 0 ? 'bg-slate-900/30 print:bg-white' : 'bg-slate-900/60 print:bg-gray-50'}>
                            <td className="p-2 text-center font-bold text-slate-400 print:text-black">{idx + 1}</td>
                            <td className="p-2 font-bold text-white print:text-black">
                              <div>{haz.location}</div>
                              {haz.roadAndSoi && (
                                <span className="text-[10px] font-semibold text-sky-300 print:text-sky-900 block">
                                  ถนน/ซอย: {haz.roadAndSoi}
                                </span>
                              )}
                              {haz.nearbyBuilding && (
                                <span className="text-[10px] font-semibold text-amber-300 print:text-amber-900 block">
                                  ใกล้อาคาร/สถานที่: {haz.nearbyBuilding}
                                </span>
                              )}
                              {haz.fullAddress && (
                                <span className="text-[9px] font-normal text-slate-400 print:text-gray-600 block">
                                  {haz.fullAddress}
                                </span>
                              )}
                              <span className="text-[10px] font-normal text-slate-400 print:text-gray-600 block">{haz.hazardType}</span>
                            </td>
                            <td className="p-2 text-blue-300 print:text-blue-900 font-medium">
                              {haz.roadDirection || 'ตามทิศทางสายทาง'}
                            </td>
                            <td className="p-2 text-center shrink-0">
                              <span className="bg-red-500/20 text-red-300 border border-red-500/40 px-2 py-0.5 rounded font-bold font-mono text-[10px] print:bg-red-100 print:text-red-800">
                                {haz.accidentCases ? `${haz.accidentCases} เคส` : 'Black Spot'}
                              </span>
                            </td>
                            <td className="p-2 text-slate-200 print:text-black leading-tight">
                              {haz.mitigationAdvice || haz.description}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Weather & Traffic Warnings */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {journeyReport.weatherAlerts && journeyReport.weatherAlerts.length > 0 && (
                  <div className="bg-slate-800/40 border border-slate-700 rounded-xl p-3 space-y-1.5 print:bg-gray-50 print:border-gray-300">
                    <span className="font-bold text-blue-400 print:text-blue-800 flex items-center gap-1">
                      <Wind className="w-3.5 h-3.5" /> สภาพอากาศและทัศนวิสัย (Weather Alerts)
                    </span>
                    {journeyReport.weatherAlerts.map((w, i) => (
                      <p key={i} className="text-slate-300 print:text-gray-800 text-[11px]">
                        • <strong>{w.condition}:</strong> {w.impact}
                      </p>
                    ))}
                  </div>
                )}

                {journeyReport.trafficConditions && journeyReport.trafficConditions.length > 0 && (
                  <div className="bg-slate-800/40 border border-slate-700 rounded-xl p-3 space-y-1.5 print:bg-gray-50 print:border-gray-300">
                    <span className="font-bold text-amber-400 print:text-amber-800 flex items-center gap-1">
                      <Car className="w-3.5 h-3.5" /> สภาพการจราจรและความหนาแน่น (Traffic Status)
                    </span>
                    {journeyReport.trafficConditions.map((t, i) => (
                      <p key={i} className="text-slate-300 print:text-gray-800 text-[11px]">
                        • <strong>{t.location}:</strong> {t.status} (+{t.delayMinutes} นาที)
                      </p>
                    ))}
                  </div>
                )}
              </div>

              {/* Dispatcher Advice */}
              {journeyReport.adviseForDriver && (
                <div className="bg-amber-950/20 border border-amber-500/30 rounded-xl p-4 text-xs space-y-1 print:bg-amber-50 print:border-amber-300">
                  <div className="flex items-center gap-1.5 text-amber-400 print:text-amber-900 font-bold uppercase text-[11px]">
                    <ShieldCheck className="w-4 h-4" />
                    <span>คำแนะนำและข้อกำหนดความปลอดภัยสำหรับผู้ขับขี่ (Driver Safety Directive)</span>
                  </div>
                  <p className="text-amber-100/90 print:text-black leading-relaxed whitespace-pre-line text-[11px]">
                    {journeyReport.adviseForDriver}
                  </p>
                </div>
              )}

              {/* Pre-Trip Driver Verification & Approval Sign-off Box */}
              <div className="border-t-2 border-slate-700 pt-4 print:border-black space-y-3">
                <h3 className="text-xs font-black uppercase text-slate-300 print:text-black tracking-wider">
                  การลงนามตรวจสอบและอนุมัติการเดินทาง (Driver Pre-Trip & Dispatcher Approval)
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs border border-slate-700 p-3 rounded-xl print:border-black">
                  <div>
                    <span className="text-[10px] text-slate-400 print:text-gray-600 block">พนักงานขับรถ (Driver):</span>
                    <div className="font-bold text-white print:text-black pt-1">........................................</div>
                    <span className="text-[9px] text-slate-500 block">ลายมือชื่อผู้ขับขี่</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 print:text-gray-600 block">ทะเบียนยานพาหนะ (Plate):</span>
                    <div className="font-bold text-white print:text-black pt-1">........................................</div>
                    <span className="text-[9px] text-slate-500 block">เลขทะเบียน / หมายเลขรถ</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 print:text-gray-600 block">ตรวจวัดแอลกอฮอล์ (Alcohol):</span>
                    <div className="font-bold text-emerald-400 print:text-green-800 pt-1">0.00 mg% [PASS]</div>
                    <span className="text-[9px] text-slate-500 block">ผ่านเกณฑ์ก่อนปฏิบัติงาน</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 print:text-gray-600 block">ผู้อนุมัติการเดินทาง (JSP Approver):</span>
                    <div className="font-bold text-white print:text-black pt-1">........................................</div>
                    <span className="text-[9px] text-slate-500 block">QHSE / Journey Dispatcher</span>
                  </div>
                </div>
              </div>

              {/* Footer Notice */}
              <div className="pt-2 text-[9px] text-slate-500 print:text-gray-500 text-center border-t border-slate-800 print:border-gray-200">
                ATC Road Safety Journey Safety Management System • Powered by ThaiRSC Road Safety & Risk Matrix Standards
              </div>
            </div>

            {/* Modal Footer Controls (Hidden in Print) */}
            <div className="p-4 border-t border-white/10 bg-slate-900 flex items-center justify-between gap-3 print:hidden">
              <span className="text-[11px] text-white/50">
                💡 {locale === 'th' ? 'สามารถเลือก "Save as PDF" ในหน้าต่างพิมพ์เพื่อบันทึกไฟล์ PDF' : 'Select "Save as PDF" in the print dialog to save the file'}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={exportJourneyToWord}
                  className="px-3 py-2 bg-blue-600 hover:bg-blue-500 active:scale-95 text-white text-xs font-bold rounded-lg shadow-md flex items-center gap-1.5 transition-all cursor-pointer border border-blue-400/40"
                  title="บันทึกเป็น Microsoft Word (.doc) พร้อมตาราง Risk Matrix"
                >
                  <FileText className="w-3.5 h-3.5 text-blue-200" />
                  <span>Word (.doc)</span>
                </button>
                <button
                  type="button"
                  onClick={exportJourneyToNotepad}
                  className="px-3 py-2 bg-slate-700 hover:bg-slate-600 active:scale-95 text-white text-xs font-bold rounded-lg shadow-md flex items-center gap-1.5 transition-all cursor-pointer border border-slate-500/40"
                  title="บันทึกเป็น NotePad Text (.txt) พร้อมตาราง ASCII Risk Matrix"
                >
                  <FileText className="w-3.5 h-3.5 text-slate-300" />
                  <span>NotePad (.txt)</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white text-xs font-bold rounded-lg shadow-md flex items-center gap-2 transition-all cursor-pointer border border-emerald-400/40"
                  title={locale === 'th' ? 'บันทึกเป็น PDF พร้อมตาราง Risk Matrix' : 'Save as PDF with Table Risk Matrix'}
                >
                  <Printer className="w-4 h-4" />
                  <span>{locale === 'th' ? 'บันทึกเป็น PDF (Save as PDF)' : 'Save as PDF'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsJourneyPdfModalOpen(false)}
                  className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
                >
                  {t.close}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
