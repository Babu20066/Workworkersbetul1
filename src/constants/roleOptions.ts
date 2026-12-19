import type React from 'react';
import { Briefcase, Building2, HardHat, Laptop, Store } from 'lucide-react';
import type { NetworkIdentity } from '../types';

export interface SubRoleOption {
  id: NetworkIdentity;
  label: string;
  subtitle: string;
  badge: string;
  icon: React.ComponentType<{ className?: string }>;
  iconBg: string;
}

export const HIRE_SUB_ROLES: SubRoleOption[] = [
  {
    id: 'shop_owner',
    label: 'Shop / Store Owner',
    subtitle: 'Shops, malls, showrooms, kirana & restaurants',
    badge: 'Hiring',
    icon: Store,
    iconBg: 'bg-emerald-500 text-white',
  },
  {
    id: 'contractor',
    label: 'Contractor / Agency',
    subtitle: 'Security agencies, site teams & trade crews',
    badge: 'Teams',
    icon: Building2,
    iconBg: 'bg-indigo-500 text-white',
  },
  {
    id: 'employee',
    label: 'Office / Company Staff',
    subtitle: 'HR, supervisors & company recruiters',
    badge: 'Office',
    icon: Briefcase,
    iconBg: 'bg-sky-500 text-white',
  },
  {
    id: 'freelancer',
    label: 'Project / Task Poster',
    subtitle: 'Post short tasks, repair & freelance work',
    badge: 'Projects',
    icon: Laptop,
    iconBg: 'bg-amber-500 text-slate-950',
  },
];

export const WORK_SUB_ROLES: SubRoleOption[] = [
  {
    id: 'worker',
    label: 'Skilled / Daily Worker',
    subtitle: 'Electrician, helper, delivery & daily shifts',
    badge: 'Shifts',
    icon: HardHat,
    iconBg: 'bg-amber-500 text-slate-950',
  },
  {
    id: 'employee',
    label: 'Employee / Student',
    subtitle: 'Part-time or full-time shop, mall & office work',
    badge: 'Jobs',
    icon: Briefcase,
    iconBg: 'bg-sky-500 text-white',
  },
  {
    id: 'freelancer',
    label: 'Independent Freelancer',
    subtitle: 'Skilled gigs, tech & flexible assignments',
    badge: 'Gigs',
    icon: Laptop,
    iconBg: 'bg-rose-500 text-white',
  },
];

export const HIRE_SUB_ROLES_HI: Record<NetworkIdentity, { label: string; subtitle: string }> = {
  shop_owner: {
    label: 'दुकान / शोरूम मालिक',
    subtitle: 'दुकान, मॉल, शोरूम, किराना और रेस्टोरेंट',
  },
  contractor: {
    label: 'कॉन्ट्रैक्टर / एजेंसी',
    subtitle: 'सिक्योरिटी एजेंसी, साइट टीम और मिस्त्री ग्रुप',
  },
  employee: {
    label: 'ऑफिस / कंपनी स्टाफ',
    subtitle: 'HR, सुपरवाइज़र और कंपनी रिक्रूटर',
  },
  freelancer: {
    label: 'प्रोजेक्ट / टास्क पोस्टर',
    subtitle: 'छोटे काम, रिपेयर और फ्रीलांस काम पोस्ट करें',
  },
  worker: {
    label: 'कुशल / दैनिक वर्कर',
    subtitle: 'इलेक्ट्रीशियन, हेल्पर, डिलीवरी और दैनिक शिफ्ट',
  },
};

export const WORK_SUB_ROLES_HI: Record<NetworkIdentity, { label: string; subtitle: string }> = {
  worker: {
    label: 'कुशल / दैनिक वर्कर',
    subtitle: 'इलेक्ट्रीशियन, हेल्पर, डिलीवरी और दैनिक शिफ्ट',
  },
  employee: {
    label: 'कर्मचारी / छात्र',
    subtitle: 'पार्ट-टाइम या फुल-टाइम दुकान, मॉल व ऑफिस काम',
  },
  freelancer: {
    label: 'स्वतंत्र फ्रीलांसर',
    subtitle: 'स्किल गिग्स, टेक और फ्लेक्सिबल असाइनमेंट',
  },
  shop_owner: {
    label: 'दुकान मालिक',
    subtitle: 'दुकान संचालन व कार्य',
  },
  contractor: {
    label: 'कॉन्ट्रैक्टर',
    subtitle: 'टीम व साइट कार्य',
  },
};
