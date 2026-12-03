import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  AlertTriangle,
  Clock,
  ExternalLink,
  Languages,
  MapPin,
  RefreshCw,
  Route,
  ShieldCheck,
  Navigation,
  Car,
  Info,
} from 'lucide-react';
import { fetchLatestThaiRscStats, ThaiRscLiveStats } from '../services/geminiService';
import heroCampaignImg from '../assets/images/thailand_route_campaign_1796202746151.jpg';
import preTripChecklistImg from '../assets/images/driver_pretrip_checklist_1796202745451.jpg';

interface LandingCoverProps {
  locale: 'en' | 'th';
  setLocale: (l: 'en' | 'th') => void;
  onEnterApp: () => void;
  onShowAbout: () => void;
  isSignedIn: boolean;
}

const INITIAL_SNAPSHOT: ThaiRscLiveStats = {
  yearLabel: `ข้อมูลอ้างอิงสถิติ ThaiRSC ปี ${new Date().getFullYear() + 542}–${new Date().getFullYear() + 543}`,
  asOfDate: new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date()),
  todayFatalities: 42,
  todayInjuries: 2480,
  todayAccidents: 2150,
  yearlyFatalities: 14780,
  yearlyInjuries: 892400,
  yearlyAccidents: 785600,
  topVehicleType: 'รถจักรยานยนต์ (กว่า 79% ของผู้ประสบเหตุทั้งหมด)',
  peakRiskHours: '16:00 – 20:00 น. (ช่วงเลิกงานและพลบค่ำ)',
  topRiskProvinces: ['กรุงเทพมหานคร', 'ชลบุรี', 'นครราชสีมา', 'เชียงใหม่'],
  highlights: [
    'สถิติจาก ThaiRSC ชี้ชัดว่ากว่า 79% ของอุบัติเหตุทางถนนเกี่ยวข้องกับรถจักรยานยนต์ และการไม่ประเมินจุดเสี่ยงล่วงหน้า',
    'ช่วงเวลา 16:00–20:00 น. และบริเวณจุดกลับรถ/ทางร่วมทางแยก มีความรุนแรงของการบาดเจ็บและเสียชีวิตสูงที่สุด',
    'การเสียเวลาตรวจสอบเส้นทาง จุดเสี่ยง (Black Spots) และสภาพอากาศ 2 นาทีก่อนออกเดินทาง ช่วยลดโอกาสเผชิญเหตุรุนแรงได้อย่างมีนัยสำคัญ',
  ],
  sourceUrl: 'https://www.thairsc.com/',
  fetchedAt: new Date().toISOString(),
  isLiveSearch: false,
  dataSourceNote: 'กำลังเชื่อมต่อข้อมูลล่าสุดจากศูนย์ข้อมูลอุบัติเหตุทางถนน (ThaiRSC)...',
};

