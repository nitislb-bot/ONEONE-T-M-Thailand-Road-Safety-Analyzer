import React, { useState, useEffect, useMemo } from 'react';
import { User } from 'firebase/auth';
import {
  ShieldCheck,
  AlertTriangle,
  Award,
  Calendar,
  Truck,
  CheckCircle2,
  Clock,
  UserCheck,
  Plus,
  Search,
  Filter,
  FileCheck,
  AlertOctagon,
  ChevronRight,
  Phone,
  Briefcase,
  Play,
  RotateCcw,
  Sparkles,
  MapPin,
  X,
  HelpCircle,
  Heart,
  Droplet,
  FileText,
  BadgeCheck,
  Zap,
  CheckSquare,
  Square,
  UserPlus,
  BookOpen,
  Pencil,
  Trash2,
  LayoutDashboard,
  Eye,
  Activity
} from 'lucide-react';
import { SDXEmployee, SDXDailyTask, SDXCertification } from '../types/sdx';
import { db, sdxEmployeesCollection, sdxTasksCollection } from '../firebase';
import { onSnapshot, setDoc, doc, updateDoc, deleteDoc, getDocs } from 'firebase/firestore';
import { SafetyAnalysis, JourneySafetyReport } from '../services/geminiService';
import { Locale, translations } from '../i18n';

interface SDXEmployeeManagementProps {
  user: User | null;
  locale: Locale;
  currentAnalysis: SafetyAnalysis | null;
  currentJourneyPlan: JourneySafetyReport | null;
  onSelectRouteForMap?: (origin: string, destination: string) => void;
}

// Company display normalizer so any legacy Firestore records render cleanly under ATC
const isAtcLogisticsCompany = (company?: string) =>
  !company || company === 'ATC Logistics' || company === 'SDX Logistics';

const isAtcFleetCompany = (company?: string) =>
  company === 'ATC Fleet' || company === 'OneOne T&M';

const formatCompanyDisplay = (company?: string) => {
  if (!company || company === 'SDX Logistics') return 'ATC Logistics';
  if (company === 'OneOne T&M') return 'ATC Fleet';
  return company;
};

// Initial default roster featuring ATC Logistics and ATC Fleet drivers
const DEFAULT_EMPLOYEES: SDXEmployee[] = [
  {
    id: 'emp-sdx-001',
    employeeCode: 'ATC-042',
    company: 'ATC Logistics',
    badgeNumber: 'DRV-ATC-0042',
    fullName: 'สมชาย วัฒนพาณิชย์ (Somchai W.)',
    role: 'ผู้ขับขี่รถบรรทุกหนัก ATC (Heavy Truck Driver 10-Wheel)',
    department: 'ATC Logistics Hub พิษณุโลก & ระนอง',
    phoneNumber: '081-456-7890',
    drivingLicenseType: 'ใบอนุญาตขับรถชนิดที่ 2 (ท.2 สาธารณะ)',
    drivingLicenseExpiry: '2026-11-30',
    status: 'on_duty',
    bloodType: 'B+',
    emergencyContact: 'วรรณา วัฒนพาณิชย์ (ภรรยา)',
    emergencyContactPhone: '089-111-2222',
    medicalCheckupDate: '2025-01-10',
    alcoholTestStatus: '0.00 mg% (Pass)',
    assignedVehiclePlate: '70-4521 พิษณุโลก (Hino 500 10-Wheel)',
    yearsOfExperience: 6,
    qhseScore: 98,
    certifications: [
      {
        id: 'cert-sdx-101',
        name: 'Defensive Driving Course (DDC Level 2)',
        issuer: 'ATC QHSE Safety Academy',
        issueDate: '2024-05-10',
        expiryDate: '2026-05-10',
        certificateNumber: 'DDC-2024-ATC-8821',
        status: 'active'
      },
      {
        id: 'cert-sdx-102',
        name: 'Fatigue Management & Journey Risk Prevention',
        issuer: 'ATC Logistics Safety Division',
        issueDate: '2024-06-01',
        expiryDate: '2026-06-01',
        certificateNumber: 'FMG-ATC-2024-042',
        status: 'active'
      },
      {
        id: 'cert-sdx-103',
        name: 'First Aid & Basic Life Support (CPR)',
        issuer: 'สภากาชาดไทย (Thai Red Cross)',
        issueDate: '2024-02-20',
        expiryDate: '2026-02-20',
        certificateNumber: 'FA-2024-0312',
        status: 'active'
      }
    ]
  },
  {
    id: 'emp-sdx-002',
    employeeCode: 'ATC-088',
    company: 'ATC Logistics',
    badgeNumber: 'DRV-ATC-0088',
    fullName: 'พงษ์ศิริ บุญเรือง (Pongsiri B.)',
    role: 'ผู้ขับขี่รถพ่วงขนส่งสินค้าข้ามภาค ATC (Inter-Provincial Trailer Driver 18-Wheel)',
    department: 'ATC Regional Long-Haul Logistics',
    phoneNumber: '084-332-1199',
    drivingLicenseType: 'ใบอนุญาตขับรถชนิดที่ 3 (ท.3 รถพ่วง/ลากจูง)',
    drivingLicenseExpiry: '2027-02-15',
    status: 'active',
    bloodType: 'A+',
    emergencyContact: 'มาลัย บุญเรือง (มารดา)',
    emergencyContactPhone: '081-992-4433',
    medicalCheckupDate: '2025-01-20',
    alcoholTestStatus: '0.00 mg% (Pass)',
    assignedVehiclePlate: '70-6644 พิษณุโลก (Scania G450 18-Wheel Flatbed)',
    yearsOfExperience: 9,
    qhseScore: 99,
    certifications: [
      {
        id: 'cert-sdx-201',
        name: 'Defensive Driving Course (DDC Level 3)',
        issuer: 'ATC QHSE Safety Academy',
        issueDate: '2024-04-10',
        expiryDate: '2026-04-10',
        certificateNumber: 'DDC-2024-ATC-7711',
        status: 'active'
      },
      {
        id: 'cert-sdx-202',
        name: 'Pre-Trip Vehicle Maintenance & Roadworthiness Inspection',
        issuer: 'กรมการขนส่งทางบก (DLT Thailand)',
        issueDate: '2024-03-01',
        expiryDate: '2026-03-01',
        certificateNumber: 'VMI-DLT-2024-088',
        status: 'active'
      },
      {
        id: 'cert-sdx-203',
        name: 'First Aid & Basic Life Support (CPR)',
        issuer: 'สภากาชาดไทย (Thai Red Cross)',
        issueDate: '2024-01-15',
        expiryDate: '2026-01-15',
        certificateNumber: 'FA-2024-0118',
        status: 'active'
      }
    ]
  },
  {
    id: 'emp-sdx-003',
    employeeCode: 'ATC-112',
    company: 'ATC Logistics',
    badgeNumber: 'HAZ-ATC-0112',
    fullName: 'เกรียงไกร เจริญผล (Kriengkrai C.)',
    role: 'ผู้ขับขี่ขนส่งวัตถุอันตรายและเคมีภัณฑ์ ATC (HazMat Tanker Specialist)',
    department: 'ATC Dangerous Goods & Chemical Logistics',
    phoneNumber: '087-551-7890',
    drivingLicenseType: 'ใบอนุญาตขับรถชนิดที่ 4 (ท.4 วัตถุอันตราย)',
    drivingLicenseExpiry: '2026-09-18',
    status: 'active',
    bloodType: 'O+',
    emergencyContact: 'พัชรี เจริญผล (ภรรยา)',
    emergencyContactPhone: '086-778-9900',
    medicalCheckupDate: '2025-02-05',
    alcoholTestStatus: '0.00 mg% (Pass)',
    assignedVehiclePlate: '71-5509 พิษณุโลก (Volvo FM Hazmat Tanker)',
    yearsOfExperience: 11,
    qhseScore: 100,
    certifications: [
      {
        id: 'cert-sdx-301',
        name: 'Defensive Driving Course (DDC Level 3)',
        issuer: 'ATC QHSE Safety Academy',
        issueDate: '2024-03-15',
        expiryDate: '2026-03-15',
        certificateNumber: 'DDC-2024-ATC-9902',
        status: 'active'
      },
      {
        id: 'cert-sdx-302',
        name: 'Hazardous Materials Transport (ท.4 / ADR)',
        issuer: 'กรมการขนส่งทางบก (DLT Thailand)',
        issueDate: '2023-11-20',
        expiryDate: '2025-11-20',
        certificateNumber: 'HAZ-TH-88204',
        status: 'expiring_soon'
      },
      {
        id: 'cert-sdx-303',
        name: 'Chemical Spill Response & Emergency Containment',
        issuer: 'ATC Safety & Environmental Division',
        issueDate: '2024-05-18',
        expiryDate: '2026-05-18',
        certificateNumber: 'SPILL-ATC-2024-112',
        status: 'active'
      }
    ]
  },
  {
    id: 'emp-sdx-004',
    employeeCode: 'ATC-015',
    company: 'ATC Logistics',
    badgeNumber: 'SUP-ATC-0015',
    fullName: 'อนุรักษ์ มณีโชติ (Anurak M.)',
    role: 'หัวหน้างานความปลอดภัยและจัดรถ ATC (QHSE Safety & Dispatch Supervisor)',
    department: 'ATC QHSE Control & Dispatch Center',
    phoneNumber: '081-332-4411',
    drivingLicenseType: 'ใบอนุญาตขับรถชนิดที่ 2 (ท.2 สาธารณะ)',
    drivingLicenseExpiry: '2026-12-31',
    status: 'active',
    bloodType: 'B+',
    emergencyContact: 'วิภา มณีโชติ (พี่สาว)',
    emergencyContactPhone: '089-223-3344',
    medicalCheckupDate: '2025-01-12',
    alcoholTestStatus: '0.00 mg% (Pass)',
    assignedVehiclePlate: 'ผพ-4431 พิษณุโลก (Toyota Hilux Revo Dispatch Unit)',
    yearsOfExperience: 8,
    qhseScore: 98,
    certifications: [
      {
        id: 'cert-sdx-401',
        name: 'DDC Lead Safety Assessor & Route Auditor',
        issuer: 'ATC QHSE Safety Academy',
        issueDate: '2024-02-10',
        expiryDate: '2026-02-10',
        certificateNumber: 'AUD-ATC-2024-015',
        status: 'active'
      },
      {
        id: 'cert-sdx-402',
        name: 'ThaiRSC Road Safety & Black Spot Investigation',
        issuer: 'Thai Road Safety Collaboration (ThaiRSC)',
        issueDate: '2023-09-01',
        expiryDate: '2025-09-01',
        certificateNumber: 'RSC-2023-TH-119',
        status: 'expiring_soon'
      },
      {
        id: 'cert-sdx-403',
        name: 'First Aid & CPR Instructor',
        issuer: 'สภากาชาดไทย (Thai Red Cross)',
        issueDate: '2024-06-20',
        expiryDate: '2026-06-20',
        certificateNumber: 'FA-INS-2024-015',
        status: 'active'
      }
    ]
  },
  {
    id: 'emp-one-101',
    employeeCode: 'ATC-FL-101',
    company: 'ATC Fleet',
    badgeNumber: 'DRV-ATC-0101',
    fullName: 'นพพร กลิ่นสุคนธ์ (Nopporn K.)',
    role: 'ผู้ขับขี่รถพ่วง 18 ล้อ ATC Fleet (Trailer Driver)',
    department: 'ATC Fleet Operations พิษณุโลก',
    phoneNumber: '081-998-3344',
    drivingLicenseType: 'ใบอนุญาตขับรถชนิดที่ 3 (ท.3 รถพ่วง/ลากจูง)',
    drivingLicenseExpiry: '2026-10-31',
    status: 'active',
    bloodType: 'B+',
    emergencyContact: 'สุมล กลิ่นสุคนธ์ (ภรรยา)',
    emergencyContactPhone: '089-555-1234',
    medicalCheckupDate: '2025-01-15',
    alcoholTestStatus: '0.00 mg% (Pass)',
    assignedVehiclePlate: '70-9821 พิษณุโลก (Scania R410 18-Wheel)',
    yearsOfExperience: 8,
    qhseScore: 98,
    certifications: [
      {
        id: 'cert-101-1',
        name: 'Defensive Driving Course (DDC Level 3)',
        issuer: 'ATC QHSE Safety Academy',
        issueDate: '2024-05-10',
        expiryDate: '2026-05-10',
        certificateNumber: 'DDC-2024-ATC-8821',
        status: 'active'
      },
      {
        id: 'cert-101-2',
        name: 'Fatigue Management & Journey Risk Prevention',
        issuer: 'ATC QHSE Safety Academy',
        issueDate: '2024-06-01',
        expiryDate: '2026-06-01',
        certificateNumber: 'FMG-ATC-2024-101',
        status: 'active'
      },
      {
        id: 'cert-101-3',
        name: 'First Aid & Basic Life Support (CPR)',
        issuer: 'สภากาชาดไทย (Thai Red Cross)',
        issueDate: '2024-02-20',
        expiryDate: '2026-02-20',
        certificateNumber: 'FA-2024-0312',
        status: 'active'
      }
    ]
  },
  {
    id: 'emp-one-204',
    employeeCode: 'ATC-FL-204',
    company: 'ATC Fleet',
    badgeNumber: 'DRV-ATC-0204',
    fullName: 'ชัชวาล วัฒนา (Chatchawan W.)',
    role: 'ผู้ขับขี่รถบรรทุกวัตถุอันตราย ATC Fleet (HazMat Tanker)',
    department: 'ATC Fleet Dangerous Goods Logistics',
    phoneNumber: '086-442-1987',
    drivingLicenseType: 'ใบอนุญาตขับรถชนิดที่ 4 (ท.4 วัตถุอันตราย)',
    drivingLicenseExpiry: '2026-08-20',
    status: 'on_duty',
    bloodType: 'O+',
    emergencyContact: 'สุรางค์ วัฒนา (มารดา)',
    emergencyContactPhone: '081-776-9022',
    medicalCheckupDate: '2025-02-01',
    alcoholTestStatus: '0.00 mg% (Pass)',
    assignedVehiclePlate: '71-3320 พิษณุโลก (Volvo FM Hazmat Tanker)',
    yearsOfExperience: 12,
    qhseScore: 100,
    certifications: [
      {
        id: 'cert-204-1',
        name: 'Defensive Driving Course (DDC Level 3)',
        issuer: 'ATC QHSE Safety Academy',
        issueDate: '2024-03-12',
        expiryDate: '2026-03-12',
        certificateNumber: 'DDC-2024-ATC-7719',
        status: 'active'
      },
      {
        id: 'cert-204-2',
        name: 'Hazardous Materials Transport (ท.4 / ADR)',
        issuer: 'กรมการขนส่งทางบก (DLT Thailand)',
        issueDate: '2023-11-15',
        expiryDate: '2025-11-15',
        certificateNumber: 'HAZ-TH-99410',
        status: 'expiring_soon'
      },
      {
        id: 'cert-204-3',
        name: 'Chemical Spill Response & Emergency Control',
        issuer: 'ATC QHSE Safety Academy',
        issueDate: '2024-04-18',
        expiryDate: '2026-04-18',
        certificateNumber: 'SPILL-2024-099',
        status: 'active'
      }
    ]
  },
  {
    id: 'emp-one-088',
    employeeCode: 'ATC-FL-088',
    company: 'ATC Fleet',
    badgeNumber: 'DRV-ATC-0088',
    fullName: 'ณัฐพงษ์ แก้วมณี (Natthapong K.)',
    role: 'เจ้าหน้าที่ขับขี่รถตรวจการณ์ความปลอดภัย (Safety Escort Patrol)',
    department: 'ATC QHSE Response Unit',
    phoneNumber: '089-223-4455',
    drivingLicenseType: 'ใบอนุญาตขับรถชนิดที่ 2 (ท.2 สาธารณะ)',
    drivingLicenseExpiry: '2025-05-10',
    status: 'active',
    bloodType: 'A+',
    emergencyContact: 'กมลทิพย์ แก้วมณี (พี่สาว)',
    emergencyContactPhone: '082-999-8877',
    medicalCheckupDate: '2025-01-20',
    alcoholTestStatus: '0.00 mg% (Pass)',
    assignedVehiclePlate: 'บห-8920 พิษณุโลก (Toyota Hilux Revo Safety Patrol)',
    yearsOfExperience: 5,
    qhseScore: 96,
    certifications: [
      {
        id: 'cert-301',
        name: 'Emergency Response & Accident Scene Management',
        issuer: 'มูลนิธิกู้ภัยร่วมใจ & THAIRSC',
        issueDate: '2023-03-01',
        expiryDate: '2025-03-01',
        certificateNumber: 'ERM-2023-559',
        status: 'expired'
      },
      {
        id: 'cert-302',
        name: 'Defensive Driving Course (DDC Level 3)',
        issuer: 'ATC QHSE Safety Academy',
        issueDate: '2024-06-15',
        expiryDate: '2026-06-15',
        certificateNumber: 'DDC-2024-TH-9022',
        status: 'active'
      }
    ]
  }
];

