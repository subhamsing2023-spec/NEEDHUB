import {
  Bell, BriefcaseBusiness, CalendarCheck, CheckCircle2, ClipboardList, Clock3, CreditCard, Compass, Gift, Heart, Home,
  Info, LayoutDashboard, Mail, MapPin, MessageCircle, Package, PlusCircle, Receipt, ScanSearch, Search, Settings,
  ShieldCheck, Star, UserRound, Users, Wallet, Wrench,
} from 'lucide-react';

export const dashboardNavigation = {
  customer: [
    { group: 'Main', items: [{ label: 'Home', icon: LayoutDashboard, section: 'Overview' }, { label: 'Browse Services', icon: Compass, path: '/services' }, { label: 'Search Providers', icon: BriefcaseBusiness, path: '/providers/search' }, { label: 'AI Home Analysis', icon: ScanSearch, path: '/home-health-check' }] },
    { group: 'Marketplace', items: [{ label: 'Browse Items', icon: Search, path: '/browse?kind=product' }, { label: 'My Listings', icon: Package, path: '/my-listings' }, { label: 'Create Listing', icon: PlusCircle, path: '/listings/new' }] },
    { group: 'Activity', items: [{ label: 'Favourites', icon: Heart, section: 'Saved Listings' }, { label: 'My Bookings', icon: CalendarCheck, section: 'My Bookings' }, { label: 'Messages', icon: MessageCircle, section: 'Messages' }, { label: 'Booking Tracking', icon: ClipboardList, section: 'Booking Tracking' }, { label: 'Payments', icon: CreditCard, section: 'Payments' }, { label: 'Payment History', icon: Receipt, section: 'Payment History' }, { label: 'Reviews', icon: Star, section: 'My Reviews' }, { label: 'Refer & Earn', icon: Gift, section: 'Refer & Earn' }] },
    { group: 'Support', items: [{ label: 'Complaints', icon: Bell, section: 'Complaints' }] },
    { group: 'Account', items: [{ label: 'My Profile', icon: UserRound, section: 'Profile' }, { label: 'Settings', icon: Settings, section: 'Settings' }] },
  ],
  provider: [
    { group: 'Main', items: [{ label: 'Dashboard Overview', icon: LayoutDashboard, section: 'Overview' }] },
    { group: 'Marketplace', items: [{ label: 'Browse Services', icon: Compass, path: '/services' }, { label: 'Browse Items', icon: Search, path: '/browse?kind=product' }, { label: 'My Listings', icon: Package, path: '/my-listings' }, { label: 'Create Listing', icon: PlusCircle, path: '/listings/new' }] },
    { group: 'Work', items: [{ label: 'Manage Services', icon: Wrench, section: 'My Services' }, { label: 'Booking Requests', icon: ClipboardList, section: 'Service Requests' }, { label: 'Active Bookings', icon: CalendarCheck, section: 'Active Bookings' }, { label: 'Messages', icon: MessageCircle, section: 'Messages' }, { label: 'Booking Tracking', icon: MapPin, section: 'Booking Tracking' }, { label: 'Completed Jobs', icon: CheckCircle2, section: 'Completed Jobs' }, { label: 'Earnings', icon: Wallet, section: 'Earnings' }, { label: 'Availability', icon: Clock3, section: 'Availability' }] },
    { group: 'Professional profile', items: [{ label: 'Customer Reviews', icon: Star, section: 'Reviews' }, { label: 'My Professional Profile', icon: UserRound, section: 'Profile Management' }, { label: 'Verification Status', icon: ShieldCheck, section: 'Verification Status' }, { label: 'My Profile', icon: UserRound, section: 'Profile' }] },
    { group: 'Account', items: [{ label: 'Notifications', icon: Bell, section: 'Notifications' }, { label: 'Settings', icon: Settings, section: 'Settings' }] },
  ],
  admin: [
    { group: 'Main', items: [{ label: 'Overview', icon: LayoutDashboard, section: 'Overview' }] },
    { group: 'Management', items: [{ label: 'Users', icon: Users, section: 'Users' }, { label: 'Providers', icon: ShieldCheck, section: 'Provider Verifications' }, { label: 'Listings', icon: Package, section: 'Listings' }, { label: 'Services', icon: Wrench, section: 'Services' }, { label: 'Bookings', icon: CalendarCheck, section: 'Bookings' }, { label: 'Payments', icon: CreditCard, section: 'Payments' }, { label: 'Reviews', icon: Star, section: 'Reviews' }, { label: 'Categories', icon: BriefcaseBusiness, section: 'Categories' }, { label: 'Locations', icon: MapPin, section: 'Locations' }] },
    { group: 'Support', items: [{ label: 'Complaints', icon: Bell, section: 'Complaints' }, { label: 'Feedback moderation', icon: Star, section: 'Feedback Moderation' }, { label: 'Contact messages', icon: Mail, section: 'Contact Messages' }, { label: 'Analytics', icon: Receipt, section: 'Analytics' }] },
    { group: 'Account', items: [{ label: 'My Profile', icon: UserRound, section: 'Profile' }, { label: 'Settings', icon: Settings, section: 'Settings' }] },
  ],
};

export const mobilePublicLinks = [
  { label: 'Home', icon: Home, path: '/' },
  { label: 'Browse', icon: Search, path: '/browse' },
  { label: 'About', icon: Info, path: '/about' },
  { label: 'Contact', icon: Mail, path: '/contact' },
];
