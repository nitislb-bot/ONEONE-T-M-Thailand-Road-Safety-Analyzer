export interface SDXCertification {
  id: string;
  name: string;
  issuer: string;
  issueDate: string; // YYYY-MM-DD
  expiryDate: string; // YYYY-MM-DD
  certificateNumber: string;
  status: 'active' | 'expiring_soon' | 'expired';
}

export interface SDXEmployee {
  id: string;
  employeeCode: string; // e.g. ONE-TM-042 or SDX-042
  company?: string; // e.g. OneOne T&M, SDX Logistics
  badgeNumber?: string; // เลขประจำตัวคนขับ / Driver Badge ID
  fullName: string;
  role: string; // e.g. ผู้ขับขี่รถบรรทุกหนัก OneOne T&M, ผู้ขับขี่รถพ่วง 18 ล้อ, ผู้ขับขี่วัตถุอันตราย HazMat
  department: string;
  phoneNumber: string;
  drivingLicenseType: string; // e.g. ท.4 (ขนส่งวัตถุอันตราย), ท.3 (รถพ่วง/ลากจูง), ท.2 (สาธารณะ)
  drivingLicenseExpiry: string; // YYYY-MM-DD
  certifications: SDXCertification[];
  status: 'active' | 'on_duty' | 'leave' | 'suspended';
  bloodType?: string; // A, B, AB, O (Rh+/-)
  emergencyContact?: string; // ชื่อผู้ติดต่อฉุกเฉิน
  emergencyContactPhone?: string; // เบอร์ติดต่อฉุกเฉิน
  medicalCheckupDate?: string; // YYYY-MM-DD (Fit to drive)
  alcoholTestStatus?: string; // 0.00 mg% (Pass)
  assignedVehiclePlate?: string; // ทะเบียนรถประจำ
  yearsOfExperience?: number; // ประสบการณ์ขับรถ (ปี)
  qhseScore?: number; // คะแนนความปลอดภัย QHSE (0-100)
}

export interface SDXPreTripChecklist {
  vehicleInspected: boolean; // ตรวจเช็กสภาพรถ (ยาง, เบรก, ไฟ, ถังดับเพลิง)
  blackSpotsBriefed: boolean; // บรีฟจุดเสี่ยงและ Black Spots เรียบร้อย
  fitForDutyConfirmed: boolean; // ยืนยันความพร้อมผู้ขับขี่ (พักผ่อนพอ, แอลกอฮอล์ 0%)
  ppeChecked: boolean; // ตรวจสอบอุปกรณ์ PPE (หมวก, เสื้อสะท้อนแสง, รองเท้านิรภัย)
}

export interface SDXDailyTask {
  id: string;
  taskCode: string; // e.g. SDX-TASK-2025-089 or ONE-TASK-2025-101
  title: string;
  workOrderNumber?: string;
  assignedEmployeeId: string;
  assignedEmployeeName: string;
  company?: string; // SDX Logistics or OneOne T&M
  vehiclePlate: string; // e.g. 70-4521 พิษณุโลก
  vehicleType: string; // e.g. 10-Wheel Truck, Tanker, Flatbed, Safety Patrol
  origin: string;
  destination: string;
  waypoints?: string[];
  departureDate: string; // YYYY-MM-DD
  departureTime?: string; // HH:mm
  shift: 'morning' | 'afternoon' | 'night';
  assignedRiskLevel: 'Low' | 'Medium' | 'High' | 'Critical';
  preTripChecklist: SDXPreTripChecklist;
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
  notes?: string;
  createdAt: number;
  updatedAt: number;
}