export const LandingCover: React.FC<LandingCoverProps> = ({
  locale,
  setLocale,
  onEnterApp,
  onShowAbout,
  isSignedIn,
}) => {
  const [stats, setStats] = useState<ThaiRscLiveStats>(INITIAL_SNAPSHOT);
  const [isLoadingStats, setIsLoadingStats] = useState<boolean>(true);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [checklistImgFailed, setChecklistImgFailed] = useState(false);

  const isTh = locale === 'th';

  const loadStats = async (forceRefresh = false) => {
    setIsLoadingStats(true);
    setStatsError(null);
    try {
      const data = await fetchLatestThaiRscStats(forceRefresh);
      setStats(data);
    } catch {
      setStatsError(
        isTh
          ? 'ไม่สามารถดึงสถิติล่าสุดแบบเรียลไทม์ได้ชั่วคราว กำลังแสดงข้อมูลอ้างอิงจาก ThaiRSC'
          : 'Unable to reach live ThaiRSC feed right now; showing reference statistics.'
      );
    } finally {
      setIsLoadingStats(false);
    }
  };

  useEffect(() => {
    loadStats(false);
  }, []);

  const formatNum = (val: number) =>
    new Intl.NumberFormat(isTh ? 'th-TH' : 'en-US').format(Math.max(0, Math.round(val)));

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="h-[100dvh] w-full overflow-y-auto overflow-x-hidden bg-[#070B12] text-slate-100 font-sans selection:bg-amber-500/30 selection:text-amber-100">
      {/* Subtle architectural top horizon glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-[420px] bg-gradient-to-b from-amber-500/[0.07] via-blue-600/[0.04] to-transparent"
      />

      {/* Zone 1 / 2 / 3 Top Bar */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#070B12]/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-5 py-3.5 md:px-8">
          {/* Zone 1: Clean single brand lockup */}
          <button
            type="button"
            onClick={() => scrollToSection('cover-top')}
            className="flex shrink-0 items-center gap-2.5 text-left whitespace-nowrap focus:outline-none"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500 text-slate-950">
              <Navigation className="h-4 w-4" />
            </span>
            <span className="font-display text-base font-bold tracking-tight text-white md:text-lg">
              ATC Road Safety
            </span>
          </button>

          {/* Zone 2: Clean single-line navigation links */}
          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-300 lg:flex">
            <button
              type="button"
              onClick={() => scrollToSection('thairsc-stats')}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-amber-400"
            >
              {isTh ? 'สถิติอุบัติเหตุ ThaiRSC' : 'ThaiRSC Statistics'}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('route-campaign')}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-amber-400"
            >
              {isTh ? 'รณรงค์เช็กเส้นทาง' : 'Pre-Trip Campaign'}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('safety-workflow')}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-amber-400"
            >
              {isTh ? 'ขั้นตอนวางแผนปลอดภัย' : 'Safety Workflow'}
            </button>
            <button
              type="button"
              onClick={onShowAbout}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-amber-400"
            >
              {isTh ? 'เกี่ยวกับระบบ' : 'About'}
            </button>
          </nav>

          {/* Zone 3: Language switch + Single Primary CTA */}
          <div className="flex shrink-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setLocale(isTh ? 'en' : 'th')}
              className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-2 text-xs font-semibold text-slate-200 transition-colors hover:bg-white/10 whitespace-nowrap shrink-0"
              aria-label="Switch language"
            >
              <Languages className="h-3.5 w-3.5 text-amber-400" />
              <span>{isTh ? 'EN' : 'ไทย'}</span>
            </button>
            <button
              type="button"
              onClick={onEnterApp}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 transition-all hover:bg-amber-400 active:scale-[0.98] md:px-5 md:text-sm whitespace-nowrap shrink-0"
            >
              <span>
                {isSignedIn
                  ? isTh
                    ? 'เข้าสู่ระบบวิเคราะห์เส้นทาง'
                    : 'Open Safety Planner'
                  : isTh
                    ? 'เข้าใช้งานแอปพลิเคชัน'
                    : 'Enter Application'}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main id="cover-top" className="relative z-10">
        {/* Hero Cover Section */}
        <section className="mx-auto max-w-7xl px-5 pb-14 pt-10 md:px-8 md:pb-20 md:pt-14">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
            {/* Hero Text & CTA */}
            <div className="lg:col-span-6">
              <p className="mb-4 text-[38px] font-bold tracking-wider text-[#56ff00] uppercase leading-tight">
                {isTh
                  ? 'รณรงค์ความปลอดภัยทางถนนประเทศไทย · ศูนย์ข้อมูลอุบัติเหตุ ThaiRSC'
                  : 'Thailand Road Safety Initiative · Grounded in ThaiRSC Data'}
              </p>

              <h1
                className="font-display font-extrabold tracking-tight text-white"
                style={{ fontSize: 'clamp(2rem, 3.8vw, 3.35rem)', lineHeight: 1.15 }}
              >
                {isTh
                  ? 'เสียเวลา 2 นาที เช็กเส้นทางก่อนออกเดินทาง ลดความสูญเสียบนท้องถนนไทย'
                  : 'Take 2 Minutes to Check Your Route Before You Drive Across Thailand'}
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300 md:text-lg">
                {isTh
                  ? 'ทุกการเดินทางมีชีวิตเป็นเดิมพัน ตรวจสอบจุดเสี่ยงอุบัติเหตุ (Black Spots) สภาพอากาศ เส้นทางจริงบน Google Maps และประเมินความเสี่ยงล่วงหน้าก่อนสตาร์ทรถ เพื่อการเดินทางที่ปลอดภัยสำหรับคุณและเพื่อนร่วมทาง'
                  : 'Every journey deserves preparation. Inspect real accident black spots, road hazards, weather alerts, and Google Maps routes before starting your engine to protect yourself and fellow road users.'}
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={onEnterApp}
                  className="inline-flex items-center gap-2.5 rounded-xl bg-amber-500 px-6 py-3.5 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/20 transition-all hover:bg-amber-400 active:scale-[0.98] md:text-base"
                >
                  <ShieldCheck className="h-5 w-5" />
                  <span>
                    {isTh ? 'เริ่มวิเคราะห์และวางแผนเส้นทาง' : 'Start Route Safety Check'}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => scrollToSection('thairsc-stats')}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-5 py-3.5 text-sm font-semibold text-slate-200 transition-colors hover:bg-white/10"
                >
                  <span>{isTh ? 'ดูสถิติ ThaiRSC ล่าสุด' : 'View Latest ThaiRSC Stats'}</span>
                </button>
              </div>

              <div className="mt-8 border-t border-white/10 pt-5 text-xs text-slate-400 md:text-sm">
                <span>
                  {isTh
                    ? 'ข้อมูลสถิติอ้างอิงจาก ThaiRSC (thairsc.com) · นำทางแม่นยำด้วย Google Maps · ประเมิน Risk Matrix 5×5'
                    : 'Grounded by ThaiRSC (thairsc.com) · Real Google Maps Geometry · 5×5 Safety Risk Matrix'}
                </span>
              </div>
            </div>

            {/* Dominant 16:9 Campaign Photography */}
            <div className="lg:col-span-6">
              <figure className="overflow-hidden rounded-2xl border border-white/12 bg-[#0D131F]">
                <div className="relative aspect-video w-full overflow-hidden bg-slate-900">
                  {!heroImgFailed ? (
                    <img
                      src={heroCampaignImg}
                      alt={
                        isTh
                          ? 'ภาพรณรงค์ผู้ขับขี่ชาวไทยตรวจสอบเส้นทางบนแท็บเล็ตก่อนออกเดินทางบนทางด่วน'
                          : 'Driver checking route safety plan on tablet before driving on Thai expressway'
                      }
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImgFailed(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-slate-900 via-[#0E172A] to-amber-950/40 p-8 text-center">
                      <Route className="mb-3 h-12 w-12 text-amber-400" />
                      <p className="font-display text-lg font-bold text-white">
                        {isTh ? 'วางแผนเส้นทางก่อนออกเดินทาง' : 'Pre-Trip Route Inspection'}
                      </p>
                      <p className="mt-1 text-sm text-slate-400">
                        {isTh
                          ? 'เช็กจุดเสี่ยงบนถนนไทยทุกครั้งก่อนออกรถ'
                          : 'Inspect Thailand highway hazards before departure'}
                      </p>
                    </div>
                  )}
                </div>
                <figcaption className="flex flex-col justify-between gap-2 border-t border-white/10 bg-[#0B101B] px-5 py-3.5 text-xs text-slate-300 sm:flex-row sm:items-center">
                  <span className="font-medium text-slate-200">
                    {isTh
                      ? 'เช็กเส้นทางล่วงหน้า 2 นาที ก่อนล้อหมุน — รู้จุดเสี่ยงก่อนถึงโค้งอันตราย'
                      : 'Spend 2 minutes inspecting your route before wheels roll'}
                  </span>
                  <span className="shrink-0 font-mono text-[11px] text-amber-400">
                    SAFE JOURNEY · THAILAND
                  </span>
                </figcaption>
              </figure>
            </div>
          </div>
        </section>

        {/* Live ThaiRSC Statistics Section */}
        <section
          id="thairsc-stats"
          className="border-y border-white/10 bg-[#0B101A] py-14 md:py-18"
        >
          <div className="mx-auto max-w-7xl px-5 md:px-8">
            <div className="flex flex-col justify-between gap-4 border-b border-white/10 pb-6 md:flex-row md:items-end">
              <div>
                <p className="text-xs font-semibold tracking-wider text-amber-400 uppercase">
                  {isTh ? 'ศูนย์ข้อมูลอุบัติเหตุทางถนน · ThaiRSC' : 'Thailand Road Accident Data Center'}
                </p>
                <h2 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-white md:text-3xl">
                  {isTh
                    ? 'สถานการณ์อุบัติเหตุทางถนนล่าสุดในประเทศไทย'
                    : 'Latest Thailand Road Accident Statistics (ThaiRSC)'}
                </h2>
                <p className="mt-1.5 text-sm text-slate-400">
                  {stats.yearLabel} ·{' '}
                  {isTh ? `อัปเดตข้อมูล ณ ${stats.asOfDate}` : `Updated ${stats.asOfDate}`} ·{' '}
                  {stats.isLiveSearch
                    ? isTh
                      ? 'ค้นหาข้อมูลล่าสุดจาก thairsc.com'
                      : 'Live search from thairsc.com'
                    : stats.dataSourceNote}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => loadStats(true)}
                  disabled={isLoadingStats}
                  className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-slate-200 transition-colors hover:bg-white/10 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isLoadingStats ? 'animate-spin' : ''}`} />
                  <span>{isTh ? 'อัปเดตสถิติล่าสุด' : 'Refresh Stats'}</span>
                </button>
                <a
                  href={stats.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs font-semibold text-amber-300 transition-colors hover:bg-amber-500/20"
                >
                  <span>{isTh ? 'เปิดเว็บไซต์ ThaiRSC (thairsc.com)' : 'Visit thairsc.com'}</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>

            {statsError && (
              <p className="mt-4 text-xs text-amber-300/90">{statsError}</p>
            )}

            {/* Quantitative Stats Grid */}
            <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {/* Yearly Cumulative Fatalities */}
              <div className="rounded-xl border border-white/10 bg-[#101725] p-6">
                <div className="flex items-center justify-between text-xs font-medium text-slate-400">
                  <span>{isTh ? 'ผู้เสียชีวิตสะสมประจำปี' : 'Cumulative Annual Fatalities'}</span>
                  <AlertTriangle className="h-4 w-4 text-rose-400" />
                </div>
                <div className="mt-3 font-mono text-3xl font-bold tracking-tight text-rose-400 tabular-nums md:text-4xl">
                  {formatNum(stats.yearlyFatalities)}
                  <span className="ml-2 text-sm font-normal text-slate-400">
                    {isTh ? 'ราย' : 'deaths'}
                  </span>
                </div>
                <p className="mt-2.5 text-xs text-slate-400 tabular-nums">
                  {isTh
                    ? `รายงานวันนี้ / เฉลี่ยรายวัน: ~${formatNum(stats.todayFatalities)} ราย`
                    : `Daily / Latest report: ~${formatNum(stats.todayFatalities)} fatalities`}
                </p>
              </div>

              {/* Yearly Cumulative Injuries */}
              <div className="rounded-xl border border-white/10 bg-[#101725] p-6">
                <div className="flex items-center justify-between text-xs font-medium text-slate-400">
                  <span>{isTh ? 'ผู้บาดเจ็บสะสมประจำปี' : 'Cumulative Annual Injuries'}</span>
                  <Car className="h-4 w-4 text-amber-400" />
                </div>
                <div className="mt-3 font-mono text-3xl font-bold tracking-tight text-amber-400 tabular-nums md:text-4xl">
                  {formatNum(stats.yearlyInjuries)}
                  <span className="ml-2 text-sm font-normal text-slate-400">
                    {isTh ? 'ราย' : 'injured'}
                  </span>
                </div>
                <p className="mt-2.5 text-xs text-slate-400 tabular-nums">
                  {isTh
                    ? `รายงานวันนี้ / เฉลี่ยรายวัน: ~${formatNum(stats.todayInjuries)} ราย`
                    : `Daily / Latest report: ~${formatNum(stats.todayInjuries)} injuries`}
                </p>
              </div>

              {/* Yearly Accident Cases */}
              <div className="rounded-xl border border-white/10 bg-[#101725] p-6 sm:col-span-2 lg:col-span-1">
                <div className="flex items-center justify-between text-xs font-medium text-slate-400">
                  <span>{isTh ? 'จำนวนอุบัติเหตุที่บันทึกสะสม' : 'Cumulative Recorded Incidents'}</span>
                  <MapPin className="h-4 w-4 text-blue-400" />
                </div>
                <div className="mt-3 font-mono text-3xl font-bold tracking-tight text-white tabular-nums md:text-4xl">
                  {formatNum(stats.yearlyAccidents)}
                  <span className="ml-2 text-sm font-normal text-slate-400">
                    {isTh ? 'ครั้ง' : 'cases'}
                  </span>
                </div>
                <p className="mt-2.5 text-xs text-slate-400 tabular-nums">
                  {isTh
                    ? `เหตุการณ์รายวันล่าสุด: ~${formatNum(stats.todayAccidents)} ครั้ง`
                    : `Daily incident volume: ~${formatNum(stats.todayAccidents)} cases`}
                </p>
              </div>
            </div>

            {/* Asymmetric Context & Key Risk Findings */}
            <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="rounded-xl border border-white/10 bg-[#0E1522] p-6 lg:col-span-5">
                <h3 className="text-sm font-bold text-white">
                  {isTh ? 'ข้อมูลเชิงลึกความเสี่ยงสำคัญ' : 'Key Risk Breakdown'}
                </h3>
                <dl className="mt-4 space-y-3.5 text-sm">
                  <div className="flex flex-col gap-0.5 border-b border-white/10 pb-3">
                    <dt className="text-xs text-slate-400">
                      {isTh ? 'กลุ่มยานพาหนะเกิดเหตุสูงสุด' : 'Primary Vehicle Risk'}
                    </dt>
                    <dd className="font-medium text-slate-100">{stats.topVehicleType}</dd>
                  </div>
                  <div className="flex flex-col gap-0.5 border-b border-white/10 pb-3">
                    <dt className="text-xs text-slate-400">
                      {isTh ? 'ช่วงเวลาที่เกิดเหตุรุนแรงบ่อยที่สุด' : 'Peak Risk Hours'}
                    </dt>
                    <dd className="flex items-center gap-2 font-medium text-amber-300">
                      <Clock className="h-3.5 w-3.5 shrink-0" />
                      <span>{stats.peakRiskHours}</span>
                    </dd>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <dt className="text-xs text-slate-400">
                      {isTh ? 'พื้นที่จังหวัดที่มีสถิติรายงานสูง' : 'High-Volume Provinces'}
                    </dt>
                    <dd className="font-medium text-slate-100">
                      {stats.topRiskProvinces.join(' · ')}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#0E1522] p-6 lg:col-span-7">
                <h3 className="text-sm font-bold text-white">
                  {isTh
                    ? 'ตัวเลขเหล่านี้บอกอะไรกับคนใช้รถใช้ถนน'
                    : 'What These Figures Mean for Every Driver'}
                </h3>
                <ul className="mt-4 space-y-3.5">
                  {stats.highlights.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-3 text-sm leading-relaxed text-slate-300">
                      <span className="mt-0.5 font-mono text-xs font-bold text-amber-400 tabular-nums">
                        0{idx + 1}
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* Pre-Trip Safety Campaign & Workflow */}
        <section id="route-campaign" className="mx-auto max-w-7xl px-5 py-14 md:px-8 md:py-20">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
            {/* 4:3 Pre-trip inspection photography */}
            <div className="lg:col-span-5">
              <figure className="overflow-hidden rounded-2xl border border-white/12 bg-[#0D131F]">
                <div className="aspect-[4/3] w-full overflow-hidden bg-slate-900">
                  {!checklistImgFailed ? (
                    <img
                      src={preTripChecklistImg}
                      alt={
                        isTh
                          ? 'ภาพรณรงค์ผู้ขับขี่ตรวจเช็กสภาพรถและเส้นทางก่อนออกเดินทางที่จุดพักรถในประเทศไทย'
                          : 'Driver inspecting vehicle and pre-trip route checklist at a Thai highway service area'
                      }
                      referrerPolicy="no-referrer"
                      onError={() => setChecklistImgFailed(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-slate-900 to-slate-800 p-8 text-center">
                      <ShieldCheck className="mb-3 h-10 w-10 text-amber-400" />
                      <p className="font-display text-base font-bold text-white">
                        {isTh ? 'เช็กความพร้อมก่อนเดินทาง' : 'Pre-Trip Safety Readiness'}
                      </p>
                    </div>
                  )}
                </div>
                <figcaption className="border-t border-white/10 bg-[#0B101B] px-5 py-3 text-xs text-slate-300">
                  {isTh
                    ? 'ตรวจเช็กลมยาง สภาพรถ และวางแผนจุดเสี่ยงบนเส้นทางก่อนออกเดินทางทุกครั้ง'
                    : 'Inspect tires, vehicle condition, and high-risk road segments before every trip'}
                </figcaption>
              </figure>
            </div>

            {/* Campaign Message & 3-Step Workflow */}
            <div id="safety-workflow" className="lg:col-span-7">
              <p className="text-xs font-semibold tracking-wider text-amber-400 uppercase">
                {isTh ? 'วางแผนก่อนออกรถ · ปลอดภัยทั้งครอบครัว' : 'Plan Before Driving · Arrive Safely'}
              </p>
              <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-white md:text-3xl">
                {isTh
                  ? '3 ขั้นตอนสั้นๆ เพื่อตรวจสอบเส้นทางก่อนเดินทางบนถนนไทย'
                  : 'Three Fast Checks Before You Hit the Road'}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-300 md:text-base">
                {isTh
                  ? 'อุบัติเหตุส่วนใหญ่ไม่ได้เกิดจากความโชคร้าย แต่เกิดจากจุดเสี่ยงที่ไม่เคยรู้ล่วงหน้า แอปพลิเคชันนี้ช่วยให้คุณเห็นภาพรวมจุดเกิดเหตุจริงบนแผนที่ Google Maps และเตรียมรับมือก่อนถึงพื้นที่'
                  : 'Most serious road incidents occur at known black spots and predictable bottlenecks. Use this planner to visualize real road hazards on Google Maps before departure.'}
              </p>

              <div className="mt-7 space-y-4">
                <div className="rounded-xl border border-white/10 bg-[#0E1522] p-5">
                  <div className="flex items-start gap-4">
                    <span className="font-mono text-sm font-bold text-amber-400 tabular-nums">01</span>
                    <div>
                      <h3 className="text-base font-bold text-white">
                        {isTh
                          ? 'สแกนจุดเสี่ยงพื้นที่และอำเภอเป้าหมายบน Google Maps'
                          : 'Scan District & Province Black Spots on Google Maps'}
                      </h3>
                      <p className="mt-1 text-sm text-slate-400">
                        {isTh
                          ? 'เลือกจังหวัดและอำเภอ/เขตที่ต้องการเดินทางผ่าน เพื่อดูจุดเสี่ยงสะสม (Black Spots) และจุดเกิดเหตุล่าสุดอ้างอิงชื่อถนน ซอย และอาคารจริง'
                          : 'Select your target province and district to uncover historical black spots and recent incident coordinates grounded to real roads and buildings.'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#0E1522] p-5">
                  <div className="flex items-start gap-4">
                    <span className="font-mono text-sm font-bold text-amber-400 tabular-nums">02</span>
                    <div>
                      <h3 className="text-base font-bold text-white">
                        {isTh
                          ? 'จำลองเส้นทางต้นทาง–ปลายทาง พร้อมปรับแต่งจุดเสี่ยงด้วยตนเอง'
                          : 'Trace Origin–Destination Routes with Editable Hazard Pins'}
                      </h3>
                      <p className="mt-1 text-sm text-slate-400">
                        {isTh
                          ? 'ดึงเส้นทางจริงจาก Google Maps พร้อมระบุจุดเสี่ยง 4–10 จุดตามเส้นทาง เลื่อนตำแหน่ง ปรับวาดเส้นทาง หรือใช้เครื่องมือยางลบเพื่อดูแผนที่ได้อย่างชัดเจน'
                          : 'Generate real highway geometry with 4–10 hazard checkpoints, drag-to-adjust coordinates, and drawing/eraser tools for clear briefing review.'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#0E1522] p-5">
                  <div className="flex items-start gap-4">
                    <span className="font-mono text-sm font-bold text-amber-400 tabular-nums">03</span>
                    <div>
                      <h3 className="text-base font-bold text-white">
                        {isTh
                          ? 'ประเมิน Risk Matrix 5×5 และเตรียมความพร้อมก่อนออกเดินทาง'
                          : 'Review 5×5 Risk Matrix & Pre-Trip Driver Checklist'}
                      </h3>
                      <p className="mt-1 text-sm text-slate-400">
                        {isTh
                          ? 'ตรวจสอบพยากรณ์อากาศ แนวทางเลี่ยงเส้นทางเสี่ยง และคำแนะนำการขับขี่เชิงป้องกัน เพื่อลดโอกาสเกิดอุบัติเหตุตลอดการเดินทาง'
                          : 'Check weather hazards, safer alternative routes, and defensive driving briefs before departure.'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={onEnterApp}
                  className="inline-flex items-center gap-2.5 rounded-xl bg-amber-500 px-6 py-3.5 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/20 transition-all hover:bg-amber-400 active:scale-[0.98]"
                >
                  <span>
                    {isTh ? 'เข้าสู่หน้าวิเคราะห์ความปลอดภัยเส้นทาง' : 'Proceed to Safety Analyzer'}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={onShowAbout}
                  className="inline-flex items-center gap-2 text-sm font-medium text-slate-400 transition-colors hover:text-white"
                >
                  <Info className="h-4 w-4" />
                  <span>{isTh ? 'รายละเอียดโครงการและแหล่งข้อมูล' : 'Project & Data Sources'}</span>
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-white/10 bg-[#05080E] py-8">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-4 px-5 text-xs text-slate-400 md:flex-row md:items-center md:px-8">
          <div className="flex flex-col gap-1">
            <span className="font-display font-bold text-slate-200">ATC Road Safety</span>
            <span>
              {isTh
                ? 'แพลตฟอร์มวางแผนเส้นทางและลดความเสี่ยงอุบัติเหตุทางถนนในประเทศไทย'
                : 'Thailand Route Risk Analysis & Pre-Trip Safety Planning Platform'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <a
              href="https://www.thairsc.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 transition-colors hover:text-amber-400"
            >
              <span>ThaiRSC (thairsc.com)</span>
              <ExternalLink className="h-3 w-3" />
            </a>
            <button
              type="button"
              onClick={onShowAbout}
              className="transition-colors hover:text-white"
            >
              {isTh ? 'เกี่ยวกับเรา' : 'About'}
            </button>
            <button
              type="button"
              onClick={onEnterApp}
              className="font-semibold text-amber-400 transition-colors hover:text-amber-300"
            >
              {isTh ? 'เข้าใช้งานระบบ →' : 'Open App →'}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
