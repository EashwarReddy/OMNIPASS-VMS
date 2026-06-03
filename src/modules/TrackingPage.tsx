import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { collection, query, where, getDocs, doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Visit, TravelPlan, AccommodationPlan } from '../types';
import { Shield, Plane, Hotel, Clock, CheckCircle, Package, ArrowRight, Home, QrCode, Copy, MapPin, UserCircle, ExternalLink } from 'lucide-react';
import { motion } from 'motion/react';
import { QRCodeCanvas } from 'qrcode.react';
import { cn, formatDate, getStatusColor } from '../lib/utils';

export default function TrackingPage() {
  const { pnr } = useParams<{ pnr: string }>();
  const [visit, setVisit] = useState<Visit | null>(null);
  const [travel, setTravel] = useState<TravelPlan[]>([]);
  const [hotel, setHotel] = useState<AccommodationPlan[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      if (!pnr) return;
      setLoading(true);
      const q = query(collection(db, 'visits'), where('pnr', '==', pnr.toUpperCase()));
      const snap = await getDocs(q);
      
      if (!snap.empty) {
        const vData = { id: snap.docs[0].id, ...snap.docs[0].data() } as Visit;
        setVisit(vData);

        // Fetch sub-collections
        const tSnap = await getDocs(collection(db, `visits/${vData.id}/travel`));
        setTravel(tSnap.docs.map(d => ({ id: d.id, ...d.data() } as TravelPlan)));

        const hSnap = await getDocs(collection(db, `visits/${vData.id}/accommodation`));
        setHotel(hSnap.docs.map(d => ({ id: d.id, ...d.data() } as AccommodationPlan)));
      }
      setLoading(false);
    };
    fetchData();
  }, [pnr]);

  if (loading) return <div className="min-h-screen flex items-center justify-center p-8 text-xl font-bold">Locating visit details...</div>;
  if (!visit) return (
    <div className="min-h-screen flex flex-col items-center justify-center p-8 bg-gray-50">
       <Shield className="w-16 h-16 text-gray-200 mb-4" />
       <h1 className="text-2xl font-bold mb-2">Visit Not Found</h1>
       <p className="text-gray-500 mb-8">Please check your PNR and try again.</p>
       <Link to="/" className="bg-black text-white px-6 py-3 rounded-xl font-bold">Go Home</Link>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 p-4 md:p-8 lg:p-12">
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mb-12">
           <div>
              <div className="flex items-center gap-3 mb-3">
                 <div className="w-10 h-10 bg-slate-900 rounded-xl flex items-center justify-center shadow-xl">
                    <Shield className="w-5 h-5 text-white" />
                 </div>
                 <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.3em]">Operational Protocol</p>
              </div>
              <h1 className="text-3xl md:text-5xl font-black tracking-tight text-slate-900 uppercase leading-none">Visit Pass</h1>
              <p className="text-slate-500 font-bold text-xs md:text-sm mt-3 uppercase tracking-widest leading-relaxed">Real-time status & Logistic Manifest</p>
           </div>
           <div className="bg-white px-8 py-5 rounded-[2rem] border-2 border-slate-100 shadow-sm flex flex-col items-center md:items-end">
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-1">Access Token</p>
              <p className="text-3xl font-mono font-black text-blue-600 tracking-tight">{visit.pnr}</p>
           </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start mb-12">
           {/* Logistics Column */}
           <div className="lg:col-span-8 space-y-8 order-2 lg:order-1">
              {/* Status Section */}
              <div className="bg-white p-8 md:p-12 rounded-[2.5rem] md:rounded-[3rem] border border-slate-200 shadow-sm relative overflow-hidden group">
                 <div className="absolute top-0 right-0 w-64 h-64 bg-slate-50 rounded-full -translate-y-1/2 translate-x-1/2 group-hover:scale-110 transition-transform duration-700" />
                 <h2 className="text-[10px] font-black uppercase tracking-[0.3em] mb-12 flex items-center gap-3 text-slate-400 relative z-10">
                    <div className="w-1 h-4 bg-blue-500 rounded-full" /> Execution Status
                 </h2>
                 <div className="flex flex-col sm:flex-row items-center gap-8 relative z-10">
                    <div className={cn(
                      "w-24 h-24 rounded-[2.5rem] flex items-center justify-center border-4 shadow-2xl transition-all rotate-3 group-hover:rotate-0",
                      visit.status === 'approved' ? 'bg-emerald-500 border-emerald-400 text-white shadow-emerald-200' : 'bg-amber-500 border-amber-400 text-white shadow-amber-200'
                    )}>
                       {visit.status === 'approved' ? <CheckCircle className="w-12 h-12" /> : <Clock className="w-12 h-12" />}
                    </div>
                    <div className="text-center sm:text-left">
                       <p className="text-4xl md:text-5xl font-black uppercase tracking-tighter text-slate-900 leading-none">{visit.status}</p>
                       <p className="text-[10px] text-slate-400 font-black uppercase tracking-[0.2em] mt-3">Verified Organizational Signal</p>
                    </div>
                 </div>
                 <div className="mt-12 pt-10 border-t border-slate-100 flex items-center justify-between relative z-10">
                    <div>
                       <p className="text-[9px] font-black text-slate-300 uppercase tracking-widest mb-1">Last Protocol Update</p>
                       <p className="text-xs font-bold text-slate-500">{formatDate(visit.updatedAt)}</p>
                    </div>
                    <div className="flex gap-1">
                       {[1,2,3].map(i => <div key={i} className="w-1.5 h-1.5 rounded-full bg-slate-100" />)}
                    </div>
                 </div>
              </div>

              {/* Logistics Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                 {/* Transit Card */}
                 <div className="bg-white p-8 md:p-10 rounded-[3rem] border border-slate-200 shadow-sm group">
                    <div className="w-14 h-14 bg-slate-900 text-white rounded-2xl flex items-center justify-center mb-10 shadow-xl group-hover:bg-blue-600 transition-colors">
                       <Plane className="w-6 h-6" />
                    </div>
                    <h3 className="font-black text-xl mb-8 text-slate-900 uppercase tracking-tight">Transit Manifest</h3>
                    
                    {(visit.initialPickupDate || visit.finalDropoffDate) && (
                       <div className="mb-8 p-6 bg-slate-50 rounded-[2rem] border border-slate-100 space-y-8">
                          <p className="text-[9px] font-black text-slate-400 uppercase tracking-[0.2em] text-center italic">Primary Requisition</p>
                          <div className="grid grid-cols-1 gap-6">
                             {visit.initialPickupDate && (
                                <div className="flex items-start gap-5">
                                   <div className="w-10 h-10 rounded-xl bg-white border border-slate-100 flex items-center justify-center flex-shrink-0 shadow-sm">
                                      <Clock className="w-5 h-5 text-blue-500" />
                                   </div>
                                   <div>
                                      <p className="text-[9px] font-black text-slate-300 uppercase tracking-widest mb-1">Target Pickup</p>
                                      <p className="text-xs font-black text-slate-800 uppercase tracking-tight leading-relaxed">{formatDate(visit.initialPickupDate)}</p>
                                      <p className="text-[9px] text-slate-500 font-bold uppercase tracking-widest">{visit.initialPickupLocation || 'HQ-MAIN'}</p>
                                   </div>
                                </div>
                             )}
                             {visit.finalDropoffDate && (
                                <div className="flex items-start gap-5">
                                   <div className="w-10 h-10 rounded-xl bg-white border border-slate-100 flex items-center justify-center flex-shrink-0 shadow-sm">
                                      <MapPin className="w-5 h-5 text-slate-300" />
                                   </div>
                                   <div>
                                      <p className="text-[9px] font-black text-slate-300 uppercase tracking-widest mb-1">Target Dropoff</p>
                                      <p className="text-xs font-black text-slate-800 uppercase tracking-tight leading-relaxed">{formatDate(visit.finalDropoffDate)}</p>
                                      <p className="text-[9px] text-slate-500 font-bold uppercase tracking-widest">{visit.finalDropoffLocation || 'HQ-MAIN'}</p>
                                   </div>
                                </div>
                             )}
                          </div>
                       </div>
                    )}

                    {travel.length > 0 ? (
                       <div className="space-y-6">
                          {travel.map(t => (
                             <div key={t.id} className="bg-slate-900 p-8 rounded-[2.5rem] text-white shadow-2xl relative overflow-hidden group/item">
                                <div className="absolute top-0 right-0 w-24 h-24 bg-white/5 rounded-full -translate-y-1/2 translate-x-1/2 blur-2xl" />
                                <div className="flex justify-between items-start mb-10 relative z-10">
                                   <span className="text-[9px] bg-blue-600 text-white px-3 py-1.5 rounded-lg font-black uppercase tracking-widest">{t.type}</span>
                                   <p className={cn(
                                      "font-black uppercase text-[8px] tracking-[0.2em] px-3 py-1 rounded-lg border border-white/10",
                                      t.status === 'completed' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'bg-blue-500/10 text-blue-400 border-blue-500/20'
                                   )}>{t.status || 'Planned'}</p>
                                </div>
                                
                                <div className="space-y-8 relative z-10">
                                   <div className="grid grid-cols-1 gap-8">
                                      <div className="flex items-start gap-5">
                                         <div className="w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center flex-shrink-0 group-hover/item:bg-blue-500 transition-colors">
                                            <Plane className="w-6 h-6" />
                                         </div>
                                         <div>
                                            <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-1">Inbound Link</p>
                                            {t.pickupDate ? (
                                               <>
                                                  <p className="text-sm font-black uppercase tracking-widest text-white leading-relaxed">{formatDate(t.pickupDate)}</p>
                                                  <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest">{t.pickupLocation || 'Station ALPHA'}</p>
                                               </>
                                            ) : (
                                               <p className="text-[10px] font-black text-slate-600 uppercase italic tracking-widest">Signal Pending...</p>
                                            )}
                                         </div>
                                      </div>

                                      <div className="flex items-start gap-5 pt-8 border-t border-white/5">
                                         <div className="w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center flex-shrink-0">
                                            <MapPin className="w-6 h-6 text-slate-400" />
                                         </div>
                                         <div>
                                            <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-1">Inbound Arrival</p>
                                            {t.dropDate ? (
                                               <>
                                                  <p className="text-sm font-black uppercase tracking-widest text-white leading-relaxed">{formatDate(t.dropDate)}</p>
                                                  <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest">{t.dropLocation || 'HQ-MAIN'}</p>
                                               </>
                                            ) : (
                                               <p className="text-[10px] font-black text-slate-600 uppercase italic tracking-widest">Route Securing...</p>
                                            )}
                                         </div>
                                      </div>
                                   </div>

                                   {(t.driverName || t.vehicleNo) && (
                                      <div className="pt-8 border-t border-white/5 flex items-center gap-5 justify-between">
                                         <div className="flex items-center gap-4">
                                            <div className="w-12 h-12 rounded-2xl bg-white/5 flex items-center justify-center text-slate-600">
                                               <UserCircle className="w-6 h-6 opacity-40" />
                                            </div>
                                            <div>
                                               <p className="text-[9px] font-black text-slate-600 uppercase tracking-widest mb-0.5">Verified Pilot</p>
                                               <p className="text-sm font-black uppercase tracking-widest text-blue-400">{t.driverName || 'PROTOCOL'}</p>
                                               {t.driverContact && <p className="text-[9px] text-slate-500 font-black mt-1 uppercase tracking-widest">{t.driverContact}</p>}
                                            </div>
                                         </div>
                                         <div className="text-right">
                                            <p className="text-[9px] font-black text-slate-600 uppercase tracking-widest mb-0.5">Asset Reg</p>
                                            <p className="text-sm font-black uppercase tracking-widest text-white">{t.vehicleNo || 'NA'}</p>
                                         </div>
                                      </div>
                                   )}
                                </div>
                                {t.trackingURL && (
                                   <a href={t.trackingURL} target="_blank" rel="noreferrer" className="mt-8 w-full bg-white text-slate-900 font-black text-[10px] py-5 rounded-2xl uppercase tracking-[0.2em] flex items-center justify-center gap-3 hover:bg-blue-600 hover:text-white transition-all shadow-xl active:scale-95 relative z-10">
                                      Intersect Signal <ExternalLink className="w-4 h-4 text-blue-500 group-hover:text-white" />
                                   </a>
                                )}
                             </div>
                          ))}
                       </div>
                    ) : (
                       <div className="py-16 text-center bg-slate-50 rounded-[2rem] border border-slate-100">
                          <Plane className="w-12 h-12 text-slate-200 mx-auto mb-6" />
                          <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.3em]">Logistics Silent</p>
                       </div>
                    )}
                 </div>

                 {/* Accommodation Card */}
                 <div className="bg-white p-8 md:p-10 rounded-[3rem] border border-slate-200 shadow-sm group">
                    <div className="w-14 h-14 bg-slate-900 text-white rounded-2xl flex items-center justify-center mb-10 shadow-xl group-hover:bg-indigo-600 transition-colors">
                       <Hotel className="w-6 h-6" />
                    </div>
                    <h3 className="font-black text-xl mb-8 text-slate-900 uppercase tracking-tight">Lodging Blueprint</h3>
                    {hotel.length > 0 ? (
                       <div className="space-y-6">
                          {hotel.map(h => (
                             <div key={h.id} className="bg-white p-8 rounded-[2.5rem] border-2 border-slate-100 shadow-sm relative overflow-hidden">
                                <div className="absolute top-0 right-0 w-24 h-24 bg-indigo-50/50 rounded-full -translate-y-1/2 translate-x-1/2 blur-2xl" />
                                <div className="flex justify-between items-start mb-8 relative z-10">
                                   <div>
                                      <p className="text-xl font-black text-slate-900 uppercase tracking-tight leading-tight">{h.hotelName}</p>
                                      <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest mt-2 px-2 py-0.5 bg-slate-50 border border-slate-100 rounded-lg inline-block">Unit: {h.roomNumber || 'PENDING'}</p>
                                   </div>
                                   <div className="w-12 h-12 rounded-2xl bg-slate-900 text-white flex items-center justify-center shadow-lg">
                                      <Hotel className="w-5 h-5" />
                                   </div>
                                </div>
                                <div className="mb-8 relative z-10">
                                   <p className="text-[10px] font-black text-slate-300 uppercase tracking-widest mb-2">Facility GPS Target</p>
                                   <p className="text-xs text-slate-500 font-bold uppercase tracking-tight leading-relaxed">{h.hotelAddress || 'SECURE LOCATION'}</p>
                                </div>
                                
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 pt-8 border-t border-slate-50 relative z-10">
                                   <div className="space-y-1">
                                      <p className="text-[9px] font-black text-slate-300 uppercase tracking-widest mb-1.5">Check-In Marker</p>
                                      <p className="text-xs font-black text-slate-900 uppercase tracking-widest">{formatDate(h.checkInDate)}</p>
                                   </div>
                                   <div className="space-y-1">
                                      <p className="text-[9px] font-black text-slate-300 uppercase tracking-widest mb-1.5">Departure Marker</p>
                                      <p className="text-xs font-black text-slate-900 uppercase tracking-widest">{formatDate(h.checkOutDate)}</p>
                                   </div>
                                </div>
                                {h.hotelContact && (
                                   <div className="mt-8 p-4 bg-slate-50 rounded-2xl border border-slate-100 flex items-center justify-center gap-3 relative z-10">
                                      <p className="text-[9px] font-black text-slate-400 uppercase tracking-[0.2em]">{h.hotelContact}</p>
                                   </div>
                                )}
                             </div>
                          ))}
                       </div>
                    ) : (
                       <div className="py-16 text-center bg-slate-50 rounded-[2rem] border border-slate-100">
                          <Hotel className="w-12 h-12 text-slate-200 mx-auto mb-6" />
                          <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.3em]">Lodging Inactive</p>
                       </div>
                    )}
                 </div>
              </div>
           </div>

           {/* PASS TOKEN SIDEBAR */}
           <div className="lg:col-span-4 sticky top-8 space-y-8 order-1 lg:order-2">
              <div className="bg-slate-900 p-8 md:p-12 rounded-[3.5rem] border border-slate-800 shadow-2xl flex flex-col items-center text-center text-white relative overflow-hidden group">
                 <div className="absolute inset-0 bg-blue-600/5 opacity-0 group-hover:opacity-100 transition-opacity" />
                 <div className="w-full aspect-square bg-white rounded-[3rem] items-center justify-center mb-10 shadow-2xl p-10 flex relative z-10 rotate-1 group-hover:rotate-0 transition-transform duration-700">
                    <QRCodeCanvas 
                       value={visit.pnr}
                       size={window.innerWidth < 768 ? 160 : 220}
                       level="H"
                       includeMargin={false}
                       className="w-full h-full"
                    />
                 </div>
                 <h3 className="font-black text-3xl uppercase tracking-tighter mb-4 relative z-10">Access Pass</h3>
                 <p className="text-slate-500 text-[10px] font-black uppercase tracking-[0.3em] mb-12 max-w-[12rem] relative z-10">Execute scan at biometric terminal GATE-01</p>
                 
                 <div className="w-full space-y-4 relative z-10">
                    <button 
                      onClick={() => {
                        navigator.clipboard.writeText(window.location.href);
                        // Optional: Toast feedback
                      }}
                      className="w-full bg-white text-slate-900 py-6 rounded-2xl font-black text-xs uppercase tracking-[0.25em] shadow-2xl hover:bg-blue-500 hover:text-white transition-all flex items-center justify-center gap-4 active:scale-95"
                    >
                       <Copy className="w-5 h-5 flex-shrink-0" /> Copy Pass URL
                    </button>
                    <button className="w-full bg-slate-800 text-slate-500 py-4 rounded-xl font-black text-[9px] uppercase tracking-[0.3em] border border-white/5 hover:text-white transition-all">Download Secure PDF</button>
                 </div>
                 
                 <div className="absolute -bottom-24 -right-24 w-80 h-80 bg-blue-600/10 rounded-full blur-3xl group-hover:bg-blue-600/20 transition-colors"></div>
              </div>

              <div className="bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-sm flex flex-col items-center text-center group">
                 <div className="flex flex-col items-center">
                    {visit.photoURL ? (
                       <img src={visit.photoURL} className="w-20 h-24 object-cover rounded-2xl shadow-xl border-4 border-white mb-6 transform group-hover:scale-105 transition-transform" alt="Visitor" referrerPolicy="no-referrer" />
                    ) : (
                       <div className="w-20 h-24 bg-slate-100 rounded-2xl flex items-center justify-center mb-6">
                          <UserCircle className="w-8 h-8 text-slate-200" />
                       </div>
                    )}
                    <h4 className="text-xl font-black text-slate-900 uppercase tracking-tight">{visit.firstName} {visit.lastName}</h4>
                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">{visit.organizationName}</p>
                 </div>
              </div>
           </div>
        </div>
        
        <div className="text-center pt-12">
           <Link to="/" className="text-slate-400 hover:text-slate-900 transition-all inline-flex items-center gap-4 text-[10px] font-black uppercase tracking-[0.3em] group">
              <Home className="w-4 h-4 group-hover:-translate-y-1 transition-transform" /> Return to Genesis
           </Link>
        </div>
      </div>
    </div>
  );
}
