import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
  Map as GoogleMap,
  AdvancedMarker,
  AdvancedMarkerAnchorPoint,
  InfoWindow,
  Polyline,
  Circle,
  useMap,
  useMapsLibrary,
  MapMouseEvent
} from '@vis.gl/react-google-maps';
import { motion, AnimatePresence } from 'motion/react';
import { BlackSpot, Accident, JourneySafetyReport, DriverCoachingReport } from '../services/geminiService';
import {
  PlusCircle,
  AlertCircle,
  MapPin,
  Navigation,
  Info,
  X,
  Edit2,
  Save,
  Trash2,
  AlertTriangle,
  Move,
  MessageSquare,
  ThumbsUp,
  Send,
  ChevronDown,
  ChevronUp,
  Route,
  RefreshCw,
  Skull,
  User,
  GraduationCap,
  ShieldCheck,
  CheckSquare,
  BarChart3,
  Layers,
  Pencil,
  Eraser,
  RotateCcw,
  Check
} from 'lucide-react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip } from 'recharts';

import { Locale, translations } from '../i18n';
import { lookupNearestGooglePlace } from '../utils/googlePlaceDetails';

interface LatLngPoint {
  lat: number;
  lng: number;
}

type OpenPopupTarget =
  | { type: 'coaching'; index: number }
  | { type: 'spot'; index: number }
  | { type: 'accident'; index: number }
  | { type: 'hazard'; index: number }
  | { type: 'origin' }
  | { type: 'dest' }
  | null;

const haversineMeters = (a: LatLngPoint, b: LatLngPoint): number => {
  const R = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * sinLng * sinLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
};

const extractLatLng = (ll: any): LatLngPoint | null => {
  if (!ll) return null;
  const lat = typeof ll.lat === 'function' ? ll.lat() : ll.lat;
  const lng = typeof ll.lng === 'function' ? ll.lng() : ll.lng;
  if (typeof lat === 'number' && !isNaN(lat) && typeof lng === 'number' && !isNaN(lng)) {
    return { lat, lng };
  }
  return null;
};

const isQuotaError = (err: any): boolean => {
  const msg = String(err?.message || err || '');
  return (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('QuotaExceededError') ||
    err?.status === 429
  );
};

const getMarkerColor = (riskLevel: string) => {
  switch (riskLevel) {
    case 'Critical':
    case 'วิกฤต':
      return '#ef4444';
    case 'High':
    case 'สูง':
      return '#f97316';
    case 'Medium':
    case 'ปานกลาง':
      return '#eab308';
    case 'Low':
    case 'ต่ำ':
      return '#22c55e';
    default:
      return '#3b82f6';
  }
};

const getRiskColor = (risk: string) => {
  switch (risk) {
    case 'Critical':
    case 'วิกฤต':
      return 'bg-red-900/40 text-red-200 border-red-500/50';
    case 'High':
    case 'สูง':
      return 'bg-orange-900/40 text-orange-200 border-orange-500/50';
    case 'Medium':
    case 'ปานกลาง':
      return 'bg-yellow-900/40 text-yellow-200 border-yellow-500/50';
    case 'Low':
    case 'ต่ำ':
      return 'bg-green-900/40 text-green-200 border-green-500/50';
    default:
      return 'bg-blue-900/40 text-blue-200 border-blue-500/50';
  }
};

const generateCurvePoints = (lat: number, lng: number): LatLngPoint[] => {
  const offset = 0.0008;
  return [
    { lat: lat - offset, lng: lng - offset },
    { lat: lat - offset / 2, lng: lng + offset / 2 },
    { lat: lat + offset / 2, lng: lng - offset / 2 },
    { lat: lat + offset, lng: lng + offset }
  ];
};

const SeverityTrendChart = React.memo(({ data, t }: { data: { year: number; severity: number }[]; t: any }) => {
  return (
    <div className="h-28 w-full mt-2 bg-slate-50/50 rounded-lg p-1 border border-slate-100">
      <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1 flex items-center gap-1 px-1">
        <BarChart3 className="w-2.5 h-2.5" />
        {t.severityTrend || 'Severity Trend (%)'}
      </p>
      <ResponsiveContainer width="100%" height="80%">
        <AreaChart data={data} margin={{ top: 5, right: 5, left: -25, bottom: 0 }}>
          <defs>
            <linearGradient id="colorSeverity" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#ef4444" stopOpacity={0.3} />
              <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
          <XAxis dataKey="year" fontSize={8} tickLine={false} axisLine={false} tick={{ fill: '#94a3b8' }} />
          <YAxis fontSize={8} tickLine={false} axisLine={false} domain={[0, 100]} tick={{ fill: '#94a3b8' }} />
          <RechartsTooltip
            contentStyle={{ backgroundColor: '#1e293b', border: 'none', borderRadius: '8px', fontSize: '9px', color: 'white' }}
            itemStyle={{ color: '#fca5a5' }}
          />
          <Area type="monotone" dataKey="severity" stroke="#ef4444" fillOpacity={1} fill="url(#colorSeverity)" strokeWidth={2} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
});

interface FeedbackSectionProps {
  confirmations: number;
  comments: { text: string; timestamp: number }[];
  onConfirm: () => void;
  onAddComment: (text: string) => void;
  locale: Locale;
}

const FeedbackSection: React.FC<FeedbackSectionProps> = ({ confirmations, comments, onConfirm, onAddComment, locale }) => {
  const t = translations[locale];
  const [newComment, setNewComment] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (newComment.trim()) {
      onAddComment(newComment.trim());
      setNewComment('');
    }
  };

  return (
    <div className="mt-3 p-2.5 rounded-xl bg-slate-900 border border-slate-700/80 text-white">
      <div className="mb-2 p-1.5 bg-blue-900/30 border border-blue-700/40 rounded text-[10px] text-blue-200 font-medium flex items-center gap-1.5">
        <Info className="w-3 h-3 shrink-0" />
        <span>{t.helpVerify}</span>
      </div>
      <div className="flex items-center justify-between mb-2">
        <button
          type="button"
          onClick={onConfirm}
          className="flex items-center gap-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 px-3 py-1.5 rounded-lg transition-all active:scale-95 shadow-lg shadow-blue-900/40"
        >
          <ThumbsUp className="w-3.5 h-3.5" />
          {t.confirmAccuracy} ({confirmations})
        </button>
        <span className="text-[10px] text-white font-medium flex items-center gap-1 bg-white/10 px-2 py-1 rounded-md">
          <MessageSquare className="w-3 h-3" />
          {comments.length} {t.feedback}
        </span>
      </div>

      <div className="space-y-1.5 max-h-28 overflow-y-auto mb-2 pr-1 custom-scrollbar">
        {comments.length === 0 ? (
          <p className="text-[10px] text-white/75 italic text-center py-1.5">{t.noFeedback}</p>
        ) : (
          comments.map((c, i) => (
            <div key={i} className="bg-white/10 p-2 rounded text-[11px] text-white border border-white/15 shadow-sm">
              {c.text}
              <div className="text-[9px] text-white/65 mt-0.5 font-medium">{new Date(c.timestamp).toLocaleDateString()}</div>
            </div>
          ))
        )}
      </div>

      <form onSubmit={handleSubmit} className="flex gap-1">
        <input
          type="text"
          placeholder={t.addFeedbackPlaceholder}
          className="flex-1 text-[11px] px-2 py-1 bg-white/10 border border-white/20 rounded outline-none focus:ring-1 focus:ring-blue-500 text-white placeholder:text-white/60"
          value={newComment}
          onChange={(e) => setNewComment(e.target.value)}
        />
        <button
          type="submit"
          disabled={!newComment.trim()}
          className="p-1.5 bg-blue-600 text-white rounded disabled:opacity-50 hover:bg-blue-700 transition-colors"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </div>
  );
};

const DotMarkerVisual: React.FC<{
  color: string;
  isAccident?: boolean;
  isSelected?: boolean;
}> = ({ color, isAccident = false, isSelected = false }) => {
  const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
  const baseSize = isAccident ? 30 : 24;
  const size = isMobile ? Math.round(baseSize * 1.4) : baseSize;
  const hitAreaSize = size + (isMobile ? 20 : 10);

  return (
    <div
      style={{
        width: hitAreaSize,
        height: hitAreaSize,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'pointer'
      }}
    >
      <div
        style={{
          backgroundColor: color,
          width: size,
          height: size,
          borderRadius: '50%',
          border: `${isSelected ? 4 : isMobile ? 3 : 2}px solid ${isSelected ? '#3b82f6' : isMobile ? '#1e293b' : '#ffffff'}`,
          boxShadow: isSelected ? '0 0 20px rgba(59, 130, 246, 0.75)' : '0 4px 12px rgba(0,0,0,0.4)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          position: 'relative',
          transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)'
        }}
      >
        {isAccident && (
          <span style={{ color: '#ffffff', fontWeight: 900, fontSize: isMobile ? 20 : 15, lineHeight: 1 }}>!</span>
        )}
        {isSelected && (
          <div
            style={{
              position: 'absolute',
              top: -6,
              right: -6,
              width: 14,
              height: 14,
              background: '#3b82f6',
              borderRadius: '50%',
              border: '2px solid #ffffff',
              boxShadow: '0 2px 4px rgba(0,0,0,0.3)'
            }}
          />
        )}
      </div>
    </div>
  );
};

