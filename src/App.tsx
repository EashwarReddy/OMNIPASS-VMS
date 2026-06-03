import { BrowserRouter as Router, Routes, Route, Navigate, Link, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './components/AuthProvider';
import { LogOut, Home, Users, Calendar, Shield, Map, LayoutDashboard, Search, Menu, X, Landmark, Activity, Clock, ImagePlus, User as UserIcon, Check, CheckCircle2, XCircle, ArrowRight, QrCode, Plus, AlertCircle, History, Scan } from 'lucide-react';
import { useState, useEffect, useRef } from 'react';
import { collection, query, where, getDocs, doc, updateDoc } from 'firebase/firestore';
import { db } from './lib/firebase';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from './lib/utils';

// Modules
import VisitorModule from './modules/VisitorModule';
import HostModule from './modules/HostModule';
import AdminModule from './modules/AdminModule';
import PlannerModule from './modules/PlannerModule';
import SecurityModule from './modules/SecurityModule';
import TrackingPage from './modules/TrackingPage';
import PastLogisticsModule from './modules/PastLogisticsModule';

const ProfileCard = ({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) => {
  const { user, profile, logout } = useAuth();
  if (!user || !profile) return null;

  const lastLogin = user.metadata.lastSignInTime 
    ? new Date(user.metadata.lastSignInTime).toLocaleString() 
    : 'N/A';

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <div className="fixed inset-0 z-[100]" onClick={onClose} />
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: -20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: -20 }}
            className="absolute top-16 right-4 md:right-8 w-[350px] bg-white rounded-[2rem] shadow-2xl border border-slate-100 z-[101] overflow-hidden"
          >
            <div className="p-8">
               <div className="flex justify-between items-start mb-6">
                  <div className="space-y-4">
                     <div>
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-4">Profile</p>
                        <h3 className="text-xl font-bold text-slate-800 leading-tight">Name : {profile.displayName}</h3>
                     </div>
                     
                     <div className="space-y-1">
                        <p className="text-sm font-medium text-slate-500">Account :</p>
                        <p className="text-sm font-medium text-slate-500 break-all">{profile.email}</p>
                     </div>

                     <div className="space-y-1">
                        <p className="text-sm font-medium text-slate-800">Last Login : {lastLogin}</p>
                     </div>

                     <p className="text-3xl font-bold text-purple-600 capitalize">{profile.role}</p>
                  </div>

                  <div className="w-32 h-40 bg-slate-100 rounded-2xl overflow-hidden shadow-inner border border-slate-200">
                     {profile.photoURL ? (
                        <img src={profile.photoURL} alt="" className="w-full h-full object-cover" />
                     ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-300">
                           <UserIcon size={48} />
                        </div>
                     )}
                  </div>
               </div>

               <div className="pt-6 border-t border-slate-50">
                  <button 
                    onClick={logout}
                    className="px-8 py-3 bg-indigo-500 text-white rounded-xl font-bold hover:bg-indigo-600 transition-all shadow-lg shadow-indigo-100"
                  >
                    Sign out
                  </button>
               </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};