const DEFAULT_TASKS: SDXDailyTask[] = [
  {
    id: 'task-sdx-101',
    taskCode: 'ATC-TASK-2025-201',
    title: 'ภารกิจ ATC Logistics: ขนส่งสินค้า The Galla Hotel ➔ ท่าเรือแหลมเงิน ระนอง (16.5 กม.)',
    workOrderNumber: 'ATC-WO-2025-0881',
    assignedEmployeeId: 'emp-sdx-001',
    assignedEmployeeName: 'สมชาย วัฒนพาณิชย์ (ATC-042)',
    company: 'ATC Logistics',
    vehiclePlate: '70-4521 พิษณุโลก (Hino 500 10-Wheel)',
    vehicleType: '10-Wheel Truck',
    origin: 'The Galla Hotel, ตลาดล่าง บางนอน เมืองระนอง',
    destination: 'ท่าเรือพาณิชย์แหลมเงิน (Haimruangngern Seaport, ปากน้ำ ระนอง)',
    waypoints: ['Tinidee Inn Ranong', 'หน้าร้านขายยาฟาสซิโน (ข้าง รพ.ระนอง)', 'โรตีซอฟา'],
    departureDate: new Date().toISOString().split('T')[0],
    departureTime: '08:30',
    shift: 'morning',
    assignedRiskLevel: 'High',
    preTripChecklist: {
      vehicleInspected: true,
      blackSpotsBriefed: true,
      fitForDutyConfirmed: true,
      ppeChecked: true
    },
    status: 'in_progress',
    notes: 'เส้นทางภูเขาโค้งลาดชันผ่านเมืองระนองและชุมชนท่าเรือปากน้ำ ระวังรถจักรยานยนต์และรถบรรทุกประมง ใช้เกียร์ต่ำและจำกัดความเร็ว 50 กม./ชม.',
    createdAt: Date.now() - 3600000 * 2,
    updatedAt: Date.now() - 3600000 * 1
  },
  {
    id: 'task-sdx-102',
    taskCode: 'ATC-TASK-2025-202',
    title: 'ภารกิจ ATC Logistics: ขนส่งเคมีภัณฑ์และวัตถุดิบหล่อลื่น ATC ไปยังคลังทวีสินค้า ระนอง',
    workOrderNumber: 'ATC-WO-2025-0882',
    assignedEmployeeId: 'emp-sdx-003',
    assignedEmployeeName: 'เกรียงไกร เจริญผล (ATC-112)',
    company: 'ATC Logistics',
    vehiclePlate: '71-5509 พิษณุโลก (Volvo FM Hazmat Tanker)',
    vehicleType: 'Chemical Tanker',
    origin: 'คลังศูนย์ ATC Logistics พิษณุโลก',
    destination: 'จุดกระจายสินค้า ทวีสินค้า ระนอง (ทางหลวงสายหลัก ทล.4)',
    waypoints: ['ทางแยกเลี่ยงเมือง', 'จุดพักรถทับสะแก'],
    departureDate: new Date().toISOString().split('T')[0],
    departureTime: '13:00',
    shift: 'afternoon',
    assignedRiskLevel: 'High',
    preTripChecklist: {
      vehicleInspected: true,
      blackSpotsBriefed: true,
      fitForDutyConfirmed: true,
      ppeChecked: true
    },
    status: 'scheduled',
    notes: 'ปฏิบัติตามมาตรฐานขนส่งวัตถุอันตราย ท.4 และกฎหมาย ADR อย่างเคร่งครัด ตรวจสายดินและระบบตัดไฟก่อนออกรถ',
    createdAt: Date.now() - 3600000 * 1,
    updatedAt: Date.now() - 3600000 * 1
  },
  {
    id: 'task-sdx-001',
    taskCode: 'ATC-FL-TASK-2025-101',
    title: 'ขนส่งวัสดุภัณฑ์ ATC Fleet พิษณุโลก - สุโขทัย (เส้นทาง ทล.12)',
    workOrderNumber: 'ATC-WO-2025-0914',
    assignedEmployeeId: 'emp-one-101',
    assignedEmployeeName: 'นพพร กลิ่นสุคนธ์ (ATC-FL-101)',
    company: 'ATC Fleet',
    vehiclePlate: '70-9821 พิษณุโลก (Scania R410 18-Wheel)',
    vehicleType: '18-Wheel Trailer',
    origin: 'พิษณุโลก (คลังสินค้าหลัก เมืองพิษณุโลก)',
    destination: 'สุโขทัย (ศูนย์กระจายสินค้า เมืองสุโขทัย)',
    waypoints: ['แยกอินโดจีน', 'แยกบ้านคลอง', 'กงไกรลาศ'],
    departureDate: new Date().toISOString().split('T')[0],
    departureTime: '08:30',
    shift: 'morning',
    assignedRiskLevel: 'High',
    preTripChecklist: {
      vehicleInspected: true,
      blackSpotsBriefed: true,
      fitForDutyConfirmed: true,
      ppeChecked: true
    },
    status: 'completed',
    notes: 'ระวังจุดกลับรถ กม.14 และคอสะพานแม่น้ำยม สภาพอากาศมีหมอกบางตอนเช้า ตรวจสอบระบบล็อกหางพ่วงอย่างเคร่งครัด',
    createdAt: Date.now() - 3600000 * 5,
    updatedAt: Date.now() - 3600000 * 2
  },
  {
    id: 'task-sdx-002',
    taskCode: 'ATC-FL-TASK-2025-102',
    title: 'วิ่งตรวจการณ์ความปลอดภัยเส้นทาง ATC Fleet เลี่ยงเมืองพิษณุโลก',
    workOrderNumber: 'ATC-WO-2025-0915',
    assignedEmployeeId: 'emp-one-088',
    assignedEmployeeName: 'ณัฐพงษ์ แก้วมณี (ATC-FL-088)',
    company: 'ATC Fleet',
    vehiclePlate: 'บห-8920 พิษณุโลก (Toyota Hilux Revo Escort)',
    vehicleType: 'Safety Patrol',
    origin: 'สถานีบริการเลี่ยงเมือง ตะวันออก',
    destination: 'แยกหนองอ้อ เลี่ยงเมือง ตะวันตก',
    waypoints: ['แยกเรือนแพ', 'แยกโคกช้าง'],
    departureDate: new Date().toISOString().split('T')[0],
    departureTime: '13:00',
    shift: 'afternoon',
    assignedRiskLevel: 'Medium',
    preTripChecklist: {
      vehicleInspected: true,
      blackSpotsBriefed: true,
      fitForDutyConfirmed: true,
      ppeChecked: true
    },
    status: 'scheduled',
    notes: 'ตรวจเช็กจุดติดตั้งป้ายเตือนชั่วคราวและเฝ้าระวังรถตัดหน้า',
    createdAt: Date.now() - 3600000 * 1,
    updatedAt: Date.now() - 3600000 * 1
  }
];

