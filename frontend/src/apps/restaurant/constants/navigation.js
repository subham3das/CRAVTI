import {
  FiGrid,
  FiShoppingBag,
  FiBookOpen,
  FiLayers,
  FiList,
  FiSquare,
  FiGrid as FiQR,
  FiBarChart2,
  FiSettings,
  FiUserCheck,
  FiCreditCard,
  FiDollarSign,
  FiZap,
  FiHelpCircle,
  FiFileText,
} from 'react-icons/fi';
import { MdQrCode2 } from 'react-icons/md';
import { restaurantPath } from '../../../shared/utils/appPaths';

export const NAV_ITEMS = [
  { name: 'Dashboard', path: restaurantPath('/'), icon: FiGrid },
  { name: 'Orders', path: restaurantPath('/orders'), icon: FiShoppingBag },
  { name: 'Manual Billing', path: restaurantPath('/billing/manual'), icon: FiFileText },
  {
    name: 'Menu',
    path: restaurantPath('/menu'),
    icon: FiBookOpen,
    isExpandable: true,
    children: [
      { name: 'Categories', path: restaurantPath('/categories'), icon: FiLayers },
      { name: 'Menu Items', path: restaurantPath('/menu'), icon: FiList },
    ],
  },
  {
    name: 'Tables & QR',
    path: restaurantPath('/tables'),
    icon: FiSquare,
    isExpandable: true,
    children: [
      { name: 'Tables', path: restaurantPath('/tables'), icon: FiSquare },
      { name: 'QR Codes', path: restaurantPath('/qr-codes'), icon: MdQrCode2 },
    ],
  },
  { name: 'Payments', path: restaurantPath('/payments'), icon: FiCreditCard },
  { name: 'Finance', path: restaurantPath('/finance'), icon: FiDollarSign },
  { name: 'Analytics', path: restaurantPath('/analytics'), icon: FiBarChart2 },
  { name: 'Restaurant Profile', path: restaurantPath('/profile'), icon: FiUserCheck },
  { name: 'Settings', path: restaurantPath('/settings'), icon: FiSettings },
  { name: 'Subscription', path: restaurantPath('/subscription'), icon: FiZap },
  { name: 'Help & Support', path: restaurantPath('/support'), icon: FiHelpCircle },
];

export const RESTAURANT_INFO = {
  name: 'Spice Garden Bistro',
  branch: 'Main Downtown',
  logoText: 'CRAVITI',
};
