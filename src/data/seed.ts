import type { DB, Contract, Candidate, Position, Company, RecruitmentPhase, PhaseCode, User, Config, InterviewSlot, Application, AuditLogEntry, SourcingResource, Interview, InterviewEvaluation, Report } from "../types";
import { uid } from "../lib/utils";
import { DEFAULT_PHASE_FLOW } from "../types";

const DAY = 24 * 3600 * 1000;

// Helper to strip common Indonesian company prefixes for logo generation
export function getCompanyIconName(name: string): string {
  const ignoreKeywords = ["PT", "CV", "TBK", "Tbk", "Persero", "Open", "Tbk.", "p.t.", "cv"];
  let cleanName = name;
  for (const keyword of ignoreKeywords) {
    cleanName = cleanName.replace(new RegExp(`\\b${keyword}\\b`, "gi"), "");
  }
  return cleanName.trim();
}

// Generate CID per PRD §6: ^[0-9A-F]{4}-[A-Z0-9]{4}$
export function generateCID(dateOverride?: Date): string {
  const date = dateOverride || new Date();
  // Block 1: hex date serial (simplified - using date as hex)
  const dateStr = date.toISOString().slice(0, 10).replace(/-/g, "");
  const hexBlock = dateStr.slice(0, 4).toUpperCase();
  
  // Block 2: random 4 chars [A-Z0-9]
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let randomBlock = "";
  for (let i = 0; i < 4; i++) {
    randomBlock += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  
  return `${hexBlock}-${randomBlock}`;
}

// Default recruitment phases per PRD §8.2
function getDefaultPhases(): RecruitmentPhase[] {
  return DEFAULT_PHASE_FLOW.map((code, index) => ({
    phaseOrder: index + 1,
    phaseCode: code,
    enabled: true,
    required: code === "SCREENING" || code === "SCREENING_INTERVIEW",
  }));
}

export function buildSeed(): DB {
  const now = Date.now();
  const t = (daysAgo: number, hourShift = 0) => now - daysAgo * DAY - hourShift * 3600 * 1000;

  // Default admin user (first recruiter)
  const adminUser: User = {
    id: uid("usr"),
    email: "admin@recruiter.local",
    role: "RECRUITER_ADMIN",
    name: "Dana Reyes",
    phoneWA: "+6285156942571",
    title: "Independent hiring consultant",
    locale: "id",
    themePref: "system",
    active: true,
    createdAt: now,
    updatedAt: now,
  };

  // Indonesian companies (PRD §7 Companies)
  const cHalliburton: Company = { 
    id: uid("c"), 
    name: "Halliburton", 
    address: "Jakarta, Indonesia", 
    contact: "Recruitment Team", 
    website: "https://www.halliburton.com",
    picName: "Ahmad Fauzi",
    picPosition: "HR Manager",
    picEmail: "ahmad.fauzi@halliburton.com",
    picPhoneWA: "+6281234567890",
    isActive: true,
    createdAt: t(46), 
    updatedAt: t(12) 
  };
  
  const cIndika: Company = { 
    id: uid("c"), 
    name: "Indika Energy", 
    address: "Jakarta, Indonesia", 
    contact: "HR Department", 
    website: "https://www.indika.co.id",
    picName: "Siti Rahma",
    picPosition: "Talent Acquisition Lead",
    picEmail: "siti.rahma@indika.co.id",
    picPhoneWA: "+6281387654321",
    isActive: true,
    createdAt: t(38), 
    updatedAt: t(20) 
  };
  
  const cHalodoc: Company = { 
    id: uid("c"), 
    name: "Halodoc", 
    address: "Jakarta, Indonesia", 
    contact: "Talent Acquisition", 
    website: "https://www.halodoc.com",
    picName: "Budi Hartono",
    picPosition: "Head of People",
    picEmail: "budi.hartono@halodoc.com",
    picPhoneWA: "+6281299887766",
    isActive: true,
    createdAt: t(29), 
    updatedAt: t(6) 
  };
  
  const cSTS: Company = { 
    id: uid("c"), 
    name: "Senayan Trikarya Sempana", 
    address: "Jakarta, Indonesia", 
    contact: "Sales & HR", 
    website: "https://www.sts-auto.com",
    picName: "Maya Kusuma",
    picPosition: "Operations Director",
    picEmail: "maya.kusuma@sts-auto.com",
    picPhoneWA: "+6281322110099",
    isActive: true,
    createdAt: t(17), 
    updatedAt: t(2) 
  };

  // 10 open requisitions total distributed across 4 companies (PRD §7 Requisitions)
  const defaultPhases = getDefaultPhases();
  
  const pHallDrilling: Position = { 
    id: uid("p"), 
    companyId: cHalliburton.id, 
    title: "Drilling Engineer",
    department: "Engineering",
    level: "Senior",
    headcount: 2,
    filledCount: 0,
    recruitmentReason: "Expansion of offshore operations",
    employmentType: "Full-time",
    workLocation: "Riau",
    workArrangement: "On-site",
    minSalary: 25000000,
    maxSalary: 35000000,
    jobDescription: "Responsible for drilling operations...",
    requiredQualifications: "Bachelor's in Petroleum Engineering",
    requiredExperience: "5+ years in drilling",
    requiredSkills: ["Drilling Operations", "HSE Compliance"],
    sourcingChannels: ["LinkedIn", "Job Board"],
    visibleTo: "ALL",
    ownerRecruiterId: adminUser.id,
    requisitionStatus: "Open",
    phases: defaultPhases,
    salary: "IDR 25-35jt",
    openedAt: t(30), 
    createdAt: t(30), 
    updatedAt: t(4),
    isActive: true
  };
  
  const pHallHSE: Position = { 
    id: uid("p"), 
    companyId: cHalliburton.id, 
    title: "HSE Specialist",
    department: "Health, Safety & Environment",
    level: "Mid",
    headcount: 1,
    filledCount: 0,
    recruitmentReason: "New safety compliance requirements",
    employmentType: "Full-time",
    workLocation: "Jakarta",
    workArrangement: "Hybrid",
    minSalary: 18000000,
    maxSalary: 25000000,
    jobDescription: "Ensure HSE compliance...",
    requiredQualifications: "Bachelor's in Environmental Science or related",
    requiredExperience: "3+ years in HSE",
    requiredSkills: ["HSE Management", "Risk Assessment"],
    sourcingChannels: ["LinkedIn"],
    visibleTo: "ALL",
    ownerRecruiterId: adminUser.id,
    requisitionStatus: "Open",
    phases: defaultPhases,
    salary: "IDR 18-25jt",
    openedAt: t(18), 
    createdAt: t(18), 
    updatedAt: t(3),
    isActive: true
  };
  
  const pIndikaMining: Position = { 
    id: uid("p"), 
    companyId: cIndika.id, 
    title: "Mining Engineer",
    department: "Mining Operations",
    level: "Senior",
    headcount: 1,
    filledCount: 0,
    recruitmentReason: "Replacement for transferred employee",
    employmentType: "Full-time",
    workLocation: "Kalimantan",
    workArrangement: "On-site",
    minSalary: 24000000,
    maxSalary: 32000000,
    jobDescription: "Oversee mining extraction operations...",
    requiredQualifications: "Bachelor's in Mining Engineering",
    requiredExperience: "5+ years in mining",
    requiredSkills: ["Mine Planning", "Operations Management"],
    sourcingChannels: ["Job Board", "Referral"],
    visibleTo: "ALL",
    ownerRecruiterId: adminUser.id,
    requisitionStatus: "Open",
    phases: defaultPhases,
    salary: "IDR 24-32jt",
    openedAt: t(28), 
    createdAt: t(28), 
    updatedAt: t(3),
    isActive: true
  };
  
  const pIndikaEnv: Position = { 
    id: uid("p"), 
    companyId: cIndika.id, 
    title: "Environmental Engineer",
    department: "Environmental",
    level: "Mid",
    headcount: 1,
    filledCount: 0,
    recruitmentReason: "New environmental compliance mandate",
    employmentType: "Full-time",
    workLocation: "Jakarta",
    workArrangement: "Hybrid",
    minSalary: 17000000,
    maxSalary: 24000000,
    jobDescription: "Monitor environmental impact...",
    requiredQualifications: "Bachelor's in Environmental Engineering",
    requiredExperience: "3+ years",
    requiredSkills: ["Environmental Monitoring", "Compliance"],
    sourcingChannels: ["LinkedIn"],
    visibleTo: "ALL",
    ownerRecruiterId: adminUser.id,
    requisitionStatus: "Open",
    phases: defaultPhases,
    salary: "IDR 17-24jt",
    openedAt: t(16), 
    createdAt: t(16), 
    updatedAt: t(3),
    isActive: true
  };
  
  const pHaloBackend: Position = { 
    id: uid("p"), 
    companyId: cHalodoc.id, 
    title: "Software Engineer (Backend)",
    department: "Engineering",
    level: "Mid",
    headcount: 2,
    filledCount: 0,
    recruitmentReason: "Team expansion",
    employmentType: "Full-time",
    workLocation: "Jakarta",
    workArrangement: "Hybrid",
    minSalary: 18000000,
    maxSalary: 28000000,
    jobDescription: "Build scalable backend services...",
    requiredQualifications: "Bachelor's in Computer Science",
    requiredExperience: "3+ years backend development",
    requiredSkills: ["Go", "Python", "PostgreSQL", "Microservices"],
    sourcingChannels: ["LinkedIn", "Referral"],
    visibleTo: "ALL",
    ownerRecruiterId: adminUser.id,
    requisitionStatus: "Open",
    phases: defaultPhases,
    salary: "IDR 18-28jt",
    openedAt: t(26), 
    createdAt: t(26), 
    updatedAt: t(3),
    isActive: true
  };
  
  const pHaloPM: Position = { 
    id: uid("p"), 
    companyId: cHalodoc.id, 
    title: "Product Manager",
    department: "Product",
    level: "Senior",
    headcount: 1,
    filledCount: 0,
    recruitmentReason: "New product line",
    employmentType: "Full-time",
    workLocation: "Jakarta",
    workArrangement: "Hybrid",
    minSalary: 25000000,
    maxSalary: 35000000,
    jobDescription: "Lead product strategy...",
    requiredQualifications: "Bachelor's degree, MBA preferred",
    requiredExperience: "5+ years product management",
    requiredSkills: ["Product Strategy", "Agile", "Data Analysis"],
    sourcingChannels: ["Direct", "Referral"],
    visibleTo: "ALL",
    ownerRecruiterId: adminUser.id,
    requisitionStatus: "Open",
    phases: defaultPhases,
    salary: "IDR 25-35jt",
    openedAt: t(17), 
    createdAt: t(17), 
    updatedAt: t(2),
    isActive: true
  };
  
  const pHaloData: Position = { 
    id: uid("p"), 
    companyId: cHalodoc.id, 
    title: "Data Scientist",
    department: "Data",
    level: "Mid",
    headcount: 1,
    filledCount: 0,
    recruitmentReason: "ML initiative",
    employmentType: "Full-time",
    workLocation: "Jakarta",
    workArrangement: "Hybrid",
    minSalary: 22000000,
    maxSalary: 32000000,
    jobDescription: "Develop ML models for healthcare...",
    requiredQualifications: "Master's in Data Science or related",
    requiredExperience: "3+ years ML/AI",
    requiredSkills: ["Python", "TensorFlow", "Statistics"],
    sourcingChannels: ["Job Board"],
    visibleTo: "ALL",
    ownerRecruiterId: adminUser.id,
    requisitionStatus: "Open",
    phases: defaultPhases,
    salary: "IDR 22-32jt",
    openedAt: t(10), 
    createdAt: t(10), 
    updatedAt: t(2),
    isActive: true
  };
  
  const pSTSSales: Position = { 
    id: uid("p"), 
    companyId: cSTS.id, 
    title: "Sales Executive (Luxury Cars)",
    department: "Sales",
    level: "Junior",
    headcount: 2,
    filledCount: 0,
    recruitmentReason: "Showroom expansion",
    employmentType: "Full-time",
    workLocation: "Jakarta",
    workArrangement: "On-site",
    minSalary: 10000000,
    maxSalary: 20000000,
    jobDescription: "Sell luxury vehicles...",
    requiredQualifications: "High school diploma minimum",
    requiredExperience: "2+ years sales",
    requiredSkills: ["Sales", "Customer Service", "Communication"],
    sourcingChannels: ["LinkedIn", "Direct"],
    visibleTo: "ALL",
    ownerRecruiterId: adminUser.id,
    requisitionStatus: "Open",
    phases: defaultPhases,
    salary: "IDR 10-20jt + Comm",
    openedAt: t(24), 
    createdAt: t(24), 
    updatedAt: t(2),
    isActive: true
  };
  
  const pSTSTech: Position = { 
    id: uid("p"), 
    companyId: cSTS.id, 
    title: "Automotive Technician",
    department: "Service",
    level: "Mid",
    headcount: 3,
    filledCount: 0,
    recruitmentReason: "Service center capacity increase",
    employmentType: "Full-time",
    workLocation: "Jakarta",
    workArrangement: "On-site",
    minSalary: 10000000,
    maxSalary: 16000000,
    jobDescription: "Perform vehicle maintenance and repairs...",
    requiredQualifications: "Vocational training in automotive",
    requiredExperience: "3+ years automotive service",
    requiredSkills: ["Vehicle Repair", "Diagnostics"],
    sourcingChannels: ["Referral"],
    visibleTo: "ALL",
    ownerRecruiterId: adminUser.id,
    requisitionStatus: "Open",
    phases: defaultPhases,
    salary: "IDR 10-16jt",
    openedAt: t(14), 
    createdAt: t(14), 
    updatedAt: t(1),
    isActive: true
  };
  
  const pSTSMkt: Position = { 
    id: uid("p"), 
    companyId: cSTS.id, 
    title: "Marketing Coordinator",
    department: "Marketing",
    level: "Junior",
    headcount: 1,
    filledCount: 0,
    recruitmentReason: "Digital marketing push",
    employmentType: "Full-time",
    workLocation: "Jakarta",
    workArrangement: "Hybrid",
    minSalary: 12000000,
    maxSalary: 18000000,
    jobDescription: "Coordinate marketing campaigns...",
    requiredQualifications: "Bachelor's in Marketing",
    requiredExperience: "2+ years marketing",
    requiredSkills: ["Digital Marketing", "Social Media", "Content Creation"],
    sourcingChannels: ["Referral"],
    visibleTo: "ALL",
    ownerRecruiterId: adminUser.id,
    requisitionStatus: "Open",
    phases: defaultPhases,
    salary: "IDR 12-18jt",
    openedAt: t(8), 
    createdAt: t(8), 
    updatedAt: t(1),
    isActive: true
  };

  // 10 candidates spread across pipelines (PRD §7 Candidates with CID)
  const candidates: Candidate[] = [
    { 
      id: generateCID(new Date(t(16))), 
      fullName: "Andi Pratama", 
      email: "andi.pratama@gmail.com", 
      phone: "+6281234567890", 
      positionId: pHallDrilling.id, 
      status: "ACTIVE",
      currentPhaseCode: "SCREENING_INTERVIEW",
      createdBy: adminUser.id,
      stage: "Interview",
      source: "LinkedIn",
      note: "5 yrs drilling experience, currently in Riau. Available for Jakarta relocation.",
      createdAt: t(16), 
      updatedAt: t(1) 
    },
    { 
      id: generateCID(new Date(t(9))), 
      fullName: "Siti Nurhaliza", 
      email: "siti.nurhaliza@yahoo.com", 
      phone: "+6281387654321", 
      positionId: pHaloBackend.id, 
      status: "ACTIVE",
      currentPhaseCode: "SCREENING",
      createdBy: adminUser.id,
      stage: "Screened",
      source: "Referral",
      note: "Strong Go/Python background, worked at fintech startup. Open to health-tech mission.",
      createdAt: t(9), 
      updatedAt: t(2) 
    },
    { 
      id: generateCID(new Date(t(14))), 
      fullName: "Budi Santoso", 
      email: "budi.santoso@gmail.com", 
      phone: "+6281122334455", 
      positionId: pIndikaMining.id, 
      status: "RESERVED",
      currentPhaseCode: "OFFER",
      createdBy: adminUser.id,
      stage: "Offer",
      source: "Job Board",
      note: "Offer extended IDR 28jt — awaiting response by Friday.",
      createdAt: t(14), 
      updatedAt: t(0, 5) 
    },
    { 
      id: generateCID(new Date(t(3))), 
      fullName: "Dewi Lestari", 
      email: "dewi.lestari@outlook.com", 
      phone: "+6281299887766", 
      positionId: pSTSSales.id, 
      status: "ACTIVE",
      currentPhaseCode: "SCREENING",
      createdBy: adminUser.id,
      stage: "Sourced",
      source: "LinkedIn",
      note: "3 yrs luxury retail experience, passionate about automotive.",
      createdAt: t(3), 
      updatedAt: t(3) 
    },
    { 
      id: generateCID(new Date(t(26))), 
      fullName: "Rahman Hakim", 
      email: "rahman.hakim@gmail.com", 
      phone: "+6281355443322", 
      positionId: pHallHSE.id, 
      status: "HIRED",
      currentPhaseCode: "PLACED",
      createdBy: adminUser.id,
      stage: "Placed",
      source: "Talent Pool",
      note: "Placed 9 days ago. Check-in call scheduled for week 4.",
      createdAt: t(26), 
      updatedAt: t(9) 
    },
    { 
      id: generateCID(new Date(t(12))), 
      fullName: "Fitri Handayani", 
      email: "fitri.handayani@yahoo.com", 
      phone: "+6281277665544", 
      positionId: pHaloPM.id, 
      status: "ACTIVE",
      currentPhaseCode: "USER_INTERVIEW",
      createdBy: adminUser.id,
      stage: "Interview",
      source: "Direct",
      note: "Second interview with product director next Tuesday.",
      createdAt: t(12), 
      updatedAt: t(2, 6) 
    },
    { 
      id: generateCID(new Date(t(5))), 
      fullName: "Agus Wijaya", 
      email: "agus.wijaya@gmail.com", 
      phone: "+6281133445566", 
      positionId: pIndikaEnv.id, 
      status: "ACTIVE",
      currentPhaseCode: "SCREENING",
      createdBy: adminUser.id,
      stage: "Sourced",
      source: "LinkedIn",
      note: "Passive — happy in current role but curious about mining sustainability.",
      createdAt: t(5), 
      updatedAt: t(5) 
    },
    { 
      id: generateCID(new Date(t(8))), 
      fullName: "Maya Kusuma", 
      email: "maya.kusuma@icloud.com", 
      phone: "+6281322110099", 
      positionId: pSTSTech.id, 
      status: "ACTIVE",
      currentPhaseCode: "SCREENING",
      createdBy: adminUser.id,
      stage: "Screened",
      source: "Referral",
      note: "Referral from showroom supervisor. 4 yrs automotive service experience.",
      createdAt: t(8), 
      updatedAt: t(4) 
    },
    { 
      id: generateCID(new Date(t(19))), 
      fullName: "Hendra Gunawan", 
      email: "hendra.gunawan@gmail.com", 
      phone: "+6281244556677", 
      positionId: pHaloData.id, 
      status: "FAILED",
      currentPhaseCode: "SCREENING",
      rejectionReason: { code: "REJ_SKILLS", note: "Not enough ML experience" },
      createdBy: adminUser.id,
      stage: "Rejected",
      source: "Job Board",
      note: "Not enough ML experience. Keep warm for backend roles.",
      createdAt: t(19), 
      updatedAt: t(6) 
    },
    { 
      id: generateCID(new Date(t(1))), 
      fullName: "Linda Permata", 
      email: "linda.permata@yahoo.com", 
      phone: "+6281166778899", 
      positionId: pSTSMkt.id, 
      status: "ACTIVE",
      currentPhaseCode: "SCREENING",
      createdBy: adminUser.id,
      stage: "Sourced",
      source: "Referral",
      note: "Strong digital marketing background, experienced in automotive industry.",
      createdAt: t(1), 
      updatedAt: t(1) 
    },
  ];

  const activity = [
    { id: uid("a"), kind: "candidate" as const, message: "Budi Santoso moved to Offer — Mining Engineer", at: t(0, 5) },
    { id: uid("a"), kind: "sync" as const, message: "Workspace snapshot saved locally", at: t(0, 8) },
    { id: uid("a"), kind: "position" as const, message: "Data Scientist opened at Halodoc", at: t(1) },
    { id: uid("a"), kind: "candidate" as const, message: "Fitri Handayani moved to Interview — Product Manager", at: t(2, 6) },
    { id: uid("a"), kind: "candidate" as const, message: "Linda Permata sourced via Referral", at: t(1, 3) },
    { id: uid("a"), kind: "company" as const, message: "Senayan Trikarya Sempana added as a client", at: t(17) },
    { id: uid("a"), kind: "candidate" as const, message: "Rahman Hakim placed — HSE Specialist", at: t(9) },
  ].sort((a, b) => b.at - a.at);

  // Sample contracts for demo companies
  const contractNow = Date.now();
  const day = 24 * 3600 * 1000;
  const contracts: Contract[] = [
    {
      id: uid("ct"),
      companyId: cHalliburton.id,
      documentType: "Main Contract",
      startDate: contractNow - 180 * day,
      endDate: contractNow + 185 * day,
      notes: "Initial consulting agreement for recruitment services",
      createdAt: contractNow - 180 * day,
      updatedAt: contractNow - 180 * day,
    },
    {
      id: uid("ct"),
      companyId: cHalodoc.id,
      documentType: "Addendum",
      startDate: contractNow - 90 * day,
      endDate: contractNow + 275 * day,
      notes: "Extended scope for data science roles",
      createdAt: contractNow - 90 * day,
      updatedAt: contractNow - 90 * day,
    },
    {
      id: uid("ct"),
      companyId: cSTS.id,
      documentType: "Main Contract",
      startDate: contractNow - 30 * day,
      endDate: contractNow + 15 * day,
      notes: "Contract expiring soon - renewal needed",
      createdAt: contractNow - 30 * day,
      updatedAt: contractNow - 30 * day,
    },
  ];

  // Sample interview slots per PRD §7 InterviewSlots
  const interviewSlots: InterviewSlot[] = [
    {
      id: uid("slt"),
      requisitionId: pHallDrilling.id,
      phaseCode: "SCREENING_INTERVIEW",
      date: now + 2 * day,
      startTime: "10:00",
      durationMinutes: 45,
      interviewerUserId: adminUser.id,
      createdByRecruiterId: adminUser.id,
      assignmentStatus: "OPEN",
      createdAt: now - 5 * day,
      updatedAt: now - 5 * day,
    },
    {
      id: uid("slt"),
      requisitionId: pHaloBackend.id,
      phaseCode: "SCREENING_INTERVIEW",
      date: now + 3 * day,
      startTime: "14:00",
      durationMinutes: 60,
      interviewerUserId: adminUser.id,
      createdByRecruiterId: adminUser.id,
      assignmentStatus: "OPEN",
      createdAt: now - 4 * day,
      updatedAt: now - 4 * day,
    },
    {
      id: uid("slt"),
      requisitionId: pIndikaMining.id,
      phaseCode: "USER_INTERVIEW",
      date: now + 5 * day,
      startTime: "09:00",
      durationMinutes: 60,
      interviewerUserId: adminUser.id,
      createdByRecruiterId: adminUser.id,
      assignmentStatus: "OPEN",
      createdAt: now - 3 * day,
      updatedAt: now - 3 * day,
    },
    {
      id: uid("slt"),
      requisitionId: pSTSSales.id,
      phaseCode: "SCREENING_INTERVIEW",
      date: now + 1 * day,
      startTime: "15:00",
      durationMinutes: 45,
      interviewerUserId: adminUser.id,
      createdByRecruiterId: adminUser.id,
      assignmentStatus: "OPEN",
      createdAt: now - 2 * day,
      updatedAt: now - 2 * day,
    },
  ];

  // Sample applications linking candidates to requisitions per PRD §7 Applications
  const applications: Application[] = [
    {
      id: uid("app"),
      candidateId: candidates[0].id, // Andi Pratama
      requisitionId: pHallDrilling.id,
      candidateStatus: "ACTIVE",
      currentPhaseCode: "SCREENING_INTERVIEW",
      sourcingChannel: "LinkedIn",
      applicationDate: t(16),
      interviewStatus: "SCHEDULED",
      selectedSlotId: interviewSlots[0].id,
      resetCount: 0,
      createdAt: t(16),
      updatedAt: t(1),
      isActive: true,
    },
    {
      id: uid("app"),
      candidateId: candidates[1].id, // Siti Nurhaliza
      requisitionId: pHaloBackend.id,
      candidateStatus: "ACTIVE",
      currentPhaseCode: "SCREENING",
      sourcingChannel: "Referral",
      applicationDate: t(9),
      interviewStatus: "SCHEDULED",
      selectedSlotId: interviewSlots[1].id,
      resetCount: 0,
      createdAt: t(9),
      updatedAt: t(2),
      isActive: true,
    },
    {
      id: uid("app"),
      candidateId: candidates[2].id, // Budi Santoso
      requisitionId: pIndikaMining.id,
      candidateStatus: "RESERVED",
      currentPhaseCode: "OFFER",
      sourcingChannel: "Job Board",
      applicationDate: t(14),
      interviewStatus: "COMPLETED",
      resetCount: 0,
      createdAt: t(14),
      updatedAt: t(0, 5),
      isActive: true,
    },
    {
      id: uid("app"),
      candidateId: candidates[3].id, // Dewi Lestari
      requisitionId: pSTSSales.id,
      candidateStatus: "ACTIVE",
      currentPhaseCode: "SCREENING",
      sourcingChannel: "LinkedIn",
      applicationDate: t(3),
      interviewStatus: "SCHEDULED",
      selectedSlotId: interviewSlots[3].id,
      resetCount: 0,
      createdAt: t(3),
      updatedAt: t(3),
      isActive: true,
    },
    {
      id: uid("app"),
      candidateId: candidates[4].id, // Rahman Hakim
      requisitionId: pHallHSE.id,
      candidateStatus: "HIRED",
      currentPhaseCode: "PLACED",
      sourcingChannel: "Talent Pool",
      applicationDate: t(26),
      interviewStatus: "COMPLETED",
      resetCount: 0,
      createdAt: t(26),
      updatedAt: t(9),
      isActive: true,
    },
    {
      id: uid("app"),
      candidateId: candidates[5].id, // Fitri Handayani
      requisitionId: pHaloPM.id,
      candidateStatus: "ACTIVE",
      currentPhaseCode: "USER_INTERVIEW",
      sourcingChannel: "Direct",
      applicationDate: t(12),
      interviewStatus: "SCHEDULED",
      resetCount: 0,
      createdAt: t(12),
      updatedAt: t(2, 6),
      isActive: true,
    },
    {
      id: uid("app"),
      candidateId: candidates[6].id, // Agus Wijaya
      requisitionId: pIndikaEnv.id,
      candidateStatus: "ACTIVE",
      currentPhaseCode: "SCREENING",
      sourcingChannel: "LinkedIn",
      applicationDate: t(5),
      interviewStatus: "SCHEDULED",
      resetCount: 0,
      createdAt: t(5),
      updatedAt: t(5),
      isActive: true,
    },
    {
      id: uid("app"),
      candidateId: candidates[7].id, // Maya Kusuma
      requisitionId: pSTSTech.id,
      candidateStatus: "ACTIVE",
      currentPhaseCode: "SCREENING",
      sourcingChannel: "Referral",
      applicationDate: t(8),
      interviewStatus: "SCHEDULED",
      resetCount: 0,
      createdAt: t(8),
      updatedAt: t(4),
      isActive: true,
    },
    {
      id: uid("app"),
      candidateId: candidates[8].id, // Hendra Gunawan
      requisitionId: pHaloData.id,
      candidateStatus: "FAILED",
      currentPhaseCode: "SCREENING",
      sourcingChannel: "Job Board",
      applicationDate: t(19),
      rejectionReason: { code: "REJ_SKILLS", note: "Not enough ML experience" },
      interviewStatus: "CANCELLED",
      resetCount: 0,
      createdAt: t(19),
      updatedAt: t(6),
      isActive: true,
    },
    {
      id: uid("app"),
      candidateId: candidates[9].id, // Linda Permata
      requisitionId: pSTSMkt.id,
      candidateStatus: "ACTIVE",
      currentPhaseCode: "SCREENING",
      sourcingChannel: "Referral",
      applicationDate: t(1),
      interviewStatus: "SCHEDULED",
      resetCount: 0,
      createdAt: t(1),
      updatedAt: t(1),
      isActive: true,
    },
  ];

  // Sample audit log entries per PRD §7 AuditLog
  const auditLog: AuditLogEntry[] = [
    {
      id: uid("aud"),
      entityType: "Candidate",
      entityId: candidates[2].id,
      field: "currentPhaseCode",
      oldValue: "USER_INTERVIEW",
      newValue: "OFFER",
      actor: adminUser.id,
      reason: "Candidate passed final interview",
      timestamp: t(0, 5),
    },
    {
      id: uid("aud"),
      entityType: "Position",
      entityId: pHaloData.id,
      field: "requisitionStatus",
      oldValue: "Open",
      newValue: "Open",
      actor: adminUser.id,
      reason: "Position opened",
      timestamp: t(1),
    },
    {
      id: uid("aud"),
      entityType: "Company",
      entityId: cSTS.id,
      field: "isActive",
      oldValue: "false",
      newValue: "true",
      actor: adminUser.id,
      reason: "Company added as client",
      timestamp: t(17),
    },
  ];

  // Sample sourcing resources per PRD §7 SourcingResource
  const sourcingResources: SourcingResource[] = [
    {
      id: uid("src"),
      companyId: cHalliburton.id,
      resourceName: "Halliburton LinkedIn Recruiter",
      resourceType: "LinkedIn Recruiter",
      url: "https://www.linkedin.com/recruiter",
      accountUsername: "recruiter@halliburton.com",
      credentialReference: "VAULT_HALLIBURTON_LINKEDIN",
      accessStatus: "ACTIVE",
      notes: "Corporate LinkedIn Recruiter license",
      createdAt: t(40),
      updatedAt: t(10),
    },
    {
      id: uid("src"),
      companyId: cHalodoc.id,
      resourceName: "Halodoc Job Board",
      resourceType: "Job board",
      url: "https://www.halodoc.com/careers",
      accountUsername: "careers@halodoc.com",
      credentialReference: "VAULT_HALODOC_JOBBOARD",
      accessStatus: "ACTIVE",
      notes: "Company career page integration",
      createdAt: t(30),
      updatedAt: t(5),
    },
  ];

  // Sample interviews per PRD §7 Interviews (1:1 with InterviewSlots)
  const interviews: Interview[] = [
    {
      id: uid("int"),
      slotId: interviewSlots[0].id,
      applicationId: applications[0].id, // Andi Pratama - Drilling Engineer
      interviewDate: now + 2 * day,
      interviewerUserId: adminUser.id,
      status: "SCHEDULED",
      createdAt: now - 5 * day,
      updatedAt: now - 5 * day,
    },
    {
      id: uid("int"),
      slotId: interviewSlots[1].id,
      applicationId: applications[1].id, // Siti Nurhaliza - Backend Engineer
      interviewDate: now + 3 * day,
      interviewerUserId: adminUser.id,
      status: "SCHEDULED",
      createdAt: now - 4 * day,
      updatedAt: now - 4 * day,
    },
    {
      id: uid("int"),
      slotId: interviewSlots[2].id,
      applicationId: applications[2].id, // Budi Santoso - Mining Engineer (completed)
      interviewDate: now - 2 * day,
      interviewerUserId: adminUser.id,
      status: "COMPLETED",
      createdAt: now - 10 * day,
      updatedAt: now - 2 * day,
    },
    {
      id: uid("int"),
      slotId: interviewSlots[3].id,
      applicationId: applications[3].id, // Dewi Lestari - Sales Executive
      interviewDate: now + 1 * day,
      interviewerUserId: adminUser.id,
      status: "SCHEDULED",
      createdAt: now - 2 * day,
      updatedAt: now - 2 * day,
    },
  ];

  // Sample interview evaluations per PRD §7 InterviewEvaluations (0..1 per Interview)
  const interviewEvaluations: InterviewEvaluation[] = [
    {
      id: uid("eval"),
      interviewId: interviews[2].id, // Budi Santoso - completed interview
      evaluatorUserId: adminUser.id,
      communicationSkill: 4,
      technicalSkill: 5,
      culturalFit: 4,
      problemSolving: 4,
      overallRating: 4,
      strengths: "Strong technical background in mining operations. Excellent safety awareness.",
      concerns: "Limited experience with modern mining software tools.",
      recommendation: "FORWARD",
      submittedAt: now - 2 * day,
      createdAt: now - 2 * day,
      updatedAt: now - 2 * day,
    },
  ];

  // Sample reports per PRD §7 Reports and §13
  const reports: Report[] = [
    {
      id: uid("rpt"),
      scope: "REQUISITION",
      format: "PDF",
      title: "Drilling Engineer Recruitment Report",
      requisitionsJSON: JSON.stringify([pHallDrilling.id]),
      snapshotJSON: JSON.stringify({ position: pHallDrilling.title, candidates: 1, status: "Active" }),
      deliveryMethod: "DOWNLOAD",
      createdBy: adminUser.id,
      createdAt: t(5),
      updatedAt: t(5),
    },
    {
      id: uid("rpt"),
      scope: "CANDIDATE",
      format: "HTML",
      title: "Budi Santoso Candidate Report",
      candidatesJSON: JSON.stringify([candidates[2].id]),
      snapshotJSON: JSON.stringify({ candidate: candidates[2].fullName, position: pIndikaMining.title, status: "Offer" }),
      deliveryMethod: "EMAIL",
      recipients: ["ahmad.fauzi@halliburton.com"],
      deliveredAt: t(1),
      createdBy: adminUser.id,
      createdAt: t(2),
      updatedAt: t(1),
    },
  ];

  // Default config values per PRD §7 Config
  const configs: Config[] = [
    { key: "DATASTORE_PROVIDER", value: "LOCAL_DEVICE", updatedAt: now, updatedBy: adminUser.id },
    { key: "STORAGE_PROVIDER", value: "LOCAL_DEVICE", updatedAt: now, updatedBy: adminUser.id },
    { key: "CALENDAR_PROVIDER", value: "LOCAL_SIMULATION", updatedAt: now, updatedBy: adminUser.id },
    { key: "SLOT_MIN_LEAD_DAYS", value: "2", updatedAt: now, updatedBy: adminUser.id },
    { key: "MIN_DURATION_MINUTES", value: "45", updatedAt: now, updatedBy: adminUser.id },
    { key: "NO_RESPONSE_HOURS", value: "48", updatedAt: now, updatedBy: adminUser.id },
    { key: "REMINDER_LEAD_MINUTES", value: "60", updatedAt: now, updatedBy: adminUser.id },
    { key: "ON_HOLD_EXPIRY_DAYS", value: "30", updatedAt: now, updatedBy: adminUser.id },
    { key: "COOLDOWN_BLOCK_YEARS", value: "2", updatedAt: now, updatedBy: adminUser.id },
    { key: "COOLDOWN_WARN_YEARS", value: "1", updatedAt: now, updatedBy: adminUser.id },
    { key: "FILE_RETENTION_FINAL_HOURS", value: "48", updatedAt: now, updatedBy: adminUser.id },
    { key: "FILE_RETENTION_NORESPONSE_HOURS", value: "120", updatedAt: now, updatedBy: adminUser.id },
    { key: "APP_DEFAULT_LOCALE", value: "id", updatedAt: now, updatedBy: adminUser.id },
    { key: "APP_DEFAULT_THEME", value: "system", updatedAt: now, updatedBy: adminUser.id },
    { key: "PORTAL_BASE_URL", value: "", updatedAt: now, updatedBy: adminUser.id },
    // WhatsApp templates per PRD §12 (Bahasa Indonesia defaults)
    { key: "WHATSAPP_INVITE_TEMPLATE", value: "Halo [CANDIDATE NAME], kami dari [COMPANY NAME] mengundang Anda untuk interview posisi [POSITION NAME]. Silakan hubungi [RECRUITER NAME] di [RECRUITER WA NUMBER] untuk menjadwalkan.", updatedAt: now, updatedBy: adminUser.id },
    { key: "WHATSAPP_QUESTIONNAIRE_REMINDER_TEMPLATE", value: "Halo [CANDIDATE NAME], mengingatkan kembali akan interview anda untuk [POSITION NAME] di [COMPANY NAME], mohon untuk melengkapi questionnaire wawancara anda sebelum [INTERVIEW SCHEDULE] untuk membantu kelancaran dalam wawancara dan proses perekrutan. terima kasih.", updatedAt: now, updatedBy: adminUser.id },
    { key: "WHATSAPP_INTERVIEW_REMINDER_TEMPLATE", value: "Halo [CANDIDATE NAME], pengingat, jadwal interview anda akan dimulai [MINUTES_TO_INTERVIEW] menit lagi.", updatedAt: now, updatedBy: adminUser.id },
    // Rejection reasons per PRD §8.4
    { key: "REJECTION_REASONS", value: JSON.stringify([
      { code: "REJ_MIN_REQ", en: "Did not meet minimum requirements", id: "Tidak memenuhi persyaratan minimum" },
      { code: "REJ_SKILLS", en: "Skills / experience mismatch", id: "Ketidaksesuaian keahlian/pengalaman" },
      { code: "REJ_SCREENING", en: "Failed screening interview", id: "Gagal interview screening" },
      { code: "REJ_TECHNICAL", en: "Failed technical assessment", id: "Gagal asesmen teknis" },
      { code: "REJ_FIT", en: "Cultural / soft-skills fit", id: "Kecocokan budaya / soft skills" },
      { code: "REJ_SALARY", en: "Salary expectations too high", id: "Ekspektasi gaji terlalu tinggi" },
      { code: "REJ_WITHDREW", en: "Candidate withdrew", id: "Kandidat mengundurkan diri" },
      { code: "REJ_ONHOLD", en: "Position put on hold / cancelled", id: "Posisi ditunda / dibatalkan" },
      { code: "REJ_BETTER", en: "Better candidate selected", id: "Kandidat lain lebih sesuai" },
      { code: "REJ_OTHER", en: "Other (free text required)", id: "Lainnya (wajib isi bebas)" }
    ]), updatedAt: now, updatedBy: adminUser.id },
    // Feedback templates per PRD §8.5
    { key: "FEEDBACK_TEMPLATES", value: JSON.stringify([
      { code: "REJ_MIN_REQ", en: "Thank you for your interest. After careful review, we have decided to move forward with other candidates whose experience more closely matches the requirements.", id: "Terima kasih atas minat Anda. Setelah tinjauan seksama, kami memutuskan untuk melanjutkan dengan kandidat lain yang pengalamannya lebih sesuai dengan persyaratan." },
      { code: "REJ_SKILLS", en: "We appreciated the conversation. Unfortunately the role requires stronger experience in the required skills.", id: "Kami menghargai percakapan tersebut. Sayangnya peran ini membutuhkan pengalaman yang lebih kuat dalam keterampilan yang diperlukan." },
      { code: "REJ_SCREENING", en: "Thank you for taking the time to speak with us. After the screening interview, we have decided to pursue other candidates.", id: "Terima kasih telah meluangkan waktu untuk berbicara dengan kami. Setelah interview screening, kami memutuskan untuk mengejar kandidat lain." },
      { code: "REJ_TECHNICAL", en: "Thank you for completing the assessment. Unfortunately, your results did not meet the threshold we are looking for.", id: "Terima kasih telah menyelesaikan asesmen. Sayangnya, hasil Anda tidak memenuhi ambang batas yang kami cari." },
      { code: "REJ_FIT", en: "We enjoyed meeting you. However, we are looking for a different cultural fit for this role.", id: "Kami senang bertemu Anda. Namun, kami mencari kecocokan budaya yang berbeda untuk peran ini." },
      { code: "REJ_SALARY", en: "Thank you for sharing your expectations. Unfortunately, they exceed the budget for this position.", id: "Terima kasih telah berbagi ekspektasi Anda. Sayangnya, mereka melebihi anggaran untuk posisi ini." },
      { code: "REJ_WITHDREW", en: "We understand your decision to withdraw. We wish you the best in your job search.", id: "Kami memahami keputusan Anda untuk mengundurkan diri. Kami berharap yang terbaik dalam pencarian kerja Anda." },
      { code: "REJ_ONHOLD", en: "Due to internal changes, this position has been put on hold. We will keep your information on file.", id: "Karena perubahan internal, posisi ini telah ditunda. Kami akan menyimpan informasi Anda." },
      { code: "REJ_BETTER", en: "Thank you for your interest. We have decided to move forward with a candidate whose experience more closely aligns with our needs.", id: "Terima kasih atas minat Anda. Kami telah memutuskan untuk melanjutkan dengan kandidat yang pengalamannya lebih sesuai dengan kebutuhan kami." },
      { code: "REJ_OTHER", en: "Thank you for your interest in our company. We will keep your information on file for future opportunities.", id: "Terima kasih atas minat Anda di perusahaan kami. Kami akan menyimpan informasi Anda untuk peluang masa depan." }
    ]), updatedAt: now, updatedBy: adminUser.id },
  ];

  return {
    companies: [cHalliburton, cIndika, cHalodoc, cSTS],
    positions: [
      pHallDrilling, pHallHSE,
      pIndikaMining, pIndikaEnv,
      pHaloBackend, pHaloPM, pHaloData,
      pSTSSales, pSTSTech, pSTSMkt,
    ],
    candidates,
    contracts,
    activity,
    sourcingResources,
    auditLog,
    users: [adminUser],
    applications,
    interviewSlots,
    interviews,
    interviewEvaluations,
    reports,
    configs,
    retentionLog: [],
    portalSessionTokens: [],
  };
}

export const EMPTY_DB: DB = {
  companies: [],
  positions: [],
  candidates: [],
  contracts: [],
  activity: [],
  sourcingResources: [],
  auditLog: [],
  users: [],
  applications: [],
  interviewSlots: [],
  interviews: [],
  interviewEvaluations: [],
  reports: [],
  configs: [],
  retentionLog: [],
  portalSessionTokens: [],
};
