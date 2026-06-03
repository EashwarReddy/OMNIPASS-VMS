import { useState, useEffect } from 'react';
import { collection, query, where, getDocs, addDoc, serverTimestamp, orderBy, deleteDoc, doc, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../components/AuthProvider';
import { Visit, TravelPlan, AccommodationPlan } from '../types';
import { Plane, Hotel, MapPin, Search, ChevronRight, Save, Activity, Clock, ExternalLink, ArrowLeft, Trash2, Edit2 } from 'lucide-react';
import { motion } from 'motion/react';
import { cn, formatDate, getStatusColor } from '../lib/utils';

export default function PlannerModule() {
  const { user, profile } = useAuth();
  const [visits, setVisits] = useState<Visit[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedVisit, setSelectedVisit] = useState<Visit | null>(null);
  const [travelHistory, setTravelHistory] = useState<TravelPlan[]>([]);
  const [accommodationHistory, setAccommodationHistory] = useState<AccommodationPlan[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [editingTravel, setEditingTravel] = useState<TravelPlan | null>(null);
  const [editingAccommodation, setEditingAccommodation] = useState<AccommodationPlan | null>(null);

  const fetchApprovedVisits = async () => {
    if (!profile) return;
    setLoading(true);
    
    let q;
    const elevatedRoles = ['admin', 'planner']; // Only admin/planner for this module
    if (elevatedRoles.includes(profile.role)) {
      // Filter for approved/checked-in visits where travel or accommodation is required
      q = query(
        collection(db, 'visits'), 
        where('status', 'in', ['approved', 'checked-in'])
      );
    } else {
      // Though theoretically blocked by router, safety check
      setVisits([]);
      setLoading(false);
      return;
    }

    const snap = await getDocs(q);
    const allVisits = snap.docs.map(d => ({ id: d.id, ...(d.data() as any) } as Visit));
    // Client-side filtering because Firestore 'in' queries with multiple fields are tricky without complex indices
    const filteredVisits = allVisits.filter(v => v.accommodationRequired || v.conveyanceRequired);
    setVisits(filteredVisits);
    setLoading(false);
  };

  useEffect(() => {
    fetchApprovedVisits();
  }, [profile]);

  const fetchHistory = async () => {
    if (!selectedVisit) return;
    setLoadingHistory(true);
    try {
      const tSnap = await getDocs(collection(db, `visits/${selectedVisit.id}/travel`));
      setTravelHistory(tSnap.docs.map(d => ({ id: d.id, ...d.data() } as TravelPlan)));

      const aSnap = await getDocs(collection(db, `visits/${selectedVisit.id}/accommodation`));
      setAccommodationHistory(aSnap.docs.map(d => ({ id: d.id, ...d.data() } as AccommodationPlan)));
    } catch (err) {
      console.error(err);
    }
    setLoadingHistory(false);
  };

  useEffect(() => {
    if (selectedVisit) {
      setEditingTravel(null);
      setEditingAccommodation(null);
      fetchHistory();
    }
  }, [selectedVisit]);

  const handleSaveTravel = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedVisit) return;
    const formData = new FormData(e.currentTarget);
    const data = {
      type: (formData.get('pickupDate') ? 'pickup' : 'drop') as any, // Legacy field
      pickupDate: formData.get('pickupDate') || '',
      pickupLocation: formData.get('pickupLocation') || '',
      dropDate: formData.get('dropDate') || '',
      dropLocation: formData.get('dropLocation') || '',
      driverName: formData.get('driverName') || '',
      vehicleNo: formData.get('vehicleNo') || '',
      vehicleType: formData.get('vehicleType') || '',
      driverContact: formData.get('driverContact') || '',
      bookedBy: formData.get('bookedBy') || '',
      remarks: formData.get('remarks') || '',
      status: 'Planned',
      updatedAt: serverTimestamp()
    };

    try {
      if (editingTravel) {
        await updateDoc(doc(db, `visits/${selectedVisit.id}/travel`, editingTravel.id), data);
        alert("Travel Details Updated!");
      } else {
        await addDoc(collection(db, `visits/${selectedVisit.id}/travel`), data);
        alert("Travel Details Saved!");
      }
      setEditingTravel(null);
      (e.target as HTMLFormElement).reset();
      fetchHistory();
    } catch (err) {
      console.error(err);
      alert("Failed to save travel details.");
    }
  };

  const handleSaveHotel = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedVisit) return;
    const formData = new FormData(e.currentTarget);
    const data = {
      hotelName: formData.get('hotelName') || '',
      hotelAddress: formData.get('hotelAddress') || '',
      hotelContact: formData.get('hotelContact') || '',
      bookedBy: formData.get('bookedBy') || '',
      roomNumber: 'TBA',
      checkInDate: formData.get('checkin') || '',
      checkOutDate: formData.get('checkout') || '',
      updatedAt: serverTimestamp()
    };

    try {
      if (editingAccommodation) {
        await updateDoc(doc(db, `visits/${selectedVisit.id}/accommodation`, editingAccommodation.id), data);
        alert("Accommodation Details Updated!");
      } else {
        await addDoc(collection(db, `visits/${selectedVisit.id}/accommodation`), data);
        alert("Accommodation Details Saved!");
      }
      setEditingAccommodation(null);
      (e.target as HTMLFormElement).reset();
      fetchHistory();
    } catch (err) {
      console.error(err);
      alert("Failed to save accommodation details.");
    }
  };

  const deleteTravel = async (planId: string) => {
    if (!selectedVisit) return;
    if (!window.confirm("Are you sure you want to delete this travel plan?")) return;
    
    try {
      await deleteDoc(doc(db, `visits/${selectedVisit.id}/travel`, planId));
      await fetchHistory();
      alert("Travel plan deleted successfully");
    } catch (err) {
      console.error('Error deleting travel plan:', err);
      alert("Failed to delete travel plan.");
    }
  };

  const deleteAccommodation = async (planId: string) => {
    if (!selectedVisit) return;
    if (!window.confirm("Are you sure you want to delete this accommodation plan?")) return;

    try {
      await deleteDoc(doc(db, `visits/${selectedVisit.id}/accommodation`, planId));
      await fetchHistory();
      alert("Accommodation plan deleted successfully");
    } catch (err) {
      console.error('Error deleting accommodation plan:', err);
      alert("Failed to delete accommodation plan.");
    }
  };

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto flex flex-col md:flex-row gap-6 md:gap-8 min-h-screen">
      {/* Left: Approved Visitors List */}
      <div className={cn(
        "w-full md:w-80 flex-shrink-0 bg-white rounded-3xl border border-slate-200 p-6 shadow-sm flex flex-col transition-all",
        selectedVisit ? "hidden md:flex h-[500px] md:h-[calc(100vh-100px)] sticky top-8" : "flex h-[calc(100vh-80px)]"
      )}>
         <div className="flex justify-between items-center mb-6">
            <h2 className="text-xl font-black text-slate-900 tracking-tight">Logistics Queue</h2>
            <button 
              onClick={fetchApprovedVisits} 
              className="p-2 hover:bg-slate-50 rounded-xl text-slate-400 hover:text-blue-500 transition-all border border-transparent hover:border-slate-100"
              title="Refresh Queue"
            >
               <Activity className={cn("w-4 h-4", loading && "animate-spin")} />
            </button>
         </div>
         <div className="relative mb-6">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input className="w-full bg-slate-50 border border-slate-100 rounded-xl pl-10 p-3.5 text-sm focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all font-bold placeholder:text-slate-300" placeholder="Filter subjects..." />
         </div>
         <div className="flex-1 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
            {visits.map(v => (
               <button 
                key={v.id}
                onClick={() => setSelectedVisit(v)}
                className={cn(
                  "w-full text-left p-4 rounded-2xl transition-all flex items-center justify-between border group",
                  selectedVisit?.id === v.id 
                    ? "bg-slate-900 border-slate-900 text-white shadow-xl shadow-slate-200 scale-[1.02]" 
                    : "bg-white border-slate-50 text-slate-600 hover:bg-slate-50 hover:border-slate-200"
                )}
               >
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-sm truncate">{v.visitorName}</p>
                    <p className={cn(
                      "text-[10px] uppercase font-black tracking-widest mt-0.5",
                      selectedVisit?.id === v.id ? "text-slate-400" : "text-slate-400"
                    )}>PNR: {v.pnr}</p>
                  </div>
                  <ChevronRight className={cn(
                    "w-4 h-4 transition-all",
                    selectedVisit?.id === v.id ? "opacity-100 translate-x-1" : "opacity-0 -translate-x-2 group-hover:opacity-30 group-hover:translate-x-0"
                  )} />
               </button>
            ))}
            {visits.length === 0 && !loading && (
              <div className="py-12 text-center space-y-3 opacity-30">
                <Search className="w-10 h-10 mx-auto text-slate-300" />
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Empty Queue</p>
              </div>
            )}
         </div>
      </div>

      {/* Right: Planning Forms & History */}
      <div className={cn(
        "flex-1 md:overflow-y-auto pb-8",
        !selectedVisit && "hidden md:block"
      )}>
         {!selectedVisit ? (
            <div className="hidden md:flex h-full flex-col items-center justify-center text-center bg-white rounded-[2.5rem] border border-slate-100 shadow-sm min-h-[600px]">
                <div className="w-24 h-24 bg-slate-50 rounded-full flex items-center justify-center mb-8 border border-slate-100">
                  <MapPin className="w-10 h-10 text-slate-200" />
                </div>
                <h3 className="text-slate-900 font-black text-xl uppercase tracking-widest">Select Subject</h3>
                <p className="text-slate-400 text-sm mt-3 max-w-xs mx-auto">Activate the logistics terminal by selecting a visitor from the queue</p>
            </div>
         ) : (
            <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="space-y-8">
               
               <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                 <div>
                  <h1 className="text-2xl md:text-3xl font-black text-slate-900 tracking-tight">Logistics Terminal</h1>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse" />
                    <p className="text-xs md:text-sm text-slate-500 font-medium">Ready for {selectedVisit.visitorName} ({selectedVisit.pnr})</p>
                  </div>
                 </div>
                 <button onClick={() => setSelectedVisit(null)} className="flex items-center justify-center gap-2 bg-white border border-slate-200 text-slate-600 px-5 py-2.5 rounded-xl font-bold hover:bg-slate-50 hover:text-slate-900 transition-all text-sm shadow-sm active:scale-95 shrink-0">
                    <ArrowLeft className="w-4 h-4" /> Exit Terminal
                 </button>
               </div>

               {/* Travel Summary Table - Responsive Grid */}
               <div className="bg-white rounded-[2rem] border border-slate-200 overflow-hidden shadow-sm">
                  <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
                     <div className="p-6 md:p-8 space-y-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 bg-blue-50 rounded-lg flex items-center justify-center text-blue-600 border border-blue-100">
                            <Clock className="w-4 h-4" />
                          </div>
                          <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-400">Initial Deployment</h3>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <p className="text-[8px] font-black uppercase text-slate-400 mb-1">Time</p>
                            <p className="text-xs md:text-sm font-bold text-slate-700">{selectedVisit.initialPickupDate ? formatDate(selectedVisit.initialPickupDate) : 'Not Set'}</p>
                          </div>
                          <div>
                            <p className="text-[8px] font-black uppercase text-slate-400 mb-1">Node</p>
                            <p className="text-xs md:text-sm font-bold text-slate-700 truncate">{selectedVisit.initialPickupLocation || '---'}</p>
                          </div>
                        </div>
                     </div>
                     <div className="p-6 md:p-8 space-y-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 bg-amber-50 rounded-lg flex items-center justify-center text-amber-600 border border-amber-100">
                            <ExternalLink className="w-4 h-4" />
                          </div>
                          <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-400">Final Extraction</h3>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <p className="text-[8px] font-black uppercase text-slate-400 mb-1">Time</p>
                            <p className="text-xs md:text-sm font-bold text-slate-700">{selectedVisit.finalDropoffDate ? formatDate(selectedVisit.finalDropoffDate) : 'Not Set'}</p>
                          </div>
                          <div>
                            <p className="text-[8px] font-black uppercase text-slate-400 mb-1">Node</p>
                            <p className="text-xs md:text-sm font-bold text-slate-700 truncate">{selectedVisit.finalDropoffLocation || '---'}</p>
                          </div>
                        </div>
                     </div>
                  </div>
               </div>

               {/* Travel Section */}
               <div className="space-y-6">
                  <div className="flex items-center gap-3 text-slate-900 px-2">
                     <Plane className="w-8 h-8 text-blue-600" />
                     <h2 className="text-2xl font-black tracking-tight">Travelling Module</h2>
                  </div>

                  <div className="bg-white rounded-[2rem] border border-slate-200 overflow-hidden shadow-sm">
                    {/* Responsive History View */}
                    <div className="overflow-x-auto">
                      <table className="w-full text-left min-w-[600px] lg:min-w-full">
                        <thead className="bg-slate-50 border-b border-slate-100">
                          <tr>
                            <th className="p-5 text-[10px] font-black uppercase tracking-widest text-slate-400 text-center w-16">IDX</th>
                            <th className="p-5 text-[10px] font-black uppercase tracking-widest text-slate-400">Pick-Up Details</th>
                            <th className="p-5 text-[10px] font-black uppercase tracking-widest text-slate-400">Drop-Off Details</th>
                            <th className="p-5 text-[10px] font-black uppercase tracking-widest text-slate-400 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50">
                          {travelHistory.map((t, idx) => (
                            <tr key={t.id} className="hover:bg-slate-50/50 transition-colors group">
                              <td className="p-5 text-xs font-black text-slate-300 text-center font-mono">{String(idx + 1).padStart(2, '0')}</td>
                              <td className="p-5">
                                <p className="text-sm font-bold text-slate-900">{t.pickupLocation || '---'}</p>
                                <p className="text-[10px] font-bold text-slate-400 mt-1">{t.pickupDate ? formatDate(t.pickupDate) : '---'}</p>
                              </td>
                              <td className="p-5">
                                <p className="text-sm font-bold text-slate-900">{t.dropLocation || '---'}</p>
                                <p className="text-[10px] font-bold text-slate-400 mt-1">{t.dropDate ? formatDate(t.dropDate) : '---'}</p>
                              </td>
                              <td className="p-5">
                                <div className="flex items-center justify-end gap-2">
                                  <button onClick={() => setEditingTravel(t)} className="p-2.5 bg-slate-100 text-slate-600 rounded-xl hover:bg-blue-600 hover:text-white transition-all shadow-sm">
                                    <Edit2 className="w-4 h-4" />
                                  </button>
                                  <button onClick={() => deleteTravel(t.id)} className="p-2.5 bg-slate-100 text-rose-500 rounded-xl hover:bg-rose-600 hover:text-white transition-all shadow-sm">
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                          {travelHistory.length === 0 && (
                            <tr>
                              <td colSpan={4} className="p-12 text-center opacity-30 italic text-slate-400 font-bold uppercase tracking-widest text-[10px]">No travel plans synchronized</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {travelHistory.length > 0 && (
                    <div className="bg-slate-900 rounded-[2rem] p-6 md:p-8 text-white shadow-2xl relative overflow-hidden">
                       <div className="absolute top-0 right-0 p-8 opacity-10">
                          <Plane className="w-24 h-24 rotate-45" />
                       </div>
                       <h3 className="text-xs font-black text-slate-500 uppercase tracking-[0.2em] mb-8">Active Asset Details</h3>
                       <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-6 md:gap-8 relative z-10 font-black">
                          <div>
                             <p className="text-[8px] text-slate-500 uppercase tracking-widest mb-1.5 font-bold">Driver</p>
                             <p className="text-sm font-bold truncate">{travelHistory[0]?.driverName || 'Verified'}</p>
                          </div>
                          <div>
                             <p className="text-[8px] text-slate-500 uppercase tracking-widest mb-1.5 font-bold">Contact</p>
                             <p className="text-sm font-bold font-mono tracking-tighter text-blue-400">{travelHistory[0]?.driverContact || '---'}</p>
                          </div>
                          <div>
                             <p className="text-[8px] text-slate-500 uppercase tracking-widest mb-1.5 font-bold">Registry</p>
                             <p className="text-sm font-bold uppercase">{travelHistory[0]?.vehicleNo || '---'}</p>
                          </div>
                          <div>
                             <p className="text-[8px] text-slate-500 uppercase tracking-widest mb-1.5 font-bold">Category</p>
                             <p className="text-sm font-bold truncate">{travelHistory[0]?.vehicleType || '---'}</p>
                          </div>
                          <div className="col-span-2">
                             <p className="text-[8px] text-slate-500 uppercase tracking-widest mb-1.5 font-bold">Log Record</p>
                             <p className="text-[10px] font-bold text-slate-400 italic">"{travelHistory[0]?.remarks || 'No additional notes recorded'}"</p>
                          </div>
                       </div>
                    </div>
                  )}

                  <div className="bg-slate-50 p-6 md:p-10 rounded-[2.5rem] border border-slate-200 relative">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
                       <div>
                        <h3 className="text-xl font-black text-slate-900 tracking-tight">{editingTravel ? 'Edit Sequence' : 'Add Sequence'}</h3>
                        <p className="text-xs text-slate-400 font-bold uppercase tracking-widest mt-1">Travel link config</p>
                       </div>
                       {editingTravel && (
                        <button onClick={() => setEditingTravel(null)} className="text-[10px] font-black text-rose-500 uppercase tracking-widest hover:bg-rose-50 px-4 py-2 rounded-lg border border-rose-100 transition-all">
                          Abort Edit
                        </button>
                      )}
                    </div>
                    <form key={editingTravel?.id || 'new'} onSubmit={handleSaveTravel} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-6">
                      <div className="md:col-span-2 lg:col-span-6 bg-white p-4 rounded-xl border border-slate-200">
                        <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1.5">Subject Link PNR</label>
                        <input value={selectedVisit.pnr} readOnly className="w-full bg-transparent border-none p-0 text-sm font-black text-blue-600 focus:ring-0 uppercase tracking-tighter" />
                      </div>
                      <div className="lg:col-span-2">
                        <label className="text-[10px] font-black text-slate-500 uppercase block mb-1.5">Arrival Endpoint</label>
                        <input name="pickupDate" type="datetime-local" className="w-full bg-white border border-slate-200 rounded-xl p-3.5 text-sm font-bold shadow-sm focus:ring-2 focus:ring-blue-500/20 transition-all" defaultValue={editingTravel?.pickupDate} />
                      </div>
                      <div className="lg:col-span-4">
                        <label className="text-[10px] font-black text-slate-500 uppercase block mb-1.5">Entry Node</label>
                        <input name="pickupLocation" className="w-full bg-white border border-slate-200 rounded-xl p-3.5 text-sm font-bold shadow-sm focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:font-medium" placeholder="Sector or Gate ID" defaultValue={editingTravel?.pickupLocation} />
                      </div>
                      <div className="lg:col-span-2">
                        <label className="text-[10px] font-black text-slate-500 uppercase block mb-1.5">Exit Endpoint</label>
                        <input name="dropDate" type="datetime-local" className="w-full bg-white border border-slate-200 rounded-xl p-3.5 text-sm font-bold shadow-sm focus:ring-2 focus:ring-blue-500/20 transition-all" defaultValue={editingTravel?.dropDate} />
                      </div>
                      <div className="lg:col-span-4">
                        <label className="text-[10px] font-black text-slate-500 uppercase block mb-1.5">Departure Node</label>
                        <input name="dropLocation" className="w-full bg-white border border-slate-200 rounded-xl p-3.5 text-sm font-bold shadow-sm focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:font-medium" placeholder="Sector or Gate ID" defaultValue={editingTravel?.dropLocation} />
                      </div>
                      <div className="lg:col-span-2">
                        <label className="text-[10px] font-black text-slate-500 uppercase block mb-1.5">Operative Name</label>
                        <input name="driverName" className="w-full bg-white border border-slate-200 rounded-xl p-3.5 text-sm font-bold shadow-sm focus:ring-2 focus:ring-blue-500/20 transition-all" placeholder="Driver / Scout" defaultValue={editingTravel?.driverName} />
                      </div>
                      <div className="lg:col-span-2">
                        <label className="text-[10px] font-black text-slate-500 uppercase block mb-1.5">Registry No.</label>
                        <input name="vehicleNo" className="w-full bg-white border border-slate-200 rounded-xl p-3.5 text-sm font-bold shadow-sm focus:ring-2 focus:ring-blue-500/20 transition-all" placeholder="LP-XXXX" defaultValue={editingTravel?.vehicleNo} />
                      </div>
                      <div className="lg:col-span-2">
                        <label className="text-[10px] font-black text-slate-500 uppercase block mb-1.5">Identity Contact</label>
                        <input name="driverContact" className="w-full bg-white border border-slate-200 rounded-xl p-3.5 text-sm font-bold shadow-sm focus:ring-2 focus:ring-blue-500/20 transition-all" placeholder="+XX XXXXX" defaultValue={editingTravel?.driverContact} />
                      </div>
                      <div className="md:col-span-2 lg:col-span-6">
                        <label className="text-[10px] font-black text-slate-500 uppercase block mb-1.5">Log Remarks</label>
                        <input name="remarks" className="w-full bg-white border border-slate-200 rounded-xl p-3.5 text-sm font-bold shadow-sm focus:ring-2 focus:ring-blue-500/20 transition-all" placeholder="System notes..." defaultValue={editingTravel?.remarks} />
                      </div>
                      <button className={cn(
                        "md:col-span-2 lg:col-span-6 text-white py-4.5 rounded-2xl font-black text-xs uppercase tracking-[0.2em] transition-all shadow-xl flex items-center justify-center gap-3 active:scale-[0.98]",
                        editingTravel ? "bg-indigo-600 hover:bg-indigo-700 shadow-indigo-200" : "bg-blue-600 hover:bg-blue-700 shadow-blue-200"
                      )}>
                         <Save className="w-5 h-5 flex-shrink-0" /> {editingTravel ? 'Update Protocol' : 'Deploy Protocol'}
                      </button>
                    </form>
                  </div>
               </div>

               {/* Accommodation Summary Table */}
               <div className="bg-white rounded-[2rem] border border-slate-200 overflow-hidden shadow-sm mt-8">
                  <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
                     <div className="p-6 md:p-8 space-y-4 font-black">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 bg-purple-50 rounded-lg flex items-center justify-center text-purple-600 border border-purple-100">
                             <Clock className="w-4 h-4" />
                          </div>
                          <h3 className="text-[10px] uppercase tracking-widest text-slate-400">Node Ingress</h3>
                        </div>
                        <p className="text-base md:text-lg font-black text-slate-900 tracking-tight">{formatDate(selectedVisit.arrivalDateTime)}</p>
                     </div>
                     <div className="p-6 md:p-8 space-y-4 font-black">
                        <div className="flex items-center gap-3">
                        <div className="w-8 h-8 bg-rose-50 rounded-lg flex items-center justify-center text-rose-600 border border-rose-100">
                             <Clock className="w-4 h-4" />
                          </div>
                          <h3 className="text-[10px] uppercase tracking-widest text-slate-400">Node Egress</h3>
                        </div>
                        <p className="text-base md:text-lg font-black text-slate-900 tracking-tight">{formatDate(selectedVisit.departureDateTime)}</p>
                     </div>
                  </div>
               </div>

               {/* Accommodation Section */}
               <div className="space-y-6">
                  <div className="flex items-center gap-3 text-slate-900 px-2 mt-12">
                     <Hotel className="w-8 h-8 text-purple-600" />
                     <h2 className="text-2xl font-black tracking-tight">Stay Management</h2>
                  </div>

                  <div className="bg-white rounded-[2rem] border border-slate-200 overflow-hidden shadow-sm">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left min-w-[600px] lg:min-w-full font-black">
                        <thead className="bg-slate-50 border-b border-slate-100 text-[10px] text-slate-400 uppercase tracking-widest">
                          <tr>
                            <th className="p-5 text-center w-16">IDX</th>
                            <th className="p-5">Stay Identity</th>
                            <th className="p-5">Check In/Out Phase</th>
                            <th className="p-5 text-right">Ops</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50 text-sm">
                          {accommodationHistory.map((a, idx) => (
                            <tr key={a.id} className="hover:bg-slate-50/50 transition-colors group">
                              <td className="p-5 text-center text-slate-200 font-mono italic">{String(idx + 1).padStart(2, '0')}</td>
                              <td className="p-5">
                                <p className="font-bold text-slate-900">{a.hotelName}</p>
                                <p className="text-[10px] text-slate-400 uppercase tracking-tight mt-1">{a.hotelAddress || 'Verified Node'}</p>
                              </td>
                              <td className="p-5">
                                <div className="space-y-1">
                                  <p className="text-[9px] font-black text-blue-500 uppercase tracking-widest">In: {formatDate(a.checkInDate)}</p>
                                  <p className="text-[9px] font-black text-rose-500 uppercase tracking-widest">Out: {formatDate(a.checkOutDate)}</p>
                                </div>
                              </td>
                              <td className="p-5 text-right">
                                <div className="flex items-center justify-end gap-2">
                                  <button onClick={() => setEditingAccommodation(a)} className="p-2.5 bg-slate-100 text-slate-600 rounded-xl hover:bg-purple-600 hover:text-white transition-all shadow-sm">
                                    <Edit2 className="w-4 h-4" />
                                  </button>
                                  <button onClick={() => deleteAccommodation(a.id)} className="p-2.5 bg-slate-100 text-rose-500 rounded-xl hover:bg-rose-600 hover:text-white transition-all shadow-sm">
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                          {accommodationHistory.length === 0 && (
                            <tr>
                              <td colSpan={4} className="p-12 text-center text-[10px] text-slate-300 font-black uppercase tracking-widest italic opacity-40">Zero stay records indexed</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="bg-slate-50 p-6 md:p-10 rounded-[2.5rem] border border-slate-200">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
                       <div>
                        <h3 className="text-xl font-black text-slate-900 tracking-tight">{editingAccommodation ? 'Modify Stay' : 'New Stay'}</h3>
                        <p className="text-xs text-slate-400 font-bold uppercase tracking-widest mt-1">Accommodation protocol</p>
                       </div>
                       {editingAccommodation && (
                        <button onClick={() => setEditingAccommodation(null)} className="text-[10px] font-black text-rose-500 uppercase tracking-widest hover:bg-rose-50 px-4 py-2 rounded-lg border border-rose-100 transition-all">
                          Abort Edit
                        </button>
                      )}
                    </div>
                    <form key={editingAccommodation?.id || 'new'} onSubmit={handleSaveHotel} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                      <div className="md:col-span-2 lg:col-span-4 bg-white p-4 rounded-xl border border-slate-200">
                        <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1.5">Subject PNR</label>
                        <input value={selectedVisit.pnr} readOnly className="w-full bg-transparent border-none p-0 text-sm font-black text-purple-600 focus:ring-0 uppercase tracking-tighter" />
                      </div>
                      <div className="md:col-span-1 lg:col-span-2">
                        <label className="text-[10px] font-black text-slate-500 uppercase block mb-1.5">Node Name</label>
                        <input name="hotelName" className="w-full bg-white border border-slate-200 rounded-xl p-3.5 text-sm font-black shadow-sm focus:ring-2 focus:ring-purple-500/20 transition-all" placeholder="Hotel or Guest House" defaultValue={editingAccommodation?.hotelName} />
                      </div>
                      <div className="md:col-span-1 lg:col-span-2">
                        <label className="text-[10px] font-black text-slate-500 uppercase block mb-1.5">Node Address</label>
                        <input name="hotelAddress" className="w-full bg-white border border-slate-200 rounded-xl p-3.5 text-sm font-black shadow-sm focus:ring-2 focus:ring-purple-500/20 transition-all" placeholder="Full Location" defaultValue={editingAccommodation?.hotelAddress} />
                      </div>
                      <div>
                        <label className="text-[10px] font-black text-slate-500 uppercase block mb-1.5">Check-In</label>
                        <input name="checkin" type="datetime-local" className="w-full bg-white border border-slate-200 rounded-xl p-3.5 text-sm font-black shadow-sm focus:ring-2 focus:ring-purple-500/20 transition-all" defaultValue={editingAccommodation?.checkInDate} />
                      </div>
                      <div>
                        <label className="text-[10px] font-black text-slate-500 uppercase block mb-1.5">Check-Out</label>
                        <input name="checkout" type="datetime-local" className="w-full bg-white border border-slate-200 rounded-xl p-3.5 text-sm font-black shadow-sm focus:ring-2 focus:ring-purple-500/20 transition-all" defaultValue={editingAccommodation?.checkOutDate} />
                      </div>
                      <div className="md:col-span-1">
                        <label className="text-[10px] font-black text-slate-500 uppercase block mb-1.5">Node Contact</label>
                        <input name="hotelContact" className="w-full bg-white border border-slate-200 rounded-xl p-3.5 text-sm font-black shadow-sm focus:ring-2 focus:ring-purple-500/20 transition-all" placeholder="Phone" defaultValue={editingAccommodation?.hotelContact} />
                      </div>
                      <div className="md:col-span-1">
                        <label className="text-[10px] font-black text-slate-500 uppercase block mb-1.5">Ops Lead</label>
                        <input name="bookedBy" className="w-full bg-white border border-slate-200 rounded-xl p-3.5 text-sm font-black shadow-sm focus:ring-2 focus:ring-purple-500/20 transition-all" placeholder="Name" defaultValue={editingAccommodation?.bookedBy} />
                      </div>
                      <button className={cn(
                        "md:col-span-2 lg:col-span-4 text-white py-4.5 rounded-2xl font-black text-xs uppercase tracking-[0.2em] transition-all shadow-xl flex items-center justify-center gap-3 active:scale-[0.98]",
                        editingAccommodation ? "bg-indigo-600 hover:bg-indigo-700 shadow-indigo-200" : "bg-purple-600 hover:bg-purple-700 shadow-purple-200"
                      )}>
                         <Save className="w-5 h-5 flex-shrink-0" /> {editingAccommodation ? 'Sync Record' : 'Create Record'}
                      </button>
                    </form>
                  </div>
               </div>

            </motion.div>
         )}
      </div>
    </div>
  );
}
