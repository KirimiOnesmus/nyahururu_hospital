import {
  FaUsers,
  FaCalendarAlt,
  FaNewspaper,
  FaCalendarDay,
  FaBriefcase,
  FaStethoscope,
  FaAmbulance,
  FaFileAlt,
  FaComments,
  FaExclamationTriangle,
  FaHospital,
  FaTh,
  FaBoxes,
  FaTruck,
  FaImages,
  FaBullhorn,
  FaGavel,
  FaClipboardCheck,
  FaFileUpload,
  FaChartBar,
} from "react-icons/fa";
import { BiSolidDonateHeart } from "react-icons/bi";


export const DASHBOARD_NAV = [
  {
    category: "Management",
    items: [
      {
        title: "Dashboard",
        path: "/dashboard",
        roles: ["superadmin", "admin", "it", "doctor", "communication", "research", "staff", "blood_donation"],
        icon: FaTh,
      },
      { title: "Hospitals", path: "/dashboard/hospitals", roles: ["superadmin"], icon: FaHospital },
      { title: "Website Analytics", path: "/dashboard/analytics", roles: ["admin", "superadmin"], icon: FaChartBar },
      {
        title: "Appointments",
        path: "/dashboard/appointments",
        roles: ["superadmin", "doctor", "admin"],
        icon: FaCalendarAlt,
      },
      {
        title: "Careers",
        path: "/dashboard/careers",
        roles: ["superadmin", "it", "admin"],
        icon: FaBriefcase,
      },
      {
        title: "Services",
        path: "/dashboard/services",
        roles: ["superadmin", "it", "admin"],
        icon: FaStethoscope,
      },
      {
        title: "Ambulance Services",
        path: "/dashboard/ambulance-services",
        roles: ["it", "admin"],
        icon: FaAmbulance,
      },
      {
        title: "Research",
        path: "/dashboard/research",
        roles: ["superadmin", "it", "admin", "research"],
        icon: FaFileAlt,
      },
      {
        title: "Feedback",
        path: "/dashboard/feedback",
        roles: ["superadmin", "communication", "it", "admin"],
        icon: FaComments,
      },
      {
        title: "Blood Donation Office",
        path: "/dashboard/donations",
        roles: ["superadmin", "admin", "blood_donation"],
        icon: BiSolidDonateHeart,
      },
    ],
  },
  {
    category: "Users",
    items: [
      {
        title: "Users",
        path: "/dashboard/users",
        roles: ["superadmin", "admin", "it"],
        icon: FaUsers,
      },
    ],
  },
  {
    category: "Inventory & Logistics",
    items: [
      {
        title: "Inventory",
        path: "/dashboard/inventory",
        roles: ["admin", "it", "superadmin"],
        icon: FaBoxes,
      },
      {
        title: "Logistics",
        path: "/dashboard/logistics",
        roles: ["admin", "it", "superadmin"],
        icon: FaTruck,
      },
    ],
  },
  {
    category: "News & Media",
    items: [
      {
        title: "News",
        path: "/dashboard/news",
        roles: ["superadmin", "communication", "it", "admin"],
        icon: FaNewspaper,
      },
      {
        title: "Events",
        path: "/dashboard/events",
        roles: ["superadmin", "communication", "it", "admin"],
        icon: FaCalendarDay,
      },
      {
        title: "Gallery",
        path: "/dashboard/gallery",
        roles: ["superadmin", "communication", "it", "admin"],
        icon: FaImages,
      },
    ],
  },
  {
    category: "Downloads & Resources",
    items: [
      { title: "Reports", path: "/dashboard/reports", roles: ["admin", "it", "superadmin"], icon: FaFileAlt },
    ],
  },
  {
    category: "Public Notice & Announcements",
    items: [
      {
        title: "Notices",
        path: "/dashboard/notices",
        roles: ["superadmin", "communication", "it", "admin", "research"],
        icon: FaBullhorn,
      },
      {
        title: "Tenders",
        path: "/dashboard/tenders",
        roles: ["superadmin", "communication", "it", "admin", "research"],
        icon: FaGavel,
      },
    ],
  },
  {
    category: "System",
    items: [
      { title: "System Controls", path: "/dashboard/system", roles: ["superadmin"], icon: FaHospital },
      { title: "Bulk Imports", path: "/dashboard/imports", roles: ["superadmin"], icon: FaFileUpload },
      {
        title: "Audit Logs",
        path: "/dashboard/audit-logs",
        roles: ["superadmin","it"],
        icon: FaClipboardCheck,
      },
      {
        title: "Fraud Reports",
        path: "/dashboard/fraud",
        roles: ["superadmin", "it", "admin", "communication"],
        icon: FaExclamationTriangle,
      },
    ],
  },
];


export const EXTRA_DASHBOARD_ROUTE_ROLES = {
  "/dashboard/users/edit/:id": ["superadmin", "admin", "it"],
  "/dashboard/profile": ["superadmin", "admin", "it", "doctor", "communication", "research"],
};

export const getDashboardRoles = (path) => {
  for (const group of DASHBOARD_NAV) {
    const match = group.items.find((item) => item.path === path);
    if (match) return match.roles;
  }
  return EXTRA_DASHBOARD_ROUTE_ROLES[path] || null;
};
