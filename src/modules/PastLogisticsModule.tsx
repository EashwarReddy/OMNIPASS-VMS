import { useState, useEffect } from 'react';
import { collection, query, where, getDocs, orderBy } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../components/AuthProvider';
import { Visit } from '../types';
import { Clock, Search, ChevronRight, MapPin } from 'lucide-react';
import { motion } from 'motion/react';
import { cn, formatDate } from '../lib/utils';

export default function PastLogisticsModule() {
  const { profile } = useAuth();
  const [visits, setVisits] = useState<Visit[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchPastVisits = async () => {
    if (!profile) return;
    setLoading(true);
    try {
      const q = query(
        collection(db, 'visits'),
        where('status', 'in', ['checked-out', 'cancelled']),
        orderBy('updatedAt', 'desc')
      );
      const snap = await getDocs(q);
      setVisits(snap.docs.map(d => ({ id: d.id, ...d.data() } as Visit)));
    } catch (err) {
      console.error(err);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchPastVisits();
  }, [profile]);

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto">
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 mb-12">
        <div>
          <div className="flex items-center gap-3 mb-3">
             <div className="w-10 h-10 bg-slate-900 rounded-xl flex items-center justify-center shadow-xl">
                <Clock className="w-5 h-5 text-white" />
             </div>
             <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.3em]">Historical Archive</p>
          </div>
          <h1 className="text-3xl md:text-5xl font-black text-slate-900 uppercase tracking-tighter leading-none">Logistics History</h1>
          <p className="text-slate-500 font-bold text-xs md:text-sm mt-4 uppercase tracking-widest leading-relaxed">Archive of finalized visit protocols and asset deployments</p>
        </div>
      </div>

      <div className="bg-white rounded-[2.5rem] md:rounded-[3.5rem] border-2 border-slate-100 shadow-sm overflow-hidden group">
        <div className="p-8 md:p-10 border-b border-slate-100 flex flex-col md:flex-row items-center justify-between gap-6">
           <div className="relative w-full md:w-96 group/search">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-300 group-focus-within/search:text-blue-500 transition-colors" />
              <input 
                className="w-full bg-slate-50 border-2 border-transparent rounded-2xl pl-12 p-4 text-sm font-bold placeholder:text-slate-300 focus:bg-white focus:border-slate-900 transition-all outline-none" 
                placeholder="Search archive protocol..." 
              />
           </div>
           <div className="flex items-center gap-3 w-full md:w-auto overflow-x-auto pb-2 md:pb-0">
              {['All Time', 'Filtered'].map(f => (
                 <button key={f} className="px-6 py-2.5 rounded-xl border border-slate-100 text-[10px] font-black uppercase tracking-widest hover:border-slate-900 transition-all whitespace-nowrap">{f}</button>
              ))}
           </div>
        </div>

        {/* Desktop Table View */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50/50">
              <tr>
                <th className="p-8 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Visitor Profile</th>
                <th className="p-8 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Authentication</th>
                <th className="p-8 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Inbound Signal</th>
                <th className="p-8 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Outbound Signal</th>
                <th className="p-8 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Outcome</th>
                <th className="p-8 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 text-center">Reference</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visits.map(v => (
                <tr key={v.id} className="hover:bg-slate-50/50 transition-colors group/row">
                  <td className="p-8">
                    <p className="font-black text-sm text-slate-900 uppercase tracking-tight group-hover/row:text-blue-600 transition-colors">{v.visitorName}</p>
                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">{v.visitorType}</p>
                  </td>
                  <td className="p-8">
                    <span className="text-xs font-mono font-black text-slate-400 uppercase bg-slate-100 px-3 py-1 rounded-lg border border-slate-200">{v.pnr}</span>
                  </td>
                  <td className="p-8 text-xs font-bold text-slate-500 uppercase tracking-tight">{formatDate(v.arrivalDateTime)}</td>
                  <td className="p-8 text-xs font-bold text-slate-500 uppercase tracking-tight">{formatDate(v.departureDateTime)}</td>
                  <td className="p-8">
                    <span className={cn(
                      "text-[10px] font-black px-3 py-1.5 rounded-lg uppercase tracking-widest border",
                      v.status === 'checked-out' ? "bg-emerald-50 text-emerald-600 border-emerald-100" : "bg-red-50 text-red-600 border-red-100"
                    )}>
                      {v.status}
                    </span>
                  </td>
                  <td className="p-8 text-center">
                    <button className="w-10 h-10 rounded-xl bg-slate-50 flex items-center justify-center text-slate-300 hover:bg-slate-900 hover:text-white transition-all transform hover:rotate-12 border border-slate-100 mx-auto active:scale-95">
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile Card View */}
        <div className="md:hidden divide-y divide-slate-100">
          {visits.map(v => (
            <div key={v.id} className="p-8 space-y-6 hover:bg-slate-50 transition-colors group/m-row">
               <div className="flex justify-between items-start">
                  <div>
                    <h3 className="font-black text-xl text-slate-900 uppercase tracking-tight mb-1 group-hover/m-row:text-blue-600 transition-colors">{v.visitorName}</h3>
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{v.visitorType}</p>
                  </div>
                  <span className={cn(
                    "text-[8px] font-black px-3 py-1.5 rounded-lg uppercase tracking-widest border shadow-sm",
                    v.status === 'checked-out' ? "bg-emerald-500 text-white border-emerald-400" : "bg-red-500 text-white border-red-400"
                  )}>
                    {v.status}
                  </span>
               </div>

               <div className="grid grid-cols-2 gap-8 py-6 border-y border-slate-50">
                  <div className="space-y-1">
                     <p className="text-[9px] font-black text-slate-300 uppercase tracking-widest mb-1.5">Arrived</p>
                     <p className="text-xs font-black text-slate-900 uppercase tracking-widest">{formatDate(v.arrivalDateTime)}</p>
                  </div>
                  <div className="space-y-1">
                     <p className="text-[9px] font-black text-slate-300 uppercase tracking-widest mb-1.5">Departed</p>
                     <p className="text-xs font-black text-slate-900 uppercase tracking-widest">{formatDate(v.departureDateTime)}</p>
                  </div>
               </div>

               <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                     <div className="w-8 h-8 rounded-lg bg-slate-50 text-slate-300 flex items-center justify-center border border-slate-100">
                        <MapPin className="w-4 h-4" />
                     </div>
                     <p className="text-xs font-mono font-black text-slate-400 uppercase tracking-widest">{v.pnr}</p>
                  </div>
                  <button className="p-3 rounded-xl bg-slate-900 text-white shadow-xl flex items-center justify-center active:scale-95 transition-transform">
                     <ChevronRight className="w-4 h-4" />
                  </button>
               </div>
            </div>
          ))}
        </div>

        {visits.length === 0 && !loading && (
          <div className="p-24 text-center">
            <div className="w-20 h-20 bg-slate-50 rounded-[2rem] flex items-center justify-center mx-auto mb-8 border border-slate-100 group-hover:scale-110 transition-transform">
               <Clock className="w-10 h-10 text-slate-200" />
            </div>
            <p className="text-xl font-black text-slate-900 uppercase tracking-tight mb-2">Zero Records Found</p>
            <p className="text-xs font-black text-slate-400 uppercase tracking-widest">The historical archive is currently vacant</p>
          </div>
        )}
      </div>
    </div>
  );
}