const CoachingSpotMarker = React.memo(
  ({
    spot,
    index,
    isOpen,
    onOpen,
    onClose,
    onHideUi,
    activePoint,
    setActivePoint,
    t
  }: any) => {
    const [isMinimized, setIsMinimized] = useState(false);
    const isSelected =
      activePoint?.latitude === spot.latitude &&
      activePoint?.longitude === spot.longitude &&
      activePoint?.hazardType !== undefined;

    if (spot.latitude == null || isNaN(spot.latitude) || spot.longitude == null || isNaN(spot.longitude)) {
      return null;
    }

    return (
      <React.Fragment>
        <AdvancedMarker
          position={{ lat: spot.latitude, lng: spot.longitude }}
          anchorPoint={AdvancedMarkerAnchorPoint.CENTER}
          clickable={true}
          onClick={() => {
            setActivePoint(spot);
            onOpen();
            if (window.innerWidth < 768) {
              onHideUi();
            }
          }}
        >
          <DotMarkerVisual color="#4f46e5" isSelected={isSelected} />
        </AdvancedMarker>

        {isOpen && (
          <InfoWindow
            position={{ lat: spot.latitude, lng: spot.longitude }}
            pixelOffset={[0, -18]}
            onCloseClick={onClose}
          >
            <div className="p-1.5 max-w-[260px] text-slate-900">
              <div className="flex justify-between items-center mb-2">
                <div className="flex items-center gap-2 min-w-0">
                  <GraduationCap className="w-4 h-4 text-indigo-600 shrink-0" />
                  <h3 className="font-bold text-sm leading-tight text-slate-800 pr-2 truncate">{spot.locationName}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsMinimized(!isMinimized)}
                  className="p-1 text-slate-400 hover:bg-slate-100 rounded transition-all sm:hidden"
                >
                  {isMinimized ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
                </button>
              </div>

              {!isMinimized && (
                <div>
                  <div className="flex items-center gap-1.5 mb-2.5">
                    <span className="text-[9px] font-bold px-2 py-0.5 bg-indigo-600 text-white rounded uppercase">
                      {spot.hazardType || 'Point of Interest'}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 mb-2.5 bg-red-50 p-2 rounded-lg border border-red-100">
                    <div className="text-center">
                      <div className="text-[9px] font-bold text-red-600 uppercase mb-0.5">{t.accidentCount || 'Accidents'}</div>
                      <div className="flex items-center justify-center gap-1 text-red-700">
                        <AlertCircle className="w-3 h-3" />
                        <span className="text-xs font-bold">{spot.accidentCount}</span>
                      </div>
                    </div>
                    <div className="text-center border-x border-red-200">
                      <div className="text-[9px] font-bold text-orange-600 uppercase mb-0.5">{t.injuryCount || 'Injuries'}</div>
                      <div className="flex items-center justify-center gap-1 text-orange-700">
                        <User className="w-3 h-3" />
                        <span className="text-xs font-bold">{spot.injuryCount}</span>
                      </div>
                    </div>
                    <div className="text-center">
                      <div className="text-[9px] font-bold text-red-800 uppercase mb-0.5">{t.fatalityCount || 'Deaths'}</div>
                      <div className="flex items-center justify-center gap-1 text-red-900">
                        <Skull className="w-3 h-3" />
                        <span className="text-xs font-bold">{spot.fatalityCount}</span>
                      </div>
                    </div>
                  </div>

                  {spot.severityTrend && spot.severityTrend.length > 0 && (
                    <SeverityTrendChart data={spot.severityTrend} t={t} />
                  )}

                  <div className="space-y-2 mt-2">
                    <div className="bg-blue-50 p-2 rounded border border-blue-100">
                      <p className="text-[10px] text-blue-600 font-bold uppercase mb-1 flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3" />
                        {translations[translations.en === t ? 'en' : 'th'].mitigation || 'Mitigation'}
                      </p>
                      <p className="text-[11px] text-slate-800 leading-tight">{spot.mitigationStrategy}</p>
                    </div>

                    <div className="bg-green-50 p-2 rounded border border-green-100">
                      <p className="text-[10px] text-green-600 font-bold uppercase mb-1 flex items-center gap-1">
                        <CheckSquare className="w-3 h-3" />
                        {translations[translations.en === t ? 'en' : 'th'].prevention || 'Prevention'}
                      </p>
                      <p className="text-[11px] text-slate-800 leading-tight">{spot.preventionAdvice}</p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </InfoWindow>
        )}
      </React.Fragment>
    );
  }
);

const RiskSpotMarker = React.memo(
  ({
    spot,
    isOpen,
    onOpen,
    onClose,
    onUpdateSpot,
    startEditing,
    editingSpotIndex,
    editForm,
    handleSaveEdit,
    handleCancelEdit,
    setEditForm,
    setDeleteConfirmSpot,
    onHideUi,
    activePoint,
    setActivePoint,
    placesLib,
    locale,
    t
  }: any) => {
    const [isMinimized, setIsMinimized] = useState(false);
    const [isLookingUpPlace, setIsLookingUpPlace] = useState(false);
    const isSelected = activePoint?.originalIndex === spot.originalIndex && activePoint?.riskLevel !== undefined;

    const enrichSpotPlace = async (lat: number, lng: number, keepBaseSpot?: BlackSpot) => {
      if (!placesLib) return;
      setIsLookingUpPlace(true);
      try {
        const detail = await lookupNearestGooglePlace(placesLib, lat, lng, locale);
        if (!detail) return;
        const label = [detail.roadAndSoi, detail.nearbyBuilding ? `ใกล้ ${detail.nearbyBuilding}` : '']
          .filter(Boolean)
          .join(' • ') || detail.formattedAddress;
        if (label) {
          const base = keepBaseSpot || spot;
          onUpdateSpot(spot.originalIndex, {
            ...base,
            latitude: lat,
            longitude: lng,
            locationName: label
          });
        }
      } finally {
        setIsLookingUpPlace(false);
      }
    };

    if (spot.latitude == null || isNaN(spot.latitude) || spot.longitude == null || isNaN(spot.longitude)) {
      return null;
    }

    const hasPoorLighting = spot.riskFactors.some(
      (f: string) =>
        f.toLowerCase().includes('lighting') ||
        f.toLowerCase().includes('dark') ||
        f.toLowerCase().includes('visibility') ||
        f.includes('แสงสว่าง') ||
        f.includes('มืด') ||
        f.includes('ทัศนวิสัย')
    );
    const hasSharpCurves = spot.riskFactors.some(
      (f: string) =>
        f.toLowerCase().includes('curve') ||
        f.toLowerCase().includes('winding') ||
        f.toLowerCase().includes('bend') ||
        f.includes('ทางโค้ง') ||
        f.includes('หักศอก') ||
        f.includes('คดเคี้ยว')
    );

    const isEditingThis = editingSpotIndex === spot.originalIndex && editForm;

    return (
      <React.Fragment>
        {hasSharpCurves && (
          <Polyline
            path={generateCurvePoints(spot.latitude, spot.longitude)}
            strokeOpacity={0}
            icons={[
              {
                icon: {
                  path: 'M 0,-1 0,1',
                  strokeColor: '#ef4444',
                  strokeOpacity: isSelected ? 0.85 : 0.45,
                  scale: 3
                },
                offset: '0',
                repeat: '14px'
              }
            ]}
          />
        )}
        {hasPoorLighting && (
          <Circle
            center={{ lat: spot.latitude, lng: spot.longitude }}
            radius={50}
            fillColor="#a855f7"
            fillOpacity={isSelected ? 0.3 : 0.15}
            strokeColor="#9333ea"
            strokeWeight={2}
            strokeOpacity={isSelected ? 0.8 : 0.4}
          />
        )}
        <AdvancedMarker
          position={{ lat: spot.latitude, lng: spot.longitude }}
          anchorPoint={AdvancedMarkerAnchorPoint.CENTER}
          draggable={true}
          clickable={true}
          onClick={() => {
            setActivePoint(spot);
            onOpen();
            if (window.innerWidth < 768) {
              onHideUi();
            }
          }}
          onDragEnd={(e) => {
            const pos = extractLatLng(e.latLng);
            if (pos) {
              const moved = { ...spot, latitude: pos.lat, longitude: pos.lng };
              onUpdateSpot(spot.originalIndex, moved);
              enrichSpotPlace(pos.lat, pos.lng, moved);
            }
          }}
        >
          <DotMarkerVisual color={getMarkerColor(spot.riskLevel)} isSelected={isSelected} />
        </AdvancedMarker>

        {(isOpen || isEditingThis) && (
          <InfoWindow
            position={{ lat: spot.latitude, lng: spot.longitude }}
            pixelOffset={[0, -18]}
            onCloseClick={() => {
              if (isEditingThis) handleCancelEdit();
              onClose();
            }}
          >
            {isEditingThis ? (
              <div className="p-2 min-w-[270px] max-w-sm bg-white rounded-lg text-black">
                <div className="flex items-center justify-between mb-3 border-b pb-2">
                  <h3 className="font-bold text-gray-800 flex items-center gap-2 text-sm">
                    <Edit2 className="w-4 h-4 text-blue-600" />
                    {t.editLocation}
                  </h3>
                  <button type="button" onClick={handleCancelEdit} className="text-gray-400 hover:text-gray-600">
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-3 text-black">
                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">{t.locationName}</label>
                    <input
                      type="text"
                      className="w-full px-2 py-1.5 text-sm border rounded focus:ring-2 focus:ring-blue-500 outline-none text-black"
                      value={editForm.locationName}
                      onChange={(e) => setEditForm({ ...editForm, locationName: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">{t.riskLevel}</label>
                    <select
                      className="w-full px-2 py-1.5 text-sm border rounded focus:ring-2 focus:ring-blue-500 outline-none text-black"
                      value={editForm.riskLevel}
                      onChange={(e) => setEditForm({ ...editForm, riskLevel: e.target.value as any })}
                    >
                      <option value="Low">{t.low}</option>
                      <option value="Medium">{t.medium}</option>
                      <option value="High">{t.high}</option>
                      <option value="Critical">{t.critical}</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">{t.riskFactorsTitle}</label>
                    <div className="space-y-2 max-h-36 overflow-y-auto p-2 border rounded bg-gray-50 text-black">
                      {editForm.riskFactors.map((factor: string, i: number) => (
                        <div key={i} className="flex gap-1">
                          <input
                            type="text"
                            className="flex-1 px-2 py-1 text-xs border rounded outline-none focus:ring-1 focus:ring-blue-500 text-black"
                            value={factor}
                            onChange={(e) => {
                              const newFactors = [...editForm.riskFactors];
                              newFactors[i] = e.target.value;
                              setEditForm({ ...editForm, riskFactors: newFactors });
                            }}
                            placeholder={t.customRiskPlaceholder}
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const newFactors = editForm.riskFactors.filter((_: any, idx: number) => idx !== i);
                              setEditForm({ ...editForm, riskFactors: newFactors });
                            }}
                            className="p-1 text-red-500 hover:bg-red-100 rounded transition-colors"
                            title={t.removeFactor}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() => setEditForm({ ...editForm, riskFactors: [...editForm.riskFactors, ''] })}
                        className="w-full py-1.5 text-[10px] font-bold text-blue-600 hover:bg-blue-100 border border-dashed border-blue-300 rounded flex items-center justify-center gap-1 transition-colors"
                      >
                        <PlusCircle className="w-3 h-3" />
                        {t.addNewFactor}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">{t.recommendation}</label>
                    <textarea
                      className="w-full px-2 py-1.5 text-sm border rounded focus:ring-2 focus:ring-blue-500 outline-none h-16 resize-none text-black"
                      value={editForm.recommendation}
                      onChange={(e) => setEditForm({ ...editForm, recommendation: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">
                      {t.coordinates} ({t.dragToUpdate})
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="bg-gray-100 px-2 py-1.5 rounded text-xs text-gray-600 font-mono">
                        Lat: {editForm.latitude != null && !isNaN(editForm.latitude) ? editForm.latitude.toFixed(6) : 'N/A'}
                      </div>
                      <div className="bg-gray-100 px-2 py-1.5 rounded text-xs text-gray-600 font-mono">
                        Lng: {editForm.longitude != null && !isNaN(editForm.longitude) ? editForm.longitude.toFixed(6) : 'N/A'}
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={handleSaveEdit}
                      className="flex-1 bg-blue-600 hover:bg-blue-700 text-white py-2 rounded text-sm font-bold flex items-center justify-center gap-2 transition-colors"
                    >
                      <Save className="w-4 h-4" />
                      {t.save}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteConfirmSpot(editingSpotIndex)}
                      className="px-3 py-2 border border-red-200 hover:bg-red-50 text-red-600 rounded text-sm font-bold transition-colors"
                      title={t.delete}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleCancelEdit}
                      className="px-3 py-2 border border-gray-200 hover:bg-gray-50 text-gray-600 rounded text-sm font-bold transition-colors"
                    >
                      {t.cancel}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-1.5 max-w-[280px] text-slate-900">
                <div className="flex justify-between items-center mb-2">
                  <h3 className="font-bold text-sm leading-tight text-slate-800 pr-4 truncate">{spot.locationName}</h3>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setIsMinimized(!isMinimized)}
                      className="p-1.5 text-slate-400 hover:bg-slate-100 rounded-md transition-all sm:hidden"
                      title={isMinimized ? t.expand : t.minimize}
                    >
                      {isMinimized ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => startEditing(spot.originalIndex, spot)}
                      className="p-1.5 text-blue-500 hover:bg-blue-50 rounded-md transition-all"
                      title={t.edit}
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {!isMinimized && (
                  <div>
                    <div className="flex items-center justify-between gap-1.5 text-[10px] text-blue-600 font-bold uppercase mb-2 bg-blue-50 p-1 rounded border border-blue-100">
                      <span className="flex items-center gap-1">
                        <Move className="w-3 h-3" />
                        {t.dragToCorrect}
                      </span>
                      {placesLib && (
                        <button
                          type="button"
                          disabled={isLookingUpPlace}
                          onClick={() => enrichSpotPlace(spot.latitude, spot.longitude)}
                          className="px-1.5 py-0.5 rounded bg-white border border-blue-200 text-blue-700 hover:bg-blue-100 text-[9px] font-bold flex items-center gap-1 normal-case cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw className={`w-2.5 h-2.5 ${isLookingUpPlace ? 'animate-spin' : ''}`} />
                          {locale === 'th' ? 'ดึงซอย/ถนนจริง' : 'Real Place'}
                        </button>
                      )}
                    </div>

                    <div className="bg-blue-50 p-2.5 rounded-lg border border-blue-100 mb-3">
                      <div className="flex items-center gap-2 mb-2">
                        <span className="text-[10px] font-bold px-2 py-0.5 bg-blue-600 text-white rounded shadow-sm uppercase">
                          {spot.riskLevel === 'Critical'
                            ? t.critical
                            : spot.riskLevel === 'High'
                              ? t.high
                              : spot.riskLevel === 'Medium'
                                ? t.medium
                                : t.low}{' '}
                          {t.riskLevel || 'Risk'}
                        </span>
                      </div>

                      <p className="text-sm text-slate-700 leading-relaxed font-bold mb-1">
                        {t.aiSummary || 'AI Analysis & Risk Factors'}
                      </p>
                      <div className="flex flex-wrap gap-1 mb-3">
                        {spot.riskFactors.map((f: string, i: number) => (
                          <span
                            key={i}
                            className="text-[10px] px-1.5 py-0.5 bg-white text-slate-600 rounded border border-blue-200 shadow-sm whitespace-nowrap font-medium"
                          >
                            {f}
                          </span>
                        ))}
                      </div>

                      <div className="bg-white p-2 rounded border border-blue-200 shadow-sm">
                        <p className="text-[10px] text-blue-600 font-bold uppercase mb-1 flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" />
                          {t.howToAvoid || 'Action for Driver'}
                        </p>
                        <p className="text-xs text-slate-800 font-medium leading-tight">{spot.recommendation}</p>
                      </div>
                    </div>

                    <FeedbackSection
                      confirmations={spot.confirmations || 0}
                      comments={spot.comments || []}
                      onConfirm={() => {
                        onUpdateSpot(spot.originalIndex, {
                          ...spot,
                          confirmations: (spot.confirmations || 0) + 1
                        });
                      }}
                      onAddComment={(text: string) => {
                        onUpdateSpot(spot.originalIndex, {
                          ...spot,
                          comments: [...(spot.comments || []), { text, timestamp: Date.now() }]
                        });
                      }}
                      locale={locale}
                    />
                  </div>
                )}
              </div>
            )}
          </InfoWindow>
        )}
      </React.Fragment>
    );
  }
);

const AccidentMarker = React.memo(
  ({
    acc,
    isOpen,
    onOpen,
    onClose,
    onUpdateAccident,
    setDeleteConfirmAccident,
    onRequestDetailedReport,
    onHideUi,
    activePoint,
    setActivePoint,
    placesLib,
    locale,
    t
  }: any) => {
    const [isMinimized, setIsMinimized] = useState(false);
    const [isEditingAcc, setIsEditingAcc] = useState(false);
    const [isLookingUpPlace, setIsLookingUpPlace] = useState(false);
    const [accForm, setAccForm] = useState<Accident>(acc);
    const isSelected = activePoint?.originalIndex === acc.originalIndex && activePoint?.severity !== undefined;

    const enrichAccPlace = async (lat: number, lng: number, keepBaseAcc?: Accident) => {
      if (!placesLib) return;
      setIsLookingUpPlace(true);
      try {
        const detail = await lookupNearestGooglePlace(placesLib, lat, lng, locale);
        if (!detail) return;
        const label = [detail.roadAndSoi, detail.nearbyBuilding ? `ใกล้ ${detail.nearbyBuilding}` : '']
          .filter(Boolean)
          .join(' • ') || detail.formattedAddress;
        if (label) {
          const base = keepBaseAcc || acc;
          onUpdateAccident(acc.originalIndex, {
            ...base,
            latitude: lat,
            longitude: lng,
            locationName: label
          });
        }
      } finally {
        setIsLookingUpPlace(false);
      }
    };

    useEffect(() => {
      setAccForm(acc);
    }, [acc]);

    if (acc.latitude == null || isNaN(acc.latitude) || acc.longitude == null || isNaN(acc.longitude)) {
      return null;
    }

    return (
      <React.Fragment>
        <AdvancedMarker
          position={{ lat: acc.latitude, lng: acc.longitude }}
          anchorPoint={AdvancedMarkerAnchorPoint.CENTER}
          draggable={true}
          clickable={true}
          onClick={() => {
            setActivePoint(acc);
            if (window.innerWidth >= 768) {
              onOpen();
            } else {
              onHideUi();
            }
          }}
          onDragEnd={(e) => {
            const pos = extractLatLng(e.latLng);
            if (pos) {
              const moved = { ...acc, latitude: pos.lat, longitude: pos.lng };
              onUpdateAccident(acc.originalIndex, moved);
              enrichAccPlace(pos.lat, pos.lng, moved);
            }
          }}
        >
          <DotMarkerVisual color="#ef4444" isAccident={true} isSelected={isSelected} />
        </AdvancedMarker>

        {isOpen && window.innerWidth >= 768 && (
          <InfoWindow
            position={{ lat: acc.latitude, lng: acc.longitude }}
            pixelOffset={[0, -20]}
            onCloseClick={() => {
              setIsEditingAcc(false);
              onClose();
            }}
          >
            {isEditingAcc ? (
              <div className="p-2 min-w-[260px] bg-white rounded-lg space-y-2.5 text-black">
                <div className="flex items-center justify-between border-b pb-1.5">
                  <h4 className="font-bold text-xs text-red-700 flex items-center gap-1.5">
                    <Edit2 className="w-3.5 h-3.5" />
                    {t.editLocation}
                  </h4>
                  <button type="button" onClick={() => setIsEditingAcc(false)} className="text-slate-400 hover:text-slate-700">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">{t.locationName}</label>
                  <input
                    type="text"
                    value={accForm.locationName}
                    onChange={(e) => setAccForm({ ...accForm, locationName: e.target.value })}
                    className="w-full px-2 py-1 text-xs border rounded outline-none focus:ring-1 focus:ring-red-500 text-black"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">
                      {t.riskLevelLabel || 'Severity'}
                    </label>
                    <select
                      value={accForm.severity}
                      onChange={(e) => setAccForm({ ...accForm, severity: e.target.value as any })}
                      className="w-full px-2 py-1 text-xs border rounded outline-none focus:ring-1 focus:ring-red-500 text-black"
                    >
                      <option value="Minor">{t.minor}</option>
                      <option value="Major">{t.major}</option>
                      <option value="Fatal">{t.fatal}</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">{t.type}</label>
                    <input
                      type="text"
                      value={accForm.type}
                      onChange={(e) => setAccForm({ ...accForm, type: e.target.value })}
                      className="w-full px-2 py-1 text-xs border rounded outline-none focus:ring-1 focus:ring-red-500 text-black"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">{t.howToAvoid}</label>
                  <textarea
                    value={accForm.avoidanceTip || accForm.description || ''}
                    onChange={(e) => setAccForm({ ...accForm, avoidanceTip: e.target.value })}
                    className="w-full px-2 py-1 text-xs border rounded outline-none h-14 resize-none text-black"
                  />
                </div>
                <div className="flex gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateAccident(acc.originalIndex, accForm);
                      setIsEditingAcc(false);
                    }}
                    className="flex-1 bg-red-600 hover:bg-red-700 text-white py-1.5 rounded text-xs font-bold flex items-center justify-center gap-1"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {t.save}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsEditingAcc(false)}
                    className="px-2.5 py-1.5 border border-slate-200 text-slate-600 rounded text-xs font-bold hover:bg-slate-50"
                  >
                    {t.cancel}
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-1.5 max-w-[270px] text-slate-900">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-5 h-5 text-red-600" />
                    <h3 className="font-bold text-base text-red-600 truncate max-w-[130px]">{t.recentAccident}</h3>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setIsEditingAcc(true)}
                      className="p-1.5 text-blue-500 hover:bg-blue-50 rounded-md transition-all"
                      title={t.editLocation}
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsMinimized(!isMinimized)}
                      className="p-1.5 text-slate-400 hover:bg-slate-100 rounded-md transition-all sm:hidden"
                      title={isMinimized ? t.expand : t.minimize}
                    >
                      {isMinimized ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteConfirmAccident(acc.originalIndex)}
                      className="p-1.5 text-red-400 hover:bg-red-50 rounded-md transition-all"
                      title={t.delete}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <p className="text-sm font-bold text-slate-800 mb-2 leading-tight pr-4">{acc.locationName}</p>

                {!isMinimized && (
                  <div>
                    <div className="flex items-center justify-between gap-1.5 text-[10px] text-red-600 font-bold uppercase mb-2 bg-red-50 p-1.5 rounded-md border border-red-100">
                      <span className="flex items-center gap-1">
                        <Move className="w-3 h-3" />
                        {t.dragToCorrect}
                      </span>
                      {placesLib && (
                        <button
                          type="button"
                          disabled={isLookingUpPlace}
                          onClick={() => enrichAccPlace(acc.latitude, acc.longitude)}
                          className="px-1.5 py-0.5 rounded bg-white border border-red-200 text-red-700 hover:bg-red-100 text-[9px] font-bold flex items-center gap-1 normal-case cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw className={`w-2.5 h-2.5 ${isLookingUpPlace ? 'animate-spin' : ''}`} />
                          {locale === 'th' ? 'ดึงซอย/ถนนจริง' : 'Real Place'}
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2 mb-3">
                      <span className="text-[10px] font-bold px-2 py-0.5 bg-red-600 text-white rounded shadow-sm uppercase">
                        {acc.severity === 'Fatal' ? t.fatal : acc.severity === 'Major' ? t.major : t.minor}
                      </span>
                      <span className="text-[10px] text-slate-500 font-medium">{acc.timestamp}</span>
                    </div>

                    <div className="bg-red-50 p-2.5 rounded-lg border border-red-100 mb-3">
                      <p className="text-sm text-slate-700 leading-relaxed font-bold mb-1">{t.aiSummary}</p>
                      <p className="text-xs text-slate-600 leading-relaxed italic mb-3">"{acc.aiSummary || acc.description}"</p>
                      <div className="bg-white p-2 rounded border border-red-200 shadow-sm">
                        <p className="text-[10px] text-red-600 font-bold uppercase mb-1 flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" />
                          {t.howToAvoid}
                        </p>
                        <p className="text-xs text-slate-800 font-medium leading-tight">
                          {acc.avoidanceTip ||
                            (locale === 'en'
                              ? 'Drive with extreme caution and maintain safe speed.'
                              : 'ขับขี่ด้วยความระมัดระวังอย่างยิ่งและรักษาความเร็วที่ปลอดภัย')}
                        </p>
                      </div>
                    </div>

                    <div className="mt-2 pt-2 border-t border-slate-100">
                      <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">{t.type}:</span>
                      <p className="text-sm text-slate-800">{acc.type}</p>
                    </div>

                    <FeedbackSection
                      confirmations={acc.confirmations || 0}
                      comments={acc.comments || []}
                      onConfirm={() => {
                        onUpdateAccident(acc.originalIndex, {
                          ...acc,
                          confirmations: (acc.confirmations || 0) + 1
                        });
                      }}
                      onAddComment={(text: string) => {
                        onUpdateAccident(acc.originalIndex, {
                          ...acc,
                          comments: [...(acc.comments || []), { text, timestamp: Date.now() }]
                        });
                      }}
                      locale={locale}
                    />

                    <button
                      type="button"
                      onClick={() => onRequestDetailedReport(acc)}
                      className="w-full mt-3 flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white py-2.5 rounded-lg text-xs font-bold transition-all active:scale-95 shadow-md"
                    >
                      <AlertCircle className="w-4 h-4" />
                      {t.aiCaseDetail}
                    </button>
                  </div>
                )}
              </div>
            )}
          </InfoWindow>
        )}
      </React.Fragment>
    );
  }
);

interface MapComponentProps {
  blackSpots: BlackSpot[];
  recentAccidents: Accident[];
  onUpdateSpot: (index: number, updatedSpot: BlackSpot) => void;
  onUpdateAccident: (index: number, updatedAccident: Accident) => void;
  onDeleteSpot: (index: number) => void;
  onDeleteAccident: (index: number) => void;
  onAddSpot: (newSpot: BlackSpot) => void;
  isAnalysisActive: boolean;
  selectedPoint: { lat: number; lng: number } | null;
  locale: Locale;
  onRequestDetailedReport: (accident: Accident) => void;
  journeyPlan?: JourneySafetyReport | null;
  onUpdateJourneyPlan?: (updatedPlan: JourneySafetyReport) => void;
  coachingReport?: DriverCoachingReport | null;
  user?: any | null;
}

const GOOGLE_MAP_LAYERS: Record<'roadmap' | 'hybrid' | 'satellite' | 'terrain', { labelKey: string }> = {
  roadmap: { labelKey: 'layerStreet' },
  hybrid: { labelKey: 'layerVoyager' },
  satellite: { labelKey: 'layerSatellite' },
  terrain: { labelKey: 'layerTerrain' }
};

const GoogleMapController: React.FC<{
  selectedPoint: { lat: number; lng: number } | null;
  blackSpots: BlackSpot[];
  recentAccidents: Accident[];
  journeyPlan?: JourneySafetyReport | null;
  snappedRoutePoints?: [number, number][];
  coachingReport?: DriverCoachingReport | null;
  activePoint: any | null;
}> = ({ selectedPoint, blackSpots, recentAccidents, journeyPlan, snappedRoutePoints, coachingReport, activePoint }) => {
  const map = useMap();
  const lastFittedKeyRef = useRef<string>('');

  useEffect(() => {
    if (
      map &&
      selectedPoint &&
      selectedPoint.lat != null &&
      !isNaN(selectedPoint.lat) &&
      selectedPoint.lng != null &&
      !isNaN(selectedPoint.lng)
    ) {
      map.panTo({ lat: selectedPoint.lat, lng: selectedPoint.lng });
      map.setZoom(16);
    }
  }, [selectedPoint, map]);

  useEffect(() => {
    if (!map) return;
    let lat: number | null = null;
    let lng: number | null = null;

    if (activePoint) {
      if ('latitude' in activePoint) {
        lat = activePoint.latitude;
        lng = activePoint.longitude;
      } else if ('lat' in activePoint) {
        lat = activePoint.lat;
        lng = activePoint.lng;
      }
    }

    if (lat != null && !isNaN(lat) && lng != null && !isNaN(lng)) {
      const isMobile = window.innerWidth < 768;
      const currentZoom = map.getZoom() ?? 10;
      map.panTo({ lat, lng });
      map.setZoom(Math.max(currentZoom, isMobile ? 16 : 15));
      if (isMobile) {
        setTimeout(() => {
          map.panBy(0, 110);
        }, 250);
      }
    }
  }, [activePoint, map]);

  useEffect(() => {
    if (!map || typeof google === 'undefined' || !google.maps?.LatLngBounds) return;

    const activeRoutePts: [number, number][] =
      snappedRoutePoints && snappedRoutePoints.length > 1
        ? snappedRoutePoints
        : journeyPlan?.routePath?.map((p) => [p.lat, p.lng] as [number, number]) || [];

    const fitKey = [
      journeyPlan?.id || journeyPlan?.origin || '',
      journeyPlan?.destination || '',
      coachingReport?.id || '',
      blackSpots.length,
      recentAccidents.length,
      activeRoutePts.length > 0 ? 'hasRoute' : 'noRoute'
    ].join('|');

    if (fitKey === lastFittedKeyRef.current) return;

    const hasAny =
      blackSpots.length > 0 ||
      recentAccidents.length > 0 ||
      Boolean(journeyPlan?.hazardsOnRoute?.length) ||
      activeRoutePts.length > 0 ||
      Boolean(coachingReport?.highRiskSpots?.length);

    if (hasAny) {
      const allPoints: (number | null | undefined)[][] = [
        ...blackSpots.map((s) => [s.latitude, s.longitude]),
        ...recentAccidents.map((a) => [a.latitude, a.longitude]),
        ...(journeyPlan?.hazardsOnRoute?.map((h) => [h.lat, h.lng]) || []),
        ...activeRoutePts,
        ...(coachingReport?.highRiskSpots?.map((s) => [s.latitude, s.longitude]) || [])
      ];

      const validPoints = allPoints.filter(
        (p) => p[0] != null && !isNaN(p[0] as number) && p[1] != null && !isNaN(p[1] as number)
      ) as [number, number][];

      if (validPoints.length > 0) {
        lastFittedKeyRef.current = fitKey;
        const bounds = new google.maps.LatLngBounds();
        validPoints.forEach(([lat, lng]) => bounds.extend({ lat, lng }));
        map.fitBounds(bounds, { top: 80, right: 60, bottom: 70, left: 60 });
        const listener = google.maps.event.addListenerOnce(map, 'idle', () => {
          const z = map.getZoom();
          if (z !== undefined && z > 15) {
            map.setZoom(15);
          }
        });
        return () => listener.remove();
      }
    } else {
      lastFittedKeyRef.current = fitKey;
    }
  }, [blackSpots, recentAccidents, journeyPlan, snappedRoutePoints, coachingReport, map]);

  return null;
};

const pointToSegmentDistancePx = (
  p: { x: number; y: number },
  a: { x: number; y: number },
  b: { x: number; y: number }
): number => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
};

const GoogleRouteEraserController: React.FC<{
  isEraserMode: boolean;
  currentSegments: [number, number][][];
  onPreviewSegments: (segments: [number, number][][]) => void;
  onCommitSegments: (segments: [number, number][][]) => void;
  onBrushMove: (pos: { x: number; y: number; active: boolean } | null) => void;
}> = ({ isEraserMode, currentSegments, onPreviewSegments, onCommitSegments, onBrushMove }) => {
  const map = useMap();
  const overlayRef = useRef<google.maps.OverlayView | null>(null);
  const isDownRef = useRef(false);
  const didEraseRef = useRef(false);
  const workingSegmentsRef = useRef<[number, number][][]>(currentSegments);
  const callbacksRef = useRef({ onPreviewSegments, onCommitSegments, onBrushMove });
  callbacksRef.current = { onPreviewSegments, onCommitSegments, onBrushMove };

  useEffect(() => {
    if (!map || typeof google === 'undefined' || !google.maps?.OverlayView) return;
    const overlay = new google.maps.OverlayView();
    overlay.onAdd = () => {};
    overlay.draw = () => {};
    overlay.onRemove = () => {};
    overlay.setMap(map);
    overlayRef.current = overlay;
    return () => {
      overlay.setMap(null);
      overlayRef.current = null;
    };
  }, [map]);

  useEffect(() => {
    if (!isDownRef.current) {
      workingSegmentsRef.current = currentSegments;
    }
  }, [currentSegments]);

  useEffect(() => {
    if (!map) return;
    const container = map.getDiv();
    if (!isEraserMode) {
      container.style.cursor = '';
      container.style.touchAction = '';
      isDownRef.current = false;
      didEraseRef.current = false;
      callbacksRef.current.onBrushMove(null);
      return;
    }

    container.style.cursor = 'none';
    container.style.touchAction = 'none';

    const BRUSH_RADIUS = 24;

    const toContainerPx = (lat: number, lng: number): { x: number; y: number } | null => {
      const projection = overlayRef.current?.getProjection();
      if (!projection) return null;
      const pt = projection.fromLatLngToContainerPixel(new google.maps.LatLng(lat, lng));
      if (!pt) return null;
      return { x: pt.x, y: pt.y };
    };

    const eraseAtClientPoint = (clientX: number, clientY: number) => {
      const rect = container.getBoundingClientRect();
      const brushPt = { x: clientX - rect.left, y: clientY - rect.top };
      callbacksRef.current.onBrushMove({
        x: brushPt.x,
        y: brushPt.y,
        active: isDownRef.current
      });

      if (!isDownRef.current || workingSegmentsRef.current.length === 0) return;

      let changed = false;
      const nextSegments: [number, number][][] = [];

      for (const seg of workingSegmentsRef.current) {
        if (seg.length < 2) continue;

        const expanded: [number, number][] = [seg[0]];
        for (let i = 0; i < seg.length - 1; i++) {
          const a = seg[i];
          const b = seg[i + 1];
          const pA = toContainerPx(a[0], a[1]);
          const pB = toContainerPx(b[0], b[1]);
          if (pA && pB) {
            const segDist = pointToSegmentDistancePx(brushPt, pA, pB);
            const edgeLen = Math.hypot(pB.x - pA.x, pB.y - pA.y);
            if (segDist <= BRUSH_RADIUS + 2 && edgeLen > 10) {
              const steps = Math.min(40, Math.max(2, Math.ceil(edgeLen / 8)));
              for (let s = 1; s < steps; s++) {
                const t = s / steps;
                expanded.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
              }
            }
          }
          expanded.push(b);
        }

        let currentRun: [number, number][] = [];
        for (const pt of expanded) {
          const screenPt = toContainerPx(pt[0], pt[1]);
          if (screenPt && Math.hypot(screenPt.x - brushPt.x, screenPt.y - brushPt.y) <= BRUSH_RADIUS) {
            changed = true;
            if (currentRun.length >= 2) {
              nextSegments.push(currentRun);
            }
            currentRun = [];
          } else {
            currentRun.push(pt);
          }
        }
        if (currentRun.length >= 2) {
          nextSegments.push(currentRun);
        }
      }

      if (changed) {
        didEraseRef.current = true;
        workingSegmentsRef.current = nextSegments;
        callbacksRef.current.onPreviewSegments(nextSegments);
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('.gm-style-iw') || target?.closest('button')) return;
      e.preventDefault();
      e.stopPropagation();
      isDownRef.current = true;
      didEraseRef.current = false;
      try {
        container.setPointerCapture(e.pointerId);
      } catch {}
      eraseAtClientPoint(e.clientX, e.clientY);
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (isDownRef.current) {
        e.preventDefault();
        e.stopPropagation();
      }
      eraseAtClientPoint(e.clientX, e.clientY);
    };

    const finishStroke = (e: PointerEvent) => {
      if (!isDownRef.current) return;
      isDownRef.current = false;
      try {
        if (container.hasPointerCapture(e.pointerId)) {
          container.releasePointerCapture(e.pointerId);
        }
      } catch {}
      const rect = container.getBoundingClientRect();
      callbacksRef.current.onBrushMove({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        active: false
      });
      if (didEraseRef.current) {
        didEraseRef.current = false;
        callbacksRef.current.onCommitSegments(workingSegmentsRef.current);
      }
    };

    const handlePointerLeave = () => {
      if (!isDownRef.current) {
        callbacksRef.current.onBrushMove(null);
      }
    };

    container.addEventListener('pointerdown', handlePointerDown, { capture: true });
    container.addEventListener('pointermove', handlePointerMove, { capture: true });
    container.addEventListener('pointerup', finishStroke, { capture: true });
    container.addEventListener('pointercancel', finishStroke, { capture: true });
    container.addEventListener('pointerleave', handlePointerLeave);

    return () => {
      container.style.cursor = '';
      container.style.touchAction = '';
      container.removeEventListener('pointerdown', handlePointerDown, { capture: true });
      container.removeEventListener('pointermove', handlePointerMove, { capture: true });
      container.removeEventListener('pointerup', finishStroke, { capture: true });
      container.removeEventListener('pointercancel', finishStroke, { capture: true });
      container.removeEventListener('pointerleave', handlePointerLeave);
    };
  }, [isEraserMode, map]);

  return null;
};

export const MapComponent: React.FC<MapComponentProps> = ({
  blackSpots,
  recentAccidents = [],
  onUpdateSpot,
  onUpdateAccident,
  onDeleteSpot,
  onDeleteAccident,
  selectedPoint,
  locale,
  onRequestDetailedReport,
  journeyPlan,
  onUpdateJourneyPlan,
  coachingReport
}) => {
  const t = translations[locale];
  const routesLib = useMapsLibrary('routes');
  const placesLib = useMapsLibrary('places');
  const [lookingUpHazardIdx, setLookingUpHazardIdx] = useState<number | null>(null);
  const [isSimulateMode, setIsSimulateMode] = useState(false);
  const [filterType, setFilterType] = useState<string | null>(null);
  const [deleteConfirmSpot, setDeleteConfirmSpot] = useState<number | null>(null);
  const [deleteConfirmAccident, setDeleteConfirmAccident] = useState<number | null>(null);
  const [userLocation, setUserLocation] = useState<LatLngPoint | null>(null);
  const [activeAlert, setActiveAlert] = useState<Accident | BlackSpot | null>(null);
  const [activePoint, setActivePoint] = useState<any | null>(null);
  const [openPopup, setOpenPopup] = useState<OpenPopupTarget>(null);
  const [editingSpotIndex, setEditingSpotIndex] = useState<number | null>(null);
  const [editForm, setEditForm] = useState<BlackSpot | null>(null);
  const [isUiHidden, setIsUiHidden] = useState(false);
  const [mapTypeId, setMapTypeId] = useState<'roadmap' | 'hybrid' | 'satellite' | 'terrain'>('roadmap');
  const [showLayerMenu, setShowLayerMenu] = useState(false);
  const [showRouteDetails, setShowRouteDetails] = useState(false);
  const [editorTool, setEditorTool] = useState<'none' | 'pencil' | 'eraser' | 'add_hazard'>('none');
  const [routeAnchors, setRouteAnchors] = useState<LatLngPoint[]>([]);
  const [isResnapping, setIsResnapping] = useState(false);
  const [editorNotice, setEditorNotice] = useState<string | null>(null);
  const [eraserBrush, setEraserBrush] = useState<{ x: number; y: number; active: boolean } | null>(null);
  const [editingHazardIndex, setEditingHazardIndex] = useState<number | null>(null);
  const [editHazardForm, setEditHazardForm] = useState<JourneySafetyReport['hazardsOnRoute'][number] | null>(null);
  const loadedPlanKeyRef = useRef<string>('');
  const originalPlanSnapshotRef = useRef<JourneySafetyReport | null>(null);
  const routeEndpointsRef = useRef<{ origin: [number, number]; dest: [number, number] } | null>(null);
  const [snappedRoute, setSnappedRoute] = useState<{
    points: [number, number][];
    segments?: [number, number][][];
    distanceKm?: number;
    durationText?: string;
    roadNames?: string[];
  } | null>(null);

  const showNotice = useCallback((msg: string) => {
    setEditorNotice(msg);
    setTimeout(() => {
      setEditorNotice((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  useEffect(() => {
    if (editorTool !== 'eraser') {
      setEraserBrush(null);
    }
  }, [editorTool]);

  const buildRouteAnchors = useCallback((pts: LatLngPoint[], count = 7) => {
    if (pts.length <= count) return pts.map((p) => ({ lat: p.lat, lng: p.lng }));
    const res: LatLngPoint[] = [];
    for (let i = 0; i < count; i++) {
      const idx = Math.round((i * (pts.length - 1)) / (count - 1));
      res.push({ lat: pts[idx].lat, lng: pts[idx].lng });
    }
    return res;
  }, []);

  const computeWithGoogleRoutes = useCallback(
    async (anchors: LatLngPoint[]) => {
      if (!routesLib || anchors.length < 2) return null;
      try {
        const request: google.maps.routes.ComputeRoutesRequest = {
          origin: { lat: anchors[0].lat, lng: anchors[0].lng },
          destination: { lat: anchors[anchors.length - 1].lat, lng: anchors[anchors.length - 1].lng },
          travelMode: 'DRIVING',
          routingPreference: 'TRAFFIC_AWARE',
          polylineQuality: 'HIGH_QUALITY',
          region: 'th',
          language: locale,
          fields: ['path', 'distanceMeters', 'durationMillis', 'legs'],
          computeAlternativeRoutes: false
        };
        if (anchors.length > 2) {
          request.intermediates = anchors.slice(1, -1).map((p) => ({
            location: { lat: p.lat, lng: p.lng },
            via: true
          }));
        }
        const routeRes = await (routesLib.Route as any).computeRoutes(request);
        const primaryRoute = routeRes?.routes?.[0];
        if (!primaryRoute) return null;

        let coords: [number, number][] = [];
        if (Array.isArray(primaryRoute.path) && primaryRoute.path.length >= 2) {
          coords = primaryRoute.path
            .map(extractLatLng)
            .filter(Boolean)
            .map((ll: LatLngPoint) => [Number(ll.lat.toFixed(6)), Number(ll.lng.toFixed(6))] as [number, number]);
        } else if (typeof primaryRoute.createPolylines === 'function') {
          const polys: google.maps.Polyline[] = primaryRoute.createPolylines();
          polys.forEach((poly) => {
            poly.getPath().getArray().forEach((ll) => {
              const p = extractLatLng(ll);
              if (p) coords.push([Number(p.lat.toFixed(6)), Number(p.lng.toFixed(6))]);
            });
            poly.setMap(null);
          });
        }

        if (coords.length < 2) return null;

        const distKm = primaryRoute.distanceMeters
          ? Number((primaryRoute.distanceMeters / 1000).toFixed(1))
          : undefined;
        const totalMins = primaryRoute.durationMillis
          ? Math.max(1, Math.round(primaryRoute.durationMillis / 60000))
          : null;
        const durText = totalMins
          ? totalMins >= 60
            ? `${Math.floor(totalMins / 60)} ชม. ${totalMins % 60} นาที`
            : `${totalMins} นาที`
          : undefined;

        const roadNamesSet = new Set<string>();
        (primaryRoute.legs || []).forEach((leg: any) => {
          (leg.steps || []).forEach((st: any) => {
            const instr = st.navigationInstruction?.instructions;
            if (instr && typeof instr === 'string') {
              const clean = instr.replace(/<[^>]+>/g, '').trim();
              if (clean) roadNamesSet.add(clean.slice(0, 60));
            }
          });
        });

        return {
          coords,
          distKm,
          durText,
          roadNames: Array.from(roadNamesSet).slice(0, 5)
        };
      } catch (err) {
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        return null;
      }
    },
    [routesLib, locale]
  );

  // Re-snap edited control anchors onto Google Maps roads via Route.computeRoutes and persist
  const resnapAndUpdateRoute = useCallback(
    async (nextAnchors: LatLngPoint[]) => {
      if (!journeyPlan || nextAnchors.length < 2) return;
      setRouteAnchors(nextAnchors);
      routeEndpointsRef.current = {
        origin: [nextAnchors[0].lat, nextAnchors[0].lng],
        dest: [nextAnchors[nextAnchors.length - 1].lat, nextAnchors[nextAnchors.length - 1].lng]
      };
      setIsResnapping(true);

      try {
        const googleResult = await computeWithGoogleRoutes(nextAnchors);
        if (googleResult && googleResult.coords.length >= 2) {
          const distKm = googleResult.distKm ?? journeyPlan.distanceKm;
          const durText = googleResult.durText ?? journeyPlan.estimatedDuration;

          setSnappedRoute({
            points: googleResult.coords,
            segments: [googleResult.coords],
            distanceKm: distKm,
            durationText: durText,
            roadNames: googleResult.roadNames.length ? googleResult.roadNames : journeyPlan.roadNames
          });

          if (onUpdateJourneyPlan) {
            const objPts = googleResult.coords.map(([lat, lng]) => ({ lat, lng }));
            onUpdateJourneyPlan({
              ...journeyPlan,
              routePath: objPts,
              routeSegments: [objPts],
              distanceKm: distKm,
              estimatedDuration: durText,
              roadNames: googleResult.roadNames.length ? googleResult.roadNames : journeyPlan.roadNames,
              routeSource: 'google_routes'
            });
          }
          showNotice(locale === 'th' ? '✓ ปรับเส้นทางตามถนน Google Maps และบันทึกแล้ว' : '✓ Route snapped to Google Maps roads and saved');
          return;
        }
      } finally {
        setIsResnapping(false);
      }

      const fallbackTuples: [number, number][] = nextAnchors.map((p) => [p.lat, p.lng]);
      setSnappedRoute((prev) => ({
        points: fallbackTuples,
        segments: [fallbackTuples],
        distanceKm: prev?.distanceKm ?? journeyPlan.distanceKm,
        durationText: prev?.durationText ?? journeyPlan.estimatedDuration,
        roadNames: prev?.roadNames ?? journeyPlan.roadNames
      }));
      if (onUpdateJourneyPlan) {
        onUpdateJourneyPlan({
          ...journeyPlan,
          routePath: nextAnchors,
          routeSegments: [nextAnchors]
        });
      }
    },
    [journeyPlan, computeWithGoogleRoutes, onUpdateJourneyPlan, locale, showNotice]
  );

  const handlePreviewErasedSegments = useCallback(
    (segments: [number, number][][]) => {
      setSnappedRoute((prev) => ({
        points: segments.flat(),
        segments,
        distanceKm: prev?.distanceKm ?? journeyPlan?.distanceKm,
        durationText: prev?.durationText ?? journeyPlan?.estimatedDuration,
        roadNames: prev?.roadNames ?? journeyPlan?.roadNames
      }));
    },
    [journeyPlan]
  );

  const handleCommitErasedSegments = useCallback(
    (segments: [number, number][][]) => {
      if (!journeyPlan) return;
      const objSegments = segments.map((seg) => seg.map(([lat, lng]) => ({ lat, lng })));
      const flatPts = objSegments.flat();
      setRouteAnchors(flatPts.length >= 2 ? buildRouteAnchors(flatPts, 7) : []);
      if (onUpdateJourneyPlan) {
        onUpdateJourneyPlan({
          ...journeyPlan,
          routePath: flatPts,
          routeSegments: objSegments
        });
      }
      if (segments.length === 0) {
        showNotice(locale === 'th' ? '✓ ลบเส้นทางที่สร้างออโต้ทั้งหมดแล้ว (ดูเส้นทางถนนจริงได้ชัดเจน)' : '✓ Auto route line cleared');
      } else {
        showNotice(locale === 'th' ? '✓ ลบส่วนของเส้นทางที่ลากผ่านเรียบร้อยแล้ว' : '✓ Erased route section');
      }
    },
    [journeyPlan, onUpdateJourneyPlan, buildRouteAnchors, locale, showNotice]
  );

  // Sync or snap journeyPlan.routePath onto Google Maps road geometry when loaded
  useEffect(() => {
    let cancelled = false;
    const raw = (journeyPlan?.routePath || []).filter(
      (p) => p && p.lat != null && !isNaN(p.lat) && p.lng != null && !isNaN(p.lng)
    );

    if (!journeyPlan) {
      setSnappedRoute(null);
      setRouteAnchors([]);
      loadedPlanKeyRef.current = '';
      originalPlanSnapshotRef.current = null;
      routeEndpointsRef.current = null;
      return;
    }

    const planKey = `${journeyPlan.id || ''}|${journeyPlan.origin}|${journeyPlan.destination}`;
    if (planKey !== loadedPlanKeyRef.current) {
      loadedPlanKeyRef.current = planKey;
      originalPlanSnapshotRef.current = JSON.parse(JSON.stringify(journeyPlan));
      setEditorTool('none');
      setEditingHazardIndex(null);
      setEditHazardForm(null);
      setRouteAnchors(raw.length >= 2 ? buildRouteAnchors(raw, 7) : []);
      if (raw.length >= 2) {
        routeEndpointsRef.current = {
          origin: [raw[0].lat, raw[0].lng],
          dest: [raw[raw.length - 1].lat, raw[raw.length - 1].lng]
        };
      } else if (journeyPlan.originCoords && journeyPlan.destCoords) {
        routeEndpointsRef.current = {
          origin: [journeyPlan.originCoords.lat, journeyPlan.originCoords.lng],
          dest: [journeyPlan.destCoords.lat, journeyPlan.destCoords.lng]
        };
      } else {
        routeEndpointsRef.current = null;
      }
    } else if (routeAnchors.length < 2 && raw.length >= 2) {
      setRouteAnchors(buildRouteAnchors(raw, 7));
    }

    if (Array.isArray(journeyPlan.routeSegments)) {
      const segTuples: [number, number][][] = journeyPlan.routeSegments
        .map((seg) =>
          (seg || [])
            .filter((p) => p && p.lat != null && !isNaN(p.lat) && p.lng != null && !isNaN(p.lng))
            .map((p) => [p.lat, p.lng] as [number, number])
        )
        .filter((seg) => seg.length >= 2);
      setSnappedRoute({
        points: segTuples.flat(),
        segments: segTuples,
        distanceKm: journeyPlan.distanceKm,
        durationText: journeyPlan.estimatedDuration,
        roadNames: journeyPlan.roadNames
      });
      return;
    }

    if (raw.length < 2) {
      setSnappedRoute(null);
      return;
    }

    if (!routeEndpointsRef.current) {
      routeEndpointsRef.current = {
        origin: [raw[0].lat, raw[0].lng],
        dest: [raw[raw.length - 1].lat, raw[raw.length - 1].lng]
      };
    }

    const rawTuples: [number, number][] = raw.map((p) => [p.lat, p.lng]);

    // If route was already computed via Google Routes API, use directly
    if (journeyPlan.routeSource === 'google_routes') {
      setSnappedRoute({
        points: rawTuples,
        segments: [rawTuples],
        distanceKm: journeyPlan.distanceKm,
        durationText: journeyPlan.estimatedDuration,
        roadNames: journeyPlan.roadNames
      });
      return;
    }

    // Immediate baseline polyline while fetching exact Google Maps road geometry
    setSnappedRoute({
      points: rawTuples,
      segments: [rawTuples],
      distanceKm: journeyPlan.distanceKm,
      durationText: journeyPlan.estimatedDuration,
      roadNames: journeyPlan.roadNames
    });

    const snapOrigin = journeyPlan.originCoords || raw[0];
    const snapDest = journeyPlan.destCoords || raw[raw.length - 1];
    const anchors = raw.length <= 20
      ? [snapOrigin, snapDest]
      : buildRouteAnchors(raw, 6);
    computeWithGoogleRoutes(anchors).then((googleResult) => {
      if (cancelled || !googleResult || googleResult.coords.length < 2) return;
      setSnappedRoute({
        points: googleResult.coords,
        segments: [googleResult.coords],
        distanceKm: googleResult.distKm ?? journeyPlan.distanceKm,
        durationText: googleResult.durText ?? journeyPlan.estimatedDuration,
        roadNames: googleResult.roadNames.length ? googleResult.roadNames : journeyPlan.roadNames
      });
    });

    return () => {
      cancelled = true;
    };
  }, [journeyPlan, buildRouteAnchors, computeWithGoogleRoutes]);

  const enrichHazardAtCoord = useCallback(
    async (
      idx: number,
      lat: number,
      lng: number,
      forceUpdateLocation: boolean = true,
      hazardsSnapshot?: JourneySafetyReport['hazardsOnRoute']
    ) => {
      if (!placesLib || !journeyPlan || !onUpdateJourneyPlan) return;
      setLookingUpHazardIdx(idx);
      try {
        const detail = await lookupNearestGooglePlace(placesLib, lat, lng, locale);
        if (!detail) return;
        const baseList = hazardsSnapshot || journeyPlan.hazardsOnRoute || [];
        const target = baseList[idx];
        if (!target) return;

        const isGeneric =
          !target.location ||
          /^(จุดเฝ้าระวัง|จุดเสี่ยงที่|จุดเสี่ยงอุบัติเหตุ|Custom Accident Spot)/.test(target.location.trim());
        const nextLocation =
          forceUpdateLocation || isGeneric
            ? [detail.roadAndSoi, detail.nearbyBuilding ? `ใกล้ ${detail.nearbyBuilding}` : '']
                .filter(Boolean)
                .join(' ') || detail.formattedAddress || target.location
            : target.location;

        const updatedHazards = baseList.map((h, i) =>
          i === idx
            ? {
                ...h,
                lat,
                lng,
                location: nextLocation,
                roadAndSoi: detail.roadAndSoi || h.roadAndSoi,
                nearbyBuilding: detail.nearbyBuilding || h.nearbyBuilding,
                fullAddress: detail.formattedAddress || h.fullAddress
              }
            : h
        );

        onUpdateJourneyPlan({
          ...journeyPlan,
          hazardsOnRoute: updatedHazards
        });

        setActivePoint((prev: any) =>
          prev && Math.abs((prev.latitude || 0) - lat) < 0.0005 && Math.abs((prev.longitude || 0) - lng) < 0.0005
            ? {
                ...prev,
                locationName: nextLocation,
                roadAndSoi: detail.roadAndSoi || prev.roadAndSoi,
                nearbyBuilding: detail.nearbyBuilding || prev.nearbyBuilding,
                fullAddress: detail.formattedAddress || prev.fullAddress
              }
            : prev
        );

        if (forceUpdateLocation) {
          showNotice(
            locale === 'th'
              ? `✓ อัปเดตตำแหน่งจริง: ${detail.roadAndSoi || detail.nearbyBuilding || nextLocation}`
              : `✓ Updated real place: ${detail.roadAndSoi || detail.nearbyBuilding || nextLocation}`
          );
        }
      } finally {
        setLookingUpHazardIdx((prev) => (prev === idx ? null : prev));
      }
    },
    [placesLib, journeyPlan, onUpdateJourneyPlan, locale, showNotice]
  );

  const handleEditorMapClick = useCallback(
    (latlng: LatLngPoint) => {
      if (!journeyPlan) return;

      if (editorTool === 'add_hazard') {
        const currentHazards = journeyPlan.hazardsOnRoute || [];
        if (currentHazards.length >= 10) {
          showNotice(locale === 'th' ? '⚠️ เพิ่มจุดอุบัติเหตุได้สูงสุด 10 จุดตามเกณฑ์สถิติ' : '⚠️ Maximum 10 accident spots allowed');
          return;
        }
        const nextNum = currentHazards.length + 1;
        const newHazard = {
          location: locale === 'th' ? `จุดเสี่ยงอุบัติเหตุที่กำหนดเอง #${nextNum}` : `Custom Accident Spot #${nextNum}`,
          hazardType: locale === 'th' ? 'จุดเสี่ยงตามเส้นทาง (กำหนดเอง)' : 'Custom Route Hazard',
          description:
            locale === 'th'
              ? 'จุดเฝ้าระวังอุบัติเหตุที่ผู้ใช้งานเพิ่มบนเส้นทางจริง (สามารถลากหรือแก้ไขรายละเอียดได้)'
              : 'User-added accident spot on route.',
          lat: latlng.lat,
          lng: latlng.lng,
          accidentCases: 5,
          roadDirection: locale === 'th' ? 'ตามแนวทิศทางเดินรถ' : 'Along route direction',
          directionBadge: locale === 'th' ? '➔ ตามแนวเส้นทาง' : '➔ Route Direction',
          severityLevel: 'High' as const,
          mitigationAdvice:
            locale === 'th'
              ? 'ลดความเร็วและเพิ่มความระมัดระวังเป็นพิเศษบริเวณจุดนี้'
              : 'Reduce speed and maintain safe following distance.'
        };
        const updatedHazards = [...currentHazards, newHazard];
        if (onUpdateJourneyPlan) {
          onUpdateJourneyPlan({
            ...journeyPlan,
            hazardsOnRoute: updatedHazards
          });
        }
        enrichHazardAtCoord(updatedHazards.length - 1, latlng.lat, latlng.lng, true, updatedHazards);
        showNotice(
          locale === 'th'
            ? `✓ เพิ่มจุดอุบัติเหตุ #${nextNum} (${updatedHazards.length}/10)`
            : `✓ Added spot (${updatedHazards.length}/10)`
        );
        return;
      }

      if (editorTool === 'pencil') {
        const baseAnchors =
          routeAnchors.length >= 2 ? [...routeAnchors] : buildRouteAnchors(journeyPlan.routePath || [], 7);

        if (baseAnchors.length < 2 && routeEndpointsRef.current) {
          const nextAnchors = [
            { lat: routeEndpointsRef.current.origin[0], lng: routeEndpointsRef.current.origin[1] },
            { lat: latlng.lat, lng: latlng.lng },
            { lat: routeEndpointsRef.current.dest[0], lng: routeEndpointsRef.current.dest[1] }
          ];
          resnapAndUpdateRoute(nextAnchors);
          return;
        }

        if (baseAnchors.length < 2) return;

        let bestInsertIdx = 1;
        let bestDist = Infinity;
        for (let i = 0; i < baseAnchors.length - 1; i++) {
          const a = baseAnchors[i];
          const b = baseAnchors[i + 1];
          const midLat = (a.lat + b.lat) / 2;
          const midLng = (a.lng + b.lng) / 2;
          const dist = Math.hypot(latlng.lat - midLat, latlng.lng - midLng);
          if (dist < bestDist) {
            bestDist = dist;
            bestInsertIdx = i + 1;
          }
        }
        const nextAnchors = [
          ...baseAnchors.slice(0, bestInsertIdx),
          { lat: latlng.lat, lng: latlng.lng },
          ...baseAnchors.slice(bestInsertIdx)
        ];
        resnapAndUpdateRoute(nextAnchors);
      }
    },
    [journeyPlan, editorTool, routeAnchors, buildRouteAnchors, resnapAndUpdateRoute, onUpdateJourneyPlan, locale, showNotice]
  );

  const handleDeleteJourneyHazard = useCallback(
    (idx: number) => {
      if (!journeyPlan) return;
      const current = journeyPlan.hazardsOnRoute || [];
      if (current.length <= 4) {
        showNotice(
          locale === 'th'
            ? '⚠️ ต้องมีจุดอุบัติเหตุอย่างน้อย 4 จุดต่อเส้นทาง (สามารถลากย้ายหรือแก้ไขแทนได้)'
            : '⚠️ Minimum 4 accident spots required (drag or edit instead)'
        );
        return;
      }
      const nextHazards = current.filter((_, i) => i !== idx);
      setEditingHazardIndex(null);
      setEditHazardForm(null);
      setOpenPopup(null);
      if (onUpdateJourneyPlan) {
        onUpdateJourneyPlan({
          ...journeyPlan,
          hazardsOnRoute: nextHazards
        });
      }
      showNotice(
        locale === 'th'
          ? `✓ ลบจุดอุบัติเหตุแล้ว (คงเหลือ ${nextHazards.length}/10 จุด)`
          : `✓ Spot removed (${nextHazards.length}/10 left)`
      );
    },
    [journeyPlan, onUpdateJourneyPlan, locale, showNotice]
  );

  const filteredBlackSpots = React.useMemo(() => {
    const withIndices = blackSpots.map((spot, originalIndex) => ({ ...spot, originalIndex }));
    const validSpots = withIndices.filter(
      (spot) => spot.latitude != null && !isNaN(spot.latitude) && spot.longitude != null && !isNaN(spot.longitude)
    );

    return filterType
      ? validSpots.filter(
          (spot) =>
            spot.riskLevel === filterType ||
            spot.riskFactors.some((f) => f.toLowerCase().includes(filterType.toLowerCase())) ||
            (filterType === 'Poor Lighting' &&
              spot.riskFactors.some(
                (f) =>
                  f.toLowerCase().includes('light') ||
                  f.toLowerCase().includes('dark') ||
                  f.toLowerCase().includes('visibility') ||
                  f.includes('แสงสว่าง') ||
                  f.includes('มืด') ||
                  f.includes('ทัศนวิสัย')
              )) ||
            (filterType === 'Sharp Curve' &&
              spot.riskFactors.some(
                (f) =>
                  f.toLowerCase().includes('curve') ||
                  f.toLowerCase().includes('winding') ||
                  f.toLowerCase().includes('bend') ||
                  f.includes('ทางโค้ง') ||
                  f.includes('หักศอก') ||
                  f.includes('คดเคี้ยว')
              )) ||
            (filterType === 'Construction' &&
              spot.riskFactors.some(
                (f) => f.toLowerCase().includes('construction') || f.toLowerCase().includes('work') || f.includes('ก่อสร้าง')
              )) ||
            (filterType === 'Flooding' &&
              spot.riskFactors.some(
                (f) =>
                  f.toLowerCase().includes('flood') ||
                  f.toLowerCase().includes('water') ||
                  f.includes('น้ำท่วม') ||
                  f.includes('น้ำขัง')
              )) ||
            (filterType === 'Slippery' &&
              spot.riskFactors.some(
                (f) =>
                  f.toLowerCase().includes('slippery') ||
                  f.toLowerCase().includes('oil') ||
                  f.toLowerCase().includes('skid') ||
                  f.includes('ลื่น')
              )) ||
            (filterType === 'Steep' &&
              spot.riskFactors.some(
                (f) =>
                  f.toLowerCase().includes('steep') ||
                  f.toLowerCase().includes('slope') ||
                  f.toLowerCase().includes('hill') ||
                  f.includes('ชัน') ||
                  f.includes('ลาด')
              ))
        )
      : validSpots;
  }, [blackSpots, filterType]);

  const filteredAccidents = React.useMemo(() => {
    const withIndices = recentAccidents.map((acc, originalIndex) => ({ ...acc, originalIndex }));
    const validAccidents = withIndices.filter(
      (acc) => acc.latitude != null && !isNaN(acc.latitude) && acc.longitude != null && !isNaN(acc.longitude)
    );

    return filterType === 'Accident' ? validAccidents : filterType ? [] : validAccidents;
  }, [recentAccidents, filterType]);

  const startEditing = (index: number, spot: BlackSpot) => {
    setEditingSpotIndex(index);
    setEditForm({ ...spot });
    setOpenPopup({ type: 'spot', index });
  };

  const handleSaveEdit = () => {
    if (editingSpotIndex !== null && editForm) {
      onUpdateSpot(editingSpotIndex, editForm);
      setEditingSpotIndex(null);
      setEditForm(null);
    }
  };

  const handleCancelEdit = () => {
    setEditingSpotIndex(null);
    setEditForm(null);
  };

  useEffect(() => {
    if (!userLocation) return;

    const ALERT_RADIUS = 500;

    const nearbyAccident = recentAccidents.find((acc) => {
      const dist = haversineMeters(userLocation, { lat: acc.latitude, lng: acc.longitude });
      return dist <= ALERT_RADIUS;
    });

    if (nearbyAccident) {
      setActiveAlert(nearbyAccident);
      return;
    }

    const nearbyBlackSpot = blackSpots.find((spot) => {
      const dist = haversineMeters(userLocation, { lat: spot.latitude, lng: spot.longitude });
      return dist <= ALERT_RADIUS && (spot.riskLevel === 'Critical' || spot.riskLevel === 'High');
    });

    if (nearbyBlackSpot) {
      setActiveAlert(nearbyBlackSpot);
    } else {
      setActiveAlert(null);
    }
  }, [userLocation, recentAccidents, blackSpots]);

  const handleGoogleMapClick = useCallback(
    (e: MapMouseEvent) => {
      const clicked = e.detail.latLng;
      if (!clicked) return;

      if (editorTool === 'pencil' || editorTool === 'add_hazard') {
        handleEditorMapClick(clicked);
        return;
      }

      setActivePoint(null);
      setOpenPopup(null);
      setShowLayerMenu(false);

      if (isSimulateMode) {
        setUserLocation(clicked);
      } else {
        setIsUiHidden((prev) => !prev);
      }
    },
    [editorTool, handleEditorMapClick, isSimulateMode]
  );

  const activeLayerMeta = GOOGLE_MAP_LAYERS[mapTypeId] || GOOGLE_MAP_LAYERS.roadmap;

  return (
    <div className="h-full w-full relative z-10 bg-[#050505]">
      {/* Child 1: Top Badge, Route Summary, Editor Toolbar + Top-Right Layer Switcher */}
      <div
        className={`absolute top-4 left-4 right-4 z-[1000] flex flex-wrap items-center justify-between gap-2 pointer-events-none transition-all duration-300 print:hidden ${
          isUiHidden ? 'opacity-0 -translate-y-4' : 'opacity-100'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <div className="pointer-events-auto flex items-center gap-2 bg-slate-900/90 backdrop-blur-md text-emerald-300 border border-emerald-500/30 px-3.5 py-2 rounded-xl shadow-lg">
            <GraduationCap className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="text-[11px] font-bold tracking-wide">{t.freeEducationalBadge}</span>
          </div>

          {journeyPlan && (
            <div className="pointer-events-auto flex flex-col gap-1.5 max-w-[92vw] sm:max-w-lg animate-in fade-in">
              <div className="flex flex-wrap items-center gap-2 bg-slate-900/95 backdrop-blur-md text-white border border-blue-500/40 px-3.5 py-2 rounded-xl shadow-lg text-xs">
                <Route className="w-4 h-4 text-sky-400 shrink-0" />
                <span className="font-extrabold text-emerald-400 truncate max-w-[115px] sm:max-w-[160px]">{journeyPlan.origin}</span>
                <span className="text-white/40 font-bold">➔</span>
                <span className="font-extrabold text-sky-300 truncate max-w-[115px] sm:max-w-[160px]">{journeyPlan.destination}</span>
                {(snappedRoute?.distanceKm || journeyPlan.distanceKm) && (
                  <span className="text-[10px] font-mono font-bold bg-sky-500/20 text-sky-200 border border-sky-400/30 px-2 py-0.5 rounded-full">
                    {snappedRoute?.distanceKm || journeyPlan.distanceKm} km
                  </span>
                )}
                {(snappedRoute?.durationText || journeyPlan.estimatedDuration) && (
                  <span className="text-[10px] font-bold bg-indigo-500/20 text-indigo-200 border border-indigo-400/30 px-2 py-0.5 rounded-full">
                    {snappedRoute?.durationText || journeyPlan.estimatedDuration}
                  </span>
                )}
                <span
                  className={`text-[9px] px-2 py-0.5 rounded-full font-black uppercase tracking-wider ${
                    journeyPlan.overallSafetyRating === 'High Risk'
                      ? 'bg-red-500/30 text-red-200 border border-red-500/50'
                      : 'bg-blue-500/30 text-blue-200 border border-blue-500/50'
                  }`}
                >
                  {journeyPlan.overallSafetyRating}
                </span>
                <button
                  type="button"
                  onClick={() => setShowRouteDetails(!showRouteDetails)}
                  className="ml-auto flex items-center gap-1 text-[10px] font-bold bg-white/10 hover:bg-white/20 text-white px-2 py-1 rounded-lg transition-colors cursor-pointer"
                >
                  <span>
                    {showRouteDetails
                      ? locale === 'th'
                        ? 'ซ่อนรายละเอียด'
                        : 'Hide Details'
                      : locale === 'th'
                        ? `ดูรายละเอียด (${journeyPlan.hazardsOnRoute?.length || 0} จุดเสี่ยง)`
                        : `Details (${journeyPlan.hazardsOnRoute?.length || 0})`}
                  </span>
                  {showRouteDetails ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                </button>
              </div>

              {showRouteDetails && (
                <div className="bg-slate-950/95 backdrop-blur-md border border-slate-700/80 rounded-xl p-3 shadow-2xl text-xs text-slate-100 space-y-2.5 max-h-[45vh] overflow-y-auto custom-scrollbar">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
                    <span className="text-[10px] font-bold text-emerald-300 flex items-center gap-1.5">
                      <Navigation className="w-3.5 h-3.5 text-sky-400" />
                      {t.roadFollowingLabel || 'เส้นทางแม่นยำจาก Google Maps'}
                    </span>
                    {journeyPlan.riskMatrix && (
                      <span className="text-[10px] font-black px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-400/30">
                        Risk Matrix: {journeyPlan.riskMatrix.score}/25 ({journeyPlan.riskMatrix.level})
                      </span>
                    )}
                  </div>

                  {(snappedRoute?.roadNames || journeyPlan.roadNames)?.length ? (
                    <div className="text-[10px] text-slate-300 bg-white/5 px-2.5 py-1.5 rounded-lg border border-white/10">
                      <span className="text-slate-400 font-bold mr-1">{locale === 'th' ? 'สายทางหลัก:' : 'Roads:'}</span>
                      <span className="text-sky-300 font-medium">
                        {(snappedRoute?.roadNames || journeyPlan.roadNames || []).join(' ➔ ')}
                      </span>
                    </div>
                  ) : null}

                  {journeyPlan.hazardsOnRoute && journeyPlan.hazardsOnRoute.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                        {locale === 'th' ? 'จุดเสี่ยงตามแนวเส้นทาง (คลิกเพื่อซูมดูตำแหน่ง):' : 'Route Hazards (Click to Inspect):'}
                      </div>
                      {journeyPlan.hazardsOnRoute.map((h, hIdx) => (
                        <button
                          key={`nav-haz-${hIdx}`}
                          type="button"
                          onClick={() => {
                            setActivePoint({
                              locationName: h.location,
                              hazardType: h.hazardType,
                              description: h.description,
                              accidentCases: h.accidentCases,
                              roadDirection: h.roadDirection,
                              mitigationAdvice: h.mitigationAdvice,
                              latitude: h.lat,
                              longitude: h.lng,
                              riskLevel: h.severityLevel || 'High'
                            });
                            setOpenPopup({ type: 'hazard', index: hIdx });
                          }}
                          className="w-full text-left p-2 rounded-lg bg-white/5 hover:bg-blue-900/30 border border-white/10 hover:border-sky-400/50 transition-all flex items-start justify-between gap-2 cursor-pointer"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="w-4 h-4 rounded-full bg-red-500/20 text-red-300 border border-red-500/40 text-[9px] font-black flex items-center justify-center shrink-0">
                                {hIdx + 1}
                              </span>
                              <span className="font-bold text-white text-[11px] truncate">{h.location}</span>
                            </div>
                            {(h.roadAndSoi || h.nearbyBuilding) && (
                              <p className="text-[10px] text-amber-300 mt-0.5 pl-5 truncate">
                                {[h.roadAndSoi, h.nearbyBuilding ? `ใกล้ ${h.nearbyBuilding}` : ''].filter(Boolean).join(' • ')}
                              </p>
                            )}
                            {h.roadDirection && <p className="text-[10px] text-sky-300 mt-0.5 pl-5 truncate">{h.roadDirection}</p>}
                          </div>
                          {h.accidentCases ? (
                            <span className="text-[9px] font-black bg-red-500/20 text-red-300 border border-red-500/40 px-1.5 py-0.5 rounded-full shrink-0">
                              🔥 {h.accidentCases}
                            </span>
                          ) : null}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Route & Accident Spot Editor Toolbar */}
              <div className="bg-slate-900/95 backdrop-blur-md border border-slate-700/80 rounded-xl p-2 shadow-xl flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setEditorTool((prev) => (prev === 'pencil' ? 'none' : 'pencil'))}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer border ${
                    editorTool === 'pencil'
                      ? 'bg-sky-600 text-white border-sky-300 shadow-md shadow-sky-950/60'
                      : 'bg-white/5 hover:bg-white/15 text-slate-200 border-white/10'
                  }`}
                  title={t.pencilEditRoute || 'ดินสอ: ลาก/ปรับเส้นทางถนนจริง'}
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>{locale === 'th' ? 'ดินสอแก้เส้นทาง' : 'Pencil Route'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setEditorTool((prev) => (prev === 'eraser' ? 'none' : 'eraser'))}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer border ${
                    editorTool === 'eraser'
                      ? 'bg-rose-600 text-white border-rose-300 shadow-md shadow-rose-950/60'
                      : 'bg-white/5 hover:bg-white/15 text-slate-200 border-white/10'
                  }`}
                  title={t.eraserRemove || 'ยางลบ: กดค้างแล้วลากเพื่อลบเส้นทางที่สร้างออโต้'}
                >
                  <Eraser className="w-3.5 h-3.5" />
                  <span>{locale === 'th' ? 'ยางลบเส้นทาง' : 'Eraser'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setEditorTool((prev) => (prev === 'add_hazard' ? 'none' : 'add_hazard'))}
                  disabled={(journeyPlan.hazardsOnRoute?.length || 0) >= 10}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer border disabled:opacity-45 ${
                    editorTool === 'add_hazard'
                      ? 'bg-amber-600 text-white border-amber-300 shadow-md shadow-amber-950/60'
                      : 'bg-white/5 hover:bg-white/15 text-amber-300 border-amber-500/30'
                  }`}
                  title={t.addAccidentSpot || 'เพิ่มจุดอุบัติเหตุ'}
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>
                    {locale === 'th' ? 'เพิ่มจุดอุบัติเหตุ' : 'Add Spot'} ({journeyPlan.hazardsOnRoute?.length || 0}/10)
                  </span>
                </button>

                {originalPlanSnapshotRef.current && (
                  <button
                    type="button"
                    onClick={() => {
                      if (originalPlanSnapshotRef.current && onUpdateJourneyPlan) {
                        const restored = JSON.parse(JSON.stringify(originalPlanSnapshotRef.current)) as JourneySafetyReport;
                        setRouteAnchors(buildRouteAnchors(restored.routePath || [], 7));
                        onUpdateJourneyPlan(restored);
                        setEditorTool('none');
                        showNotice(
                          locale === 'th'
                            ? '↺ รีเซ็ตเส้นทางและจุดอุบัติเหตุกลับเป็นค่าเริ่มต้นแล้ว'
                            : '↺ Restored original route'
                        );
                      }
                    }}
                    className="px-2 py-1.5 rounded-lg text-[11px] font-bold bg-white/5 hover:bg-white/15 text-slate-300 border border-white/10 flex items-center gap-1 transition-all cursor-pointer"
                    title={locale === 'th' ? 'คืนค่าเส้นทางเดิม' : 'Reset Route'}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}

                {editorTool !== 'none' && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditorTool('none');
                      showNotice(locale === 'th' ? '✓ บันทึกการแก้ไขเส้นทางและจุดอุบัติเหตุเรียบร้อย' : '✓ Route & spot edits saved');
                    }}
                    className="ml-auto px-2.5 py-1.5 rounded-lg text-[11px] font-black bg-emerald-600 hover:bg-emerald-500 text-white border border-emerald-400/50 flex items-center gap-1 transition-all cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{locale === 'th' ? 'เสร็จสิ้น' : 'Done'}</span>
                  </button>
                )}
              </div>

              {editorTool !== 'none' && (
                <div className="bg-slate-950/95 border border-sky-500/40 rounded-lg px-3 py-2 text-[11px] text-sky-200 font-medium flex flex-wrap items-center justify-between gap-2 shadow-lg">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    {isResnapping && <RefreshCw className="w-3.5 h-3.5 animate-spin text-sky-400 shrink-0" />}
                    <span>
                      {editorTool === 'pencil'
                        ? locale === 'th'
                          ? '✏️ โหมดดินสอ: ลากจุดวงกลมสีฟ้า/ต้นทาง-ปลายทาง หรือคลิกบนแผนที่เพื่อดัดเส้นทางให้ตรงถนนจริง'
                          : '✏️ Pencil mode: Drag blue route handles or click map to bend road path.'
                        : editorTool === 'eraser'
                          ? locale === 'th'
                            ? '🩹 กดค้างแล้วลากถูบนเส้นทางสีฟ้าที่สร้างออโต้ เพื่อลบออกให้มองเห็นถนนได้ง่าย (ไม่ลบหมุดจุดเสี่ยง)'
                            : '🩹 Press, hold & drag across the blue auto route line to erase it cleanly.'
                          : locale === 'th'
                            ? `➕ โหมดเพิ่มจุดอุบัติเหตุ: คลิกตำแหน่งบนแผนที่เพื่อปักหมุด (${journeyPlan.hazardsOnRoute?.length || 0}/10 จุด) และลากย้ายตำแหน่งหมุดได้อิสระ`
                            : `➕ Click map to place accident marker (${journeyPlan.hazardsOnRoute?.length || 0}/10). Drag any marker anytime.`}
                    </span>
                  </div>
                  {editorTool === 'eraser' && (
                    <button
                      type="button"
                      onClick={() => {
                        handlePreviewErasedSegments([]);
                        handleCommitErasedSegments([]);
                      }}
                      className="px-2.5 py-1 rounded-md text-[10px] font-black bg-rose-600/80 hover:bg-rose-500 text-white border border-rose-300/40 transition-all cursor-pointer shrink-0"
                    >
                      {locale === 'th' ? 'ลบเส้นทางออโต้ทั้งหมด' : 'Clear Entire Line'}
                    </button>
                  )}
                </div>
              )}

              {editorNotice && (
                <div className="bg-emerald-950/95 border border-emerald-400/60 rounded-lg px-3 py-1.5 text-[11px] text-emerald-200 font-bold shadow-lg animate-in fade-in">
                  {editorNotice}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Top-Right Google Maps Layer Switcher (matches Focus Mode CSS selectors 4, 5, 6) */}
        <div className="pointer-events-auto relative">
          <button
            type="button"
            onClick={() => setShowLayerMenu(!showLayerMenu)}
            className="flex items-center gap-2 bg-slate-900/90 backdrop-blur-md text-white border border-white/15 px-3.5 py-2 rounded-xl shadow-lg hover:bg-slate-800 transition-all text-xs font-bold"
          >
            <Layers className="w-4 h-4 text-blue-400" />
            <span>{(t as any)[activeLayerMeta.labelKey] || t.mapLayer}</span>
            <ChevronDown className="w-3.5 h-3.5 text-white/60" />
          </button>

          {showLayerMenu && (
            <div className="absolute right-0 mt-2 w-48 bg-slate-900/95 backdrop-blur-md border border-white/15 rounded-xl shadow-2xl p-1.5 space-y-1 z-[2000]">
              <div className="px-2.5 py-1 text-[9px] font-black uppercase tracking-widest text-white/40">{t.mapLayer}</div>
              {(Object.entries(GOOGLE_MAP_LAYERS) as Array<['roadmap' | 'hybrid' | 'satellite' | 'terrain', { labelKey: string }]>).map(
                ([key, layer]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setMapTypeId(key);
                      setShowLayerMenu(false);
                    }}
                    className={`w-full text-left px-3 py-2 rounded-lg text-xs font-medium flex items-center justify-between transition-colors ${
                      mapTypeId === key ? 'bg-blue-600 text-white font-bold' : 'text-white/80 hover:bg-white/10'
                    }`}
                  >
                    <span>{(t as any)[layer.labelKey] || key}</span>
                    {mapTypeId === key && <span className="w-2 h-2 rounded-full bg-white" />}
                  </button>
                )
              )}
            </div>
          )}
        </div>
      </div>

      {/* Child 2: Floating Action Menu */}
      <div className="absolute min-[500px]:bottom-6 bottom-[100px] right-6 z-[1000] flex flex-col gap-3">
        <AnimatePresence>
          {!isUiHidden && (
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              className="flex flex-col gap-3 items-end"
            >
              <button
                type="button"
                onClick={() => setIsSimulateMode(!isSimulateMode)}
                className={`flex items-center gap-3 px-5 py-4 rounded-2xl shadow-2xl transition-all active:scale-95 border ${
                  isSimulateMode
                    ? 'bg-blue-600 text-white border-blue-400'
                    : 'bg-white text-slate-900 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className={`p-1 rounded-lg ${isSimulateMode ? 'bg-white/20' : 'bg-blue-100'}`}>
                  <Navigation className={`w-6 h-6 ${isSimulateMode ? 'text-white' : 'text-blue-500'}`} />
                </div>
                <span className="text-sm font-extrabold tracking-tight">{t.simulate}</span>
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <button
          type="button"
          onClick={() => setIsUiHidden(!isUiHidden)}
          className="bg-slate-900 text-white p-4 rounded-2xl shadow-2xl border border-white/10 hover:bg-slate-800 transition-all active:scale-90"
        >
          {isUiHidden ? <ChevronUp className="w-6 h-6" /> : <ChevronDown className="w-6 h-6" />}
        </button>
      </div>

      {/* Child 3: Interactive Google Map (matches Focus Mode CSS selector 1) */}
      <GoogleMap
        mapId="DEMO_MAP_ID"
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        defaultCenter={{ lat: 13.7563, lng: 100.5018 }}
        defaultZoom={6}
        mapTypeId={mapTypeId}
        gestureHandling={editorTool === 'eraser' ? 'none' : 'greedy'}
        disableDefaultUI={true}
        clickableIcons={false}
        className="h-full w-full z-0"
        style={{ height: '100%', width: '100%' }}
        onClick={handleGoogleMapClick}
        onDragstart={() => {
          if (window.innerWidth < 768 && !isUiHidden) {
            setIsUiHidden(true);
          }
        }}
        onZoomChanged={() => {
          if (window.innerWidth < 768 && !isUiHidden) {
            setIsUiHidden(true);
          }
        }}
      >
        <GoogleRouteEraserController
          isEraserMode={editorTool === 'eraser'}
          currentSegments={
            snappedRoute?.segments
              ? snappedRoute.segments
              : snappedRoute?.points && snappedRoute.points.length > 1
                ? [snappedRoute.points]
                : journeyPlan?.routePath && journeyPlan.routePath.length > 1
                  ? [
                      journeyPlan.routePath
                        .filter((p) => p.lat != null && !isNaN(p.lat) && p.lng != null && !isNaN(p.lng))
                        .map((p) => [p.lat, p.lng] as [number, number])
                    ]
                  : []
          }
          onPreviewSegments={handlePreviewErasedSegments}
          onCommitSegments={handleCommitErasedSegments}
          onBrushMove={setEraserBrush}
        />

        {/* User Location Marker & 500m Proximity Ring */}
        {userLocation && (
          <React.Fragment>
            <Circle
              center={userLocation}
              radius={500}
              fillColor="#3b82f6"
              fillOpacity={0.08}
              strokeColor="#3b82f6"
              strokeOpacity={0.35}
              strokeWeight={1.5}
            />
            <AdvancedMarker position={userLocation} anchorPoint={AdvancedMarkerAnchorPoint.CENTER}>
              <div
                style={{
                  backgroundColor: '#3b82f6',
                  width: 16,
                  height: 16,
                  borderRadius: '50%',
                  border: '2px solid #ffffff',
                  boxShadow: '0 0 12px rgba(59, 130, 246, 0.7)'
                }}
              />
            </AdvancedMarker>
          </React.Fragment>
        )}

        {/* Black Spots */}
        {filteredBlackSpots.map((spot) => (
          <RiskSpotMarker
            key={`spot-${spot.originalIndex}`}
            spot={spot}
            isOpen={openPopup?.type === 'spot' && openPopup.index === spot.originalIndex}
            onOpen={() => setOpenPopup({ type: 'spot', index: spot.originalIndex })}
            onClose={() => setOpenPopup(null)}
            onUpdateSpot={onUpdateSpot}
            startEditing={startEditing}
            editingSpotIndex={editingSpotIndex}
            editForm={editForm}
            handleSaveEdit={handleSaveEdit}
            handleCancelEdit={handleCancelEdit}
            setEditForm={setEditForm}
            setDeleteConfirmSpot={setDeleteConfirmSpot}
            onHideUi={() => setIsUiHidden(true)}
            activePoint={activePoint}
            setActivePoint={setActivePoint}
            placesLib={placesLib}
            locale={locale}
            t={t}
          />
        ))}

        {/* Recent Accidents */}
        {filteredAccidents.map((acc) => (
          <AccidentMarker
            key={`acc-${acc.originalIndex}`}
            acc={acc}
            isOpen={openPopup?.type === 'accident' && openPopup.index === acc.originalIndex}
            onOpen={() => setOpenPopup({ type: 'accident', index: acc.originalIndex })}
            onClose={() => setOpenPopup(null)}
            onUpdateAccident={onUpdateAccident}
            setDeleteConfirmAccident={setDeleteConfirmAccident}
            onRequestDetailedReport={onRequestDetailedReport}
            onHideUi={() => setIsUiHidden(true)}
            activePoint={activePoint}
            setActivePoint={setActivePoint}
            placesLib={placesLib}
            locale={locale}
            t={t}
          />
        ))}

        {/* Journey Route Polyline (Google Maps Routes API Multi-Layer Highway Geometry, Erasable via Brush) */}
        {journeyPlan &&
          (() => {
            const fallbackPts = (journeyPlan.routePath || [])
              .filter((p) => p.lat != null && !isNaN(p.lat) && p.lng != null && !isNaN(p.lng))
              .map((p) => [p.lat, p.lng] as [number, number]);

            const displaySegments: [number, number][][] = snappedRoute?.segments
              ? snappedRoute.segments.filter((s) => s.length >= 2)
              : snappedRoute?.points && snappedRoute.points.length >= 2
                ? [snappedRoute.points]
                : fallbackPts.length >= 2
                  ? [fallbackPts]
                  : [];

            const originPos = displaySegments[0]?.[0] || routeEndpointsRef.current?.origin;
            const lastSeg = displaySegments[displaySegments.length - 1];
            const destPos = lastSeg?.[lastSeg.length - 1] || routeEndpointsRef.current?.dest;

            return (
              <React.Fragment>
                {displaySegments.map((seg, segIdx) => {
                  const path = seg.map(([lat, lng]) => ({ lat, lng }));
                  return (
                    <React.Fragment key={`route-seg-${segIdx}`}>
                      {/* Outer dark contrast road casing */}
                      <Polyline
                        path={path}
                        clickable={false}
                        strokeColor="#0f172a"
                        strokeWeight={10}
                        strokeOpacity={0.78}
                        geodesic={true}
                        zIndex={1}
                      />
                      {/* Main vibrant Google highway line */}
                      <Polyline
                        path={path}
                        clickable={false}
                        strokeColor="#0ea5e9"
                        strokeWeight={6}
                        strokeOpacity={0.95}
                        geodesic={true}
                        zIndex={2}
                      />
                      {/* Subtle directional flow highlight */}
                      <Polyline
                        path={path}
                        clickable={false}
                        strokeOpacity={0}
                        geodesic={true}
                        zIndex={3}
                        icons={[
                          {
                            icon: {
                              path: 'M 0,-1 0,1',
                              strokeOpacity: 0.85,
                              strokeColor: '#e0f2fe',
                              scale: 2
                            },
                            offset: '0',
                            repeat: '20px'
                          }
                        ]}
                      />
                    </React.Fragment>
                  );
                })}

                {/* Origin Marker (Draggable in Pencil mode) */}
                {originPos && (
                  <React.Fragment>
                    <AdvancedMarker
                      position={{ lat: originPos[0], lng: originPos[1] }}
                      anchorPoint={AdvancedMarkerAnchorPoint.BOTTOM}
                      draggable={editorTool === 'pencil'}
                      clickable={true}
                      zIndex={30}
                      onClick={() => setOpenPopup({ type: 'origin' })}
                      onDragEnd={(e) => {
                        const pos = extractLatLng(e.latLng);
                        if (!pos) return;
                        const base =
                          routeAnchors.length >= 2 ? [...routeAnchors] : buildRouteAnchors(journeyPlan.routePath || [], 7);
                        if (base.length >= 2) {
                          base[0] = pos;
                          resnapAndUpdateRoute(base);
                        }
                      }}
                    >
                      <div className="flex flex-col items-center pointer-events-auto cursor-pointer">
                        <div className="bg-slate-900/95 border-[1.5px] border-emerald-500 rounded-lg px-2 py-0.5 text-white text-[11px] font-extrabold shadow-lg whitespace-nowrap mb-[3px] max-w-[175px] truncate">
                          🏁 {locale === 'th' ? 'ต้นทาง' : 'Origin'}: {journeyPlan.origin || 'Origin'}
                        </div>
                        <div className="w-6 h-6 rounded-full bg-emerald-500 border-[2.5px] border-white shadow-md flex items-center justify-center text-white text-xs font-black">
                          A
                        </div>
                        <div className="w-0 h-0 border-l-[5px] border-l-transparent border-r-[5px] border-r-transparent border-t-[6px] border-t-emerald-500 -mt-[2px]" />
                      </div>
                    </AdvancedMarker>
                    {openPopup?.type === 'origin' && (
                      <InfoWindow
                        position={{ lat: originPos[0], lng: originPos[1] }}
                        pixelOffset={[0, -48]}
                        onCloseClick={() => setOpenPopup(null)}
                      >
                        <div className="p-1 text-xs space-y-1 text-slate-900">
                          <span className="text-[10px] font-black uppercase text-emerald-600 block">🏁 ต้นทาง (Origin)</span>
                          <p className="font-bold text-slate-900">{journeyPlan.origin}</p>
                        </div>
                      </InfoWindow>
                    )}
                  </React.Fragment>
                )}

                {/* Destination Marker (Draggable in Pencil mode) */}
                {destPos && (
                  <React.Fragment>
                    <AdvancedMarker
                      position={{ lat: destPos[0], lng: destPos[1] }}
                      anchorPoint={AdvancedMarkerAnchorPoint.BOTTOM}
                      draggable={editorTool === 'pencil'}
                      clickable={true}
                      zIndex={30}
                      onClick={() => setOpenPopup({ type: 'dest' })}
                      onDragEnd={(e) => {
                        const pos = extractLatLng(e.latLng);
                        if (!pos) return;
                        const base =
                          routeAnchors.length >= 2 ? [...routeAnchors] : buildRouteAnchors(journeyPlan.routePath || [], 7);
                        if (base.length >= 2) {
                          base[base.length - 1] = pos;
                          resnapAndUpdateRoute(base);
                        }
                      }}
                    >
                      <div className="flex flex-col items-center pointer-events-auto cursor-pointer">
                        <div className="bg-slate-900/95 border-[1.5px] border-red-500 rounded-lg px-2 py-0.5 text-white text-[11px] font-extrabold shadow-lg whitespace-nowrap mb-[3px] max-w-[175px] truncate">
                          🎯 {locale === 'th' ? 'ปลายทาง' : 'Dest'}: {journeyPlan.destination || 'Destination'}
                        </div>
                        <div className="w-6 h-6 rounded-full bg-red-500 border-[2.5px] border-white shadow-md flex items-center justify-center text-white text-xs font-black">
                          B
                        </div>
                        <div className="w-0 h-0 border-l-[5px] border-l-transparent border-r-[5px] border-r-transparent border-t-[6px] border-t-red-500 -mt-[2px]" />
                      </div>
                    </AdvancedMarker>
                    {openPopup?.type === 'dest' && (
                      <InfoWindow
                        position={{ lat: destPos[0], lng: destPos[1] }}
                        pixelOffset={[0, -48]}
                        onCloseClick={() => setOpenPopup(null)}
                      >
                        <div className="p-1 text-xs space-y-1 text-slate-900">
                          <span className="text-[10px] font-black uppercase text-red-600 block">🎯 ปลายทาง (Destination)</span>
                          <p className="font-bold text-slate-900">{journeyPlan.destination}</p>
                          {(snappedRoute?.distanceKm || journeyPlan.distanceKm) && (
                            <p className="text-[11px] text-slate-600">
                              ระยะทาง: <strong>{snappedRoute?.distanceKm || journeyPlan.distanceKm} km</strong>
                              {snappedRoute?.durationText || journeyPlan.estimatedDuration
                                ? ` • ${snappedRoute?.durationText || journeyPlan.estimatedDuration}`
                                : ''}
                            </p>
                          )}
                        </div>
                      </InfoWindow>
                    )}
                  </React.Fragment>
                )}

                {/* Editable Intermediate Route Control Handles (Pencil Mode Only) */}
                {editorTool === 'pencil' &&
                  routeAnchors.slice(1, -1).map((anchor, idx) => {
                    const anchorIndex = idx + 1;
                    return (
                      <AdvancedMarker
                        key={`route-anchor-${anchorIndex}-${anchor.lat.toFixed(4)}-${anchor.lng.toFixed(4)}`}
                        position={{ lat: anchor.lat, lng: anchor.lng }}
                        anchorPoint={AdvancedMarkerAnchorPoint.CENTER}
                        draggable={true}
                        zIndex={40}
                        onDragEnd={(e) => {
                          const pos = extractLatLng(e.latLng);
                          if (!pos) return;
                          const nextAnchors = routeAnchors.map((a, i) => (i === anchorIndex ? pos : a));
                          resnapAndUpdateRoute(nextAnchors);
                        }}
                      >
                        <div
                          style={{
                            width: 22,
                            height: 22,
                            borderRadius: '50%',
                            background: '#0284c7',
                            border: '2.5px solid #ffffff',
                            boxShadow: '0 2px 8px rgba(0,0,0,0.65)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: '#ffffff',
                            fontSize: 10,
                            fontWeight: 900,
                            cursor: 'grab'
                          }}
                        >
                          {anchorIndex}
                        </div>
                      </AdvancedMarker>
                    );
                  })}
              </React.Fragment>
            );
          })()}

        {/* Journey Hazards with Accident Cases, Road Direction Badges, Drag-to-Move & Inline Edit/Delete */}
        {journeyPlan &&
          journeyPlan.hazardsOnRoute
            .filter((h) => h.lat != null && !isNaN(h.lat) && h.lng != null && !isNaN(h.lng))
            .map((hazard: any, idx: number) => {
              const isSelected = activePoint?.locationName === hazard.location;
              const isEditingThis = editingHazardIndex === idx && editHazardForm;
              const isHazardOpen = openPopup?.type === 'hazard' && openPopup.index === idx;
              const sevColor =
                hazard.severityLevel === 'Critical'
                  ? '#ef4444'
                  : hazard.severityLevel === 'High'
                    ? '#f97316'
                    : '#eab308';
              const caseDisplay = hazard.accidentCases ? `${hazard.accidentCases} เคส` : 'ThaiRSC';
              const badgeDisplay = hazard.directionBadge || hazard.roadDirection || '➔ ตามแนวเส้นทาง';
              const realPlaceParts = [hazard.roadAndSoi, hazard.nearbyBuilding].filter(Boolean);
              const pinLabel = realPlaceParts.length > 0 ? realPlaceParts.join(' • ') : (hazard.location || badgeDisplay);

              return (
                <React.Fragment key={`hazard-${idx}`}>
                  <AdvancedMarker
                    position={{ lat: hazard.lat, lng: hazard.lng }}
                    anchorPoint={AdvancedMarkerAnchorPoint.BOTTOM}
                    draggable={editorTool !== 'eraser'}
                    clickable={editorTool !== 'eraser'}
                    zIndex={isSelected ? 35 : 25}
                    onClick={() => {
                      setActivePoint({
                        locationName: hazard.location,
                        hazardType: hazard.hazardType,
                        description: hazard.description,
                        accidentCases: hazard.accidentCases,
                        roadDirection: hazard.roadDirection,
                        mitigationAdvice: hazard.mitigationAdvice,
                        latitude: hazard.lat,
                        longitude: hazard.lng,
                        riskLevel: hazard.severityLevel || 'High'
                      });
                      setOpenPopup({ type: 'hazard', index: idx });
                      if (!hazard.roadAndSoi && !hazard.nearbyBuilding && placesLib) {
                        enrichHazardAtCoord(idx, hazard.lat, hazard.lng, false);
                      }
                      if (window.innerWidth < 768) {
                        setIsUiHidden(true);
                      }
                    }}
                    onDragEnd={(e) => {
                      const pos = extractLatLng(e.latLng);
                      if (!pos || !journeyPlan || !onUpdateJourneyPlan) return;
                      const updatedHazards = journeyPlan.hazardsOnRoute.map((h, i) =>
                        i === idx ? { ...h, lat: pos.lat, lng: pos.lng } : h
                      );
                      onUpdateJourneyPlan({
                        ...journeyPlan,
                        hazardsOnRoute: updatedHazards
                      });
                      enrichHazardAtCoord(idx, pos.lat, pos.lng, true, updatedHazards);
                      showNotice(
                        locale === 'th' ? `✓ ย้ายตำแหน่งจุดเกิดอุบัติเหตุ #${idx + 1} แล้ว` : `✓ Moved accident spot #${idx + 1}`
                      );
                    }}
                  >
                    <div className="flex flex-col items-center pointer-events-auto cursor-pointer">
                      <div
                        className="flex items-center gap-1 bg-slate-900/95 backdrop-blur-md rounded-full px-2 py-0.5 shadow-lg whitespace-nowrap mb-1"
                        style={{
                          border: `1.5px solid ${sevColor}`,
                          outline: isSelected ? '2px solid #ffffff' : undefined
                        }}
                      >
                        <span
                          className="text-white text-[10px] font-black px-1.5 py-0.5 rounded-full inline-flex items-center gap-0.5"
                          style={{ backgroundColor: sevColor }}
                        >
                          🔥 {caseDisplay}
                        </span>
                        <span className="text-slate-50 text-[10px] font-bold max-w-[210px] truncate">{pinLabel}</span>
                      </div>
                      <div className="relative w-[30px] h-[30px] flex items-center justify-center">
                        <div
                          className="absolute w-[30px] h-[30px] rounded-full opacity-40 animate-ping"
                          style={{ backgroundColor: sevColor }}
                        />
                        <div
                          className="w-6 h-6 rounded-full border-[2.5px] border-white shadow-md flex items-center justify-center text-white font-black text-[13px]"
                          style={{ backgroundColor: sevColor }}
                        >
                          ⚠️
                        </div>
                      </div>
                      <div
                        style={{
                          width: 0,
                          height: 0,
                          borderLeft: '6px solid transparent',
                          borderRight: '6px solid transparent',
                          borderTop: `7px solid ${sevColor}`,
                          marginTop: -3
                        }}
                      />
                    </div>
                  </AdvancedMarker>

                  {(isHazardOpen || isEditingThis) && (
                    <InfoWindow
                      position={{ lat: hazard.lat, lng: hazard.lng }}
                      pixelOffset={[0, -56]}
                      onCloseClick={() => {
                        setEditingHazardIndex(null);
                        setEditHazardForm(null);
                        setOpenPopup(null);
                      }}
                    >
                      {isEditingThis ? (
                        <div className="p-1.5 space-y-2.5 bg-white text-black min-w-[270px]">
                          <div className="flex items-center justify-between border-b border-slate-200 pb-1.5">
                            <h4 className="font-bold text-xs text-slate-900 flex items-center gap-1.5">
                              <Edit2 className="w-3.5 h-3.5 text-blue-600" />
                              {locale === 'th' ? `แก้ไขจุดอุบัติเหตุ #${idx + 1}` : `Edit Accident Spot #${idx + 1}`}
                            </h4>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingHazardIndex(null);
                                setEditHazardForm(null);
                              }}
                              className="text-slate-400 hover:text-slate-700"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">{t.locationName}</label>
                            <input
                              type="text"
                              value={editHazardForm.location}
                              onChange={(e) => setEditHazardForm({ ...editHazardForm, location: e.target.value })}
                              className="w-full px-2 py-1 text-xs border border-slate-300 rounded outline-none focus:ring-1 focus:ring-blue-500 text-black"
                            />
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">
                                {locale === 'th' ? 'ถนน / ซอย' : 'Road / Soi'}
                              </label>
                              <input
                                type="text"
                                value={editHazardForm.roadAndSoi || ''}
                                onChange={(e) => setEditHazardForm({ ...editHazardForm, roadAndSoi: e.target.value })}
                                placeholder="เช่น ถนนสุขุมวิท ซอย 21"
                                className="w-full px-2 py-1 text-xs border border-slate-300 rounded outline-none focus:ring-1 focus:ring-blue-500 text-black"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">
                                {locale === 'th' ? 'อาคาร / สถานที่ใกล้เคียง' : 'Nearby Building'}
                              </label>
                              <input
                                type="text"
                                value={editHazardForm.nearbyBuilding || ''}
                                onChange={(e) => setEditHazardForm({ ...editHazardForm, nearbyBuilding: e.target.value })}
                                placeholder="เช่น ปั๊ม ปตท. / โลตัส"
                                className="w-full px-2 py-1 text-xs border border-slate-300 rounded outline-none focus:ring-1 focus:ring-blue-500 text-black"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">
                                {locale === 'th' ? 'สถิติอุบัติเหตุ (เคส)' : 'Accident Cases'}
                              </label>
                              <input
                                type="number"
                                min={1}
                                max={999}
                                value={editHazardForm.accidentCases ?? 5}
                                onChange={(e) =>
                                  setEditHazardForm({
                                    ...editHazardForm,
                                    accidentCases: Math.max(1, Number(e.target.value) || 1)
                                  })
                                }
                                className="w-full px-2 py-1 text-xs border border-slate-300 rounded outline-none focus:ring-1 focus:ring-blue-500 text-black"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">
                                {t.riskLevelLabel || 'Severity'}
                              </label>
                              <select
                                value={editHazardForm.severityLevel || 'High'}
                                onChange={(e) => setEditHazardForm({ ...editHazardForm, severityLevel: e.target.value as any })}
                                className="w-full px-2 py-1 text-xs border border-slate-300 rounded outline-none focus:ring-1 focus:ring-blue-500 text-black"
                              >
                                <option value="Low">{t.low}</option>
                                <option value="Medium">{t.medium}</option>
                                <option value="High">{t.high}</option>
                                <option value="Critical">{t.critical}</option>
                              </select>
                            </div>
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">
                              {locale === 'th' ? 'ทิศทางบนสายทาง (Road Direction)' : 'Road Direction'}
                            </label>
                            <input
                              type="text"
                              value={editHazardForm.roadDirection || ''}
                              onChange={(e) =>
                                setEditHazardForm({
                                  ...editHazardForm,
                                  roadDirection: e.target.value,
                                  directionBadge: e.target.value
                                })
                              }
                              className="w-full px-2 py-1 text-xs border border-slate-300 rounded outline-none focus:ring-1 focus:ring-blue-500 text-black"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">
                              {locale === 'th' ? 'ประเภทจุดเสี่ยง' : 'Hazard Type'}
                            </label>
                            <input
                              type="text"
                              value={editHazardForm.hazardType}
                              onChange={(e) => setEditHazardForm({ ...editHazardForm, hazardType: e.target.value })}
                              className="w-full px-2 py-1 text-xs border border-slate-300 rounded outline-none focus:ring-1 focus:ring-blue-500 text-black"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">
                              {locale === 'th' ? 'คำแนะนำสำหรับผู้ขับขี่' : 'Driver Advice'}
                            </label>
                            <textarea
                              value={editHazardForm.mitigationAdvice || ''}
                              onChange={(e) => setEditHazardForm({ ...editHazardForm, mitigationAdvice: e.target.value })}
                              className="w-full px-2 py-1 text-xs border border-slate-300 rounded outline-none h-14 resize-none text-black"
                            />
                          </div>

                          <div className="flex gap-1.5 pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                if (!journeyPlan || !onUpdateJourneyPlan) return;
                                const updatedHazards = journeyPlan.hazardsOnRoute.map((h, i) =>
                                  i === idx ? { ...editHazardForm } : h
                                );
                                onUpdateJourneyPlan({
                                  ...journeyPlan,
                                  hazardsOnRoute: updatedHazards
                                });
                                setEditingHazardIndex(null);
                                setEditHazardForm(null);
                                showNotice(
                                  locale === 'th' ? `✓ บันทึกข้อมูลจุดอุบัติเหตุ #${idx + 1} แล้ว` : `✓ Saved spot #${idx + 1}`
                                );
                              }}
                              className="flex-1 bg-blue-600 hover:bg-blue-700 text-white py-1.5 rounded text-xs font-bold flex items-center justify-center gap-1"
                            >
                              <Save className="w-3.5 h-3.5" />
                              {t.save}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteJourneyHazard(idx)}
                              className="px-2.5 py-1.5 border border-red-200 hover:bg-red-50 text-red-600 rounded text-xs font-bold"
                              title={t.delete}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingHazardIndex(null);
                                setEditHazardForm(null);
                              }}
                              className="px-2.5 py-1.5 border border-slate-200 hover:bg-slate-50 text-slate-600 rounded text-xs font-bold"
                            >
                              {t.cancel}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="p-1.5 space-y-2.5 max-w-[290px] text-slate-900">
                          <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse shrink-0" />
                                <h3 className="font-extrabold text-sm text-slate-900 leading-tight">{hazard.location}</h3>
                              </div>
                              <span className="text-[10px] font-bold text-red-600 bg-red-50 px-2 py-0.5 rounded mt-1 inline-block">
                                {hazard.hazardType}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingHazardIndex(idx);
                                  setEditHazardForm({ ...hazard });
                                }}
                                className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-md transition-colors"
                                title={t.editLocation}
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteJourneyHazard(idx)}
                                className="p-1.5 text-red-500 hover:bg-red-50 rounded-md transition-colors"
                                title={t.delete}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1 text-[10px] text-blue-600 font-bold bg-blue-50 px-2 py-0.5 rounded border border-blue-100">
                              <Move className="w-3 h-3 shrink-0" />
                              <span>{locale === 'th' ? 'ลากหมุดเพื่อย้ายตำแหน่งได้' : 'Drag marker to move'}</span>
                            </div>
                            {hazard.accidentCases && (
                              <span className="text-xs font-black text-red-600 bg-red-100 px-2.5 py-0.5 rounded-full border border-red-200 shrink-0">
                                🔥 {hazard.accidentCases} เคส
                              </span>
                            )}
                          </div>

                          <div className="bg-slate-50 border border-slate-200 p-2 rounded-lg space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[9px] font-black uppercase text-slate-600 tracking-wider flex items-center gap-1">
                                <MapPin className="w-3 h-3 text-rose-600 shrink-0" />
                                {locale === 'th' ? 'พิกัดถนน / ซอย / อาคารจริง (Google Maps)' : 'Real Road / Soi / Building'}
                              </span>
                              {placesLib && (
                                <button
                                  type="button"
                                  disabled={lookingUpHazardIdx === idx}
                                  onClick={() => enrichHazardAtCoord(idx, hazard.lat, hazard.lng, true)}
                                  className="px-1.5 py-0.5 rounded bg-white border border-slate-300 hover:bg-blue-50 hover:border-blue-300 text-blue-700 text-[9px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  <RefreshCw className={`w-2.5 h-2.5 ${lookingUpHazardIdx === idx ? 'animate-spin' : ''}`} />
                                  {locale === 'th' ? 'อัปเดตชื่อสถานที่จริง' : 'Refresh Place'}
                                </button>
                              )}
                            </div>
                            {hazard.roadAndSoi && (
                              <p className="text-[11px] font-bold text-sky-800 leading-snug">
                                🛣️ {locale === 'th' ? 'ถนน/ซอย:' : 'Road/Soi:'} {hazard.roadAndSoi}
                              </p>
                            )}
                            {hazard.nearbyBuilding && (
                              <p className="text-[11px] font-bold text-amber-800 leading-snug">
                                🏢 {locale === 'th' ? 'อาคาร/สถานที่ใกล้เคียง:' : 'Nearby:'} {hazard.nearbyBuilding}
                              </p>
                            )}
                            {hazard.fullAddress && (
                              <p className="text-[10px] text-slate-600 leading-snug">{hazard.fullAddress}</p>
                            )}
                            {!hazard.roadAndSoi && !hazard.nearbyBuilding && !hazard.fullAddress && (
                              <p className="text-[10px] text-slate-500 italic">
                                {locale === 'th'
                                  ? 'กด "อัปเดตชื่อสถานที่จริง" หรือลากหมุดเพื่อดึงชื่อซอย/ถนน/อาคารจาก Google Maps'
                                  : 'Click refresh or drag marker to fetch nearby Soi/Road/Building'}
                              </p>
                            )}
                            <p className="text-[9px] text-slate-400 font-mono">
                              GPS: {Number(hazard.lat).toFixed(5)}, {Number(hazard.lng).toFixed(5)}
                            </p>
                          </div>

                          {hazard.roadDirection && (
                            <div className="bg-blue-50 border border-blue-200 p-2 rounded-lg flex items-start gap-2">
                              <Navigation className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                              <div>
                                <span className="text-[9px] font-black uppercase text-blue-700 tracking-wider block">
                                  {locale === 'th' ? 'ทิศทางบนสายทาง (Road Direction)' : 'Road Direction'}
                                </span>
                                <p className="text-xs font-bold text-blue-950 leading-tight">{hazard.roadDirection}</p>
                              </div>
                            </div>
                          )}

                          <p className="text-xs text-slate-700 leading-relaxed font-normal">{hazard.description}</p>

                          <div className="bg-amber-50 border border-amber-200 p-2 rounded-lg space-y-1">
                            <div className="flex items-center gap-1.5 text-amber-800 text-[10px] font-black uppercase">
                              <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
                              <span>{locale === 'th' ? 'คำแนะนำสำหรับผู้ขับขี่' : 'Driver Precaution'}</span>
                            </div>
                            <p className="text-[11px] text-amber-950 font-medium leading-tight">
                              {hazard.mitigationAdvice ||
                                'ลดความเร็วลง 30% ระวังรถตัดหน้า และเว้นระยะห่างปลอดภัยอย่างน้อย 4 วินาที'}
                            </p>
                          </div>
                        </div>
                      )}
                    </InfoWindow>
                  )}
                </React.Fragment>
              );
            })}

        {/* Coaching High Risk Spots */}
        {coachingReport?.highRiskSpots?.map((spot, i) => (
          <CoachingSpotMarker
            key={`coaching-spot-${i}`}
            spot={spot}
            index={i}
            isOpen={openPopup?.type === 'coaching' && openPopup.index === i}
            onOpen={() => setOpenPopup({ type: 'coaching', index: i })}
            onClose={() => setOpenPopup(null)}
            onHideUi={() => setIsUiHidden(true)}
            activePoint={activePoint}
            setActivePoint={setActivePoint}
            t={t}
          />
        ))}

        <GoogleMapController
          selectedPoint={selectedPoint}
          blackSpots={blackSpots}
          recentAccidents={recentAccidents || []}
          journeyPlan={journeyPlan}
          snappedRoutePoints={snappedRoute?.points}
          coachingReport={coachingReport}
          activePoint={activePoint}
        />
      </GoogleMap>

      {/* Eraser Brush Cursor Overlay */}
      {editorTool === 'eraser' && eraserBrush && (
        <div
          className={`pointer-events-none absolute z-[1500] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 flex items-center justify-center transition-transform duration-75 ${
            eraserBrush.active
              ? 'border-rose-300 bg-rose-500/30 scale-105 shadow-[0_0_16px_rgba(244,63,94,0.65)]'
              : 'border-rose-400/90 bg-rose-500/15'
          }`}
          style={{
            left: eraserBrush.x,
            top: eraserBrush.y,
            width: 48,
            height: 48
          }}
        >
          <div className={`w-1.5 h-1.5 rounded-full ${eraserBrush.active ? 'bg-rose-200' : 'bg-rose-400'}`} />
        </div>
      )}

      {/* Mobile Detail Card */}
      <AnimatePresence>
        {activePoint && typeof window !== 'undefined' && window.innerWidth < 768 && (
          <motion.div
            initial={{ y: 200, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 200, opacity: 0 }}
            className="absolute bottom-6 left-4 right-4 z-[3000] md:hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className={`glass-dark rounded-3xl border-2 p-5 shadow-2xl overflow-hidden relative ${
                'severity' in activePoint
                  ? 'border-red-500/30'
                  : activePoint.riskLevel === 'Critical'
                    ? 'border-red-500/30'
                    : activePoint.riskLevel === 'High'
                      ? 'border-orange-500/30'
                      : 'border-blue-500/30'
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-3">
                  {'severity' in activePoint ? (
                    <div className="p-2 bg-red-500/20 rounded-full">
                      <AlertCircle className="w-6 h-6 text-red-400" />
                    </div>
                  ) : (
                    <div className={`p-2 rounded-full ${getRiskColor(activePoint.riskLevel)}`}>
                      <MapPin className="w-6 h-6" />
                    </div>
                  )}
                  <div>
                    <h3 className="font-bold text-white text-lg tracking-tight truncate max-w-[200px]">
                      {activePoint.locationName}
                    </h3>
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded ${
                          'severity' in activePoint
                            ? 'bg-red-500 text-white'
                            : activePoint.riskLevel === 'Critical'
                              ? 'bg-red-600 text-white'
                              : activePoint.riskLevel === 'High'
                                ? 'bg-orange-500 text-white'
                                : 'bg-blue-500 text-white'
                        }`}
                      >
                        {'severity' in activePoint ? activePoint.severity : activePoint.riskLevel}
                      </span>
                      <span className="text-[10px] text-white/50 font-medium">
                        {activePoint.timestamp ||
                          (activePoint.latitude != null &&
                          !isNaN(activePoint.latitude) &&
                          activePoint.longitude != null &&
                          !isNaN(activePoint.longitude)
                            ? `${activePoint.latitude.toFixed(3)}, ${activePoint.longitude.toFixed(3)}`
                            : 'Unknown Location')}
                      </span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActivePoint(null)}
                  className="p-2 hover:bg-white/10 rounded-full transition-colors text-white/50"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>

              <div className="space-y-4">
                {(activePoint.accidentCases || activePoint.roadDirection) && (
                  <div className="space-y-2">
                    {activePoint.accidentCases && (
                      <div className="bg-red-500/15 border border-red-500/30 rounded-2xl p-3 flex items-center justify-between">
                        <span className="text-xs text-red-200 font-bold flex items-center gap-1.5">
                          🔥 {locale === 'th' ? 'สถิติอุบัติเหตุสะสม (ThaiRSC)' : 'Accident Cases (ThaiRSC)'}
                        </span>
                        <span className="text-sm font-black text-red-400 bg-red-950/60 px-2.5 py-0.5 rounded-full border border-red-500/40">
                          {activePoint.accidentCases} เคส
                        </span>
                      </div>
                    )}
                    {activePoint.roadDirection && (
                      <div className="bg-blue-500/15 border border-blue-500/30 rounded-2xl p-3 flex items-start gap-2">
                        <Navigation className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                        <div>
                          <span className="text-[10px] uppercase font-bold text-blue-300 block">
                            {locale === 'th' ? 'ทิศทางบนสายทาง (Road Direction)' : 'Road Direction'}
                          </span>
                          <span className="text-xs font-bold text-white">{activePoint.roadDirection}</span>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="bg-white/5 rounded-2xl p-4 border border-white/10">
                  <div className="flex items-center gap-2 text-blue-400 text-[10px] font-bold uppercase tracking-wider mb-2">
                    <MessageSquare className="w-3.5 h-3.5" />
                    {t.aiSummary}
                  </div>
                  <p className="text-sm text-white/80 leading-relaxed italic">
                    "{activePoint.aiSummary || activePoint.description || activePoint.recommendation}"
                  </p>
                </div>

                <div className="bg-blue-500/10 rounded-2xl p-4 border border-blue-500/20">
                  <div className="flex items-center gap-2 text-blue-400 text-[10px] font-bold uppercase tracking-wider mb-2">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {t.howToAvoid}
                  </div>
                  <p className="text-sm text-white font-medium leading-relaxed">
                    {activePoint.avoidanceTip ||
                      activePoint.recommendation ||
                      (locale === 'en' ? 'Drive with caution.' : 'โปรดขับขี่ด้วยความระมัดระวัง')}
                  </p>
                </div>

                <div className="flex gap-3">
                  {'severity' in activePoint && (
                    <button
                      type="button"
                      onClick={() => {
                        onRequestDetailedReport(activePoint);
                        setActivePoint(null);
                      }}
                      className="flex-1 bg-blue-600 hover:bg-blue-700 text-white py-3 rounded-2xl text-sm font-bold flex items-center justify-center gap-2 transition-all active:scale-95 shadow-lg shadow-blue-900/20"
                    >
                      <AlertCircle className="w-4 h-4" />
                      {t.aiCaseDetail}
                    </button>
                  )}
                  {'riskLevel' in activePoint && activePoint.originalIndex !== undefined && (
                    <button
                      type="button"
                      onClick={() => {
                        startEditing(activePoint.originalIndex, activePoint);
                        setActivePoint(null);
                        if (window.innerWidth < 768) setIsUiHidden(false);
                      }}
                      className="flex-1 bg-blue-500/20 hover:bg-blue-500/30 text-blue-400 border border-blue-500/30 py-3 rounded-2xl text-sm font-bold flex items-center justify-center gap-2 transition-all"
                    >
                      <Edit2 className="w-4 h-4" />
                      {t.editLocation}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Proximity Alert Notification */}
      {activeAlert && (
        <div
          className={`absolute top-20 left-1/2 -translate-x-1/2 z-[2000] w-[90%] max-w-md animate-bounce transition-all duration-300 ${
            isUiHidden ? 'opacity-0 pointer-events-none scale-95' : 'opacity-100 scale-100'
          }`}
        >
          <div className="bg-red-600 text-white p-4 rounded-lg shadow-2xl flex items-center gap-4 border-2 border-white">
            <div className="bg-white p-2 rounded-full">
              <AlertCircle className="w-8 h-8 text-red-600" />
            </div>
            <div className="flex-1">
              <h4 className="font-bold text-lg leading-tight">{t.accidentAhead}</h4>
              <p className="text-sm opacity-90">
                {t.approaching} {activeAlert.locationName}
              </p>
            </div>
            <button type="button" onClick={() => setActiveAlert(null)} className="p-1 hover:bg-red-700 rounded">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {/* Restore Controls Button (Mobile Only) */}
      <div
        className={`md:hidden absolute bottom-20 left-1/2 -translate-x-1/2 z-[1000] transition-all duration-500 scale-100 ${
          !isUiHidden ? 'opacity-0 pointer-events-none translate-y-10 scale-90' : 'opacity-100'
        }`}
      >
        <button
          type="button"
          onClick={() => setIsUiHidden(false)}
          className="bg-blue-600 text-white px-6 py-2.5 rounded-full shadow-2xl font-bold flex items-center gap-2 border-2 border-blue-400/50 animate-pulse active:scale-95"
        >
          <Info className="w-4 h-4" />
          {t.showControls}
        </button>
      </div>

      {/* Legend */}
      <div
        className={`absolute bottom-20 md:bottom-6 left-6 z-[1000] bg-white/90 backdrop-blur-md p-4 rounded-xl shadow-xl border border-slate-200 transition-all duration-300 print:hidden max-w-[240px] ${
          isUiHidden ? 'opacity-0 pointer-events-none translate-y-4' : 'opacity-100'
        }`}
      >
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Info className="w-3.5 h-3.5 text-slate-400" />
            <h5 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{t.mapLegend}</h5>
          </div>
          {filterType && (
            <button
              type="button"
              onClick={() => setFilterType(null)}
              className="text-[10px] font-bold text-blue-600 hover:text-blue-700 transition-colors"
            >
              {t.clearFilter}
            </button>
          )}
        </div>
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => setFilterType(filterType === 'Accident' ? null : 'Accident')}
            className={`w-full flex items-center gap-2.5 p-1.5 rounded-lg transition-all text-left group ${
              filterType === 'Accident' ? 'bg-red-50 ring-1 ring-red-200' : 'hover:bg-slate-50'
            }`}
          >
            <div className="w-3.5 h-3.5 rounded-full bg-red-600 flex items-center justify-center text-[8px] text-white font-bold shadow-sm">
              !
            </div>
            <div className="flex flex-col">
              <span className={`text-[11px] font-medium ${filterType === 'Accident' ? 'text-red-700' : 'text-slate-700'}`}>
                {t.recentAccident}
              </span>
              {filterType === 'Accident' && <span className="text-[9px] text-red-500/70 leading-tight">{t.recentCrashes}</span>}
            </div>
          </button>

          <button
            type="button"
            onClick={() => setFilterType(filterType === 'Critical' ? null : 'Critical')}
            className={`w-full flex items-center gap-2.5 p-1.5 rounded-lg transition-all text-left group ${
              filterType === 'Critical' ? 'bg-red-50 ring-1 ring-red-200' : 'hover:bg-slate-50'
            }`}
          >
            <div className="w-3.5 h-3.5 rounded-full bg-red-500"></div>
            <div className="flex flex-col">
              <span className={`text-[11px] font-medium ${filterType === 'Critical' ? 'text-red-700' : 'text-slate-700'}`}>
                {t.critical}
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setFilterType(filterType === 'High' ? null : 'High')}
            className={`w-full flex items-center gap-2.5 p-1.5 rounded-lg transition-all text-left group ${
              filterType === 'High' ? 'bg-orange-50 ring-1 ring-orange-200' : 'hover:bg-slate-50'
            }`}
          >
            <div className="w-3.5 h-3.5 rounded-full bg-orange-500"></div>
            <div className="flex flex-col">
              <span className={`text-[11px] font-medium ${filterType === 'High' ? 'text-orange-700' : 'text-slate-700'}`}>
                {t.high}
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setFilterType(filterType === 'Poor Lighting' ? null : 'Poor Lighting')}
            className={`w-full flex items-center gap-2.5 p-1.5 rounded-lg transition-all text-left group ${
              filterType === 'Poor Lighting' ? 'bg-yellow-50 ring-1 ring-yellow-200' : 'hover:bg-slate-50'
            }`}
          >
            <div className="w-4 h-4 border border-dashed border-yellow-600 bg-yellow-100 rounded-full"></div>
            <div className="flex flex-col">
              <span
                className={`text-[11px] font-medium ${filterType === 'Poor Lighting' ? 'text-yellow-700' : 'text-slate-700'}`}
              >
                {t.poorLighting}
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setFilterType(filterType === 'Sharp Curve' ? null : 'Sharp Curve')}
            className={`w-full flex items-center gap-2.5 p-1.5 rounded-lg transition-all text-left group ${
              filterType === 'Sharp Curve' ? 'bg-slate-100 ring-1 ring-slate-200' : 'hover:bg-slate-50'
            }`}
          >
            <div className="w-4 h-0.5 bg-slate-400"></div>
            <div className="flex flex-col">
              <span className="text-[11px] font-medium text-slate-700">{t.sharpCurve}</span>
              {filterType === 'Sharp Curve' && (
                <span className="text-[9px] text-slate-500 leading-tight">{t.dangerousBends}</span>
              )}
            </div>
          </button>

          <button
            type="button"
            onClick={() => setFilterType(filterType === 'Construction' ? null : 'Construction')}
            className={`w-full flex items-center gap-2.5 p-1.5 rounded-lg transition-all text-left group ${
              filterType === 'Construction' ? 'bg-orange-50 ring-1 ring-orange-200' : 'hover:bg-slate-50'
            }`}
          >
            <div className="w-4 h-4 border-2 border-orange-500 bg-orange-100 rounded-full"></div>
            <div className="flex flex-col">
              <span
                className={`text-[11px] font-medium ${filterType === 'Construction' ? 'text-orange-700' : 'text-slate-700'}`}
              >
                {t.construction}
              </span>
              {filterType === 'Construction' && (
                <span className="text-[9px] text-orange-500 leading-tight">{t.activeRoadwork}</span>
              )}
            </div>
          </button>

          <button
            type="button"
            onClick={() => setFilterType(filterType === 'Slippery' ? null : 'Slippery')}
            className={`w-full flex items-center gap-2.5 p-1.5 rounded-lg transition-all text-left group ${
              filterType === 'Slippery' ? 'bg-indigo-50 ring-1 ring-indigo-200' : 'hover:bg-slate-50'
            }`}
          >
            <div className="w-4 h-4 border border-dashed border-indigo-500 bg-indigo-50 rounded-full"></div>
            <div className="flex flex-col">
              <span className={`text-[11px] font-medium ${filterType === 'Slippery' ? 'text-indigo-700' : 'text-slate-700'}`}>
                {t.slipperyRoad}
              </span>
              {filterType === 'Slippery' && (
                <span className="text-[9px] text-indigo-500 leading-tight">{t.skidHazards}</span>
              )}
            </div>
          </button>

          <button
            type="button"
            onClick={() => setFilterType(filterType === 'Steep' ? null : 'Steep')}
            className={`w-full flex items-center gap-2.5 p-1.5 rounded-lg transition-all text-left group ${
              filterType === 'Steep' ? 'bg-purple-50 ring-1 ring-purple-200' : 'hover:bg-slate-50'
            }`}
          >
            <div className="w-4 h-4 border border-dashed border-purple-500 bg-purple-50 rounded-full"></div>
            <div className="flex flex-col">
              <span className={`text-[11px] font-medium ${filterType === 'Steep' ? 'text-purple-700' : 'text-slate-700'}`}>
                {t.steepSlope}
              </span>
              {filterType === 'Steep' && (
                <span className="text-[9px] text-purple-500 leading-tight">{t.dangerInclines}</span>
              )}
            </div>
          </button>
        </div>
      </div>

      {/* Custom Delete Confirmation Modals */}
      {(deleteConfirmSpot !== null || deleteConfirmAccident !== null) && (
        <div className="absolute inset-0 z-[5000] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-[2px]">
          <div className="bg-white w-full max-w-xs rounded-xl shadow-2xl p-5 border border-slate-200 animate-in fade-in zoom-in duration-200">
            <div className="flex items-center gap-3 text-red-600 mb-3">
              <AlertTriangle className="w-5 h-5" />
              <h3 className="font-bold text-slate-900">{t.removeRecord}</h3>
            </div>
            <p className="text-xs text-slate-500 mb-5 leading-relaxed">{t.removeConfirm}</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setDeleteConfirmSpot(null);
                  setDeleteConfirmAccident(null);
                }}
                className="flex-1 px-3 py-2 text-xs font-medium text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (deleteConfirmSpot !== null) {
                    onDeleteSpot(deleteConfirmSpot);
                    setEditingSpotIndex(null);
                    setEditForm(null);
                    setOpenPopup(null);
                  } else if (deleteConfirmAccident !== null) {
                    onDeleteAccident(deleteConfirmAccident);
                    setOpenPopup(null);
                  }
                  setDeleteConfirmSpot(null);
                  setDeleteConfirmAccident(null);
                }}
                className="flex-1 px-3 py-2 text-xs font-bold text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors shadow-lg shadow-red-100"
              >
                {t.delete}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