export const SDXEmployeeManagement: React.FC<SDXEmployeeManagementProps> = ({
  user,
  locale,
  currentAnalysis,
  currentJourneyPlan
}) => {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'certifications' | 'tasks'>('dashboard');
  const [employees, setEmployees] = useState<SDXEmployee[]>(() => {
    const saved = localStorage.getItem('atc_employees_cache_v1');
    return saved ? JSON.parse(saved) : DEFAULT_EMPLOYEES;
  });
  const [tasks, setTasks] = useState<SDXDailyTask[]>(() => {
    const saved = localStorage.getItem('atc_tasks_cache_v1');
    return saved ? JSON.parse(saved) : DEFAULT_TASKS;
  });

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'expiring_soon' | 'expired'>('all');
  const [companyFilter, setCompanyFilter] = useState<'all' | 'ATC Logistics' | 'ATC Fleet'>('all');
  const [taskStatusFilter, setTaskStatusFilter] = useState<'all' | 'scheduled' | 'in_progress' | 'completed'>('all');
  const [taskCompanyFilter, setTaskCompanyFilter] = useState<'all' | 'ATC Logistics' | 'ATC Fleet'>('all');
  const [selectedDashboardDriverId, setSelectedDashboardDriverId] = useState<string>(() => {
    const saved = localStorage.getItem('atc_employees_cache_v1');
    const list: SDXEmployee[] = saved ? JSON.parse(saved) : DEFAULT_EMPLOYEES;
    return list[0]?.id || '';
  });

  // Modal states
  const [showAddEmployeeModal, setShowAddEmployeeModal] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<SDXEmployee | null>(null);
  const [employeeToDelete, setEmployeeToDelete] = useState<SDXEmployee | null>(null);
  const [taskToDelete, setTaskToDelete] = useState<SDXDailyTask | null>(null);
  const [showAddCertModal, setShowAddCertModal] = useState(false);
  const [selectedEmployeeForCert, setSelectedEmployeeForCert] = useState<SDXEmployee | null>(null);
  const [showCreateTaskModal, setShowCreateTaskModal] = useState(false);
  const [showRequirementsGuide, setShowRequirementsGuide] = useState(false);

  // Form states for add/edit employee
  const [newEmpCompany, setNewEmpCompany] = useState<'ATC Logistics' | 'ATC Fleet'>('ATC Logistics');
  const [newEmpCode, setNewEmpCode] = useState('ATC-');
  const [newEmpBadgeNumber, setNewEmpBadgeNumber] = useState('');
  const [newEmpName, setNewEmpName] = useState('');
  const [newEmpRole, setNewEmpRole] = useState('ผู้ขับขี่รถบรรทุกหนัก 10 ล้อ ATC (Heavy Truck Driver)');
  const [newEmpDept, setNewEmpDept] = useState('ATC Regional Logistics Hub พิษณุโลก & ระนอง');
  const [newEmpPhone, setNewEmpPhone] = useState('');
  const [newEmpBloodType, setNewEmpBloodType] = useState('B+');
  const [newEmpEmergencyName, setNewEmpEmergencyName] = useState('');
  const [newEmpEmergencyPhone, setNewEmpEmergencyPhone] = useState('');
  const [newEmpLicenseType, setNewEmpLicenseType] = useState('ใบอนุญาตขับรถชนิดที่ 2 (ท.2 สาธารณะ)');
  const [newEmpLicenseExpiry, setNewEmpLicenseExpiry] = useState(() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() + 2);
    return d.toISOString().split('T')[0];
  });
  const [newEmpMedicalDate, setNewEmpMedicalDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [newEmpAlcoholPass, setNewEmpAlcoholPass] = useState(true);
  const [newEmpVehiclePlate, setNewEmpVehiclePlate] = useState('70-4521 พิษณุโลก');
  const [newEmpYearsExp, setNewEmpYearsExp] = useState(6);
  const [newEmpStatus, setNewEmpStatus] = useState<SDXEmployee['status']>('active');
  const [newEmpQhseScore, setNewEmpQhseScore] = useState(98);

  // Checklist for initial certs during employee creation
  const [includeDDC, setIncludeDDC] = useState(true);
  const [includeFatigue, setIncludeFatigue] = useState(true);
  const [includeFirstAid, setIncludeFirstAid] = useState(true);
  const [includeHazMat, setIncludeHazMat] = useState(false);

  // Form states for new certification modal
  const [newCertName, setNewCertName] = useState('Defensive Driving Course (DDC Level 3)');
  const [newCertIssuer, setNewCertIssuer] = useState('ATC QHSE Safety Academy');
  const [newCertNumber, setNewCertNumber] = useState('');
  const [newCertIssueDate, setNewCertIssueDate] = useState('');
  const [newCertExpiryDate, setNewCertExpiryDate] = useState('');

  // Form states for new task assignment
  const [taskCompany, setTaskCompany] = useState<'ATC Logistics' | 'ATC Fleet'>('ATC Logistics');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskWorkOrder, setTaskWorkOrder] = useState('');
  const [taskAssignedEmpId, setTaskAssignedEmpId] = useState('');
  const [taskVehiclePlate, setTaskVehiclePlate] = useState('');
  const [taskVehicleType, setTaskVehicleType] = useState('10-Wheel Truck');
  const [taskOrigin, setTaskOrigin] = useState('');
  const [taskDest, setTaskDest] = useState('');
  const [taskShift, setTaskShift] = useState<'morning' | 'afternoon' | 'night'>('morning');
  const [taskDepartureTime, setTaskDepartureTime] = useState('08:00');
  const [taskRiskLevel, setTaskRiskLevel] = useState<'Low' | 'Medium' | 'High' | 'Critical'>('High');
  const [taskNotes, setTaskNotes] = useState('');

  const hasLoadedFirestoreEmpRef = React.useRef(false);
  const hasLoadedFirestoreTasksRef = React.useRef(false);

  // Sync to localStorage
  useEffect(() => {
    localStorage.setItem('atc_employees_cache_v1', JSON.stringify(employees));
    if (employees.length > 0 && !employees.some((e) => e.id === selectedDashboardDriverId)) {
      setSelectedDashboardDriverId(employees[0].id);
    } else if (employees.length === 0 && selectedDashboardDriverId) {
      setSelectedDashboardDriverId('');
    }
  }, [employees, selectedDashboardDriverId]);

  useEffect(() => {
    localStorage.setItem('atc_tasks_cache_v1', JSON.stringify(tasks));
  }, [tasks]);

  const handleResetToDefaults = () => {
    setEmployees(DEFAULT_EMPLOYEES);
    setTasks(DEFAULT_TASKS);
    setSelectedDashboardDriverId(DEFAULT_EMPLOYEES[0]?.id || '');
    localStorage.setItem('atc_employees_cache_v1', JSON.stringify(DEFAULT_EMPLOYEES));
    localStorage.setItem('atc_tasks_cache_v1', JSON.stringify(DEFAULT_TASKS));
  };

  // Firestore synchronization if user is authenticated
  useEffect(() => {
    if (!user) return;

    const unsubEmp = onSnapshot(sdxEmployeesCollection, (snapshot) => {
      if (!snapshot.empty) {
        hasLoadedFirestoreEmpRef.current = true;
        const loaded = snapshot.docs.map(d => ({ id: d.id, ...d.data() })) as SDXEmployee[];
        setEmployees(loaded);
      } else if (hasLoadedFirestoreEmpRef.current) {
        setEmployees([]);
      }
    }, (err) => console.warn('Firestore ATC Employee Sync error:', err));

    const unsubTasks = onSnapshot(sdxTasksCollection, (snapshot) => {
      if (!snapshot.empty) {
        hasLoadedFirestoreTasksRef.current = true;
        const loaded = snapshot.docs.map(d => ({ id: d.id, ...d.data() })) as SDXDailyTask[];
        setTasks(loaded);
      } else if (hasLoadedFirestoreTasksRef.current) {
        setTasks([]);
      }
    }, (err) => console.warn('Firestore ATC Tasks Sync error:', err));

    return () => {
      unsubEmp();
      unsubTasks();
    };
  }, [user]);

  // Certification expiration statistics
  const certStats = useMemo(() => {
    let totalCerts = 0;
    let activeCerts = 0;
    let expiringSoonCerts = 0;
    let expiredCerts = 0;

    employees.forEach(emp => {
      emp.certifications.forEach(cert => {
        totalCerts++;
        const expDate = new Date(cert.expiryDate).getTime();
        const now = Date.now();
        const daysRemaining = (expDate - now) / (1000 * 60 * 60 * 24);

        if (daysRemaining < 0) {
          expiredCerts++;
        } else if (daysRemaining <= 30) {
          expiringSoonCerts++;
        } else {
          activeCerts++;
        }
      });
    });

    return { totalCerts, activeCerts, expiringSoonCerts, expiredCerts };
  }, [employees]);

  // Filtered employees
  const filteredEmployees = useMemo(() => {
    return employees.filter(emp => {
      const matchSearch =
        emp.fullName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        emp.employeeCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
        emp.role.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (emp.company && emp.company.toLowerCase().includes(searchTerm.toLowerCase()));

      if (!matchSearch) return false;

      if (companyFilter === 'ATC Logistics' && !isAtcLogisticsCompany(emp.company)) return false;
      if (companyFilter === 'ATC Fleet' && !isAtcFleetCompany(emp.company)) return false;

      if (statusFilter === 'all') return true;

      const hasMatchingCert = emp.certifications.some(c => {
        const expDate = new Date(c.expiryDate).getTime();
        const days = (expDate - Date.now()) / (1000 * 60 * 60 * 24);
        if (statusFilter === 'expired') return days < 0;
        if (statusFilter === 'expiring_soon') return days >= 0 && days <= 30;
        if (statusFilter === 'active') return days > 30;
        return true;
      });

      return hasMatchingCert;
    });
  }, [employees, searchTerm, statusFilter, companyFilter]);

  // Filtered tasks
  const filteredTasks = useMemo(() => {
    return tasks.filter(task => {
      if (taskStatusFilter !== 'all' && task.status !== taskStatusFilter) return false;
      if (taskCompanyFilter === 'ATC Logistics' && !isAtcLogisticsCompany(task.company)) return false;
      if (taskCompanyFilter === 'ATC Fleet' && !isAtcFleetCompany(task.company)) return false;
      return true;
    });
  }, [tasks, taskStatusFilter, taskCompanyFilter]);

  // ATC Logistics & ATC Fleet Template Quick Applicator
  const applyTemplate = (templateKey: 'sdx-heavy' | 'sdx-trailer' | 'sdx-hazmat' | 'sdx-supervisor' | 'trailer' | 'hazmat' | 'heavy' | 'patrol') => {
    if (templateKey === 'sdx-heavy') {
      setNewEmpCompany('ATC Logistics');
      setNewEmpCode(`ATC-${Math.floor(100 + Math.random() * 899)}`);
      setNewEmpBadgeNumber(`DRV-ATC-${Math.floor(1000 + Math.random() * 9000)}`);
      setNewEmpRole('ผู้ขับขี่รถบรรทุกหนัก 10 ล้อ ATC (Heavy Truck Driver 10-Wheel)');
      setNewEmpDept('ATC Regional Logistics Hub พิษณุโลก & ระนอง');
      setNewEmpLicenseType('ใบอนุญาตขับรถชนิดที่ 2 (ท.2 สาธารณะ)');
      setNewEmpBloodType('B+');
      setNewEmpVehiclePlate('70-XXXX พิษณุโลก (Hino 500 10-Wheel)');
      setNewEmpYearsExp(6);
      setIncludeDDC(true);
      setIncludeFatigue(true);
      setIncludeFirstAid(true);
      setIncludeHazMat(false);
    } else if (templateKey === 'sdx-trailer') {
      setNewEmpCompany('ATC Logistics');
      setNewEmpCode(`ATC-${Math.floor(100 + Math.random() * 899)}`);
      setNewEmpBadgeNumber(`DRV-ATC-${Math.floor(1000 + Math.random() * 9000)}`);
      setNewEmpRole('ผู้ขับขี่รถพ่วง 18 ล้อขนส่งตู้สินค้า ATC (Inter-Provincial Trailer)');
      setNewEmpDept('ATC Long-Haul Logistics Operations');
      setNewEmpLicenseType('ใบอนุญาตขับรถชนิดที่ 3 (ท.3 รถพ่วง/ลากจูง)');
      setNewEmpBloodType('A+');
      setNewEmpVehiclePlate('70-XXXX พิษณุโลก (Scania G450 18-Wheel)');
      setNewEmpYearsExp(8);
      setIncludeDDC(true);
      setIncludeFatigue(true);
      setIncludeFirstAid(true);
      setIncludeHazMat(false);
    } else if (templateKey === 'sdx-hazmat') {
      setNewEmpCompany('ATC Logistics');
      setNewEmpCode(`ATC-HAZ-${Math.floor(100 + Math.random() * 899)}`);
      setNewEmpBadgeNumber(`HAZ-ATC-${Math.floor(1000 + Math.random() * 9000)}`);
      setNewEmpRole('ผู้ขับขี่ขนส่งวัตถุอันตรายและสารเคมี ATC (HazMat Tanker Specialist)');
      setNewEmpDept('ATC Dangerous Goods Logistics');
      setNewEmpLicenseType('ใบอนุญาตขับรถชนิดที่ 4 (ท.4 วัตถุอันตราย)');
      setNewEmpBloodType('O+');
      setNewEmpVehiclePlate('71-XXXX พิษณุโลก (Volvo Hazmat Tanker)');
      setNewEmpYearsExp(10);
      setIncludeDDC(true);
      setIncludeFatigue(true);
      setIncludeFirstAid(true);
      setIncludeHazMat(true);
    } else if (templateKey === 'sdx-supervisor') {
      setNewEmpCompany('ATC Logistics');
      setNewEmpCode(`ATC-SUP-${Math.floor(10 + Math.random() * 89)}`);
      setNewEmpBadgeNumber(`SUP-ATC-${Math.floor(1000 + Math.random() * 9000)}`);
      setNewEmpRole('หัวหน้างานความปลอดภัยและจัดรถ ATC (QHSE Safety & Dispatch Supervisor)');
      setNewEmpDept('ATC QHSE Control & Dispatch Center');
      setNewEmpLicenseType('ใบอนุญาตขับรถชนิดที่ 2 (ท.2 สาธารณะ)');
      setNewEmpBloodType('B+');
      setNewEmpVehiclePlate('ผพ-XXXX พิษณุโลก (Safety Dispatch Unit)');
      setNewEmpYearsExp(8);
      setIncludeDDC(true);
      setIncludeFatigue(true);
      setIncludeFirstAid(true);
      setIncludeHazMat(false);
    } else if (templateKey === 'trailer') {
      setNewEmpCompany('ATC Fleet');
      setNewEmpCode(`ATC-FL-${Math.floor(100 + Math.random() * 899)}`);
      setNewEmpBadgeNumber(`DRV-ATC-${Math.floor(1000 + Math.random() * 9000)}`);
      setNewEmpRole('ผู้ขับขี่รถพ่วง 18 ล้อ ATC Fleet (Trailer Driver)');
      setNewEmpDept('ATC Fleet Operations พิษณุโลก');
      setNewEmpLicenseType('ใบอนุญาตขับรถชนิดที่ 3 (ท.3 รถพ่วง/ลากจูง)');
      setNewEmpBloodType('B+');
      setNewEmpVehiclePlate('70-XXXX พิษณุโลก (18-Wheel Flatbed)');
      setNewEmpYearsExp(7);
      setIncludeDDC(true);
      setIncludeFatigue(true);
      setIncludeFirstAid(true);
      setIncludeHazMat(false);
    } else if (templateKey === 'hazmat') {
      setNewEmpCompany('ATC Fleet');
      setNewEmpCode(`ATC-FL-${Math.floor(200 + Math.random() * 799)}`);
      setNewEmpBadgeNumber(`HAZ-ATC-${Math.floor(1000 + Math.random() * 9000)}`);
      setNewEmpRole('ผู้ขับขี่รถบรรทุกวัตถุอันตราย ATC Fleet (HazMat Tanker)');
      setNewEmpDept('ATC Fleet Dangerous Goods Transport');
      setNewEmpLicenseType('ใบอนุญาตขับรถชนิดที่ 4 (ท.4 วัตถุอันตราย)');
      setNewEmpBloodType('O+');
      setNewEmpVehiclePlate('71-XXXX พิษณุโลก (Chemical/Fuel Tanker)');
      setNewEmpYearsExp(10);
      setIncludeDDC(true);
      setIncludeFatigue(true);
      setIncludeFirstAid(true);
      setIncludeHazMat(true);
    } else if (templateKey === 'heavy') {
      setNewEmpCompany('ATC Fleet');
      setNewEmpCode(`ATC-FL-${Math.floor(300 + Math.random() * 699)}`);
      setNewEmpBadgeNumber(`DRV-ATC-${Math.floor(1000 + Math.random() * 9000)}`);
      setNewEmpRole('ผู้ขับขี่รถบรรทุกหนัก 10 ล้อ ATC Fleet (Heavy Truck Driver)');
      setNewEmpDept('ATC Fleet Distribution Hub');
      setNewEmpLicenseType('ใบอนุญาตขับรถชนิดที่ 2 (ท.2 สาธารณะ)');
      setNewEmpBloodType('A+');
      setNewEmpVehiclePlate('70-XXXX (10-Wheel Truck)');
      setNewEmpYearsExp(5);
      setIncludeDDC(true);
      setIncludeFatigue(true);
      setIncludeFirstAid(true);
      setIncludeHazMat(false);
    } else if (templateKey === 'patrol') {
      setNewEmpCompany('ATC Fleet');
      setNewEmpCode(`ATC-FL-0${Math.floor(10 + Math.random() * 89)}`);
      setNewEmpBadgeNumber(`ESC-ATC-${Math.floor(100 + Math.random() * 900)}`);
      setNewEmpRole('เจ้าหน้าที่ขับขี่รถตรวจการณ์ความปลอดภัย (Safety Escort Patrol)');
      setNewEmpDept('ATC QHSE Response Unit');
      setNewEmpLicenseType('ใบอนุญาตขับรถชนิดที่ 2 (ท.2 สาธารณะ)');
      setNewEmpBloodType('O+');
      setNewEmpVehiclePlate('บห-XXXX พิษณุโลก (Safety Patrol)');
      setNewEmpYearsExp(4);
      setIncludeDDC(true);
      setIncludeFatigue(true);
      setIncludeFirstAid(true);
      setIncludeHazMat(false);
    }
  };

  // Quick fill task from current analysis or journey
  const pullFromCurrentContext = () => {
    if (currentJourneyPlan) {
      setTaskOrigin(currentJourneyPlan.origin);
      setTaskDest(currentJourneyPlan.destination);
      setTaskTitle(`ภารกิจ ATC Logistics: ${currentJourneyPlan.origin} ➔ ${currentJourneyPlan.destination}`);
      setTaskRiskLevel(
        currentJourneyPlan.overallSafetyRating === 'High Risk' ? 'High' :
        currentJourneyPlan.overallSafetyRating === 'Caution' ? 'Medium' : 'Low'
      );
      setTaskNotes(currentJourneyPlan.adviseForDriver ? currentJourneyPlan.adviseForDriver.slice(0, 200) : '');
      const defaultEmp = employees.find(e => isAtcLogisticsCompany(e.company));
      if (defaultEmp && !taskAssignedEmpId) {
        setTaskAssignedEmpId(defaultEmp.id);
        if (defaultEmp.assignedVehiclePlate) setTaskVehiclePlate(defaultEmp.assignedVehiclePlate);
      }
    } else if (currentAnalysis) {
      const loc = `${currentAnalysis.district}, ${currentAnalysis.province}`;
      setTaskOrigin(`คลังศูนย์ ATC Logistics ${currentAnalysis.province}`);
      setTaskDest(`เขตงานบริการ ${loc}`);
      setTaskTitle(`งานขนส่ง ATC Logistics พื้นที่ ${currentAnalysis.workOrderName || loc}`);
      setTaskRiskLevel(currentAnalysis.overallRisk);
      setTaskNotes(`มีจุดเสี่ยง Black Spots ในพื้นที่จำนวน ${currentAnalysis.blackSpots.length} จุด ตรวจสอบความปลอดภัยตามเกณฑ์ QHSE ก่อนออกเดินทาง`);
      const defaultEmp = employees.find(e => isAtcLogisticsCompany(e.company));
      if (defaultEmp && !taskAssignedEmpId) {
        setTaskAssignedEmpId(defaultEmp.id);
        if (defaultEmp.assignedVehiclePlate) setTaskVehiclePlate(defaultEmp.assignedVehiclePlate);
      }
    }
  };

  // Quick preset for Ranong Port Route
  const fillRanongRouteTask = () => {
    setTaskCompany('ATC Logistics');
    setTaskTitle('ภารกิจ ATC Logistics: The Galla Hotel ➔ ท่าเรือแหลมเงิน ระนอง (16.5 กม.)');
    setTaskWorkOrder(`ATC-WO-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`);
    setTaskOrigin('The Galla Hotel, ตลาดล่าง บางนอน เมืองระนอง');
    setTaskDest('ท่าเรือพาณิชย์แหลมเงิน (Haimruangngern Seaport, ปากน้ำ ระนอง)');
    setTaskRiskLevel('High');
    setTaskVehicleType('10-Wheel Truck');
    setTaskNotes('เส้นทางผ่านเมืองระนองและท่าเรือปากน้ำ ระวังทางโค้งลาดชัน ชุมชนหนาแน่น และรถบรรทุกอาหารทะเล ใช้เกียร์ต่ำ ความเร็วไม่เกิน 50 กม./ชม.');
    const somchai = employees.find(e => e.employeeCode === 'ATC-042' || e.employeeCode === 'SDX-042') || employees.find(e => isAtcLogisticsCompany(e.company));
    if (somchai) {
      setTaskAssignedEmpId(somchai.id);
      setTaskVehiclePlate(somchai.assignedVehiclePlate || '70-4521 พิษณุโลก (Hino 500 10-Wheel)');
    }
  };

  const openAddEmployeeModal = () => {
    const defaultExpiry = new Date();
    defaultExpiry.setFullYear(defaultExpiry.getFullYear() + 2);
    setEditingEmployee(null);
    setNewEmpCompany('ATC Logistics');
    setNewEmpCode('ATC-');
    setNewEmpBadgeNumber('');
    setNewEmpName('');
    setNewEmpRole('ผู้ขับขี่รถบรรทุกหนัก 10 ล้อ ATC (Heavy Truck Driver)');
    setNewEmpDept('ATC Regional Logistics Hub พิษณุโลก & ระนอง');
    setNewEmpPhone('');
    setNewEmpBloodType('B+');
    setNewEmpEmergencyName('');
    setNewEmpEmergencyPhone('');
    setNewEmpLicenseType('ใบอนุญาตขับรถชนิดที่ 2 (ท.2 สาธารณะ)');
    setNewEmpLicenseExpiry(defaultExpiry.toISOString().split('T')[0]);
    setNewEmpMedicalDate(new Date().toISOString().split('T')[0]);
    setNewEmpAlcoholPass(true);
    setNewEmpVehiclePlate('70-XXXX พิษณุโลก');
    setNewEmpYearsExp(6);
    setNewEmpStatus('active');
    setNewEmpQhseScore(100);
    setIncludeDDC(true);
    setIncludeFatigue(true);
    setIncludeFirstAid(true);
    setIncludeHazMat(false);
    setShowAddEmployeeModal(true);
  };

  const openEditEmployeeModal = (emp: SDXEmployee) => {
    setEditingEmployee(emp);
    setNewEmpCompany(isAtcFleetCompany(emp.company) ? 'ATC Fleet' : 'ATC Logistics');
    setNewEmpCode(emp.employeeCode);
    setNewEmpBadgeNumber(emp.badgeNumber || '');
    setNewEmpName(emp.fullName);
    setNewEmpRole(emp.role);
    setNewEmpDept(emp.department);
    setNewEmpPhone(emp.phoneNumber === '-' ? '' : emp.phoneNumber);
    setNewEmpBloodType(emp.bloodType || 'B+');
    setNewEmpEmergencyName(emp.emergencyContact === '-' ? '' : emp.emergencyContact || '');
    setNewEmpEmergencyPhone(emp.emergencyContactPhone === '-' ? '' : emp.emergencyContactPhone || '');
    setNewEmpLicenseType(emp.drivingLicenseType);
    setNewEmpLicenseExpiry(emp.drivingLicenseExpiry);
    setNewEmpMedicalDate(emp.medicalCheckupDate || new Date().toISOString().split('T')[0]);
    setNewEmpAlcoholPass(!(emp.alcoholTestStatus || '').toLowerCase().includes('pending'));
    setNewEmpVehiclePlate(emp.assignedVehiclePlate || '');
    setNewEmpYearsExp(emp.yearsOfExperience ?? 3);
    setNewEmpStatus(emp.status || 'active');
    setNewEmpQhseScore(emp.qhseScore ?? 95);
    setShowAddEmployeeModal(true);
  };

  // Add or Edit Employee Handler
  const handleAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmpCode || !newEmpName) return;

    const today = new Date().toISOString().split('T')[0];
    const expiryTwoYears = new Date(Date.now() + 365 * 2 * 24 * 3600 * 1000).toISOString().split('T')[0];

    if (editingEmployee) {
      const updatedEmp: SDXEmployee = {
        ...editingEmployee,
        employeeCode: newEmpCode.toUpperCase().trim(),
        company: newEmpCompany,
        badgeNumber: newEmpBadgeNumber.trim() || `DRV-${newEmpCode.toUpperCase().trim()}`,
        fullName: newEmpName.trim(),
        role: newEmpRole.trim(),
        department: newEmpDept.trim(),
        phoneNumber: newEmpPhone.trim() || '-',
        bloodType: newEmpBloodType,
        emergencyContact: newEmpEmergencyName.trim() || '-',
        emergencyContactPhone: newEmpEmergencyPhone.trim() || '-',
        medicalCheckupDate: newEmpMedicalDate,
        alcoholTestStatus: newEmpAlcoholPass ? '0.00 mg% (Pass)' : 'Pending Test',
        assignedVehiclePlate: newEmpVehiclePlate.trim() || 'รอจัดสรรยานพาหนะ',
        yearsOfExperience: Number(newEmpYearsExp) || 0,
        drivingLicenseType: newEmpLicenseType,
        drivingLicenseExpiry: newEmpLicenseExpiry || expiryTwoYears,
        qhseScore: Math.min(100, Math.max(0, Number(newEmpQhseScore) || 0)),
        status: newEmpStatus
      };

      setEmployees(prev => prev.map(emp => (emp.id === updatedEmp.id ? updatedEmp : emp)));
      setTasks(prev =>
        prev.map(t =>
          t.assignedEmployeeId === updatedEmp.id
            ? {
                ...t,
                assignedEmployeeName: `${updatedEmp.fullName} (${updatedEmp.employeeCode})`,
                company: updatedEmp.company,
                updatedAt: Date.now()
              }
            : t
        )
      );
      setShowAddEmployeeModal(false);
      setEditingEmployee(null);

      if (user) {
        try {
          await setDoc(doc(db, 'sdx_employees', updatedEmp.id), updatedEmp, { merge: true });
        } catch (err) {
          console.warn('Failed to update employee in Firestore:', err);
        }
      }
      return;
    }

    const initialCerts: SDXCertification[] = [];

    if (includeDDC) {
      initialCerts.push({
        id: `cert-ddc-${Date.now()}`,
        name: 'Defensive Driving Course (DDC Level 3)',
        issuer: 'ATC QHSE Safety Academy',
        issueDate: today,
        expiryDate: expiryTwoYears,
        certificateNumber: `DDC-${Math.floor(1000 + Math.random() * 9000)}`,
        status: 'active'
      });
    }

    if (includeFatigue) {
      initialCerts.push({
        id: `cert-fmg-${Date.now()}`,
        name: 'Fatigue Management & Journey Risk Prevention',
        issuer: 'ATC QHSE Safety Academy',
        issueDate: today,
        expiryDate: expiryTwoYears,
        certificateNumber: `FMG-${Math.floor(1000 + Math.random() * 9000)}`,
        status: 'active'
      });
    }

    if (includeFirstAid) {
      initialCerts.push({
        id: `cert-fa-${Date.now()}`,
        name: 'First Aid & Basic Life Support (CPR)',
        issuer: 'สภากาชาดไทย (Thai Red Cross)',
        issueDate: today,
        expiryDate: expiryTwoYears,
        certificateNumber: `FA-${Math.floor(1000 + Math.random() * 9000)}`,
        status: 'active'
      });
    }

    if (includeHazMat) {
      initialCerts.push({
        id: `cert-haz-${Date.now()}`,
        name: 'Hazardous Materials Transport (ท.4 / ADR)',
        issuer: 'กรมการขนส่งทางบก (DLT Thailand)',
        issueDate: today,
        expiryDate: expiryTwoYears,
        certificateNumber: `HAZ-TH-${Math.floor(10000 + Math.random() * 90000)}`,
        status: 'active'
      });
    }

    const newEmp: SDXEmployee = {
      id: `emp-${Date.now()}`,
      employeeCode: newEmpCode.toUpperCase().trim(),
      company: newEmpCompany,
      badgeNumber: newEmpBadgeNumber || `DRV-${newEmpCode}`,
      fullName: newEmpName.trim(),
      role: newEmpRole,
      department: newEmpDept,
      phoneNumber: newEmpPhone || '-',
      bloodType: newEmpBloodType,
      emergencyContact: newEmpEmergencyName || '-',
      emergencyContactPhone: newEmpEmergencyPhone || '-',
      medicalCheckupDate: newEmpMedicalDate,
      alcoholTestStatus: newEmpAlcoholPass ? '0.00 mg% (Pass)' : 'Pending Test',
      assignedVehiclePlate: newEmpVehiclePlate || 'รอจัดสรรยานพาหนะ',
      yearsOfExperience: Number(newEmpYearsExp) || 3,
      drivingLicenseType: newEmpLicenseType,
      drivingLicenseExpiry: newEmpLicenseExpiry || expiryTwoYears,
      qhseScore: Math.min(100, Math.max(0, Number(newEmpQhseScore) || 100)),
      status: newEmpStatus || 'active',
      certifications: initialCerts
    };

    const updated = [newEmp, ...employees];
    setEmployees(updated);
    setSelectedDashboardDriverId(newEmp.id);
    setShowAddEmployeeModal(false);

    // Reset fields
    setNewEmpName('');
    setNewEmpPhone('');
    setNewEmpEmergencyName('');
    setNewEmpEmergencyPhone('');
    setNewEmpVehiclePlate('');

    if (user) {
      try {
        await setDoc(doc(db, 'sdx_employees', newEmp.id), newEmp);
      } catch (err) {
        console.warn('Failed to save employee to Firestore:', err);
      }
    }
  };

  // Confirm Delete Employee Handler
  const handleConfirmDeleteEmployee = async () => {
    if (!employeeToDelete) return;
    const targetId = employeeToDelete.id;
    const remaining = employees.filter(e => e.id !== targetId);
    setEmployees(remaining);
    if (selectedDashboardDriverId === targetId) {
      setSelectedDashboardDriverId(remaining[0]?.id || '');
    }
    setEmployeeToDelete(null);

    if (user) {
      try {
        await deleteDoc(doc(db, 'sdx_employees', targetId));
      } catch (err) {
        console.warn('Failed to delete employee from Firestore:', err);
      }
    }
  };

  // Delete Certification Handler
  const handleDeleteCertification = async (empId: string, certId: string) => {
    const targetEmp = employees.find(e => e.id === empId);
    if (!targetEmp) return;
    const updatedCerts = targetEmp.certifications.filter(c => c.id !== certId);
    const updatedEmp: SDXEmployee = { ...targetEmp, certifications: updatedCerts };

    setEmployees(prev => prev.map(e => (e.id === empId ? updatedEmp : e)));

    if (user) {
      try {
        await setDoc(doc(db, 'sdx_employees', empId), updatedEmp, { merge: true });
      } catch (err) {
        console.warn('Failed to delete certificate in Firestore:', err);
      }
    }
  };

  // Add Certificate Handler
  const handleAddCertificate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmployeeForCert || !newCertName || !newCertExpiryDate) return;

    const expTime = new Date(newCertExpiryDate).getTime();
    const daysRemaining = (expTime - Date.now()) / (1000 * 60 * 60 * 24);
    const status: 'active' | 'expiring_soon' | 'expired' =
      daysRemaining < 0 ? 'expired' : daysRemaining <= 30 ? 'expiring_soon' : 'active';

    const newCert: SDXCertification = {
      id: `cert-${Date.now()}`,
      name: newCertName,
      issuer: newCertIssuer,
      issueDate: newCertIssueDate || new Date().toISOString().split('T')[0],
      expiryDate: newCertExpiryDate,
      certificateNumber: newCertNumber || `CERT-${Math.floor(10000 + Math.random() * 90000)}`,
      status
    };

    const updatedEmp: SDXEmployee = {
      ...selectedEmployeeForCert,
      certifications: [newCert, ...selectedEmployeeForCert.certifications]
    };

    setEmployees(prev => prev.map(emp => (emp.id === selectedEmployeeForCert.id ? updatedEmp : emp)));
    setShowAddCertModal(false);
    setSelectedEmployeeForCert(null);
    setNewCertNumber('');

    if (user) {
      try {
        await setDoc(doc(db, 'sdx_employees', updatedEmp.id), updatedEmp, { merge: true });
      } catch (err) {
        console.warn('Failed to update employee certifications in Firestore:', err);
      }
    }
  };

  // Create Task Assignment Handler
  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle || !taskAssignedEmpId || !taskOrigin || !taskDest) return;

    const assignedDriver = employees.find(e => e.id === taskAssignedEmpId);
    const assignedCompany = formatCompanyDisplay(assignedDriver?.company || taskCompany || 'ATC Logistics');
    const assignedName = assignedDriver ? `${assignedDriver.fullName} (${assignedDriver.employeeCode})` : (isAtcLogisticsCompany(assignedCompany) ? 'พนักงาน ATC Logistics' : 'ผู้ขับขี่ ATC Fleet');
    const codePrefix = isAtcLogisticsCompany(assignedCompany) ? 'ATC-TASK' : 'ATC-FL-TASK';

    const newTask: SDXDailyTask = {
      id: `task-${Date.now()}`,
      taskCode: `${codePrefix}-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`,
      title: taskTitle,
      workOrderNumber: taskWorkOrder || `ATC-WO-${Math.floor(1000 + Math.random() * 9000)}`,
      assignedEmployeeId: taskAssignedEmpId,
      assignedEmployeeName: assignedName,
      company: assignedCompany,
      vehiclePlate: taskVehiclePlate || assignedDriver?.assignedVehiclePlate || '70-XXXX (Fleet)',
      vehicleType: taskVehicleType,
      origin: taskOrigin,
      destination: taskDest,
      departureDate: new Date().toISOString().split('T')[0],
      departureTime: taskDepartureTime,
      shift: taskShift,
      assignedRiskLevel: taskRiskLevel,
      preTripChecklist: {
        vehicleInspected: false,
        blackSpotsBriefed: false,
        fitForDutyConfirmed: false,
        ppeChecked: false
      },
      status: 'scheduled',
      notes: taskNotes,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };

    const updated = [newTask, ...tasks];
    setTasks(updated);
    setShowCreateTaskModal(false);
    setTaskTitle('');
    setTaskWorkOrder('');
    setTaskNotes('');

    if (user) {
      try {
        await setDoc(doc(db, 'sdx_tasks', newTask.id), newTask);
      } catch (err) {
        console.warn('Failed to save task to Firestore:', err);
      }
    }
  };

  // Delete Task Handler
  const handleConfirmDeleteTask = async () => {
    if (!taskToDelete) return;
    const targetId = taskToDelete.id;
    setTasks(prev => prev.filter(t => t.id !== targetId));
    setTaskToDelete(null);

    if (user) {
      try {
        await deleteDoc(doc(db, 'sdx_tasks', targetId));
      } catch (err) {
        console.warn('Failed to delete task from Firestore:', err);
      }
    }
  };

  // Toggle checklist item
  const toggleChecklist = async (taskId: string, key: keyof SDXDailyTask['preTripChecklist']) => {
    const targetTask = tasks.find(t => t.id === taskId);
    if (!targetTask) return;
    const updatedTask: SDXDailyTask = {
      ...targetTask,
      preTripChecklist: {
        ...targetTask.preTripChecklist,
        [key]: !targetTask.preTripChecklist[key]
      },
      updatedAt: Date.now()
    };

    setTasks(prev => prev.map(t => (t.id === taskId ? updatedTask : t)));

    if (user) {
      try {
        await setDoc(doc(db, 'sdx_tasks', taskId), updatedTask, { merge: true });
      } catch (err) {
        console.warn('Failed to update task checklist:', err);
      }
    }
  };

  // Change Task Status
  const handleUpdateTaskStatus = async (taskId: string, newStatus: SDXDailyTask['status']) => {
    const targetTask = tasks.find(t => t.id === taskId);
    if (!targetTask) return;
    const updatedTask: SDXDailyTask = {
      ...targetTask,
      status: newStatus,
      updatedAt: Date.now()
    };
    setTasks(prev => prev.map(t => (t.id === taskId ? updatedTask : t)));

    if (user) {
      try {
        await setDoc(doc(db, 'sdx_tasks', taskId), updatedTask, { merge: true });
      } catch (err) {
        console.warn('Failed to update task status in Firestore:', err);
      }
    }
  };

  // Dashboard computed readiness metrics
  const dashboardMetrics = useMemo(() => {
    const now = Date.now();
    let readyDriversCount = 0;
    let attentionDriversCount = 0;
    let validLicenseCount = 0;
    const urgentDrivers: { emp: SDXEmployee; reason: string }[] = [];

    employees.forEach((emp) => {
      const licDays = (new Date(emp.drivingLicenseExpiry).getTime() - now) / (1000 * 3600 * 24);
      const licValid = licDays >= 0;
      if (licValid) validLicenseCount++;

      const expiredCerts = emp.certifications.filter((c) => new Date(c.expiryDate).getTime() < now);
      const expiringSoonCerts = emp.certifications.filter((c) => {
        const d = (new Date(c.expiryDate).getTime() - now) / (1000 * 3600 * 24);
        return d >= 0 && d <= 30;
      });
      const alcoholPass = !(emp.alcoholTestStatus || '').toLowerCase().includes('pending');

      if (licValid && expiredCerts.length === 0 && alcoholPass && emp.status !== 'suspended' && emp.status !== 'leave') {
        readyDriversCount++;
      } else {
        attentionDriversCount++;
      }

      if (!licValid) {
        urgentDrivers.push({ emp, reason: 'ใบอนุญาตขับขี่หมดอายุ' });
      } else if (expiredCerts.length > 0) {
        urgentDrivers.push({ emp, reason: `มีใบรับรองหมดอายุ ${expiredCerts.length} รายการ` });
      } else if (licDays <= 30 || expiringSoonCerts.length > 0) {
        urgentDrivers.push({ emp, reason: 'ใบอนุญาต/ใบรับรองใกล้หมดอายุ (<30 วัน)' });
      }
    });

    const activeTasksCount = tasks.filter((t) => t.status === 'in_progress').length;
    const scheduledTasksCount = tasks.filter((t) => t.status === 'scheduled').length;
    const completedTasksCount = tasks.filter((t) => t.status === 'completed').length;
    const preTripCheckedTotal = tasks.reduce((sum, t) => {
      const c = t.preTripChecklist;
      return (
        sum +
        (c.vehicleInspected ? 1 : 0) +
        (c.blackSpotsBriefed ? 1 : 0) +
        (c.fitForDutyConfirmed ? 1 : 0) +
        (c.ppeChecked ? 1 : 0)
      );
    }, 0);
    const preTripReadinessPct = tasks.length > 0 ? Math.round((preTripCheckedTotal / (tasks.length * 4)) * 100) : 100;
    const avgQhseScore =
      employees.length > 0
        ? Math.round(employees.reduce((sum, e) => sum + (e.qhseScore ?? 95), 0) / employees.length)
        : 0;

    return {
      readyDriversCount,
      attentionDriversCount,
      validLicenseCount,
      readyRatePct: employees.length > 0 ? Math.round((readyDriversCount / employees.length) * 100) : 0,
      certActivePct:
        certStats.totalCerts > 0 ? Math.round((certStats.activeCerts / certStats.totalCerts) * 100) : 0,
      activeTasksCount,
      scheduledTasksCount,
      completedTasksCount,
      preTripReadinessPct,
      avgQhseScore,
      urgentDrivers
    };
  }, [employees, tasks, certStats]);

  const selectedDashboardDriver = useMemo(
    () => employees.find((e) => e.id === selectedDashboardDriverId) || employees[0] || null,
    [employees, selectedDashboardDriverId]
  );

  const selectedDriverTasks = useMemo(
    () => (selectedDashboardDriver ? tasks.filter((t) => t.assignedEmployeeId === selectedDashboardDriver.id) : []),
    [tasks, selectedDashboardDriver]
  );

  return (
    <div className="flex flex-col bg-[#080808] text-white p-1 md:p-2 space-y-4">
      {/* Top Banner / Hero */}
      <div className="bg-gradient-to-r from-blue-950/60 via-slate-900/40 to-indigo-950/40 border border-blue-500/30 rounded-2xl p-4 shadow-xl">
        <div className="flex items-center justify-between flex-wrap gap-3 mb-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-blue-500/20 border border-blue-400/40 flex items-center justify-center text-blue-400 shadow-inner">
              <Truck className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-white tracking-tight">ATC Driver & Operations</h2>
                <span className="text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 px-2 py-0.5 rounded-full font-mono uppercase font-bold">
                  ATC QHSE Standard
                </span>
              </div>
              <p className="text-xs text-white/60">
                ระบบติดตามใบรับรองพนักงาน ATC (DDC / ท.2-4) & จัดการภารกิจขนส่งประจำวัน (Daily Task Assignment)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Reset to defaults button */}
            <button
              onClick={handleResetToDefaults}
              className="px-2.5 py-1.5 bg-white/5 hover:bg-white/10 text-white/50 hover:text-white rounded-xl text-xs font-medium flex items-center gap-1 transition-all cursor-pointer border border-white/5"
              title="รีเซ็ตรายชื่อพนักงานและภารกิจเป็นค่ามาตรฐานเริ่มต้น"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>รีเซ็ตค่ามาตรฐาน</span>
            </button>

            {/* Guide Button */}
            <button
              onClick={() => setShowRequirementsGuide(true)}
              className="px-3 py-1.5 bg-indigo-950/80 hover:bg-indigo-900/80 text-indigo-200 border border-indigo-400/40 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all shadow-md active:scale-95 cursor-pointer"
            >
              <BookOpen className="w-4 h-4 text-indigo-400" />
              <span>คู่มือข้อกำหนด ATC</span>
            </button>

            <button
              onClick={() => {
                if (activeTab === 'tasks') setShowCreateTaskModal(true);
                else openAddEmployeeModal();
              }}
              className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all shadow-lg active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
            >
              <UserPlus className="w-4 h-4" />
              {activeTab === 'tasks' ? 'มอบหมายงานใหม่ (Dispatch)' : 'เพิ่มพนักงาน ATC'}
            </button>
          </div>
        </div>

        {/* Operational Statistics Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 pt-2 border-t border-white/10 text-xs">
          <div className="bg-white/5 rounded-xl p-2.5 border border-white/5">
            <div className="text-white/50 text-[10px] font-medium">พนักงาน/ผู้ขับขี่ในระบบ</div>
            <div className="text-lg font-bold text-white flex items-center justify-between mt-0.5 tabular-nums">
              <span>{employees.length} นาย</span>
              <UserCheck className="w-4 h-4 text-blue-400" />
            </div>
            <div className="text-[9px] text-blue-300/80 mt-0.5 tabular-nums">
              ATC Logistics: {employees.filter(e => isAtcLogisticsCompany(e.company)).length} | ATC Fleet: {employees.filter(e => isAtcFleetCompany(e.company)).length}
            </div>
          </div>
          <div className="bg-white/5 rounded-xl p-2.5 border border-white/5">
            <div className="text-emerald-400/80 text-[10px] font-medium">ใบรับรองสมบูรณ์ (Active)</div>
            <div className="text-lg font-bold text-emerald-400 flex items-center justify-between mt-0.5 tabular-nums">
              <span>{certStats.activeCerts}</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="text-[9px] text-emerald-400/70 mt-0.5">พร้อมปฏิบัติงานทันที</div>
          </div>
          <div className="bg-white/5 rounded-xl p-2.5 border border-white/5">
            <div className="text-amber-400/80 text-[10px] font-medium">เตือนต่ออายุ (&lt;30 วัน)</div>
            <div className="text-lg font-bold text-amber-400 flex items-center justify-between mt-0.5 tabular-nums">
              <span>{certStats.expiringSoonCerts}</span>
              <Clock className="w-4 h-4 text-amber-400" />
            </div>
            <div className="text-[9px] text-amber-300/70 mt-0.5">ต้องจัดสอบ/อบรมต่ออายุ</div>
          </div>
          <div className="bg-white/5 rounded-xl p-2.5 border border-white/5">
            <div className="text-red-400/80 text-[10px] font-medium">หมดอายุแล้ว (Expired)</div>
            <div className="text-lg font-bold text-red-400 flex items-center justify-between mt-0.5 tabular-nums">
              <span>{certStats.expiredCerts}</span>
              <AlertOctagon className="w-4 h-4 text-red-400" />
            </div>
            <div className="text-[9px] text-red-400/70 mt-0.5">ระงับปล่อยรถชั่วคราว</div>
          </div>
        </div>
      </div>

      {/* Main Mode Toggle Buttons */}
      <div className="flex bg-white/5 p-1 rounded-xl border border-white/10 gap-1 overflow-x-auto">
        <button
          onClick={() => setActiveTab('dashboard')}
          className={`flex-1 py-2 px-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'dashboard'
              ? 'bg-blue-600 text-white shadow-md'
              : 'text-white/60 hover:text-white hover:bg-white/5'
          }`}
        >
          <LayoutDashboard className="w-4 h-4" />
          <span>แดชบอร์ดพนักงานขับรถ ATC</span>
        </button>
        <button
          onClick={() => setActiveTab('certifications')}
          className={`flex-1 py-2 px-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'certifications'
              ? 'bg-blue-600 text-white shadow-md'
              : 'text-white/60 hover:text-white hover:bg-white/5'
          }`}
        >
          <Award className="w-4 h-4" />
          <span>ข้อมูลผู้ขับขี่ &amp; ใบรับรอง</span>
          <span className="text-[10px] bg-black/30 px-1.5 py-0.2 rounded-full font-mono tabular-nums">
            {employees.length}
          </span>
        </button>
        <button
          onClick={() => setActiveTab('tasks')}
          className={`flex-1 py-2 px-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'tasks'
              ? 'bg-blue-600 text-white shadow-md'
              : 'text-white/60 hover:text-white hover:bg-white/5'
          }`}
        >
          <Briefcase className="w-4 h-4" />
          <span>มอบหมายงานประจำวัน</span>
          <span className="text-[10px] bg-black/30 px-1.5 py-0.2 rounded-full font-mono tabular-nums">
            {tasks.length}
          </span>
        </button>
      </div>

      {/* TAB 0: ATC DRIVER DASHBOARD */}
      {activeTab === 'dashboard' && (
        <div className="space-y-4">
          {/* Fleet Compliance & Task Readiness Overview */}
          <div className="bg-neutral-900/80 border border-white/10 rounded-2xl p-4 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Activity className="w-4 h-4 text-blue-400" />
                  <span>ภาพรวมความพร้อมพนักงานขับรถ ATC (Fleet Driver Dashboard)</span>
                </h3>
                <p className="text-[11px] text-white/50 mt-0.5">
                  สรุปสถานะใบอนุญาตขับขี่ การอบรม ATC QHSE คะแนนความปลอดภัย และความพร้อมตรวจสภาพรถก่อนออกเดินทาง
                </p>
              </div>
              <div className="text-xs text-white/60 font-mono tabular-nums">
                คะแนน QHSE เฉลี่ย: <span className="text-emerald-400 font-bold">{dashboardMetrics.avgQhseScore}/100</span>
              </div>
            </div>

            {/* 3-Metric Readiness Bars */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="bg-black/40 border border-white/10 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-white/70 font-medium">ความพร้อมออกงาน (Fit-to-Drive)</span>
                  <span className="font-mono font-bold text-emerald-400 tabular-nums">
                    {dashboardMetrics.readyDriversCount}/{employees.length} ({dashboardMetrics.readyRatePct}%)
                  </span>
                </div>
                <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 transition-all"
                    style={{ width: `${dashboardMetrics.readyRatePct}%` }}
                  />
                </div>
                <div className="text-[10px] text-white/45 flex justify-between tabular-nums">
                  <span>พร้อมปฏิบัติงาน: {dashboardMetrics.readyDriversCount} นาย</span>
                  <span>รอตรวจสอบ/ต่ออายุ: {dashboardMetrics.attentionDriversCount} นาย</span>
                </div>
              </div>

              <div className="bg-black/40 border border-white/10 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-white/70 font-medium">ความสมบูรณ์ใบรับรอง QHSE</span>
                  <span className="font-mono font-bold text-blue-400 tabular-nums">
                    {certStats.activeCerts}/{certStats.totalCerts} ({dashboardMetrics.certActivePct}%)
                  </span>
                </div>
                <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-500 transition-all"
                    style={{ width: `${dashboardMetrics.certActivePct}%` }}
                  />
                </div>
                <div className="text-[10px] text-white/45 flex justify-between tabular-nums">
                  <span>ใบขับขี่ปกติ: {dashboardMetrics.validLicenseCount}/{employees.length}</span>
                  <span>ใกล้หมด/หมดอายุ: {certStats.expiringSoonCerts + certStats.expiredCerts}</span>
                </div>
              </div>

              <div className="bg-black/40 border border-white/10 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-white/70 font-medium">การตรวจ Pre-Trip ประจำวัน</span>
                  <span className="font-mono font-bold text-amber-300 tabular-nums">
                    {dashboardMetrics.preTripReadinessPct}%
                  </span>
                </div>
                <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-amber-400 transition-all"
                    style={{ width: `${dashboardMetrics.preTripReadinessPct}%` }}
                  />
                </div>
                <div className="text-[10px] text-white/45 flex justify-between tabular-nums">
                  <span>กำลังวิ่ง: {dashboardMetrics.activeTasksCount} · รอเริ่ม: {dashboardMetrics.scheduledTasksCount}</span>
                  <span>สำเร็จ: {dashboardMetrics.completedTasksCount}</span>
                </div>
              </div>
            </div>

            {/* Urgent Renewal Alerts (only when needed) */}
            {dashboardMetrics.urgentDrivers.length > 0 && (
              <div className="border-t border-white/10 pt-3 space-y-2">
                <div className="text-[11px] font-bold text-amber-300 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                  <span>แจ้งเตือนใบรับรอง/ใบอนุญาตที่ต้องดำเนินการ ({dashboardMetrics.urgentDrivers.length} รายการ)</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {dashboardMetrics.urgentDrivers.map(({ emp, reason }) => (
                    <div
                      key={`alert-${emp.id}`}
                      className="flex items-center justify-between gap-2 bg-amber-950/20 border border-amber-500/30 rounded-xl px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-white truncate">
                          {emp.fullName} <span className="text-white/50 font-mono">· {emp.employeeCode}</span>
                        </div>
                        <div className="text-[10px] text-amber-300">{reason}</div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedEmployeeForCert(emp);
                            setShowAddCertModal(true);
                          }}
                          className="px-2 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/30 text-[10px] font-semibold cursor-pointer whitespace-nowrap"
                        >
                          ต่ออายุ
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditEmployeeModal(emp)}
                          className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[10px] font-medium cursor-pointer whitespace-nowrap"
                        >
                          แก้ไข
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Individual ATC Driver Portal */}
          <div className="bg-neutral-900/80 border border-white/10 rounded-2xl p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-white/10">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-emerald-400" />
                  <span>แดชบอร์ดพนักงานขับรถรายบุคคล (ATC Driver Portal)</span>
                </h3>
                <p className="text-[11px] text-white/50">เลือกพนักงานขับรถเพื่อดูภารกิจประจำวัน สถานะใบอนุญาต และแก้ไขข้อมูล</p>
              </div>
              {employees.length > 0 && (
                <select
                  aria-label="เลือกพนักงานขับรถ ATC"
                  value={selectedDashboardDriver?.id || ''}
                  onChange={(e) => setSelectedDashboardDriverId(e.target.value)}
                  className="bg-black/60 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500 min-w-[220px]"
                >
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.employeeCode} · {emp.fullName}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {selectedDashboardDriver ? (
              (() => {
                const drv = selectedDashboardDriver;
                const licDaysLeft = Math.round(
                  (new Date(drv.drivingLicenseExpiry).getTime() - Date.now()) / (1000 * 3600 * 24)
                );
                const statusLabel =
                  drv.status === 'on_duty'
                    ? 'กำลังปฏิบัติหน้าที่ (On Duty)'
                    : drv.status === 'leave'
                    ? 'ลางาน (On Leave)'
                    : drv.status === 'suspended'
                    ? 'พักงานชั่วคราว (Suspended)'
                    : 'พร้อมปฏิบัติงาน (Active)';

                return (
                  <div className="space-y-4">
                    {/* Driver Identity & Direct Action Bar */}
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-3 bg-black/40 border border-white/10 rounded-xl p-3.5">
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-base font-bold text-white">{drv.fullName}</span>
                          <span className="text-xs font-mono text-blue-300 font-bold tabular-nums">
                            {drv.employeeCode}
                          </span>
                          <span className="text-xs text-white/50">·</span>
                          <span className="text-xs text-emerald-300 font-semibold">
                            {formatCompanyDisplay(drv.company)}
                          </span>
                        </div>
                        <div className="text-xs text-white/75">{drv.role}</div>
                        <div className="flex items-center flex-wrap gap-x-3 gap-y-1 text-[11px] text-white/60 tabular-nums">
                          <span>สถานะ: <b className="text-white">{statusLabel}</b></span>
                          <span>·</span>
                          <span>ทะเบียนรถ: <b className="text-amber-300">{drv.assignedVehiclePlate || '-'}</b></span>
                          <span>·</span>
                          <span>โทร: <b className="text-white/85">{drv.phoneNumber}</b></span>
                          <span>·</span>
                          <span>กรุ๊ปเลือด: <b className="text-red-300">{drv.bloodType || '-'}</b></span>
                          <span>·</span>
                          <span>ประสบการณ์: <b className="text-white">{drv.yearsOfExperience ?? 0} ปี</b></span>
                          <span>·</span>
                          <span>คะแนน QHSE: <b className="text-emerald-400 font-mono">{drv.qhseScore ?? 95}/100</b></span>
                        </div>
                        {drv.emergencyContact && drv.emergencyContact !== '-' && (
                          <div className="text-[11px] text-white/45">
                            ผู้ติดต่อฉุกเฉิน: {drv.emergencyContact} {drv.emergencyContactPhone && `(${drv.emergencyContactPhone})`}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditEmployeeModal(drv)}
                          className="px-3 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/40 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>แก้ไขข้อมูล</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedEmployeeForCert(drv);
                            setShowAddCertModal(true);
                          }}
                          className="px-3 py-1.5 bg-blue-600/30 hover:bg-blue-600/50 text-blue-200 border border-blue-400/40 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>เพิ่มใบรับรอง</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setTaskAssignedEmpId(drv.id);
                            setTaskCompany(isAtcFleetCompany(drv.company) ? 'ATC Fleet' : 'ATC Logistics');
                            setTaskVehiclePlate(drv.assignedVehiclePlate || '');
                            setShowCreateTaskModal(true);
                          }}
                          className="px-3 py-1.5 bg-emerald-600/30 hover:bg-emerald-600/50 text-emerald-200 border border-emerald-400/40 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
                        >
                          <Briefcase className="w-3.5 h-3.5" />
                          <span>มอบหมายงาน</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEmployeeToDelete(drv)}
                          className="px-3 py-1.5 bg-red-600/20 hover:bg-red-600/40 text-red-300 border border-red-500/40 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>ลบข้อมูล</span>
                        </button>
                      </div>
                    </div>

                    {/* 3-Column License / Medical / Alcohol Strip */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
                      <div className="bg-black/30 border border-white/10 rounded-xl p-3">
                        <div className="text-[10px] text-white/50">ใบอนุญาตขับรถ (DLT)</div>
                        <div className="font-semibold text-white mt-0.5">{drv.drivingLicenseType}</div>
                        <div
                          className={`text-[11px] font-mono tabular-nums mt-1 ${
                            licDaysLeft < 0 ? 'text-red-400 font-bold' : licDaysLeft <= 30 ? 'text-amber-300 font-bold' : 'text-emerald-400'
                          }`}
                        >
                          หมดอายุ: {drv.drivingLicenseExpiry} ({licDaysLeft < 0 ? 'หมดอายุแล้ว' : `อีก ${licDaysLeft} วัน`})
                        </div>
                      </div>
                      <div className="bg-black/30 border border-white/10 rounded-xl p-3">
                        <div className="text-[10px] text-white/50">ตรวจสุขภาพ Fit-to-Drive</div>
                        <div className="font-semibold text-white mt-0.5 font-mono tabular-nums">
                          {drv.medicalCheckupDate || 'บันทึกสมบูรณ์'}
                        </div>
                        <div className="text-[11px] text-emerald-400 mt-1">ผ่านเกณฑ์ตรวจสุขภาพประจำปี</div>
                      </div>
                      <div className="bg-black/30 border border-white/10 rounded-xl p-3">
                        <div className="text-[10px] text-white/50">ตรวจวัดแอลกอฮอล์ (Zero Tolerance)</div>
                        <div className="font-semibold text-white mt-0.5 font-mono tabular-nums">
                          {drv.alcoholTestStatus || '0.00 mg% (Pass)'}
                        </div>
                        <div className="text-[11px] text-white/55 mt-1">เกณฑ์มาตรฐานความปลอดภัย ATC</div>
                      </div>
                    </div>

                    {/* Driver's Assigned Tasks Today */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-bold text-white/80 flex items-center gap-1.5">
                          <Briefcase className="w-3.5 h-3.5 text-blue-400" />
                          <span>ภารกิจที่ได้รับมอบหมาย ({selectedDriverTasks.length})</span>
                        </h4>
                        <button
                          type="button"
                          onClick={() => setActiveTab('tasks')}
                          className="text-[11px] text-blue-400 hover:underline cursor-pointer"
                        >
                          จัดการงานทั้งหมด ➔
                        </button>
                      </div>

                      {selectedDriverTasks.length === 0 ? (
                        <div className="bg-black/30 border border-white/10 rounded-xl p-4 text-center space-y-2">
                          <div className="text-xs text-white/50">ยังไม่มีภารกิจที่มอบหมายให้ผู้ขับขี่รายนี้ในวันนี้</div>
                          <button
                            type="button"
                            onClick={() => {
                              setTaskAssignedEmpId(drv.id);
                              setTaskCompany(isAtcFleetCompany(drv.company) ? 'ATC Fleet' : 'ATC Logistics');
                              setTaskVehiclePlate(drv.assignedVehiclePlate || '');
                              setShowCreateTaskModal(true);
                            }}
                            className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>มอบหมายภารกิจแรกให้ {drv.employeeCode}</span>
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {selectedDriverTasks.map((task) => {
                            const checkedCount = [
                              task.preTripChecklist.vehicleInspected,
                              task.preTripChecklist.blackSpotsBriefed,
                              task.preTripChecklist.fitForDutyConfirmed,
                              task.preTripChecklist.ppeChecked
                            ].filter(Boolean).length;

                            return (
                              <div
                                key={`drv-task-${task.id}`}
                                className="bg-black/30 border border-white/10 rounded-xl p-3 space-y-2.5"
                              >
                                <div className="flex items-start justify-between gap-2 flex-wrap">
                                  <div>
                                    <div className="text-[11px] text-white/50 font-mono tabular-nums">
                                      {task.taskCode} · {task.departureTime || '08:00'} น. · ความเสี่ยง {task.assignedRiskLevel}
                                    </div>
                                    <div className="text-xs font-bold text-white mt-0.5">{task.title}</div>
                                    <div className="text-[11px] text-emerald-300 mt-0.5">
                                      {task.origin} ➔ {task.destination}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    {task.status === 'scheduled' && (
                                      <button
                                        type="button"
                                        onClick={() => handleUpdateTaskStatus(task.id, 'in_progress')}
                                        className="px-2.5 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                                      >
                                        <Play className="w-3 h-3" /> เริ่มงาน
                                      </button>
                                    )}
                                    {task.status === 'in_progress' && (
                                      <button
                                        type="button"
                                        onClick={() => handleUpdateTaskStatus(task.id, 'completed')}
                                        className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                                      >
                                        <CheckCircle2 className="w-3 h-3" /> เสร็จสิ้น
                                      </button>
                                    )}
                                    {task.status === 'completed' && (
                                      <span className="text-[11px] font-semibold text-emerald-400">
                                        เสร็จสิ้นแล้ว
                                      </span>
                                    )}
                                  </div>
                                </div>

                                {/* Compact interactive Pre-Trip Checklist toggles */}
                                <div className="space-y-1">
                                  <div className="text-[10px] text-white/50 flex justify-between tabular-nums">
                                    <span>ตรวจ Pre-Trip ก่อนออกเดินทาง</span>
                                    <span className={checkedCount === 4 ? 'text-emerald-400 font-semibold' : 'text-amber-300'}>
                                      ผ่าน {checkedCount}/4 รายการ
                                    </span>
                                  </div>
                                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                                    {(
                                      [
                                        { key: 'vehicleInspected', label: 'ตรวจสภาพรถ' },
                                        { key: 'blackSpotsBriefed', label: 'บรีฟจุดเสี่ยง' },
                                        { key: 'fitForDutyConfirmed', label: 'แอลกอฮอล์ 0%' },
                                        { key: 'ppeChecked', label: 'อุปกรณ์ PPE' }
                                      ] as const
                                    ).map((item) => {
                                      const active = task.preTripChecklist[item.key];
                                      return (
                                        <button
                                          key={item.key}
                                          type="button"
                                          onClick={() => toggleChecklist(task.id, item.key)}
                                          className={`px-2 py-1.5 rounded-lg text-[10px] font-medium flex items-center gap-1 border transition-all cursor-pointer ${
                                            active
                                              ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-200'
                                              : 'bg-white/5 border-white/10 text-white/50 hover:bg-white/10'
                                          }`}
                                        >
                                          <CheckCircle2 className={`w-3 h-3 shrink-0 ${active ? 'text-emerald-400' : 'text-white/25'}`} />
                                          <span className="truncate">{item.label}</span>
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Driver's Certifications Summary */}
                    <div className="space-y-2">
                      <div className="text-xs font-bold text-white/80 flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <Award className="w-3.5 h-3.5 text-amber-400" />
                          <span>ใบรับรองความปลอดภัยของ {drv.employeeCode} ({drv.certifications.length})</span>
                        </span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        {drv.certifications.map((cert) => {
                          const daysLeft = Math.round(
                            (new Date(cert.expiryDate).getTime() - Date.now()) / (1000 * 3600 * 24)
                          );
                          return (
                            <div
                              key={`drv-cert-${cert.id}`}
                              className="bg-black/30 border border-white/10 rounded-xl p-2.5 flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0">
                                <div className="font-semibold text-white truncate">{cert.name}</div>
                                <div className="text-[10px] text-white/50 font-mono tabular-nums mt-0.5">
                                  {cert.issuer} · หมดอายุ {cert.expiryDate} ({daysLeft < 0 ? 'หมดอายุ' : `${daysLeft} วัน`})
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleDeleteCertification(drv.id, cert.id)}
                                title="ลบใบรับรองนี้"
                                className="p-1.5 rounded-lg text-white/40 hover:text-red-400 hover:bg-red-950/40 transition-colors cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          );
                        })}
                        {drv.certifications.length === 0 && (
                          <div className="col-span-full text-xs text-white/45 bg-black/20 border border-white/10 rounded-xl p-3 text-center">
                            ยังไม่มีใบรับรองในระบบ กด "เพิ่มใบรับรอง" เพื่อบันทึก
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()
            ) : (
              <div className="p-6 text-center space-y-2 text-xs text-white/50">
                <div>ยังไม่มีข้อมูลพนักงานขับรถ ATC ในระบบ</div>
                <button
                  type="button"
                  onClick={openAddEmployeeModal}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>เพิ่มพนักงานขับรถคนแรก</span>
                </button>
              </div>
            )}
          </div>

          {/* All ATC Drivers Roster Table for Quick View / Edit / Delete */}
          <div className="bg-neutral-900/80 border border-white/10 rounded-2xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-blue-400" />
                <span>รายชื่อพนักงานขับรถ ATC ทั้งหมด ({filteredEmployees.length})</span>
              </h3>
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-white/40 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="ค้นหาชื่อ, รหัส, ทะเบียนรถ..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 bg-black/40 border border-white/10 rounded-xl text-xs text-white placeholder-white/30 focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div className="overflow-x-auto border border-white/10 rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/10 bg-black/50 text-[11px] text-white/60">
                    <th className="py-2.5 px-3 font-semibold">รหัส / ชื่อพนักงาน</th>
                    <th className="py-2.5 px-3 font-semibold">สังกัด / รถประจำ</th>
                    <th className="py-2.5 px-3 font-semibold text-right">คะแนน / งาน</th>
                    <th className="py-2.5 px-3 font-semibold text-right">จัดการข้อมูล</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {filteredEmployees.map((emp) => {
                    const empTaskCount = tasks.filter((t) => t.assignedEmployeeId === emp.id).length;
                    const hasExpired = emp.certifications.some(
                      (c) => new Date(c.expiryDate).getTime() < Date.now()
                    ) || new Date(emp.drivingLicenseExpiry).getTime() < Date.now();
                    const isSelected = selectedDashboardDriver?.id === emp.id;

                    return (
                      <tr
                        key={`tbl-${emp.id}`}
                        className={`transition-colors ${
                          isSelected ? 'bg-blue-950/30' : 'hover:bg-white/5'
                        }`}
                      >
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-white">{emp.fullName}</div>
                          <div className="text-[10px] font-mono text-blue-300 tabular-nums">
                            {emp.employeeCode} · {hasExpired ? 'ต้องต่ออายุ' : 'พร้อมปฏิบัติงาน'}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="text-white/85">{formatCompanyDisplay(emp.company)}</div>
                          <div className="text-[10px] text-white/50 truncate max-w-[160px]">
                            {emp.assignedVehiclePlate || '-'}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          <div className="text-emerald-400 font-bold">{emp.qhseScore ?? 95}</div>
                          <div className="text-[10px] text-white/50">{empTaskCount} งาน</div>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => setSelectedDashboardDriverId(emp.id)}
                              title="เปิดดูแดชบอร์ดพนักงานคนนี้"
                              className="px-2 py-1 rounded-lg bg-blue-600/25 hover:bg-blue-600/45 text-blue-200 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Eye className="w-3 h-3" />
                              <span>ดู</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditEmployeeModal(emp)}
                              title="แก้ไขข้อมูลพนักงาน"
                              className="px-2 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 text-amber-200 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>แก้ไข</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setEmployeeToDelete(emp)}
                              title="ลบข้อมูลพนักงาน"
                              className="px-2 py-1 rounded-lg bg-red-600/20 hover:bg-red-600/40 text-red-300 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>ลบ</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredEmployees.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-white/40 text-xs">
                        ไม่พบข้อมูลพนักงานขับรถที่ค้นหา
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: CERTIFICATIONS & DRIVER ROSTER */}
      {activeTab === 'certifications' && (
        <div className="space-y-3">
          {/* Filters & Search */}
          <div className="flex flex-col md:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-white/40 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="ค้นหาชื่อพนักงาน ATC, รหัส ATC-XXX, ATC-FL, ทะเบียนรถ, ตำแหน่ง..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 bg-white/5 border border-white/10 rounded-xl text-xs text-white placeholder-white/30 focus:outline-none focus:border-blue-500"
              />
            </div>
            
            {/* Company Filter */}
            <div className="flex gap-1 overflow-x-auto pb-1">
              <button
                onClick={() => setCompanyFilter('all')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all shrink-0 ${
                  companyFilter === 'all'
                    ? 'bg-blue-600 text-white font-bold shadow'
                    : 'bg-white/5 text-white/50 hover:bg-white/10'
                }`}
              >
                ทุกสังกัด ({employees.length})
              </button>
              <button
                onClick={() => setCompanyFilter('ATC Logistics')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all shrink-0 flex items-center gap-1 ${
                  companyFilter === 'ATC Logistics'
                    ? 'bg-blue-500/30 text-blue-200 font-bold border border-blue-400/50 shadow'
                    : 'bg-white/5 text-white/60 hover:bg-white/10'
                }`}
              >
                <ShieldCheck className="w-3 h-3 text-blue-400" />
                ATC Logistics ({employees.filter(e => isAtcLogisticsCompany(e.company)).length})
              </button>
              <button
                onClick={() => setCompanyFilter('ATC Fleet')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all shrink-0 flex items-center gap-1 ${
                  companyFilter === 'ATC Fleet'
                    ? 'bg-amber-500/30 text-amber-200 font-bold border border-amber-400/50 shadow'
                    : 'bg-white/5 text-white/60 hover:bg-white/10'
                }`}
              >
                <Truck className="w-3 h-3 text-amber-400" />
                ATC Fleet ({employees.filter(e => isAtcFleetCompany(e.company)).length})
              </button>
            </div>

            {/* Status Filter */}
            <div className="flex gap-1 overflow-x-auto pb-1">
              {(['all', 'active', 'expiring_soon', 'expired'] as const).map(st => (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all shrink-0 ${
                    statusFilter === st
                      ? 'bg-white/20 text-white font-bold border border-white/20'
                      : 'bg-white/5 text-white/50 hover:bg-white/10'
                  }`}
                >
                  {st === 'all' && 'ทุกสถานะใบรับรอง'}
                  {st === 'active' && 'สมบูรณ์ (Active)'}
                  {st === 'expiring_soon' && 'ใกล้หมดอายุ'}
                  {st === 'expired' && 'หมดอายุ'}
                </button>
              ))}
            </div>
          </div>

          {/* Employee Cards List */}
          <div className="space-y-3">
            {filteredEmployees.map(emp => {
              // check license expiry
              const licDays = (new Date(emp.drivingLicenseExpiry).getTime() - Date.now()) / (1000 * 3600 * 24);
              const isLicExpired = licDays < 0;
              const isLicSoon = licDays >= 0 && licDays <= 30;

              // check if any cert expired
              const hasExpiredCert = emp.certifications.some(c => new Date(c.expiryDate).getTime() < Date.now());

              return (
                <div
                  key={emp.id}
                  className="bg-white/5 border border-white/10 hover:border-white/20 rounded-2xl p-4 transition-all space-y-3 shadow-md"
                >
                  {/* Employee Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center font-bold text-xs text-blue-300 shrink-0">
                        {emp.employeeCode.replace('ATC-FL-', '').replace('ATC-', '').replace('ONE-TM-', '').replace('SDX-', '')}
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm font-bold text-white">{emp.fullName}</h3>
                          <span className="text-[10px] font-mono text-blue-300 bg-blue-500/20 px-2 py-0.5 rounded-full border border-blue-400/30 font-bold">
                            {emp.employeeCode}
                          </span>
                          {emp.company && (
                            <span className="text-[10px] font-semibold text-emerald-300 bg-emerald-500/20 px-1.5 py-0.5 rounded border border-emerald-400/30">
                              {formatCompanyDisplay(emp.company)}
                            </span>
                          )}
                          {emp.badgeNumber && (
                            <span className="text-[10px] text-white/50 font-mono">
                              Badge: {emp.badgeNumber}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-white/70 font-medium mt-0.5">{emp.role}</div>
                        
                        <div className="text-[11px] text-white/50 flex items-center gap-3 mt-1.5 flex-wrap">
                          <span className="flex items-center gap-1 text-white/70"><Phone className="w-3 h-3 text-blue-400" /> {emp.phoneNumber}</span>
                          {emp.bloodType && (
                            <span className="flex items-center gap-1 text-red-300 bg-red-950/40 px-1.5 py-0.5 rounded border border-red-500/20 font-bold text-[10px]">
                              <Droplet className="w-2.5 h-2.5 text-red-400" /> กรุ๊ปเลือด {emp.bloodType}
                            </span>
                          )}
                          {emp.assignedVehiclePlate && (
                            <span className="flex items-center gap-1 text-amber-200 bg-amber-950/30 px-1.5 py-0.5 rounded border border-amber-500/20 text-[10px]">
                              <Truck className="w-2.5 h-2.5 text-amber-400" /> {emp.assignedVehiclePlate}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <div className="flex items-center gap-1 flex-wrap justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedDashboardDriverId(emp.id);
                            setActiveTab('dashboard');
                          }}
                          title="เปิดดูแดชบอร์ดพนักงานขับรถ"
                          className="px-2 py-1 bg-white/10 hover:bg-white/20 text-white/90 border border-white/15 rounded-lg text-[11px] font-medium flex items-center gap-1 transition-all cursor-pointer"
                        >
                          <LayoutDashboard className="w-3 h-3 text-blue-300" />
                          <span>แดชบอร์ด</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditEmployeeModal(emp)}
                          title="แก้ไขข้อมูลพนักงานขับรถ"
                          className="px-2 py-1 bg-amber-500/20 hover:bg-amber-500/35 text-amber-200 border border-amber-400/30 rounded-lg text-[11px] font-medium flex items-center gap-1 transition-all cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>แก้ไข</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEmployeeToDelete(emp)}
                          title="ลบข้อมูลพนักงานขับรถ"
                          className="px-2 py-1 bg-red-600/20 hover:bg-red-600/40 text-red-300 border border-red-500/30 rounded-lg text-[11px] font-medium flex items-center gap-1 transition-all cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>ลบ</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setSelectedEmployeeForCert(emp);
                          setShowAddCertModal(true);
                        }}
                        className="px-2.5 py-1 bg-blue-600/30 hover:bg-blue-600/50 text-blue-200 border border-blue-400/30 rounded-lg text-[11px] font-medium flex items-center gap-1 transition-all cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        ต่อ/เพิ่มใบรับรอง
                      </button>

                      {hasExpiredCert ? (
                        <span className="text-[10px] text-red-400 bg-red-950/60 border border-red-500/30 px-2 py-0.5 rounded-full font-bold flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" /> ขาดต่ออายุใบรับรอง
                        </span>
                      ) : (
                        <span className="text-[10px] text-emerald-400 bg-emerald-950/60 border border-emerald-500/30 px-2 py-0.5 rounded-full font-bold flex items-center gap-1">
                          <BadgeCheck className="w-3 h-3" /> ผ่านเกณฑ์ ATC QHSE
                        </span>
                      )}
                    </div>
                  </div>

                  {/* QHSE Compliance Bar & Details */}
                  <div className="bg-black/40 rounded-xl p-2.5 border border-white/5 space-y-2 text-xs">
                    {/* Row 1: Driving License */}
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2">
                        <FileCheck className="w-4 h-4 text-blue-400" />
                        <div>
                          <div className="font-semibold text-white/90">{emp.drivingLicenseType}</div>
                          <div className="text-[10px] text-white/40">วันหมดอายุใบอนุญาต: {emp.drivingLicenseExpiry}</div>
                        </div>
                      </div>
                      <div>
                        {isLicExpired ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-950/80 text-red-300 border border-red-500/40 flex items-center gap-1">
                            <AlertOctagon className="w-3 h-3 text-red-400" /> ใบขับขี่หมดอายุ
                          </span>
                        ) : isLicSoon ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-950/80 text-amber-300 border border-amber-500/40 flex items-center gap-1">
                            <Clock className="w-3 h-3 text-amber-400" /> ใกล้หมดอายุ ({Math.round(licDays)} วัน)
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-950/80 text-emerald-300 border border-emerald-500/40 flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3 text-emerald-400" /> ใบขับขี่มีผลบังคับใช้
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Row 2: Medical & Alcohol Screening */}
                    <div className="pt-2 border-t border-white/5 flex items-center justify-between text-[11px] text-white/60 flex-wrap gap-2">
                      <div className="flex items-center gap-3">
                        <span>🩺 ตรวจสุขภาพ Fit-to-Drive: <b className="text-white/80">{emp.medicalCheckupDate || 'สมบูรณ์'}</b></span>
                        <span>🍷 แอลกอฮอล์: <b className="text-emerald-400">{emp.alcoholTestStatus || '0.00 mg% (Pass)'}</b></span>
                      </div>
                      {emp.emergencyContact && (
                        <div className="text-white/50 text-[10px]">
                          ฉุกเฉิน: {emp.emergencyContact} {emp.emergencyContactPhone && `(${emp.emergencyContactPhone})`}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Certifications Sub-list */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold text-white/50 uppercase tracking-wider flex items-center justify-between">
                      <span>ใบรับรองความปลอดภัย & การฝึกอบรม ATC QHSE ({emp.certifications.length})</span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                      {emp.certifications.map(cert => {
                        const daysLeft = (new Date(cert.expiryDate).getTime() - Date.now()) / (1000 * 3600 * 24);
                        const isExpired = daysLeft < 0;
                        const isExpiringSoon = daysLeft >= 0 && daysLeft <= 30;

                        return (
                          <div
                            key={cert.id}
                            className={`p-2 rounded-xl border text-xs flex flex-col justify-between ${
                              isExpired
                                ? 'bg-red-950/20 border-red-500/30 text-red-200'
                                : isExpiringSoon
                                ? 'bg-amber-950/20 border-amber-500/30 text-amber-200'
                                : 'bg-white/5 border-white/5 text-white/80'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-1 mb-1">
                              <span className="font-semibold text-white/90 leading-tight">{cert.name}</span>
                              {isExpired ? (
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-red-500/30 text-red-300 shrink-0">
                                  หมดอายุ
                                </span>
                              ) : isExpiringSoon ? (
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-500/30 text-amber-300 shrink-0">
                                  เหลือ {Math.round(daysLeft)} วัน
                                </span>
                              ) : (
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/30 text-emerald-300 shrink-0">
                                  สมบูรณ์
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-white/40 flex items-center justify-between gap-2">
                              <span className="truncate">{cert.issuer}</span>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <span className="font-mono tabular-nums">หมดอายุ: {cert.expiryDate}</span>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteCertification(emp.id, cert.id)}
                                  title="ลบใบรับรองนี้"
                                  className="p-0.5 rounded text-white/35 hover:text-red-400 hover:bg-red-950/40 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}

            {filteredEmployees.length === 0 && (
              <div className="p-8 text-center bg-white/5 rounded-2xl border border-white/10 text-white/40 text-xs">
                ไม่พบข้อมูลผู้ขับขี่ที่ตรงกับเงื่อนไขการค้นหา
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: DAILY TASK ASSIGNMENT */}
      {activeTab === 'tasks' && (
        <div className="space-y-3">
          {/* Task Status Filters */}
          {/* Task Company & Status Filters */}
          <div className="flex flex-col md:flex-row gap-2 justify-between items-start md:items-center">
            <div className="flex flex-wrap items-center gap-1.5">
              {/* Task Company Filter */}
              <div className="flex gap-1 overflow-x-auto pb-1">
                <button
                  onClick={() => setTaskCompanyFilter('all')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all shrink-0 ${
                    taskCompanyFilter === 'all'
                      ? 'bg-blue-600 text-white font-bold shadow'
                      : 'bg-white/5 text-white/50 hover:bg-white/10'
                  }`}
                >
                  ทุกสังกัด ({tasks.length})
                </button>
                <button
                  onClick={() => setTaskCompanyFilter('ATC Logistics')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all shrink-0 flex items-center gap-1 ${
                    taskCompanyFilter === 'ATC Logistics'
                      ? 'bg-blue-500/30 text-blue-200 font-bold border border-blue-400/40 shadow'
                      : 'bg-white/5 text-white/60 hover:bg-white/10'
                  }`}
                >
                  <ShieldCheck className="w-3 h-3 text-blue-400" />
                  ATC Logistics ({tasks.filter(t => isAtcLogisticsCompany(t.company)).length})
                </button>
                <button
                  onClick={() => setTaskCompanyFilter('ATC Fleet')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all shrink-0 flex items-center gap-1 ${
                    taskCompanyFilter === 'ATC Fleet'
                      ? 'bg-amber-500/30 text-amber-200 font-bold border border-amber-400/40 shadow'
                      : 'bg-white/5 text-white/60 hover:bg-white/10'
                  }`}
                >
                  <Truck className="w-3 h-3 text-amber-400" />
                  ATC Fleet ({tasks.filter(t => isAtcFleetCompany(t.company)).length})
                </button>
              </div>

              {/* Status Filters */}
              <div className="flex gap-1 overflow-x-auto pb-1">
                {(['all', 'scheduled', 'in_progress', 'completed'] as const).map(st => (
                  <button
                    key={st}
                    onClick={() => setTaskStatusFilter(st)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all shrink-0 ${
                      taskStatusFilter === st
                        ? 'bg-white/20 text-white font-bold border border-white/20'
                        : 'bg-white/5 text-white/50 hover:bg-white/10'
                    }`}
                  >
                    {st === 'all' && 'ทุกสถานะ'}
                    {st === 'scheduled' && 'รอเริ่มงาน'}
                    {st === 'in_progress' && 'กำลังทำ'}
                    {st === 'completed' && 'เสร็จสิ้น'}
                  </button>
                ))}
              </div>
            </div>

            <button
              onClick={() => setShowCreateTaskModal(true)}
              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-semibold flex items-center gap-1 shadow-md transition-all cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" /> มอบหมายภารกิจใหม่
            </button>
          </div>

          {/* Task Cards */}
          <div className="space-y-3">
            {filteredTasks.map(task => {
              const allChecked =
                task.preTripChecklist.vehicleInspected &&
                task.preTripChecklist.blackSpotsBriefed &&
                task.preTripChecklist.fitForDutyConfirmed &&
                task.preTripChecklist.ppeChecked;

              return (
                <div
                  key={task.id}
                  className="bg-white/5 border border-white/10 hover:border-white/20 rounded-2xl p-4 transition-all space-y-3 shadow-md"
                >
                  {/* Task Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[10px] font-mono text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded border border-blue-400/20 font-bold">
                          {task.taskCode}
                        </span>
                        {task.company && (
                          <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold border ${
                            isAtcLogisticsCompany(task.company)
                              ? 'bg-blue-500/20 text-blue-300 border-blue-400/30'
                              : 'bg-amber-500/20 text-amber-300 border-amber-400/30'
                          }`}>
                            {formatCompanyDisplay(task.company)}
                          </span>
                        )}
                        {task.workOrderNumber && (
                          <span className="text-[10px] text-white/40 font-mono">
                            {task.workOrderNumber}
                          </span>
                        )}
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${
                            task.assignedRiskLevel === 'Critical'
                              ? 'bg-red-500/20 text-red-300 border border-red-500/30'
                              : task.assignedRiskLevel === 'High'
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                              : 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                          }`}
                        >
                          ความเสี่ยง: {task.assignedRiskLevel}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-white mt-1">{task.title}</h3>
                    </div>

                    <div>
                      {task.status === 'scheduled' && (
                        <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-white/10 text-white/70 border border-white/10">
                          รอเริ่มงาน
                        </span>
                      )}
                      {task.status === 'in_progress' && (
                        <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-500/20 text-blue-300 border border-blue-400/40 animate-pulse">
                          กำลังปฏิบัติงาน
                        </span>
                      )}
                      {task.status === 'completed' && (
                        <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">
                          เสร็จสิ้นแล้ว
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Route & Driver Details */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs bg-black/30 p-2.5 rounded-xl border border-white/5">
                    <div>
                      <div className="text-white/40 text-[10px]">ผู้ขับขี่และยานพาหนะ</div>
                      <div className="font-semibold text-white/90 flex items-center gap-1.5 mt-0.5">
                        <UserCheck className="w-3.5 h-3.5 text-blue-400" />
                        {task.assignedEmployeeName}
                      </div>
                      <div className="text-[11px] text-white/50 flex items-center gap-1.5 mt-0.5">
                        <Truck className="w-3.5 h-3.5 text-amber-400" />
                        {task.vehiclePlate} ({task.vehicleType})
                      </div>
                    </div>
                    <div>
                      <div className="text-white/40 text-[10px]">เส้นทางปฏิบัติภารกิจ</div>
                      <div className="font-semibold text-white/90 flex items-center gap-1.5 mt-0.5">
                        <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                        {task.origin} ➔ {task.destination}
                      </div>
                      {task.waypoints && task.waypoints.length > 0 && (
                        <div className="text-[10px] text-white/40 mt-0.5 truncate">
                          ผ่าน: {task.waypoints.join(', ')}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Pre-Trip Safety Checklist */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-white/70 flex items-center gap-1.5">
                        <CheckSquare className="w-4 h-4 text-emerald-400" />
                        การตรวจความปลอดภัยก่อนเดินทาง (Pre-Trip Inspection)
                      </span>
                      <span className={`text-[10px] font-bold ${allChecked ? 'text-emerald-400' : 'text-amber-400'}`}>
                        {allChecked ? '✅ ตรวจสอบครบถ้วน' : '⚠️ ยังตรวจไม่ครบทุกข้อ'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleChecklist(task.id, 'vehicleInspected')}
                        className={`p-2 rounded-xl text-left text-xs flex items-center gap-2 transition-all cursor-pointer ${
                          task.preTripChecklist.vehicleInspected
                            ? 'bg-emerald-950/40 text-emerald-200 border border-emerald-500/30'
                            : 'bg-white/5 text-white/40 border border-white/5 hover:bg-white/10'
                        }`}
                      >
                        <CheckCircle2 className={`w-3.5 h-3.5 ${task.preTripChecklist.vehicleInspected ? 'text-emerald-400' : 'text-white/20'}`} />
                        <span>ตรวจสภาพรถ (ยาง/เบรก/ระบบไฟ/ถังดับเพลิง)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleChecklist(task.id, 'blackSpotsBriefed')}
                        className={`p-2 rounded-xl text-left text-xs flex items-center gap-2 transition-all cursor-pointer ${
                          task.preTripChecklist.blackSpotsBriefed
                            ? 'bg-emerald-950/40 text-emerald-200 border border-emerald-500/30'
                            : 'bg-white/5 text-white/40 border border-white/5 hover:bg-white/10'
                        }`}
                      >
                        <CheckCircle2 className={`w-3.5 h-3.5 ${task.preTripChecklist.blackSpotsBriefed ? 'text-emerald-400' : 'text-white/20'}`} />
                        <span>บรีฟจุดเสี่ยง Black Spots ตามเส้นทาง</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleChecklist(task.id, 'fitForDutyConfirmed')}
                        className={`p-2 rounded-xl text-left text-xs flex items-center gap-2 transition-all cursor-pointer ${
                          task.preTripChecklist.fitForDutyConfirmed
                            ? 'bg-emerald-950/40 text-emerald-200 border border-emerald-500/30'
                            : 'bg-white/5 text-white/40 border border-white/5 hover:bg-white/10'
                        }`}
                      >
                        <CheckCircle2 className={`w-3.5 h-3.5 ${task.preTripChecklist.fitForDutyConfirmed ? 'text-emerald-400' : 'text-white/20'}`} />
                        <span>ยืนยันความพร้อมผู้ขับขี่ (แอลกอฮอล์ 0.00%)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleChecklist(task.id, 'ppeChecked')}
                        className={`p-2 rounded-xl text-left text-xs flex items-center gap-2 transition-all cursor-pointer ${
                          task.preTripChecklist.ppeChecked
                            ? 'bg-emerald-950/40 text-emerald-200 border border-emerald-500/30'
                            : 'bg-white/5 text-white/40 border border-white/5 hover:bg-white/10'
                        }`}
                      >
                        <CheckCircle2 className={`w-3.5 h-3.5 ${task.preTripChecklist.ppeChecked ? 'text-emerald-400' : 'text-white/20'}`} />
                        <span>ตรวจอุปกรณ์ PPE (หมวก/เสื้อสะท้อน/เซฟตี้)</span>
                      </button>
                    </div>
                  </div>

                  {/* Notes & Actions */}
                  {task.notes && (
                    <div className="text-xs text-white/60 bg-black/20 p-2 rounded-lg border border-white/5">
                      <span className="font-semibold text-white/80">หมายเหตุความปลอดภัย: </span>
                      {task.notes}
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-1">
                    <div className="text-[10px] text-white/30">
                      กะการทำงาน: {task.shift === 'morning' ? 'กะเช้า' : task.shift === 'afternoon' ? 'กะบ่าย' : 'กะดึก'} ({task.departureTime} น.)
                    </div>
                    <div className="flex items-center gap-1.5">
                      {task.status === 'scheduled' && (
                        <button
                          onClick={() => handleUpdateTaskStatus(task.id, 'in_progress')}
                          className="px-3 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer"
                        >
                          <Play className="w-3 h-3" /> เริ่มงาน (Start)
                        </button>
                      )}
                      {task.status === 'in_progress' && (
                        <button
                          onClick={() => handleUpdateTaskStatus(task.id, 'completed')}
                          className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer"
                        >
                          <CheckCircle2 className="w-3 h-3" /> เสร็จสิ้น (Complete)
                        </button>
                      )}
                      {task.status === 'completed' && (
                        <button
                          onClick={() => handleUpdateTaskStatus(task.id, 'in_progress')}
                          className="px-2.5 py-1 bg-white/10 hover:bg-white/20 text-white/60 rounded-lg text-[10px] flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" /> เปิดงานใหม่
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setTaskToDelete(task)}
                        title="ลบภารกิจนี้"
                        className="px-2 py-1 bg-red-600/20 hover:bg-red-600/40 text-red-300 border border-red-500/30 rounded-lg text-xs flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}

            {filteredTasks.length === 0 && (
              <div className="p-8 text-center bg-white/5 rounded-2xl border border-white/10 text-white/40 text-xs">
                ไม่พบงานที่มอบหมายตามสถานะที่เลือก
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL: REQUIREMENTS GUIDE FOR ONEONE T&M DRIVER */}
      {showRequirementsGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
          <div className="bg-[#121212] border border-blue-500/40 rounded-3xl max-w-2xl w-full p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto custom-scrollbar">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-500/20 border border-blue-400/40 flex items-center justify-center text-blue-400">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    คู่มือข้อกำหนดการขึ้นทะเบียนพนักงาน & ผู้ขับขี่ ATC
                  </h3>
                  <p className="text-xs text-white/50">ATC Road Safety & QHSE Driver Compliance Standards</p>
                </div>
              </div>
              <button
                onClick={() => setShowRequirementsGuide(false)}
                className="text-white/40 hover:text-white p-1 rounded-full cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Template Launchers from Guide */}
            <div className="bg-blue-950/40 border border-blue-500/30 rounded-2xl p-3.5 space-y-2">
              <div className="text-xs font-bold text-blue-300 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-blue-400" />
                <span>แม่แบบด่วน 1-Click สำหรับพนักงาน ATC Logistics & ATC Fleet:</span>
              </div>
              <p className="text-[11px] text-white/60">
                คลิกเลือกตำแหน่งเพื่อเปิดแบบฟอร์มพร้อมตั้งค่าข้อมูลที่จำเป็นให้อัตโนมัติ:
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    applyTemplate('sdx-heavy');
                    setShowRequirementsGuide(false);
                    setShowAddEmployeeModal(true);
                  }}
                  className="p-2 rounded-xl bg-blue-900/40 hover:bg-blue-600/50 text-white text-[11px] font-semibold text-center border border-blue-400/30 transition-all cursor-pointer"
                >
                  🚚 ATC รถบรรทุก 10 ล้อ (ท.2)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    applyTemplate('sdx-trailer');
                    setShowRequirementsGuide(false);
                    setShowAddEmployeeModal(true);
                  }}
                  className="p-2 rounded-xl bg-blue-900/40 hover:bg-blue-600/50 text-white text-[11px] font-semibold text-center border border-blue-400/30 transition-all cursor-pointer"
                >
                  🚛 ATC รถพ่วง 18 ล้อ (ท.3)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    applyTemplate('sdx-hazmat');
                    setShowRequirementsGuide(false);
                    setShowAddEmployeeModal(true);
                  }}
                  className="p-2 rounded-xl bg-blue-900/40 hover:bg-blue-600/50 text-white text-[11px] font-semibold text-center border border-blue-400/30 transition-all cursor-pointer"
                >
                  ☣️ ATC วัตถุอันตราย (ท.4)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    applyTemplate('trailer');
                    setShowRequirementsGuide(false);
                    setShowAddEmployeeModal(true);
                  }}
                  className="p-2 rounded-xl bg-amber-950/40 hover:bg-amber-600/40 text-amber-200 text-[11px] font-semibold text-center border border-amber-400/30 transition-all cursor-pointer"
                >
                  🚛 Fleet รถพ่วง (ท.3)
                </button>
              </div>
            </div>

            {/* Checklist items detailed breakdown */}
            <div className="space-y-3 text-xs">
              {/* Category 1 */}
              <div className="bg-white/5 border border-white/10 rounded-2xl p-3.5 space-y-2">
                <div className="font-bold text-white text-sm flex items-center gap-2 text-blue-400">
                  <UserCheck className="w-4 h-4" />
                  1. ข้อมูลระบุตัวตนและประวัติสุขภาพ (Driver Identity & Medical Fitness)
                </div>
                <div className="space-y-1.5 pl-6 text-white/70">
                  <div className="flex items-start gap-1.5">
                    <span className="text-blue-400 font-bold">•</span>
                    <span><b>รหัสพนักงาน (Employee Code):</b> กำหนดรูปแบบมาตรฐาน เช่น <code className="text-blue-300 bg-white/5 px-1 py-0.5 rounded font-mono">ATC-FL-XXX</code> สำหรับ ATC Fleet หรือ <code className="text-blue-300 bg-white/5 px-1 py-0.5 rounded font-mono">ATC-XXX</code></span>
                  </div>
                  <div className="flex items-start gap-1.5">
                    <span className="text-blue-400 font-bold">•</span>
                    <span><b>เลขประจำตัวผู้ขับขี่ (Driver Badge ID):</b> สำหรับเชื่อมต่อระบบบัตรสแกนหน้าและ GPS Telematics</span>
                  </div>
                  <div className="flex items-start gap-1.5">
                    <span className="text-blue-400 font-bold">•</span>
                    <span><b>กรุ๊ปเลือด (Blood Type):</b> จำเป็นต้องระบุ (A, B, AB, O / Rh+) เพื่อความรวดเร็วในการส่งต่อโรงพยาบาลกรณีเหตุฉุกเฉิน</span>
                  </div>
                  <div className="flex items-start gap-1.5">
                    <span className="text-blue-400 font-bold">•</span>
                    <span><b>บุคคลและเบอร์ติดต่อฉุกเฉิน (Emergency Contact):</b> ระบุชื่อผู้ติดต่อ ความสัมพันธ์ (เช่น ภรรยา, บิดา/มารดา) และเบอร์ที่ติดต่อได้ทันที 24 ชม.</span>
                  </div>
                  <div className="flex items-start gap-1.5">
                    <span className="text-blue-400 font-bold">•</span>
                    <span><b>ใบรับรองแพทย์ Fit-to-Drive:</b> วันที่ตรวจสุขภาพประจำปี ตรวจสายตา การได้ยิน และโรคประจำตัว (อายุไม่เกิน 1 ปี)</span>
                  </div>
                  <div className="flex items-start gap-1.5">
                    <span className="text-blue-400 font-bold">•</span>
                    <span><b>มาตรการ Zero Tolerance:</b> ผลตรวจวัดระดับแอลกอฮอล์ต้องเป็น <b>0.00 mg%</b> ก่อนสตาร์ตเครื่องทุกครั้ง</span>
                  </div>
                </div>
              </div>

              {/* Category 2 */}
              <div className="bg-white/5 border border-white/10 rounded-2xl p-3.5 space-y-2">
                <div className="font-bold text-white text-sm flex items-center gap-2 text-amber-400">
                  <FileCheck className="w-4 h-4" />
                  2. ประเภทใบอนุญาตขับรถตามกฎหมายกรมการขนส่งทางบก (DLT License Types)
                </div>
                <div className="space-y-1.5 pl-6 text-white/70">
                  <div className="flex items-start gap-1.5">
                    <span className="text-amber-400 font-bold">•</span>
                    <span><b>ชนิด ท.2 (สาธารณะ):</b> สำหรับขับขี่รถบรรทุกหนัก 6 ล้อ และ 10 ล้อทั่วไป (Rigid Trucks) และรถตู้บริการ</span>
                  </div>
                  <div className="flex items-start gap-1.5">
                    <span className="text-amber-400 font-bold">•</span>
                    <span><b>ชนิด ท.3 (รถพ่วง/ลากจูง):</b> สำหรับขับขี่รถพ่วง 18 ล้อ รถหัวลากกึ่งพ่วง (Semi-trailer, Flatbed, Lowbed)</span>
                  </div>
                  <div className="flex items-start gap-1.5">
                    <span className="text-amber-400 font-bold">•</span>
                    <span><b>ชนิด ท.4 (ขนส่งวัตถุอันตราย):</b> บังคับเด็ดขาดสำหรับรถบรรทุกสารเคมี น้ำมันเชื้อเพลิง แก๊สไวไฟ หรือของเสียอันตราย (ADR)</span>
                  </div>
                  <div className="flex items-start gap-1.5">
                    <span className="text-amber-400 font-bold">•</span>
                    <span><b>เงื่อนไขวันหมดอายุ:</b> ระบบจะแจ้งเตือนอัตโนมัติเมื่อเหลือเวลาต่ำกว่า 30 วัน หากหมดอายุจะไม่สามารถมอบหมายงานได้</span>
                  </div>
                </div>
              </div>

              {/* Category 3 */}
              <div className="bg-white/5 border border-white/10 rounded-2xl p-3.5 space-y-2">
                <div className="font-bold text-white text-sm flex items-center gap-2 text-emerald-400">
                  <Award className="w-4 h-4" />
                  3. ใบรับรองภาคบังคับของ ATC QHSE Academy (Mandatory Certifications)
                </div>
                <div className="space-y-1.5 pl-6 text-white/70">
                  <div className="flex items-start gap-1.5">
                    <span className="text-emerald-400 font-bold">•</span>
                    <span><b>Defensive Driving Course (DDC Level 1-3):</b> หลักสูตรการขับขี่เชิงป้องกันอุบัติเหตุ (ต่ออายุทุก 2 ปี)</span>
                  </div>
                  <div className="flex items-start gap-1.5">
                    <span className="text-emerald-400 font-bold">•</span>
                    <span><b>Fatigue Management & Journey Risk:</b> การประเมินความเสี่ยงระหว่างทางและสุขอนามัยการนอนหลับพักผ่อน (ขั้นต่ำ 8 ชม.)</span>
                  </div>
                  <div className="flex items-start gap-1.5">
                    <span className="text-emerald-400 font-bold">•</span>
                    <span><b>First Aid & Basic Life Support (CPR):</b> การปฐมพยาบาลเบื้องต้นและการรับมือเหตุฉุกเฉินบนทางหลวง</span>
                  </div>
                  <div className="flex items-start gap-1.5">
                    <span className="text-emerald-400 font-bold">•</span>
                    <span><b>Hazardous Materials / ADR:</b> การระงับเหตุสารเคมีรั่วไหลและการอ่านเอกสารกำกับการขนส่ง (SDS/Tremcard)</span>
                  </div>
                </div>
              </div>

              {/* Category 4 */}
              <div className="bg-white/5 border border-white/10 rounded-2xl p-3.5 space-y-2">
                <div className="font-bold text-white text-sm flex items-center gap-2 text-purple-400">
                  <CheckSquare className="w-4 h-4" />
                  4. การตรวจเช็กสภาพก่อนปล่อยรถ (Pre-Trip Dispatch Checklist)
                </div>
                <div className="space-y-1.5 pl-6 text-white/70">
                  <div className="flex items-start gap-1.5">
                    <span className="text-purple-400 font-bold">•</span>
                    <span><b>ตรวจสภาพรถ 360 องศา:</b> สภาพดอกยาง, ผ้าเบรก, ระบบไฟเลี้ยว/ไฟหน้า/ไฟถอย, ถังดับเพลิงประจำรถ</span>
                  </div>
                  <div className="flex items-start gap-1.5">
                    <span className="text-purple-400 font-bold">•</span>
                    <span><b>บรีฟจุดเสี่ยง Black Spots:</b> ตรวจสอบพิกัดเสี่ยงจากแอป (ทางโค้งหักศอก, ทางแยกอันตราย, พื้นที่ฝนตกถนนลื่น)</span>
                  </div>
                  <div className="flex items-start gap-1.5">
                    <span className="text-purple-400 font-bold">•</span>
                    <span><b>อุปกรณ์คุ้มครองความปลอดภัย (PPE):</b> หมวกนิรภัย, เสื้อกั๊กสะท้อนแสง, รองเท้าหัวเหล็ก, แว่นตานิรภัย</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setShowRequirementsGuide(false)}
                className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl text-xs shadow-lg transition-all cursor-pointer"
              >
                เข้าใจแล้ว ปิดหน้าต่างนี้ (Got It)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD OR EDIT EMPLOYEE */}
      {showAddEmployeeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
          <div className="bg-[#121212] border border-white/20 rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto custom-scrollbar">
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <div className="flex items-center gap-2">
                {editingEmployee ? (
                  <Pencil className="w-5 h-5 text-amber-400" />
                ) : (
                  <UserPlus className="w-5 h-5 text-blue-400" />
                )}
                <h3 className="text-base font-bold text-white">
                  {editingEmployee
                    ? `แก้ไขข้อมูลผู้ขับขี่: ${editingEmployee.employeeCode}`
                    : 'ลงทะเบียนผู้ขับขี่ ATC Road Safety'}
                </h3>
              </div>
              <button
                onClick={() => {
                  setShowAddEmployeeModal(false);
                  setEditingEmployee(null);
                }}
                className="text-white/40 hover:text-white p-1 rounded-full cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Template Buttons (only during Add mode) */}
            {!editingEmployee && (
            <div className="bg-blue-950/40 p-3 rounded-2xl border border-blue-500/30 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-blue-300 flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-yellow-400" />
                  เลือกแม่แบบด่วน (One-Click Quick Templates):
                </span>
                <button
                  type="button"
                  onClick={() => setShowRequirementsGuide(true)}
                  className="text-[10px] text-blue-400 hover:underline cursor-pointer"
                >
                  ดูข้อกำหนด ↗
                </button>
              </div>
              <div className="space-y-1.5">
                <div className="text-[10px] font-bold text-blue-300 uppercase tracking-wider flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-blue-400" />
                  แม่แบบพนักงาน ATC Logistics:
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => applyTemplate('sdx-heavy')}
                    className="py-1.5 px-2 bg-blue-900/40 hover:bg-blue-600/50 rounded-xl text-left border border-blue-400/30 transition-all cursor-pointer flex items-center gap-1.5"
                  >
                    <span>🚚</span>
                    <span className="font-semibold text-white">ATC รถบรรทุกหนัก 10 ล้อ (ท.2)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => applyTemplate('sdx-trailer')}
                    className="py-1.5 px-2 bg-blue-900/40 hover:bg-blue-600/50 rounded-xl text-left border border-blue-400/30 transition-all cursor-pointer flex items-center gap-1.5"
                  >
                    <span>🚛</span>
                    <span className="font-semibold text-white">ATC รถพ่วง 18 ล้อ (ท.3)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => applyTemplate('sdx-hazmat')}
                    className="py-1.5 px-2 bg-blue-900/40 hover:bg-blue-600/50 rounded-xl text-left border border-blue-400/30 transition-all cursor-pointer flex items-center gap-1.5"
                  >
                    <span>☣️</span>
                    <span className="font-semibold text-white">ATC วัตถุอันตรายเคมี (ท.4)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => applyTemplate('sdx-supervisor')}
                    className="py-1.5 px-2 bg-blue-900/40 hover:bg-blue-600/50 rounded-xl text-left border border-blue-400/30 transition-all cursor-pointer flex items-center gap-1.5"
                  >
                    <span>🛡️</span>
                    <span className="font-semibold text-white">ATC จัดรถ & ความปลอดภัย</span>
                  </button>
                </div>
              </div>

              <div className="space-y-1.5 pt-1 border-t border-white/10">
                <div className="text-[10px] font-bold text-amber-300 uppercase tracking-wider flex items-center gap-1">
                  <Truck className="w-3.5 h-3.5 text-amber-400" />
                  แม่แบบผู้ขับขี่ ATC Fleet:
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => applyTemplate('trailer')}
                    className="py-1.5 px-2 bg-white/5 hover:bg-amber-600/30 rounded-xl text-left border border-white/5 transition-all cursor-pointer flex items-center gap-1.5"
                  >
                    <span>🚛</span>
                    <span className="font-medium text-white/90">ATC Fleet รถพ่วง 18 ล้อ (ท.3)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => applyTemplate('hazmat')}
                    className="py-1.5 px-2 bg-white/5 hover:bg-amber-600/30 rounded-xl text-left border border-white/5 transition-all cursor-pointer flex items-center gap-1.5"
                  >
                    <span>☣️</span>
                    <span className="font-medium text-white/90">ATC Fleet สารเคมี (ท.4)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => applyTemplate('heavy')}
                    className="py-1.5 px-2 bg-white/5 hover:bg-amber-600/30 rounded-xl text-left border border-white/5 transition-all cursor-pointer flex items-center gap-1.5"
                  >
                    <span>🚚</span>
                    <span className="font-medium text-white/90">ATC Fleet รถบรรทุก 10 ล้อ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => applyTemplate('patrol')}
                    className="py-1.5 px-2 bg-white/5 hover:bg-amber-600/30 rounded-xl text-left border border-white/5 transition-all cursor-pointer flex items-center gap-1.5"
                  >
                    <span>🛡️</span>
                    <span className="font-medium text-white/90">ATC Fleet รถตรวจการณ์</span>
                  </button>
                </div>
              </div>
            </div>
            )}

            <form onSubmit={handleAddEmployee} className="space-y-3 text-xs">
              {/* Company & Code */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-white/70 font-semibold mb-1">สังกัดบริษัท (Company)</label>
                  <select
                    value={newEmpCompany}
                    onChange={(e) => setNewEmpCompany(e.target.value as any)}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white focus:border-blue-500 focus:outline-none"
                  >
                    <option value="ATC Logistics">ATC Logistics</option>
                    <option value="ATC Fleet">ATC Fleet</option>
                  </select>
                </div>
                <div>
                  <label className="block text-white/70 font-semibold mb-1">รหัสพนักงาน (Code)</label>
                  <input
                    type="text"
                    required
                    placeholder="เช่น ATC-105"
                    value={newEmpCode}
                    onChange={(e) => setNewEmpCode(e.target.value)}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white placeholder-white/30 focus:border-blue-500 focus:outline-none font-mono"
                  />
                </div>
              </div>

              {/* Full Name & Badge */}
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="block text-white/70 font-semibold mb-1">ชื่อ-นามสกุล (Full Name)</label>
                  <input
                    type="text"
                    required
                    placeholder="เช่น สมเกียรติ มั่นคง (Somkiat M.)"
                    value={newEmpName}
                    onChange={(e) => setNewEmpName(e.target.value)}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white placeholder-white/30 focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-white/70 font-semibold mb-1">รหัสบัตรคนขับ</label>
                  <input
                    type="text"
                    placeholder="DRV-ATC-..."
                    value={newEmpBadgeNumber}
                    onChange={(e) => setNewEmpBadgeNumber(e.target.value)}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white placeholder-white/30 focus:border-blue-500 focus:outline-none font-mono"
                  />
                </div>
              </div>

              {/* Role & Department */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-white/70 font-semibold mb-1">ตำแหน่ง (Role)</label>
                  <input
                    type="text"
                    required
                    value={newEmpRole}
                    onChange={(e) => setNewEmpRole(e.target.value)}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-white/70 font-semibold mb-1">แผนก/ศูนย์ปฏิบัติการ</label>
                  <input
                    type="text"
                    value={newEmpDept}
                    onChange={(e) => setNewEmpDept(e.target.value)}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Phone, Blood Type, Plate */}
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-white/70 font-semibold mb-1">เบอร์โทรศัพท์</label>
                  <input
                    type="text"
                    placeholder="08X-XXX-XXXX"
                    value={newEmpPhone}
                    onChange={(e) => setNewEmpPhone(e.target.value)}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white placeholder-white/30 focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-white/70 font-semibold mb-1">กรุ๊ปเลือด</label>
                  <select
                    value={newEmpBloodType}
                    onChange={(e) => setNewEmpBloodType(e.target.value)}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white focus:border-blue-500 focus:outline-none"
                  >
                    <option value="A+">A+ (Rh Positive)</option>
                    <option value="B+">B+ (Rh Positive)</option>
                    <option value="O+">O+ (Rh Positive)</option>
                    <option value="AB+">AB+ (Rh Positive)</option>
                    <option value="A-">A- (Rh Negative)</option>
                    <option value="B-">B- (Rh Negative)</option>
                    <option value="O-">O- (Rh Negative)</option>
                    <option value="AB-">AB- (Rh Negative)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-white/70 font-semibold mb-1">ทะเบียนรถประจำ</label>
                  <input
                    type="text"
                    placeholder="70-XXXX พิษณุโลก"
                    value={newEmpVehiclePlate}
                    onChange={(e) => setNewEmpVehiclePlate(e.target.value)}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white placeholder-white/30 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Emergency Contact */}
              <div className="grid grid-cols-2 gap-2 bg-black/30 p-2.5 rounded-xl border border-white/5">
                <div>
                  <label className="block text-white/70 font-semibold mb-1">ผู้ติดต่อฉุกเฉิน (ชื่อ & ความสัมพันธ์)</label>
                  <input
                    type="text"
                    placeholder="เช่น วรรณา (ภรรยา)"
                    value={newEmpEmergencyName}
                    onChange={(e) => setNewEmpEmergencyName(e.target.value)}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white placeholder-white/30 focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-white/70 font-semibold mb-1">เบอร์ติดต่อฉุกเฉิน 24 ชม.</label>
                  <input
                    type="text"
                    placeholder="08X-XXX-XXXX"
                    value={newEmpEmergencyPhone}
                    onChange={(e) => setNewEmpEmergencyPhone(e.target.value)}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white placeholder-white/30 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* License Type & Expiry */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-white/70 font-semibold mb-1">ประเภทใบอนุญาตขับรถ</label>
                  <select
                    value={newEmpLicenseType}
                    onChange={(e) => setNewEmpLicenseType(e.target.value)}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white focus:border-blue-500 focus:outline-none"
                  >
                    <option value="ใบอนุญาตขับรถชนิดที่ 3 (ท.3 รถพ่วง/ลากจูง)">ชนิดที่ 3 (ท.3 รถพ่วง 18 ล้อ)</option>
                    <option value="ใบอนุญาตขับรถชนิดที่ 4 (ท.4 วัตถุอันตราย)">ชนิดที่ 4 (ท.4 วัตถุอันตราย ADR)</option>
                    <option value="ใบอนุญาตขับรถชนิดที่ 2 (ท.2 สาธารณะ)">ชนิดที่ 2 (ท.2 สาธารณะ 10 ล้อ)</option>
                    <option value="ใบอนุญาตขับรถส่วนบุคคล (ท.1/บ.2)">ส่วนบุคคล (บ.2 ทั่วไป)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-white/70 font-semibold mb-1">วันหมดอายุใบอนุญาตขับรถ</label>
                  <input
                    type="date"
                    required
                    value={newEmpLicenseExpiry}
                    onChange={(e) => setNewEmpLicenseExpiry(e.target.value)}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Fit-to-Drive and Alcohol Checklist */}
              <div className="grid grid-cols-2 gap-2 bg-emerald-950/20 p-2.5 rounded-xl border border-emerald-500/20">
                <div>
                  <label className="block text-emerald-200 font-semibold mb-1">ตรวจสุขภาพ Fit-to-Drive ล่าสุด</label>
                  <input
                    type="date"
                    value={newEmpMedicalDate}
                    onChange={(e) => setNewEmpMedicalDate(e.target.value)}
                    className="w-full bg-white/5 border border-emerald-500/30 rounded-xl px-3 py-2 text-white focus:border-emerald-400 focus:outline-none"
                  />
                </div>
                <div className="flex flex-col justify-center">
                  <label className="block text-emerald-200 font-semibold mb-1">ตรวจวัดแอลกอฮอล์ (0.00 mg%)</label>
                  <label className="flex items-center gap-2 cursor-pointer mt-1">
                    <input
                      type="checkbox"
                      checked={newEmpAlcoholPass}
                      onChange={(e) => setNewEmpAlcoholPass(e.target.checked)}
                      className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                    />
                    <span className="text-white/80 font-medium">ผ่านเกณฑ์ Zero Tolerance (0.00 mg%)</span>
                  </label>
                </div>
              </div>

              {/* Operational Status, Experience & QHSE Score */}
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-white/70 font-semibold mb-1">สถานะปฏิบัติงาน</label>
                  <select
                    value={newEmpStatus}
                    onChange={(e) => setNewEmpStatus(e.target.value as SDXEmployee['status'])}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white focus:border-blue-500 focus:outline-none"
                  >
                    <option value="active">พร้อมปฏิบัติงาน (Active)</option>
                    <option value="on_duty">กำลังวิ่งงาน (On Duty)</option>
                    <option value="leave">ลางาน (Leave)</option>
                    <option value="suspended">พักงาน (Suspended)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-white/70 font-semibold mb-1">ประสบการณ์ (ปี)</label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={newEmpYearsExp}
                    onChange={(e) => setNewEmpYearsExp(Number(e.target.value))}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white focus:border-blue-500 focus:outline-none font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-white/70 font-semibold mb-1">คะแนน QHSE (0-100)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={newEmpQhseScore}
                    onChange={(e) => setNewEmpQhseScore(Number(e.target.value))}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white focus:border-blue-500 focus:outline-none font-mono tabular-nums"
                  />
                </div>
              </div>

              {/* Mandatory Certifications Checkboxes (only on initial creation) */}
              {!editingEmployee && (
              <div className="space-y-1.5 pt-1">
                <label className="block text-white/70 font-semibold">ใบรับรอง ATC QHSE ที่มีผลบังคับใช้:</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                  <label className="flex items-center gap-2 p-2 bg-white/5 rounded-xl border border-white/5 cursor-pointer hover:bg-white/10">
                    <input
                      type="checkbox"
                      checked={includeDDC}
                      onChange={(e) => setIncludeDDC(e.target.checked)}
                      className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                    />
                    <span className="text-white/90">DDC Level 3 (Defensive Driving)</span>
                  </label>
                  <label className="flex items-center gap-2 p-2 bg-white/5 rounded-xl border border-white/5 cursor-pointer hover:bg-white/10">
                    <input
                      type="checkbox"
                      checked={includeFatigue}
                      onChange={(e) => setIncludeFatigue(e.target.checked)}
                      className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                    />
                    <span className="text-white/90">Fatigue &amp; Journey Risk Management</span>
                  </label>
                  <label className="flex items-center gap-2 p-2 bg-white/5 rounded-xl border border-white/5 cursor-pointer hover:bg-white/10">
                    <input
                      type="checkbox"
                      checked={includeFirstAid}
                      onChange={(e) => setIncludeFirstAid(e.target.checked)}
                      className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                    />
                    <span className="text-white/90">First Aid &amp; CPR (สภากาชาดไทย)</span>
                  </label>
                  <label className="flex items-center gap-2 p-2 bg-white/5 rounded-xl border border-white/5 cursor-pointer hover:bg-white/10">
                    <input
                      type="checkbox"
                      checked={includeHazMat}
                      onChange={(e) => setIncludeHazMat(e.target.checked)}
                      className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                    />
                    <span className="text-white/90">HazMat Transport (ท.4 / ADR)</span>
                  </label>
                </div>
              </div>
              )}

              <div className="flex gap-2 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddEmployeeModal(false);
                    setEditingEmployee(null);
                  }}
                  className="flex-1 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-medium cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold shadow-lg cursor-pointer"
                >
                  {editingEmployee ? 'บันทึกการแก้ไขข้อมูล' : 'บันทึกผู้ขับขี่ ATC'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD / RENEW CERTIFICATION */}
      {showAddCertModal && selectedEmployeeForCert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
          <div className="bg-[#121212] border border-white/20 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Award className="w-5 h-5 text-blue-400" />
                ต่อ/เพิ่มใบรับรอง: {selectedEmployeeForCert.fullName}
              </h3>
              <button
                onClick={() => setShowAddCertModal(false)}
                className="text-white/40 hover:text-white p-1 rounded-full cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddCertificate} className="space-y-3 text-xs">
              <div>
                <label className="block text-white/70 font-semibold mb-1">ชื่อหลักสูตร / ใบรับรอง (Certification Name)</label>
                <select
                  value={newCertName}
                  onChange={(e) => setNewCertName(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white focus:border-blue-500 focus:outline-none mb-1"
                >
                  <option value="Defensive Driving Course (DDC Level 3)">Defensive Driving Course (DDC Level 3)</option>
                  <option value="Defensive Driving Course (DDC Level 2)">Defensive Driving Course (DDC Level 2)</option>
                  <option value="Hazardous Materials Transport (ท.4 / ADR)">Hazardous Materials Transport (ท.4 / ADR)</option>
                  <option value="Fatigue Management & Journey Risk Prevention">Fatigue Management & Journey Risk Prevention</option>
                  <option value="First Aid & Basic Life Support (CPR)">First Aid & Basic Life Support (CPR)</option>
                  <option value="Chemical Spill Response & Emergency Control">Chemical Spill Response & Emergency Control</option>
                </select>
                <input
                  type="text"
                  placeholder="หรือพิมพ์ชื่อหลักสูตรอื่น..."
                  value={newCertName}
                  onChange={(e) => setNewCertName(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-1.5 text-white placeholder-white/30 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-white/70 font-semibold mb-1">หน่วยงานผู้ออกใบรับรอง (Issuer)</label>
                <input
                  type="text"
                  required
                  placeholder="เช่น ATC QHSE Academy, กรมการขนส่งทางบก"
                  value={newCertIssuer}
                  onChange={(e) => setNewCertIssuer(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white placeholder-white/30 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-white/70 font-semibold mb-1">หมายเลขใบรับรอง (Certificate No.)</label>
                <input
                  type="text"
                  placeholder="เช่น DDC-2025-ATC-9901"
                  value={newCertNumber}
                  onChange={(e) => setNewCertNumber(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white placeholder-white/30 focus:border-blue-500 focus:outline-none font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-white/70 font-semibold mb-1">วันที่ออกใบรับรอง</label>
                  <input
                    type="date"
                    value={newCertIssueDate}
                    onChange={(e) => setNewCertIssueDate(e.target.value)}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-white/70 font-semibold mb-1">วันหมดอายุ (Expiry Date)</label>
                  <input
                    type="date"
                    required
                    value={newCertExpiryDate}
                    onChange={(e) => setNewCertExpiryDate(e.target.value)}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setShowAddCertModal(false)}
                  className="flex-1 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-medium cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold shadow-lg cursor-pointer"
                >
                  บันทึกใบรับรอง
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CREATE DAILY TASK ASSIGNMENT */}
      {showCreateTaskModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
          <div className="bg-[#121212] border border-white/20 rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto custom-scrollbar">
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Briefcase className="w-5 h-5 text-blue-400" />
                มอบหมายภารกิจขนส่งประจำวัน (ATC Road Safety)
              </h3>
              <button
                onClick={() => setShowCreateTaskModal(false)}
                className="text-white/40 hover:text-white p-1 rounded-full cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Context & Preset Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={fillRanongRouteTask}
                className="p-2 rounded-xl bg-emerald-950/40 border border-emerald-500/40 text-emerald-200 text-xs font-semibold flex items-center gap-1.5 hover:bg-emerald-900/40 transition-all cursor-pointer shadow-sm text-left"
              >
                <MapPin className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="truncate">📍 เส้นทางระนอง (The Galla Hotel ➔ ท่าเรือแหลมเงิน)</span>
              </button>
              {(currentAnalysis || currentJourneyPlan) && (
                <button
                  type="button"
                  onClick={pullFromCurrentContext}
                  className="p-2 rounded-xl bg-blue-950/40 border border-blue-500/40 text-blue-200 text-xs font-semibold flex items-center gap-1.5 hover:bg-blue-900/40 transition-all cursor-pointer shadow-sm text-left"
                >
                  <Sparkles className="w-4 h-4 text-blue-400 shrink-0" />
                  <span className="truncate">⚡ ดึงข้อมูลจากการวิเคราะห์ปัจจุบัน</span>
                </button>
              )}
            </div>

            <form onSubmit={handleCreateTask} className="space-y-3 text-xs">
              <div>
                <label className="block text-white/70 font-semibold mb-1">ชื่องาน / ภารกิจ (Task Title)</label>
                <input
                  type="text"
                  required
                  placeholder="เช่น ภารกิจ ATC Logistics: ขนส่งสินค้า The Galla Hotel ➔ ท่าเรือแหลมเงิน ระนอง"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white placeholder-white/30 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-white/70 font-semibold mb-1">สังกัดงาน (Company)</label>
                  <select
                    value={taskCompany}
                    onChange={(e) => setTaskCompany(e.target.value as any)}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white focus:border-blue-500 focus:outline-none"
                  >
                    <option value="ATC Logistics">ATC Logistics</option>
                    <option value="ATC Fleet">ATC Fleet</option>
                  </select>
                </div>
                <div>
                  <label className="block text-white/70 font-semibold mb-1">เลขที่ใบสั่งงาน</label>
                  <input
                    type="text"
                    placeholder="เช่น ATC-WO-2025-0881"
                    value={taskWorkOrder}
                    onChange={(e) => setTaskWorkOrder(e.target.value)}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white placeholder-white/30 focus:border-blue-500 focus:outline-none font-mono"
                  />
                </div>
                <div>
                  <label className="block text-white/70 font-semibold mb-1">ระดับความเสี่ยง</label>
                  <select
                    value={taskRiskLevel}
                    onChange={(e) => setTaskRiskLevel(e.target.value as any)}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white focus:border-blue-500 focus:outline-none"
                  >
                    <option value="Critical">Critical (วิกฤต)</option>
                    <option value="High">High (สูง - ทางโค้ง/เขา)</option>
                    <option value="Medium">Medium (ปานกลาง)</option>
                    <option value="Low">Low (ต่ำ)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-white/70 font-semibold mb-1">เลือกผู้ขับขี่ที่พร้อมปฏิบัติงาน (Assigned Driver)</label>
                <select
                  required
                  value={taskAssignedEmpId}
                  onChange={(e) => {
                    setTaskAssignedEmpId(e.target.value);
                    const found = employees.find(em => em.id === e.target.value);
                    if (found) {
                      if (found.assignedVehiclePlate) setTaskVehiclePlate(found.assignedVehiclePlate);
                      if (found.company) setTaskCompany(formatCompanyDisplay(found.company) as any);
                    }
                  }}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white focus:border-blue-500 focus:outline-none"
                >
                  <option value="">-- กรุณาเลือกผู้ขับขี่ ATC --</option>
                  <optgroup label="🏢 พนักงาน ATC Logistics">
                    {employees.filter(e => isAtcLogisticsCompany(e.company)).map(emp => {
                      const hasExpired = emp.certifications.some(c => new Date(c.expiryDate).getTime() < Date.now());
                      return (
                        <option key={emp.id} value={emp.id}>
                          {emp.fullName} ({emp.employeeCode}) {hasExpired ? '⚠️ [มีใบรับรองหมดอายุ]' : '✅ [พร้อมปฏิบัติงาน]'}
                        </option>
                      );
                    })}
                  </optgroup>
                  <optgroup label="🚛 ผู้ขับขี่ ATC Fleet">
                    {employees.filter(e => isAtcFleetCompany(e.company)).map(emp => {
                      const hasExpired = emp.certifications.some(c => new Date(c.expiryDate).getTime() < Date.now());
                      return (
                        <option key={emp.id} value={emp.id}>
                          {emp.fullName} ({emp.employeeCode}) {hasExpired ? '⚠️ [มีใบรับรองหมดอายุ]' : '✅ [พร้อมปฏิบัติงาน]'}
                        </option>
                      );
                    })}
                  </optgroup>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-white/70 font-semibold mb-1">ทะเบียนรถ (Vehicle Plate)</label>
                  <input
                    type="text"
                    placeholder="เช่น 70-9821 พิษณุโลก"
                    value={taskVehiclePlate}
                    onChange={(e) => setTaskVehiclePlate(e.target.value)}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white placeholder-white/30 focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-white/70 font-semibold mb-1">ประเภทยานพาหนะ</label>
                  <select
                    value={taskVehicleType}
                    onChange={(e) => setTaskVehicleType(e.target.value)}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white focus:border-blue-500 focus:outline-none"
                  >
                    <option value="18-Wheel Trailer">รถพ่วง 18 ล้อ (Trailer)</option>
                    <option value="10-Wheel Truck">รถบรรทุก 10 ล้อ</option>
                    <option value="Chemical Tanker">รถบรรทุกสารเคมี/ก๊าซ (HazMat)</option>
                    <option value="Safety Patrol">รถตรวจการณ์ Safety Escort</option>
                    <option value="Light Truck / Van">รถกระบะ / ตู้ส่งด่วน</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-white/70 font-semibold mb-1">จุดเริ่มต้น (Origin)</label>
                  <input
                    type="text"
                    required
                    placeholder="เช่น คลังสินค้า ATC พิษณุโลก"
                    value={taskOrigin}
                    onChange={(e) => setTaskOrigin(e.target.value)}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white placeholder-white/30 focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-white/70 font-semibold mb-1">ปลายทาง (Destination)</label>
                  <input
                    type="text"
                    required
                    placeholder="เช่น ศูนย์กระจายสินค้า สุโขทัย"
                    value={taskDest}
                    onChange={(e) => setTaskDest(e.target.value)}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white placeholder-white/30 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-white/70 font-semibold mb-1">กะการทำงาน (Shift)</label>
                  <select
                    value={taskShift}
                    onChange={(e) => setTaskShift(e.target.value as any)}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white focus:border-blue-500 focus:outline-none"
                  >
                    <option value="morning">กะเช้า (Morning: 06:00 - 14:00)</option>
                    <option value="afternoon">กะบ่าย (Afternoon: 14:00 - 22:00)</option>
                    <option value="night">กะดึก (Night: 22:00 - 06:00)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-white/70 font-semibold mb-1">เวลาเริ่มออกเดินทาง</label>
                  <input
                    type="time"
                    value={taskDepartureTime}
                    onChange={(e) => setTaskDepartureTime(e.target.value)}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-white/70 font-semibold mb-1">คำแนะนำความปลอดภัยเพิ่มเติม</label>
                <textarea
                  rows={2}
                  placeholder="ข้อควรระวัง จุด Black Spots หรือสภาพอากาศ..."
                  value={taskNotes}
                  onChange={(e) => setTaskNotes(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white placeholder-white/30 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="flex gap-2 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setShowCreateTaskModal(false)}
                  className="flex-1 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-medium cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold shadow-lg cursor-pointer"
                >
                  มอบหมายงาน (Dispatch)
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CONFIRM DELETE DRIVER */}
      {employeeToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
          <div className="bg-[#121212] border border-red-500/40 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <div className="flex items-center gap-2 text-red-400">
                <Trash2 className="w-5 h-5" />
                <h3 className="text-base font-bold text-white">ยืนยันการลบข้อมูลพนักงานขับรถ</h3>
              </div>
              <button
                type="button"
                onClick={() => setEmployeeToDelete(null)}
                className="text-white/40 hover:text-white p-1 rounded-full cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-red-950/25 border border-red-500/20 rounded-2xl p-3.5 space-y-1 text-xs">
              <div className="font-bold text-white text-sm">{employeeToDelete.fullName}</div>
              <div className="text-white/70 font-mono">
                รหัส: {employeeToDelete.employeeCode} · {formatCompanyDisplay(employeeToDelete.company)}
              </div>
              <div className="text-white/50">
                ตำแหน่ง: {employeeToDelete.role}
              </div>
            </div>

            <p className="text-xs text-white/70">
              คุณต้องการลบประวัติและข้อมูลใบรับรองของผู้ขับขี่รายนี้ออกจากระบบใช่หรือไม่? การดำเนินการนี้ไม่สามารถย้อนกลับได้
            </p>

            <div className="flex gap-2 pt-2 border-t border-white/10 text-xs">
              <button
                type="button"
                onClick={() => setEmployeeToDelete(null)}
                className="flex-1 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-medium cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteEmployee}
                className="flex-1 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold shadow-lg cursor-pointer"
              >
                ยืนยันลบข้อมูล
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CONFIRM DELETE TASK */}
      {taskToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
          <div className="bg-[#121212] border border-red-500/40 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <div className="flex items-center gap-2 text-red-400">
                <Trash2 className="w-5 h-5" />
                <h3 className="text-base font-bold text-white">ยืนยันการลบภารกิจ</h3>
              </div>
              <button
                type="button"
                onClick={() => setTaskToDelete(null)}
                className="text-white/40 hover:text-white p-1 rounded-full cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-red-950/25 border border-red-500/20 rounded-2xl p-3.5 space-y-1 text-xs">
              <div className="font-bold text-white">{taskToDelete.title}</div>
              <div className="text-white/60 font-mono">
                {taskToDelete.taskCode} · {taskToDelete.assignedEmployeeName}
              </div>
            </div>

            <div className="flex gap-2 pt-2 border-t border-white/10 text-xs">
              <button
                type="button"
                onClick={() => setTaskToDelete(null)}
                className="flex-1 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-medium cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteTask}
                className="flex-1 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold shadow-lg cursor-pointer"
              >
                ยืนยันลบภารกิจ
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