const DashboardOverview = () => {
  const { profile } = useAuth();
  const [statsData, setStatsData] = useState({ in: 0, pending: 0, pre: 0, assets: 0 });
  const [visits, setVisits] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [recentLogs, setRecentLogs] = useState<any[]>([]);

  const formatDate = (dateStr?: any) => {
    if (!dateStr) return 'N/A';
    try {
      if (dateStr && typeof dateStr === 'object' && typeof dateStr.toDate === 'function') {
        return dateStr.toDate().toLocaleString('en-US', {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
      }
      if (dateStr && typeof dateStr === 'object' && typeof dateStr.seconds === 'number') {
        return new Date(dateStr.seconds * 1000).toLocaleString('en-US', {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
      }
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) {
        return typeof dateStr === 'string' ? dateStr : 'N/A';
      }
      return d.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return typeof dateStr === 'string' ? dateStr : 'N/A';
    }
  };

  const fetchDashboardData = async () => {
    if (!profile) return;
    setLoading(true);
    try {
      if (profile.role === 'admin' || profile.role === 'planner' || profile.role === 'security') {
        const q = query(collection(db, 'visits'));
        const snap = await getDocs(q);
        const docs = snap.docs.map(d => ({ id: d.id, ...d.data() }));

        const parseTime = (val: any): number => {
          if (!val) return 0;
          if (typeof val === 'string') return new Date(val).getTime();
          if (typeof val.seconds === 'number') return val.seconds * 1000;
          return 0;
        };
        docs.sort((a: any, b: any) => parseTime(b.createdAt || b.arrivalDateTime) - parseTime(a.createdAt || a.arrivalDateTime));

        setVisits(docs);

        const inCount = docs.filter((d: any) => d.status === 'checked-in').length;
        const pendingCount = docs.filter((d: any) => d.status === 'pending').length;
        const preCount = docs.filter((d: any) => ['approved', 'checked-in'].includes(d.status)).length;
        const totalAssets = docs.reduce((acc: number, d: any) => acc + (d.accommodationRequired ? 1 : 0) + (d.conveyanceRequired ? 1 : 0), 0);

        setStatsData({
          in: inCount,
          pending: pendingCount,
          pre: preCount,
          assets: totalAssets || 4
        });

        const logEvents = docs
          .filter((d: any) => ['checked-in', 'checked-out', 'approved', 'rejected'].includes(d.status))
          .slice(0, 5)
          .map((d: any) => ({
            id: d.id,
            vName: `${d.firstName || ''} ${d.lastName || ''}`.trim() || d.visitorName || 'Visitor',
            pnr: d.pnr,
            action: d.status,
            time: d.updatedAt || d.createdAt || d.arrivalDateTime,
            liaison: d.employeeToMeet
          }));
        setRecentLogs(logEvents);

      } else if (profile.role === 'host') {
        const qHost = query(collection(db, 'visits'), where('officialEmail', '==', (profile.email || '').toLowerCase().trim()));
        const snapHost = await getDocs(qHost);
        const docs = snapHost.docs.map(d => ({ id: d.id, ...d.data() }));

        const parseTime = (val: any): number => {
          if (!val) return 0;
          if (typeof val === 'string') return new Date(val).getTime();
          if (typeof val.seconds === 'number') return val.seconds * 1000;
          return 0;
        };
        docs.sort((a: any, b: any) => parseTime(b.createdAt || b.arrivalDateTime) - parseTime(a.createdAt || a.arrivalDateTime));
        
        setVisits(docs);

        const inCount = docs.filter((d: any) => d.status === 'checked-in').length;
        const pendingCount = docs.filter((d: any) => d.status === 'pending').length;
        const preCount = docs.filter((d: any) => d.status === 'approved').length;

        setStatsData({
          in: inCount,
          pending: pendingCount,
          pre: preCount,
          assets: docs.length
        });

        const logEvents = docs
          .filter((d: any) => ['checked-in', 'checked-out', 'approved', 'rejected'].includes(d.status))
          .slice(0, 5)
          .map((d: any) => ({
            id: d.id,
            vName: `${d.firstName || ''} ${d.lastName || ''}`.trim() || d.visitorName || 'Visitor',
            pnr: d.pnr,
            action: d.status,
            time: d.updatedAt || d.createdAt || d.arrivalDateTime,
            liaison: d.employeeToMeet
          }));
        setRecentLogs(logEvents);
      } else {
        // Visitor role
        const qMy = query(collection(db, 'visits'), where('visitorId', '==', profile.uid));
        const snapMy = await getDocs(qMy);
        const docsMy = snapMy.docs.map(d => ({ id: d.id, ...d.data() }));

        const visitorEmail = (profile.email || '').toLowerCase().trim();
        let docsEmail: any[] = [];
        if (visitorEmail) {
          const qEmail = query(collection(db, 'visits'), where('visitorEmail', '==', visitorEmail));
          const snapEmail = await getDocs(qEmail);
          docsEmail = snapEmail.docs.map(d => ({ id: d.id, ...d.data() }));
        }

        // Merge by id
        const docsMap: Record<string, any> = {};
        docsMy.forEach(d => { docsMap[d.id] = d; });
        docsEmail.forEach(d => { docsMap[d.id] = d; });
        const docs = Object.values(docsMap);

        const parseTime = (val: any): number => {
          if (!val) return 0;
          if (typeof val === 'string') return new Date(val).getTime();
          if (typeof val.seconds === 'number') return val.seconds * 1000;
          return 0;
        };
        docs.sort((a: any, b: any) => parseTime(b.createdAt || b.arrivalDateTime) - parseTime(a.createdAt || a.arrivalDateTime));

        setVisits(docs);

        const inCount = docs.filter((d: any) => d.status === 'checked-in').length;
        const pendingCount = docs.filter((d: any) => d.status === 'pending').length;
        const preCount = docs.filter((d: any) => ['approved', 'checked-in'].includes(d.status)).length;
        const totalAssets = docs.filter((d: any) => d.accommodationRequired || d.conveyanceRequired).length;

        setStatsData({
          in: inCount,
          pending: pendingCount,
          pre: preCount,
          assets: totalAssets
        });

        const logEvents = docs
          .filter((d: any) => ['checked-in', 'checked-out', 'approved', 'rejected'].includes(d.status))
          .slice(0, 5)
          .map((d: any) => ({
            id: d.id,
            vName: `${d.firstName || ''} ${d.lastName || ''}`.trim() || d.visitorName || 'Visitor',
            pnr: d.pnr,
            action: d.status,
            time: d.updatedAt || d.createdAt || d.arrivalDateTime,
            liaison: d.employeeToMeet
          }));
        setRecentLogs(logEvents);
      }
    } catch (err) {
      console.error("Dashboard data fetching failure:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, [profile]);

  const handleHostDirectAction = async (visitId: string, action: 'approved' | 'rejected') => {
    try {
      const docRef = doc(db, 'visits', visitId);
      await updateDoc(docRef, {
        status: action,
        updatedAt: new Date().toISOString()
      });
      fetchDashboardData();
    } catch (err) {
      console.error("Direct clearance confirmation failed:", err);
    }
  };

  // Get active visitor pass if any
  const visitorActivePass = profile?.role === 'visitor' 
    ? visits.find(v => ['pending', 'approved', 'checked-in'].includes(v.status)) || visits[0]
    : null;

  // Get logistics active items
  const logisticsActivePass = visitorActivePass;

  // Host Clearance queue
  const hostClearanceQueue = profile?.role === 'host'
    ? visits.filter(v => v.status === 'pending')
    : [];

  const hostSafeList = profile?.role === 'host'
    ? visits.filter(v => ['approved', 'checked-in'].includes(v.status))
    : [];

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto">
      {/* Welcome Banner */}
      <div className="mb-8 md:mb-12 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-3xl md:text-5xl font-black tracking-tight text-slate-900 leading-none">
            Hello, {profile?.displayName?.split(' ')[0]}
          </h1>
          <p className="text-slate-500 font-bold text-xs md:text-sm mt-3 uppercase tracking-widest flex items-center gap-2">
            Institutional Role : 
            <span className="text-blue-600 bg-blue-50 border border-blue-100 px-3 py-1 rounded-lg not-italic font-black text-[10px] tracking-widest uppercase">
              {profile?.role}
            </span>
          </p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          {profile?.role === 'host' && (
            <Link 
              to="/visits"
              state={{ startSelfVisit: true }}
              className="px-5 py-2.5 bg-slate-900 hover:bg-blue-600 text-white rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center gap-2 active:scale-95 transition-all shadow-md hover:shadow-blue-500/10 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Schedule Self Visit Or Guest
            </Link>
          )}
          <button 
            onClick={() => fetchDashboardData()}
            className="px-4 py-2 border border-slate-200 bg-white rounded-xl text-[10px] text-slate-500 hover:text-slate-900 transition-all font-black uppercase tracking-widest flex items-center gap-2 active:scale-95 shadow-sm"
          >
            <Activity className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
            Sync Dashboard
          </button>
        </div>
      </div>

      {/* Role-Specific Metric Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-12">
        {profile?.role === 'visitor' && (
          <>
            <div className="bg-white p-6 rounded-[2rem] border border-slate-200 shadow-sm">
              <p className="text-slate-400 text-[10px] font-bold uppercase tracking-widest mb-1">Pass Records</p>
              <p className="text-3xl font-black text-slate-950">{visits.length}</p>
              <p className="text-xs text-slate-400 mt-2 font-black uppercase tracking-widest">Registered tickets</p>
            </div>
            <div className="bg-white p-6 rounded-[2rem] border border-slate-200 shadow-sm">
              <p className="text-slate-400 text-[10px] font-bold uppercase tracking-widest mb-1">Approved & Safe</p>
              <p className="text-3xl font-black text-blue-600">{statsData.pre}</p>
              <p className="text-xs text-blue-500 mt-2 font-black uppercase tracking-widest">Cleared for entrance</p>
            </div>
            <div className="bg-white p-6 rounded-[2rem] border border-slate-200 shadow-sm">
              <p className="text-slate-400 text-[10px] font-bold uppercase tracking-widest mb-1">Host Review Queue</p>
              <p className="text-3xl font-black text-amber-500">{statsData.pending}</p>
              <p className="text-xs text-amber-500 mt-2 font-black uppercase tracking-widest">Requires action</p>
            </div>
            <div className="bg-white p-6 rounded-[2rem] border border-slate-200 shadow-sm">
              <p className="text-slate-400 text-[10px] font-bold uppercase tracking-widest mb-1">Active Status</p>
              <p className={cn("text-xl font-black uppercase tracking-widest mt-1.5", statsData.in ? "text-emerald-600" : "text-slate-400")}>
                {statsData.in ? "Inside Building" : "Not Checked In"}
              </p>
              <p className="text-xs text-slate-400 mt-2 font-black uppercase tracking-widest">Gate check-in indicator</p>
            </div>
          </>
        )}

        {profile?.role === 'host' && (
          <>
            <div className="bg-white p-6 rounded-[2rem] border border-slate-200 shadow-sm">
              <p className="text-slate-400 text-[10px] font-bold uppercase tracking-widest mb-1">Clearance Requests</p>
              <p className="text-3xl font-black text-amber-600">{statsData.pending}</p>
              <p className="text-xs text-amber-500 mt-2 font-black uppercase tracking-widest">Awaiting host action</p>
            </div>
            <div className="bg-white p-6 rounded-[2rem] border border-slate-200 shadow-sm">
              <p className="text-slate-400 text-[10px] font-bold uppercase tracking-widest mb-1">Arrived Guests</p>
              <p className="text-3xl font-black text-emerald-600">{statsData.in}</p>
              <p className="text-xs text-emerald-500 mt-2 font-black uppercase tracking-widest">Currently inside gates</p>
            </div>
            <div className="bg-white p-6 rounded-[2rem] border border-slate-200 shadow-sm">
              <p className="text-slate-400 text-[10px] font-bold uppercase tracking-widest mb-1">Expected Guests Today</p>
              <p className="text-3xl font-black text-blue-600">{statsData.pre}</p>
              <p className="text-xs text-blue-500 mt-2 font-black uppercase tracking-widest">Scheduled admissions</p>
            </div>
            <div className="bg-white p-6 rounded-[2rem] border border-slate-200 shadow-sm">
              <p className="text-slate-400 text-[10px] font-bold uppercase tracking-widest mb-1">Total Pass Registry</p>
              <p className="text-3xl font-black text-slate-900">{statsData.assets}</p>
              <p className="text-xs text-slate-400 mt-2 font-black uppercase tracking-widest">Host catalog volume</p>
            </div>
          </>
        )}

        {(profile?.role === 'admin' || profile?.role === 'planner' || profile?.role === 'security') && (
          <>
            <div className="bg-white p-6 rounded-[2rem] border border-slate-200 shadow-sm">
              <p className="text-slate-400 text-[10px] font-bold uppercase tracking-widest mb-1">Active Checked-In</p>
              <p className="text-3xl font-black text-emerald-600">{statsData.in}</p>
              <p className="text-xs text-emerald-500 mt-2 font-black uppercase tracking-widest">Inside institutional walls</p>
            </div>
            <div className="bg-white p-6 rounded-[2rem] border border-slate-200 shadow-sm">
              <p className="text-slate-400 text-[10px] font-bold uppercase tracking-widest mb-1">Hosts Review Inbox</p>
              <p className="text-3xl font-black text-amber-500">{statsData.pending}</p>
              <p className="text-xs text-amber-500 mt-2 font-black uppercase tracking-widest">Pending department signoff</p>
            </div>
            <div className="bg-white p-6 rounded-[2rem] border border-slate-200 shadow-sm">
              <p className="text-slate-400 text-[10px] font-bold uppercase tracking-widest mb-1">Verified Gate Permissions</p>
              <p className="text-3xl font-black text-slate-900">{statsData.pre}</p>
              <p className="text-xs text-slate-400 mt-2 font-black uppercase tracking-widest">Active admittance keys</p>
            </div>
            <div className="bg-white p-6 rounded-[2rem] border border-slate-200 shadow-sm">
              <p className="text-slate-400 text-[10px] font-bold uppercase tracking-widest mb-1">Logistics Allocation</p>
              <p className="text-3xl font-black text-blue-600">{statsData.assets}</p>
              <p className="text-xs text-blue-500 mt-2 font-black uppercase tracking-widest">Active transport & lodgings</p>
            </div>
          </>
        )}
      </div>

      {/* Double Column Dynamic Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* LEFT COLUMN: Dynamic Primary Cards & Lists based on role */}
        <div className="lg:col-span-2 space-y-8">
          {/* VISITOR ROLE PANEL */}
          {profile?.role === 'visitor' && (
            <>
              {/* Active Visitor Pass Box */}
              <div className="bg-white p-8 md:p-10 rounded-[2.5rem] border border-slate-200 shadow-sm relative overflow-hidden">
                <div className="absolute top-0 right-0 w-32 h-32 bg-blue-50 rounded-bl-full -z-10 opacity-60" />
                <h2 className="text-xl md:text-2xl font-black uppercase tracking-tight text-slate-900 mb-2">
                  Active Clearance Card
                </h2>
                <p className="text-slate-400 text-[10px] font-semibold uppercase tracking-[0.25em] mb-8">
                  Security Checkpoint Credential
                </p>

                {visitorActivePass ? (
                  <div className="border border-slate-100 rounded-3xl p-6 bg-slate-50/50 relative overflow-hidden">
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-6 border-b border-dashed border-slate-200">
                      <div>
                        <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">Visitor Pass ID</p>
                        <p className="text-2xl font-mono font-black text-blue-600 tracking-wider uppercase">
                          {visitorActivePass.pnr}
                        </p>
                      </div>
                      <div>
                        <span className={cn(
                          "px-4 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest border shadow-sm",
                          visitorActivePass.status === 'checked-in' && "bg-emerald-50 text-emerald-600 border-emerald-100",
                          visitorActivePass.status === 'approved' && "bg-blue-50 text-blue-600 border-blue-100",
                          visitorActivePass.status === 'pending' && "bg-amber-50 text-amber-600 border-amber-100"
                        )}>
                          {visitorActivePass.status}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-y-4 gap-x-6 py-6 text-xs font-bold text-slate-600">
                      <div>
                        <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">Host Liaison</p>
                        <p className="text-slate-800 font-extrabold uppercase truncate">{visitorActivePass.employeeToMeet}</p>
                      </div>
                      <div>
                        <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">Jurisdiction</p>
                        <p className="text-slate-800 font-extrabold uppercase truncate">{visitorActivePass.department}</p>
                      </div>
                      <div>
                        <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">Arrival window</p>
                        <p className="text-slate-800 font-extrabold leading-tight">{formatDate(visitorActivePass.arrivalDateTime)}</p>
                      </div>
                      <div>
                        <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">Purpose of Visit</p>
                        <p className="text-slate-800 font-extrabold truncate uppercase">{visitorActivePass.purpose}</p>
                      </div>
                    </div>

                    <div className="pt-6 border-t border-slate-100 flex items-center justify-between">
                      <p className="text-[9px] text-slate-400 font-medium">Auto-synced securely with Host Terminal</p>
                      <Link 
                        to={`/track/${visitorActivePass.pnr}`}
                        className="bg-slate-900 hover:bg-blue-600 text-white px-5 py-2.5 rounded-xl font-black text-[9px] uppercase tracking-widest flex items-center gap-2 transition-all active:scale-95 shadow-sm"
                      >
                        <QrCode size={14} />
                        Open QR Pass
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-8 bg-slate-50 border border-dashed border-slate-200 rounded-3xl p-6">
                    <UserIcon className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                    <p className="text-slate-800 font-black text-sm uppercase tracking-tight mb-2">No credentials found</p>
                    <p className="text-slate-400 text-xs font-medium max-w-sm mx-auto mb-6">
                      Schedule your institutional visitation credentials. Register a digital check-in to clearance gates flawlessly.
                    </p>
                    <Link 
                      to="/visits"
                      className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-3.5 rounded-xl font-black text-[10px] uppercase tracking-widest inline-flex items-center gap-2 shadow-lg shadow-blue-100 active:scale-95 transition-all"
                    >
                      <Plus size={14} />
                      Apply Visitor Clearance
                    </Link>
                  </div>
                )}
              </div>

              {/* Passes History list */}
              <div className="bg-white p-8 rounded-[2.5rem] border border-slate-200 shadow-sm">
                <div className="flex justify-between items-center mb-6">
                  <div>
                    <h3 className="text-lg font-black text-slate-900 uppercase tracking-tight">Your Pass Registry</h3>
                    <p className="text-xs text-slate-400">Total institutional gate credentials logged</p>
                  </div>
                  {visits.length > 0 && (
                    <Link to="/visits" className="text-blue-500 hover:text-blue-700 text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5 transition-colors">
                      View all <ArrowRight size={12} />
                    </Link>
                  )}
                </div>

                <div className="space-y-4">
                  {visits.slice(0, 4).map((visit: any, index: number) => (
                    <div key={visit.id} className="p-4 border border-slate-100 rounded-2xl flex items-center justify-between gap-4 bg-slate-50/20 hover:bg-slate-50 transition-colors">
                      <div className="flex items-center gap-4 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center shrink-0">
                          <Calendar className="w-5 h-5 text-indigo-500" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-black text-slate-800 uppercase truncate">Liaison: {visit.employeeToMeet}</p>
                          <p className="text-[10px] text-slate-400 font-bold uppercase mt-0.5">{formatDate(visit.arrivalDateTime)}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className={cn(
                          "px-3 py-1 rounded-lg text-[8px] font-black uppercase tracking-widest border",
                          visit.status === 'checked-in' && "bg-emerald-50 text-emerald-600 border-emerald-100",
                          visit.status === 'checked-out' && "bg-slate-100 text-slate-500 border-slate-200",
                          visit.status === 'approved' && "bg-blue-50 text-blue-600 border-blue-100",
                          visit.status === 'pending' && "bg-amber-50 text-amber-600 border-amber-100",
                          visit.status === 'rejected' && "bg-rose-50 text-rose-600 border-rose-100"
                        )}>
                          {visit.status}
                        </span>
                        <Link to={`/track/${visit.pnr}`} className="text-slate-400 hover:text-slate-900 transition-colors">
                          <ArrowRight size={14} />
                        </Link>
                      </div>
                    </div>
                  ))}

                  {visits.length === 0 && (
                    <div className="text-center py-12 text-slate-300 font-black uppercase tracking-widest italic opacity-40">
                      Registry logs vacant
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {/* HOST ROLE PANEL */}
          {profile?.role === 'host' && (
            <>
              {/* Host Clearance Requests list */}
              <div className="bg-white p-8 md:p-10 rounded-[2.5rem] border border-slate-200 shadow-sm">
                <h2 className="text-xl md:text-2xl font-black uppercase tracking-tight text-slate-900 mb-2">
                  Institutional Clearance Inbox
                </h2>
                <p className="text-slate-400 text-[10px] font-semibold uppercase tracking-[0.25em] mb-8">
                  Authorizations Awaiting Your Verification Signature
                </p>

                <div className="space-y-4">
                  {hostClearanceQueue.map((visit: any) => (
                    <div key={visit.id} className="p-6 border border-slate-100 rounded-3xl bg-slate-50/40 hover:bg-slate-50 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-6">
                      <div className="flex gap-4">
                        <div className="w-14 h-14 bg-slate-100 rounded-2xl border border-slate-200 overflow-hidden flex-shrink-0 flex items-center justify-center">
                          {visit.photoURL ? (
                            <img src={visit.photoURL} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <UserIcon className="w-6 h-6 text-slate-400" />
                          )}
                        </div>
                        <div>
                          <h4 className="text-base font-black text-slate-900 uppercase leading-none mb-1">
                            {visit.firstName} {visit.lastName}
                          </h4>
                          <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest mt-1">
                            {visit.visitorType} | {visit.organizationName}
                          </p>
                          <div className="flex flex-wrap items-center gap-x-4 mt-2 text-xs font-bold text-slate-500">
                            <span className="text-[9px] bg-slate-100 border px-1.5 py-0.5 rounded uppercase font-black text-slate-500">
                              PNR: {visit.pnr}
                            </span>
                            <span className="text-[10px] uppercase font-bold text-slate-400 truncate max-w-[12rem]">
                              Goal: {visit.purpose}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 self-end sm:self-auto shrink-0">
                        <button 
                          onClick={() => handleHostDirectAction(visit.id, 'rejected')}
                          className="px-4 py-2.5 bg-rose-50 border border-rose-100 text-rose-600 hover:bg-rose-500 hover:text-white rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5 transition-all shadow-sm active:scale-95"
                        >
                          <XCircle size={14} />
                          Decline
                        </button>
                        <button 
                          onClick={() => handleHostDirectAction(visit.id, 'approved')}
                          className="px-5 py-2.5 bg-emerald-600 text-white hover:bg-emerald-700 rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5 transition-all shadow-xl shadow-emerald-100 active:scale-95"
                        >
                          <CheckCircle2 size={14} />
                          Approve Pass
                        </button>
                      </div>
                    </div>
                  ))}

                  {hostClearanceQueue.length === 0 && (
                    <div className="text-center py-10 bg-slate-5.5 border border-dashed border-slate-200 rounded-3xl p-6">
                      <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-3" />
                      <p className="text-slate-800 font-black text-xs uppercase tracking-widest mb-1.5">No pending action items</p>
                      <p className="text-slate-400 text-xs font-medium max-w-sm mx-auto">
                        Your visitor admittance clearance queue is clean. Check the history panel or safe lists for expected check-ins.
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Host Scheduled / inside guests list */}
              <div className="bg-white p-8 rounded-[2.5rem] border border-slate-200 shadow-sm">
                <div className="flex justify-between items-center mb-6">
                  <div>
                    <h3 className="text-lg font-black text-slate-900 uppercase tracking-tight">Accompanied Expected Guests Log</h3>
                    <p className="text-xs text-slate-400">Visitor passes approved or inside building checkpoint</p>
                  </div>
                  <Link to="/approvals" className="text-blue-500 hover:text-blue-700 text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5 transition-colors">
                    {profile?.role === 'host' ? 'Go to Visitor Approvals' : 'Go to Host Terminal'} <ArrowRight size={12} />
                  </Link>
                </div>

                <div className="space-y-4">
                  {hostSafeList.slice(0, 4).map((visit: any) => (
                    <div key={visit.id} className="p-4 border border-slate-100 rounded-2xl flex items-center justify-between gap-4 bg-slate-50/20 hover:bg-slate-50 transition-colors">
                      <div className="flex items-center gap-4 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-slate-100 border overflow-hidden flex items-center justify-center shrink-0">
                          {visit.photoURL ? (
                            <img src={visit.photoURL} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <UserIcon className="w-5 h-5 text-slate-400" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-black text-slate-800 uppercase truncate">{visit.firstName} {visit.lastName}</p>
                          <p className="text-[10px] text-slate-400 font-bold uppercase mt-0.5">{visit.organizationName} | {formatDate(visit.arrivalDateTime)}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className={cn(
                          "px-3 py-1 rounded-lg text-[8px] font-black uppercase tracking-widest border",
                          visit.status === 'checked-in' ? "bg-emerald-50 text-emerald-600 border-emerald-100" : "bg-blue-50 text-blue-600 border-blue-100"
                        )}>
                          {visit.status === 'checked-in' ? 'Inside' : 'Scheduled'}
                        </span>
                        <Link to={`/approvals`} className="text-slate-400 hover:text-slate-900 transition-colors">
                          <ArrowRight size={14} />
                        </Link>
                      </div>
                    </div>
                  ))}

                  {hostSafeList.length === 0 && (
                    <div className="text-center py-10 text-slate-300 font-black uppercase tracking-widest italic opacity-40">
                      No scheduled guest records mapped
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {/* OPERATIONAL PROTOCOL (ADMIN, PLANNER, SECURITY) */}
          {(profile?.role === 'admin' || profile?.role === 'planner' || profile?.role === 'security') && (
            <>
              {/* Global Visit logs */}
              <div className="bg-white p-8 md:p-10 rounded-[2.5rem] border border-slate-200 shadow-sm">
                <h2 className="text-xl md:text-2xl font-black uppercase tracking-tight text-slate-900 mb-2">
                  Institutional Visitor Stream
                </h2>
                <p className="text-slate-400 text-[10px] font-semibold uppercase tracking-[0.25em] mb-8">
                  Live Consolidated Building Checkpoint Metrics
                </p>

                <div className="space-y-4">
                  {visits.slice(0, 5).map((visit: any) => (
                    <div key={visit.id} className="p-4 border border-slate-100 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-50/20 hover:bg-slate-50 transition-colors">
                      <div className="flex items-center gap-4 min-w-0">
                        <div className="w-12 h-12 rounded-xl bg-slate-100 border overflow-hidden flex items-center justify-center shrink-0">
                          {visit.photoURL ? (
                            <img src={visit.photoURL} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <UserIcon className="w-5 h-5 text-slate-400" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-black text-slate-800 uppercase truncate">
                              {visit.firstName} {visit.lastName}
                            </p>
                            <span className="text-[8px] bg-slate-100 px-1.5 py-0.5 rounded font-bold uppercase tracking-wider text-slate-400">
                              {visit.pnr}
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-400 font-bold uppercase mt-0.5">
                            Company: {visit.organizationName} | Liaison: {visit.employeeToMeet}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 self-end sm:self-auto shrink-0">
                        <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest hidden sm:block">
                          {formatDate(visit.arrivalDateTime)}
                        </p>
                        <span className={cn(
                          "px-3 py-1 rounded-lg text-[8px] font-black uppercase tracking-widest border",
                          visit.status === 'checked-in' && "bg-emerald-50 text-emerald-600 border-emerald-100",
                          visit.status === 'checked-out' && "bg-slate-100 text-slate-500 border-slate-200",
                          visit.status === 'approved' && "bg-blue-50 text-blue-600 border-blue-100",
                          visit.status === 'pending' && "bg-amber-50 text-amber-600 border-amber-100",
                          visit.status === 'rejected' && "bg-rose-50 text-rose-600 border-rose-100"
                        )}>
                          {visit.status}
                        </span>
                      </div>
                    </div>
                  ))}

                  {visits.length === 0 && (
                    <div className="text-center py-16 text-slate-300 font-black uppercase tracking-widest italic opacity-40">
                      Institutional registries are vacant
                    </div>
                  )}
                </div>
              </div>

              {/* Operational Shortcuts */}
              <div className="bg-white p-8 rounded-[2.5rem] border border-slate-200 shadow-sm relative overflow-hidden">
                <h3 className="text-lg font-black text-slate-900 uppercase tracking-tight mb-2">
                  Operational Control Workspace
                </h3>
                <p className="text-xs text-slate-400 mb-6">Dispatch protocol keys and manage building gateways</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {profile?.role === 'security' || profile?.role === 'admin' ? (
                     <Link to="/gate" className="bg-slate-50 p-5 rounded-2xl border border-slate-100 hover:bg-blue-50 hover:border-blue-100 hover:text-blue-600 transition-all text-left block">
                        <Shield className="w-6 h-6 mb-3 text-slate-600 group-hover:text-blue-600" />
                        <p className="font-extrabold text-[11px] uppercase tracking-widest text-slate-900 mb-1">Gate Verification</p>
                        <p className="text-[10px] text-slate-400 font-medium">Verify credentials & scans</p>
                     </Link>
                  ) : null}
                  {profile?.role === 'planner' || profile?.role === 'admin' ? (
                     <Link to="/logistics" className="bg-slate-50 p-5 rounded-2xl border border-slate-100 hover:bg-indigo-50 hover:border-indigo-100 hover:text-indigo-600 transition-all text-left block">
                        <Map className="w-6 h-6 mb-3 text-slate-600" />
                        <p className="font-extrabold text-[11px] uppercase tracking-widest text-slate-900 mb-1">Logistics Board</p>
                        <p className="text-[10px] text-slate-400 font-medium">Lodging & Transit maps</p>
                     </Link>
                  ) : null}
                  {profile?.role === 'admin' ? (
                     <Link to="/users" className="bg-slate-50 p-5 rounded-2xl border border-slate-100 hover:bg-cyan-50 hover:border-cyan-100 hover:text-cyan-600 transition-all text-left block">
                        <Users className="w-6 h-6 mb-3 text-slate-600" />
                        <p className="font-extrabold text-[11px] uppercase tracking-widest text-slate-900 mb-1">Admin Directory</p>
                        <p className="text-[10px] text-slate-400 font-medium font-medium">Roles & permissions</p>
                     </Link>
                  ) : null}
                </div>
              </div>
            </>
          )}
        </div>

        {/* RIGHT COLUMN: Travel manifests & Gate Log monitor */}
        <div className="space-y-8">
          {/* VISITOR TRAVEL MANIFEST */}
          {profile?.role === 'visitor' && (
            <div className="bg-slate-900 text-white p-8 md:p-10 rounded-[2.5rem] shadow-xl relative overflow-hidden">
              <div className="absolute top-0 right-0 w-24 h-24 bg-white/5 rounded-bl-full pointer-events-none" />
              <h3 className="text-lg font-black uppercase tracking-tight text-white mb-2">Transit Manifest</h3>
              <p className="text-slate-400 text-[9px] font-semibold uppercase tracking-[0.25em] mb-8">
                Institutional Scheduled Logistics
              </p>

              {logisticsActivePass ? (
                <div className="space-y-6">
                  {logisticsActivePass.conveyanceRequired && (
                    <div className="bg-slate-800/80 rounded-2xl p-5 border border-white/5">
                      <span className="text-[8px] bg-blue-500 text-white px-2 py-0.5 rounded uppercase tracking-widest font-black inline-block mb-3">
                        Vehicle pickup
                      </span>
                      <p className="text-xs font-black text-slate-300 uppercase tracking-wider">Inbound Route Assigned</p>
                      <div className="mt-4 space-y-2 text-xs font-medium text-slate-400">
                        <div className="flex justify-between">
                          <span>Target Point:</span>
                          <span className="font-black text-white truncate max-w-[10rem] uppercase">
                            {logisticsActivePass.initialPickupLocation || 'Station Core'}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>Schedule time:</span>
                          <span className="font-black text-white">
                            {formatDate(logisticsActivePass.initialPickupDate || logisticsActivePass.arrivalDateTime)}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {logisticsActivePass.accommodationRequired && (
                    <div className="bg-slate-800/80 rounded-2xl p-5 border border-white/5">
                      <span className="text-[8px] bg-purple-500 text-white px-2 py-0.5 rounded uppercase tracking-widest font-black inline-block mb-3">
                        Lodging booking
                      </span>
                      <p className="text-xs font-black text-slate-300 uppercase tracking-wider">Hotel Room Cleared</p>
                      <div className="mt-4 space-y-2 text-xs font-medium text-slate-400">
                        <div className="flex justify-between">
                          <span>Hotel Location:</span>
                          <span className="font-black text-white truncate max-w-[10rem] uppercase">
                            HQ Main Hotel / Area-1
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>Timeline window:</span>
                          <span className="font-black text-white">
                            {formatDate(logisticsActivePass.arrivalDateTime)}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {!logisticsActivePass.accommodationRequired && !logisticsActivePass.conveyanceRequired && (
                    <div className="text-center py-8 text-slate-500 text-xs font-black uppercase tracking-widest">
                      Institutional travel is inactive
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-center py-10 bg-slate-800/40 rounded-3xl p-6 border border-white/5">
                  <Shield size={24} className="text-slate-600 mx-auto mb-3" />
                  <p className="text-slate-400 text-xs font-black uppercase tracking-wider mb-2">Logistics Silent</p>
                  <p className="text-[10px] text-slate-500 font-medium">
                    No active transit configurations requested for current clearance credentials.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* INST_GATE_MONITOR ACTIVITY (HOST, SECURITY, ADMIN) */}
          {profile?.role !== 'visitor' && (
            <div className="bg-slate-950 text-white p-8 md:p-10 rounded-[2.5rem] shadow-2xl relative overflow-hidden flex flex-col justify-between min-h-[350px]">
              <div>
                <div className="flex items-center justify-between mb-8">
                  <h3 className="text-sm font-black uppercase tracking-[0.25em] text-white">Admittance Gate-01 Log</h3>
                  <span className="flex items-center gap-1.5 text-[9px] font-black text-emerald-400 uppercase tracking-widest">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                    Live
                  </span>
                </div>

                <div className="space-y-4 font-mono text-[10px]">
                  {recentLogs.map((log: any, index: number) => (
                    <div key={log.id + index} className="p-3 bg-slate-900 border border-white/5 rounded-xl space-y-1">
                      <div className="flex justify-between text-[9px] text-slate-500">
                        <span>PNR: {log.pnr}</span>
                        <span>{formatDate(log.time)}</span>
                      </div>
                      <p className="text-slate-200 uppercase font-black tracking-tight truncate">
                        {log.vName}
                      </p>
                      <div className="flex items-center justify-between">
                        <span className={cn(
                          "text-[8px] font-black uppercase tracking-wider",
                          log.action === 'checked-in' && "text-emerald-400",
                          log.action === 'checked-out' && "text-amber-400",
                          log.action === 'approved' && "text-blue-400",
                          log.action === 'rejected' && "text-rose-400"
                        )}>
                          ★ {log.action.replace('-', ' ')}
                        </span>
                        <span className="text-[8px] text-slate-600">Gate Main Inbound</span>
                      </div>
                    </div>
                  ))}

                  {recentLogs.length === 0 && (
                    <div className="text-center py-12 text-slate-600 uppercase font-black tracking-widest italic animate-pulse">
                      AWAITING FIRST LIVE GATE SIGNAL...
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-6 border-t border-white/5 mt-6 flex justify-between items-center text-slate-500 text-[8px] font-mono tracking-widest uppercase">
                <span>Terminal node ID: AIS-GW-011</span>
                <span>Active Link</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const Login = () => {
  const { login, error } = useAuth();
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white p-12 rounded-[2.5rem] shadow-2xl w-full max-w-md border border-slate-200"
      >
        <div className="flex justify-center mb-8">
          <div className="w-16 h-16 bg-blue-600 rounded-2xl flex items-center justify-center shadow-lg shadow-blue-200">
            <Shield className="text-white w-8 h-8" />
          </div>
        </div>
        <h1 className="text-4xl font-bold text-center mb-2 tracking-tight text-slate-900" id="app-title">OmniPass</h1>
        <p className="text-center text-slate-500 mb-8 font-medium">Enterprise Visitor Management</p>
        
        {error && (
          <div className="mb-6 p-4 bg-rose-50 border border-rose-100 rounded-xl text-rose-600 text-xs font-bold leading-relaxed">
            {error}
          </div>
        )}

        <button 
          id="login-button"
          onClick={login}
          className="w-full bg-blue-600 text-white py-4 rounded-xl font-bold hover:bg-blue-700 transition-all shadow-lg shadow-blue-100 flex items-center justify-center gap-3"
        >
          Sign in with Google
        </button>
      </motion.div>
    </div>
  );
};

const Sidebar = ({ isOpen, onClose }: { isOpen: boolean, onClose: () => void }) => {
  const { profile, logout } = useAuth();
  const location = useLocation();
  const activeTab = location.pathname;

  const isHost = profile?.role === 'host';
  const links = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/visits', label: isHost ? 'My Registration Details' : 'Visitor Logs', icon: Calendar, role: ['visitor', 'admin', 'host'] },
    { to: '/gate/registration', label: 'Spot Registration', icon: Plus, role: ['security', 'admin'] },
    { to: '/gate/details', label: 'Registration Details', icon: History, role: ['security', 'admin'] },
    { to: '/gate/logs', label: 'Visitor Logs', icon: Scan, role: ['security', 'admin'] },
    { to: '/logistics', label: 'Planning Page', icon: Map, role: ['planner', 'admin'] },
    { to: '/past-logistics', label: 'Planned Past Visits Users', icon: Clock, role: ['planner', 'admin'] },
    { to: '/approvals', label: isHost ? 'Visitor Approvals' : 'Host Terminal', icon: Shield, role: ['host', 'admin'] },
    { to: '/users', label: 'Directory', icon: Users, role: ['admin'] },
  ];

  const filteredLinks = links.filter(link => !link.role || (profile && link.role.includes(profile.role)));

  return (
    <>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[60] lg:hidden"
          />
        )}
      </AnimatePresence>

      <aside 
        className={cn(
          "fixed inset-y-0 left-0 z-[70] w-64 bg-slate-900 flex-shrink-0 flex flex-col text-white h-full transition-transform duration-300 ease-in-out",
          "lg:static lg:translate-x-0",
          isOpen ? "translate-x-0" : "-translate-x-full"
        )} 
        id="sidebar"
      >
        <div className="p-6 border-b border-slate-800 flex items-center justify-between">
           <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-blue-500 rounded-lg flex items-center justify-center font-bold text-white shadow-sm">V</div>
              <h1 className="font-bold text-xl tracking-tight">OmniPass</h1>
           </div>
           <button onClick={onClose} className="lg:hidden p-2 text-slate-400 hover:text-white">
              <X className="w-6 h-6" />
           </button>
        </div>
        <nav className="flex-1 p-4 space-y-2 overflow-y-auto">
          {filteredLinks.map(link => (
            <Link
              key={link.to}
              to={link.to}
              onClick={() => {
                onClose();
              }}
              id={`nav-${link.label.toLowerCase().replace(' ', '-')}`}
              className={cn(
                "flex items-center gap-3 p-3 rounded-lg transition-all cursor-pointer font-medium text-sm",
                activeTab === link.to ? "bg-blue-600 text-white" : "text-slate-400 hover:bg-slate-800"
              )}
            >
              <link.icon className="w-5 h-5" />
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="p-4 border-t border-slate-800 space-y-4">
          <div className="bg-slate-800 rounded-xl p-4">
             <div className="text-[10px] text-slate-400 mb-1 uppercase tracking-wider font-bold">Active Station</div>
             <div className="text-sm flex items-center gap-2 font-medium">
                <span className="w-2 h-2 rounded-full bg-green-500"></span>
                Main Terminal
             </div>
          </div>
          <div className="flex items-center gap-3 px-2">
            <div className="w-10 h-10 rounded-full border border-slate-700 bg-slate-800 overflow-hidden flex-shrink-0">
               {profile?.photoURL ? (
                  <img src={profile.photoURL} alt="" className="w-full h-full object-cover" />
               ) : (
                  <div className="w-full h-full flex items-center justify-center text-slate-500">
                     <UserIcon size={16} />
                  </div>
               )}
            </div>
            <div className="overflow-hidden">
              <p className="text-xs font-bold truncate text-white">{profile?.displayName}</p>
              <p className="text-[10px] text-slate-400 capitalize font-medium">{profile?.role}</p>
            </div>
          </div>
          <button 
            id="logout-button"
            onClick={() => {
              logout();
              onClose();
            }}
            className="flex items-center gap-3 px-3 py-2 text-slate-400 hover:text-white transition-all font-bold text-xs w-full text-left"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </aside>
    </>
  );
};

const ProtectedRoute = ({ children, roles }: { children: React.ReactNode, roles?: string[] }) => {
  const { user, profile, loading, updateProfilePhoto } = useAuth();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  if (loading) return <div className="min-h-screen flex items-center justify-center bg-slate-50">Loading...</div>;
  if (!user) return <Navigate to="/login" />;
  if (roles && profile && !roles.includes(profile.role)) return <Navigate to="/" />;
  
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        updateProfilePhoto(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <div className="flex h-screen bg-slate-50 text-slate-900 overflow-hidden">
      <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
        <header className="h-16 bg-white border-b border-slate-200 px-4 md:px-8 flex items-center justify-between flex-shrink-0 z-50">
           <div className="flex items-center gap-4 flex-1">
              <button 
                onClick={() => setIsSidebarOpen(true)}
                className="lg:hidden p-2 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <Menu className="w-6 h-6" />
              </button>
              <div className="hidden sm:flex items-center bg-slate-100 rounded-full px-4 py-1.5 gap-3 max-w-md w-full border border-slate-200">
                <Search className="w-4 h-4 text-slate-400" />
                <input type="text" placeholder="Search..." className="bg-transparent border-none focus:outline-none text-sm w-full" />
              </div>
           </div>
           <div className="flex items-center gap-3 md:gap-6 relative">
              <div className="hidden md:flex items-center gap-2 px-3 py-1 bg-blue-50 text-blue-700 rounded-full text-[10px] font-bold uppercase tracking-wider border border-blue-100">
                 <span className="w-1.5 h-1.5 rounded-full bg-blue-600"></span>
                 System Protocol Active
              </div>

              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handleFileChange} 
                accept="image/*" 
                className="hidden" 
              />
              
              <button 
                onClick={() => fileInputRef.current?.click()}
                className="hidden sm:flex items-center gap-2 px-4 py-2 bg-indigo-100 text-indigo-700 rounded-xl text-xs font-black uppercase tracking-widest border border-indigo-200 hover:bg-indigo-200 transition-all shadow-sm"
              >
                <ImagePlus size={16} />
                upload Profile pic
              </button>

              <button 
                onClick={() => setIsProfileOpen(!isProfileOpen)}
                className="w-10 h-10 rounded-full bg-slate-200 border-2 border-indigo-200 overflow-hidden hover:scale-105 transition-transform"
              >
                {profile?.photoURL ? (
                  <img src={profile.photoURL} alt="" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-slate-400">
                    <UserIcon size={20} />
                  </div>
                )}
              </button>

              <ProfileCard isOpen={isProfileOpen} onClose={() => setIsProfileOpen(false)} />

              <button className="sm:hidden p-2 text-slate-600 bg-slate-100 rounded-lg">
                <Search className="w-5 h-5" />
              </button>
           </div>
        </header>
        <main className="flex-1 overflow-auto bg-slate-50 scroll-smooth">
          <AnimatePresence mode="wait">
             <motion.div
              key={window.location.pathname}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="min-h-full"
             >
                {children}
             </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
};


export default function App() {
  return (
    <AuthProvider>
      <Router>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/track/:pnr" element={<TrackingPage />} />
          <Route path="/" element={<ProtectedRoute><DashboardOverview /></ProtectedRoute>} />
          <Route path="/visits/*" element={<ProtectedRoute roles={['visitor', 'admin', 'host']}><VisitorModule /></ProtectedRoute>} />
          <Route path="/approvals" element={<ProtectedRoute roles={['host', 'admin']}><HostModule /></ProtectedRoute>} />
          <Route path="/logistics" element={<ProtectedRoute roles={['planner', 'admin']}><PlannerModule /></ProtectedRoute>} />
          <Route path="/past-logistics" element={<ProtectedRoute roles={['planner', 'admin']}><PastLogisticsModule /></ProtectedRoute>} />
          <Route path="/gate" element={<Navigate to="/gate/registration" />} />
          <Route path="/gate/registration" element={<ProtectedRoute roles={['security', 'admin']}><SecurityModule initialSection="registration" /></ProtectedRoute>} />
          <Route path="/gate/details" element={<ProtectedRoute roles={['security', 'admin']}><SecurityModule initialSection="details" /></ProtectedRoute>} />
          <Route path="/gate/logs" element={<ProtectedRoute roles={['security', 'admin']}><SecurityModule initialSection="logs" /></ProtectedRoute>} />
          <Route path="/users" element={<ProtectedRoute roles={['admin']}><AdminModule /></ProtectedRoute>} />
        </Routes>
      </Router>
    </AuthProvider>
  );
}
