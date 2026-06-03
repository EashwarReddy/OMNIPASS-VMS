import { useState, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { collection, query, where, getDocs, addDoc, serverTimestamp, orderBy, deleteDoc, doc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth, handleFirestoreError, OperationType } from '../components/AuthProvider';
import { Visit, UserProfile, TravelPlan, AccommodationPlan, Asset } from '../types';
import { generatePNR, cn, formatDate, getStatusColor } from '../lib/utils';
import { Shield, CheckCircle, XCircle, ChevronRight, Plus, QrCode, Plane, Hotel, MapPin, ExternalLink, Copy, Package, Camera, Upload, User, UserCircle, Calendar, Activity, Clock, Trash2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { QRCodeCanvas } from 'qrcode.react';

export default function VisitorModule() {
  const { user, profile } = useAuth();
  const location = useLocation();
  const [visits, setVisits] = useState<Visit[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingVisitId, setEditingVisitId] = useState<string | null>(null);
  const [selectedVisit, setSelectedVisit] = useState<Visit | null>(null);
  const [hosts, setHosts] = useState<UserProfile[]>([]);
  
  const [travel, setTravel] = useState<TravelPlan[]>([]);
  const [hotel, setHotel] = useState<AccommodationPlan[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [deletingVisitId, setDeletingVisitId] = useState<string | null>(null);

  const [capturedPhoto, setCapturedPhoto] = useState<string | null>(null);
  const [isSelfVisit, setIsSelfVisit] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const fetchVisits = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const qUid = query(
        collection(db, 'visits'), 
        where('visitorId', '==', user.uid)
      );
      const snapUid = await getDocs(qUid);
      const docsUid = snapUid.docs.map(d => ({ id: d.id, ...d.data() } as Visit));

      const vEmail = (user.email || profile?.email || '').toLowerCase().trim();
      let docsEmail: Visit[] = [];
      if (vEmail) {
        const qEmail = query(
          collection(db, 'visits'), 
          where('visitorEmail', '==', vEmail)
        );
        const snapEmail = await getDocs(qEmail);
        docsEmail = snapEmail.docs.map(d => ({ id: d.id, ...d.data() } as Visit));
      }

      // Merge and sort client-side
      const visitsMap = new Map<string, Visit>();
      docsUid.forEach(v => visitsMap.set(v.id, v));
      docsEmail.forEach(v => visitsMap.set(v.id, v));
      const results = Array.from(visitsMap.values());

      results.sort((a, b) => {
        const parseTime = (val: any): number => {
          if (!val) return 0;
          if (typeof val === 'string') return new Date(val).getTime();
          if (typeof val.seconds === 'number') return val.seconds * 1000;
          return 0;
        };
        return parseTime(b.createdAt || b.arrivalDateTime) - parseTime(a.createdAt || a.arrivalDateTime);
      });

      setVisits(results);
    } catch (err) {
      console.error("Error fetching visits:", err);
      handleFirestoreError(err, OperationType.LIST, 'visits');
    }
    setLoading(false);
  };

  const handleDeleteVisit = async (visitId: string) => {
    setLoading(true);
    try {
      await deleteDoc(doc(db, 'visits', visitId));
      setDeletingVisitId(null);
      await fetchVisits();
    } catch (err) {
      console.error("Error deleting visit:", err);
      handleFirestoreError(err, OperationType.DELETE, `visits/${visitId}`);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchVisits();
  }, [user]);

  useEffect(() => {
    if (location.state?.startSelfVisit) {
      setIsSelfVisit(profile?.role === 'host');
      setShowForm(true);
      window.history.replaceState({}, document.title);
    }
  }, [location.state, profile]);

  const viewDetails = async (visit: Visit) => {
    if (visit.status === 'draft') {
      setEditingVisitId(visit.id);
      setIsSelfVisit(
        visit.visitorEmail === visit.officialEmail &&
        visit.visitorEmail === (user?.email || '').toLowerCase().trim()
      );
      setCapturedPhoto(visit.photoURL || null);
      setShowForm(true);
      return;
    }
    setSelectedVisit(visit);
    setLoadingDetails(true);
    try {
      const tSnap = await getDocs(collection(db, `visits/${visit.id}/travel`));
      setTravel(tSnap.docs.map(d => ({ id: d.id, ...d.data() } as TravelPlan)));
      
      const hSnap = await getDocs(collection(db, `visits/${visit.id}/accommodation`));
      setHotel(hSnap.docs.map(d => ({ id: d.id, ...d.data() } as AccommodationPlan)));

      const aSnap = await getDocs(collection(db, `visits/${visit.id}/assets`));
      setAssets(aSnap.docs.map(d => ({ id: d.id, ...d.data() } as Asset)));
    } catch (err) {
      console.error(err);
    }
    setLoadingDetails(false);
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setCapturedPhoto(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (e?: React.FormEvent, isDraft = false) => {
    if (e) e.preventDefault();
    if (!user || !formRef.current) return;
    
    const formData = new FormData(formRef.current);
    const officialEmail = (formData.get('officialEmail') as string || '').toLowerCase().trim();
    
    const hostId = profile?.role === 'host' ? user.uid : ''; 
    const hostEmail = officialEmail;

    const firstName = formData.get('firstName') as string;
    const lastName = formData.get('lastName') as string;

    const newVisitData: Partial<Visit> = {
      visitorId: user.uid,
      visitorName: `${firstName} ${lastName}`,
      firstName,
      lastName,
      gender: formData.get('gender') as string,
      visitorPhone: formData.get('phone') as string,
      visitorEmail: formData.get('email') as string,
      organizationName: formData.get('orgName') as string,
      organizationPincode: formData.get('orgPincode') as string,
      organizationState: formData.get('orgState') as string,
      organizationDistrict: formData.get('orgDistrict') as string,
      organizationAddress: formData.get('orgAddress') as string,
      idType: formData.get('idType') as string,
      idNumber: formData.get('idNumber') as string,
      visitorType: formData.get('visitorType') as string,
      photoURL: capturedPhoto || '',
      
      employeeToMeet: formData.get('employeeToMeet') as string,
      department: formData.get('department') as string,
      officialEmail: (formData.get('officialEmail') as string || '').toLowerCase().trim(),
      officialPhone: formData.get('officialPhone') as string,
      purpose: formData.get('purpose') as string,
      arrivalDateTime: formData.get('arrivalDateTime') as string,
      departureDateTime: formData.get('departureDateTime') as string,
      accommodationRequired: formData.get('accRequired') === 'on',
      conveyanceRequired: formData.get('convRequired') === 'on',

      initialPickupDate: formData.get('initialPickupDate') as string,
      initialPickupLocation: formData.get('initialPickupLocation') as string,
      finalDropoffDate: formData.get('finalDropoffDate') as string,
      finalDropoffLocation: formData.get('finalDropoffLocation') as string,

      hostId: hostId,
      hostEmail: hostEmail,
      status: isDraft ? 'draft' : 'pending',
    };

    try {
       if (editingVisitId) {
         const { serverTimestamp, updateDoc, doc } = await import('firebase/firestore');
         await updateDoc(doc(db, 'visits', editingVisitId), {
           ...newVisitData,
           updatedAt: serverTimestamp()
         });
       } else {
         await addDoc(collection(db, 'visits'), {
           ...newVisitData,
           pnr: generatePNR(),
           createdAt: serverTimestamp(),
           updatedAt: serverTimestamp()
         });
       }
       setShowForm(false);
       setEditingVisitId(null);
       setCapturedPhoto(null);
       fetchVisits();
    } catch (err) {
       console.error("Error saving visit:", err);
       alert("Submission failed. Please check your data and try again.");
    }
  };

  const editingVisit = visits.find(v => v.id === editingVisitId);

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto min-h-screen">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
        <div className="space-y-1">
          <h1 className="text-3xl md:text-4xl font-black tracking-tight text-slate-900 uppercase">Visitor Deck</h1>
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 bg-blue-500 rounded-full animate-pulse" />
            <p className="text-xs md:text-sm text-slate-500 font-bold uppercase tracking-widest">Personal Access History & Control</p>
          </div>
        </div>
        
        <div className="flex flex-col sm:flex-row items-center gap-3">
          <button 
             onClick={fetchVisits}
             className="p-3 bg-white border border-slate-200 rounded-xl text-slate-400 hover:text-blue-600 transition-all shadow-sm active:scale-95"
             title="Reload Records"
          >
            <Activity className={cn("w-4 h-4", loading && "animate-spin")} />
          </button>
          <button 
            onClick={() => {
              setEditingVisitId(null);
              setCapturedPhoto(null);
              setIsSelfVisit(profile?.role === 'host');
              setShowForm(true);
            }}
            className="w-full sm:w-auto bg-slate-900 text-white px-8 py-3.5 rounded-2xl font-black text-xs uppercase tracking-[0.2em] flex items-center justify-center gap-3 hover:bg-blue-600 transition-all shadow-xl shadow-slate-200 active:scale-95"
          >
            <Plus className="w-5 h-5" />
            New Clearance
          </button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-6">
          {[1, 2, 3, 4].map(i => <div key={i} className="h-24 bg-white rounded-[2rem] border border-slate-100 animate-pulse" />)}
        </div>
      ) : (
        <div className="space-y-4">
          {visits.length === 0 ? (
            <div className="py-32 text-center bg-white rounded-[3rem] border border-slate-200 shadow-sm">
               <div className="w-20 h-20 bg-slate-50 rounded-3xl flex items-center justify-center mx-auto mb-8 border border-slate-100">
                  <Shield className="w-10 h-10 text-slate-200" />
               </div>
               <h3 className="text-slate-900 font-black text-xl uppercase tracking-widest">No Records</h3>
               <p className="text-slate-400 text-sm mt-3">You haven't initiated any access requests yet</p>
            </div>
          ) : (
            <div className="grid gap-4">
              <div className="hidden lg:grid grid-cols-12 gap-4 px-8 py-4 mb-2 text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">
                <div className="col-span-4">Visitor Identity</div>
                <div className="col-span-3">Official Linkage</div>
                <div className="col-span-2">PNR Token</div>
                <div className="col-span-2">Status</div>
                <div className="col-span-1 text-right">Gate</div>
              </div>
              
              <AnimatePresence mode="popLayout">
                {visits.map(visit => (
                  <motion.div 
                    layout
                    key={visit.id} 
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    onClick={() => viewDetails(visit)}
                    className="bg-white p-5 md:p-8 rounded-[2rem] md:rounded-[2.5rem] border border-slate-200 shadow-sm hover:shadow-xl hover:shadow-slate-100 transition-all group cursor-pointer active:scale-[0.98]"
                  >
                    <div className="hidden lg:grid lg:grid-cols-12 lg:items-center gap-4">
                      <div className="col-span-4 flex items-center gap-5">
                       {visit.photoURL ? (
                          <img src={visit.photoURL} className="w-12 h-14 rounded-xl object-cover bg-slate-50 border border-slate-100" alt="" referrerPolicy="no-referrer" />
                       ) : (
                          <div className="w-12 h-14 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center text-slate-300">
                            <User className="w-6 h-6" />
                          </div>
                       )}
                        <div>
                          <p className="text-lg font-black text-slate-900 leading-tight">{visit.firstName} {visit.lastName}</p>
                          <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest mt-0.5">{visit.visitorType} | {visit.organizationName}</p>
                        </div>
                      </div>
                      
                      <div className="col-span-3 flex items-center gap-4">
                        <div className="w-9 h-9 rounded-xl bg-blue-50/50 flex items-center justify-center text-blue-500 border border-blue-100/50">
                          <UserCircle className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="text-xs font-black text-slate-700 uppercase tracking-tight">{visit.employeeToMeet}</p>
                          <p className="text-[10px] text-slate-400 font-bold tracking-widest">{visit.department}</p>
                        </div>
                      </div>

                      <div className="col-span-2">
                        <span className="text-[10px] font-mono font-black text-blue-600 bg-blue-50 px-3 py-1 rounded-lg uppercase tracking-[0.2em]">{visit.pnr}</span>
                      </div>

                      <div className="col-span-2">
                        <span className={cn(
                          "text-[9px] font-black uppercase tracking-[0.15em] px-4 py-2 rounded-xl border-2",
                          visit.status === 'pending' ? "bg-amber-50 text-amber-600 border-amber-100" : 
                          visit.status === 'approved' ? "bg-emerald-50 text-emerald-600 border-emerald-100" :
                          visit.status === 'rejected' ? "bg-rose-50 text-rose-600 border-rose-100" :
                          "bg-slate-50 text-slate-600 border-slate-100"
                        )}>
                          {visit.status === 'pending' ? 'Verifying' : visit.status === 'approved' ? 'Verified' : visit.status || 'Draft'}
                        </span>
                      </div>

                      <div className="col-span-1 flex items-center justify-end gap-3 text-right">
                        {visit.status === 'draft' && (
                          <div className="flex items-center gap-2">
                             {deletingVisitId === visit.id ? (
                               <div className="flex items-center gap-1">
                                  <button 
                                    onClick={(e) => { e.stopPropagation(); handleDeleteVisit(visit.id); }}
                                    className="px-3 py-1.5 rounded-lg bg-rose-500 text-white font-black text-[8px] uppercase tracking-widest transition-all hover:bg-rose-600"
                                  >
                                    Confirm
                                  </button>
                                  <button 
                                    onClick={(e) => { e.stopPropagation(); setDeletingVisitId(null); }}
                                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-400 font-black text-[8px] uppercase tracking-widest transition-all hover:bg-slate-50"
                                  >
                                    Cancel
                                  </button>
                               </div>
                             ) : (
                               <button 
                                 onClick={(e) => { e.stopPropagation(); setDeletingVisitId(visit.id); }}
                                 className="p-2.5 rounded-full bg-rose-50 text-rose-400 hover:bg-rose-500 hover:text-white transition-all active:scale-90"
                                 title="Delete Draft"
                               >
                                 <Trash2 className="w-4 h-4" />
                               </button>
                             )}
                          </div>
                        )}
                        <div className="w-10 h-10 rounded-full bg-slate-50 flex items-center justify-center group-hover:bg-slate-900 group-hover:text-white transition-all">
                          <ChevronRight className="w-5 h-5" />
                        </div>
                      </div>
                    </div>

                    {/* Mobile Only View */}
                    <div className="lg:hidden">
                      <div className="flex justify-between items-start mb-6">
                        <div className="flex items-center gap-4">
                          {visit.photoURL ? (
                            <img src={visit.photoURL} className="w-14 h-16 rounded-2xl object-cover border border-slate-100" alt="" referrerPolicy="no-referrer" />
                          ) : (
                            <div className="w-14 h-16 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-center text-slate-200">
                              <User className="w-8 h-8" />
                            </div>
                          )}
                          <div>
                            <h3 className="text-xl font-black text-slate-900 leading-tight">{visit.firstName} {visit.lastName}</h3>
                            <div className="flex items-center gap-2 mt-1">
                              <span className="text-[9px] font-black uppercase tracking-widest bg-slate-100 px-2 py-0.5 rounded text-slate-500">{visit.visitorType}</span>
                              <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">{visit.pnr}</span>
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-3">
                          <span className={cn(
                            "text-[8px] font-black uppercase tracking-widest px-3 py-1.5 rounded-lg border",
                            getStatusColor(visit.status)
                          )}>
                            {visit.status === 'pending' ? 'Wait' : visit.status || 'Draft'}
                          </span>
                          {visit.status === 'draft' && (
                            <div className="flex items-center gap-2">
                               {deletingVisitId === visit.id ? (
                                  <div className="flex items-center gap-2">
                                     <button 
                                       onClick={(e) => { e.stopPropagation(); handleDeleteVisit(visit.id); }}
                                       className="px-3 py-2 rounded-lg bg-rose-500 text-white font-black text-[8px] uppercase"
                                     >
                                       Delete
                                     </button>
                                     <button 
                                       onClick={(e) => { e.stopPropagation(); setDeletingVisitId(null); }}
                                       className="px-3 py-2 rounded-lg bg-slate-100 text-slate-500 font-black text-[8px] uppercase"
                                     >
                                       No
                                     </button>
                                  </div>
                               ) : (
                                 <button 
                                   onClick={(e) => { e.stopPropagation(); setDeletingVisitId(visit.id); }}
                                   className="p-2 rounded-lg bg-rose-50 text-rose-500 border border-rose-100"
                                 >
                                   <Trash2 className="w-3.5 h-3.5" />
                                 </button>
                               )}
                            </div>
                          )}
                        </div>
                      </div>
                      
                      <div className="grid grid-cols-2 gap-4 pt-6 mt-6 border-t border-slate-50">
                        <div className="flex items-center gap-3">
                           <UserCircle className="w-4 h-4 text-slate-300" />
                           <div>
                             <p className="text-[8px] font-black text-slate-300 uppercase tracking-widest">Meeting</p>
                             <p className="text-[10px] font-bold text-slate-600 truncate">{visit.employeeToMeet}</p>
                           </div>
                        </div>
                        <div className="flex items-center gap-3">
                           <Clock className="w-4 h-4 text-slate-300" />
                           <div>
                             <p className="text-[8px] font-black text-slate-300 uppercase tracking-widest">Arrival</p>
                             <p className="text-[10px] font-bold text-slate-600">
                               {new Date(visit.arrivalDateTime).toLocaleDateString()}
                             </p>
                           </div>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          )}
        </div>
      )}

      <AnimatePresence>
        {showForm && (
          <div className="fixed inset-0 bg-slate-50 z-[90] flex flex-col h-screen overflow-y-auto">
            <div className="max-w-6xl mx-auto w-full py-8 md:py-16 px-4 md:px-8">
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-8 mb-16">
                <div className="flex items-center gap-5">
                   <div className="w-14 h-14 bg-slate-900 text-white rounded-[1.25rem] flex items-center justify-center font-bold text-xl shadow-2xl shadow-slate-200">
                      <Plus className="w-7 h-7" />
                   </div>
                   <div>
                     <h1 className="text-3xl font-black text-slate-900 uppercase tracking-tight">Clearance Form</h1>
                     <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mt-1">Official Access Protocol Entry</p>
                   </div>
                </div>
                <button 
                  onClick={() => setShowForm(false)} 
                  className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 hover:bg-rose-50 hover:border-rose-100 hover:text-rose-500 transition-all active:scale-95 flex items-center gap-3 text-xs font-black uppercase tracking-widest text-slate-400"
                >
                  <XCircle className="w-5 h-5" /> Dismiss
                </button>
              </div>

              <div className="flex flex-col items-center mb-16">
                {profile?.role === 'host' ? (
                  <div className="inline-flex items-center gap-4 bg-white p-1.5 rounded-2xl border border-slate-100 shadow-sm mb-10">
                     <button
                       type="button"
                       onClick={() => setIsSelfVisit(false)}
                       className={cn(
                         "px-8 py-2.5 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all cursor-pointer",
                         !isSelfVisit ? "bg-slate-900 text-white shadow-xl" : "text-slate-400 hover:text-slate-900"
                       )}
                     >
                       Register Guest
                     </button>
                     <button
                       type="button"
                       onClick={() => setIsSelfVisit(true)}
                       className={cn(
                         "px-8 py-2.5 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all cursor-pointer",
                         isSelfVisit ? "bg-slate-900 text-white shadow-xl" : "text-slate-400 hover:text-slate-900"
                       )}
                     >
                       Schedule Self Visit
                     </button>
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-4 bg-white p-1.5 rounded-2xl border border-slate-100 shadow-sm mb-10">
                     <span className="px-8 py-2.5 rounded-xl bg-slate-900 text-white font-black text-[10px] uppercase tracking-widest shadow-xl">Individual</span>
                  </div>
                )}
                
                <div className="flex items-center gap-4 w-full max-w-md">
                   <div className="h-px flex-1 bg-slate-200" />
                   <span className="text-[10px] font-black text-slate-400 uppercase tracking-[0.25em] whitespace-nowrap">
                     {editingVisitId ? 'Modify Record' : isSelfVisit ? 'Self Schedule Details' : 'Genesis Details'}
                   </span>
                   <div className="h-px flex-1 bg-slate-200" />
                </div>
              </div>

              <form ref={formRef} key={isSelfVisit ? 'self-form' : 'guest-form'} onSubmit={(e) => handleSubmit(e)} className="space-y-16 pb-32">
                {/* Identity & Origin Section */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
                  {/* Visual Identity Hub */}
                  <div className="lg:col-span-4 space-y-8">
                    <div className="aspect-[4/5] bg-white rounded-[3rem] border-8 border-white shadow-2xl overflow-hidden relative flex flex-col items-center justify-center group ring-1 ring-slate-100">
                      {capturedPhoto ? (
                        <div className="w-full h-full relative">
                          <img src={capturedPhoto} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110" alt="Visitor" />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                        </div>
                      ) : (
                        <div className="text-center p-8">
                           <div className="w-24 h-24 bg-slate-50 rounded-[2.5rem] flex items-center justify-center mx-auto mb-6 border border-slate-100">
                              <UserCircle className="w-12 h-12 text-slate-200" />
                           </div>
                           <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest leading-relaxed">Visual Identity Capture Required for Clearance</p>
                        </div>
                      )}
                      
                      <div className="absolute bottom-6 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-all duration-300 transform translate-y-4 group-hover:translate-y-0">
                         <button 
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="bg-white text-slate-900 px-8 py-3 rounded-2xl font-black text-[10px] uppercase tracking-widest flex items-center gap-3 shadow-2xl hover:bg-slate-50 transition-colors whitespace-nowrap"
                         >
                            <Upload className="w-4 h-4" /> Reset Photo
                         </button>
                      </div>
                    </div>
                    
                    <div className="flex flex-col sm:flex-row gap-3">
                      <button 
                        type="button" 
                        onClick={() => fileInputRef.current?.click()}
                        className="flex-1 bg-white text-slate-900 border-2 border-slate-100 p-5 rounded-[1.5rem] font-black text-[10px] uppercase tracking-widest flex items-center justify-center gap-3 hover:bg-slate-50 transition-all active:scale-95 shadow-sm"
                      >
                        <Upload className="w-5 h-5 text-blue-500" /> Library
                      </button>
                      <button 
                        type="button"
                        onClick={() => {
                          const input = document.createElement('input');
                          input.type = 'file';
                          input.accept = 'image/*';
                          input.capture = 'user';
                          input.onchange = (e) => handlePhotoUpload(e as any);
                          input.click();
                        }}
                        className="flex-1 bg-slate-900 text-white p-5 rounded-[1.5rem] font-black text-[10px] uppercase tracking-widest flex items-center justify-center gap-3 shadow-xl hover:bg-blue-600 transition-all active:scale-95"
                      >
                        <Camera className="w-5 h-5 text-blue-400" /> Capture
                      </button>
                      <input 
                        type="file" 
                        ref={fileInputRef} 
                        className="hidden" 
                        accept="image/*" 
                        onChange={handlePhotoUpload} 
                      />
                    </div>
                  </div>

                  {/* Field Matrix */}
                  <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-7">
                    <div className="flex flex-col gap-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">First Name *</label>
                      <input name="firstName" required className="w-full bg-white border-2 border-slate-100 rounded-2xl p-5 text-sm font-bold text-slate-900 focus:border-blue-500 transition-all outline-none shadow-sm placeholder:text-slate-200" placeholder="e.g. MARCUS" defaultValue={editingVisit?.firstName || (isSelfVisit ? (profile?.firstName || user?.displayName?.split(' ')[0] || '') : (profile?.role === 'host' ? '' : (profile?.firstName || '')))} />
                    </div>
                    <div className="flex flex-col gap-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">Last Name *</label>
                      <input name="lastName" required className="w-full bg-white border-2 border-slate-100 rounded-2xl p-5 text-sm font-bold text-slate-900 focus:border-blue-500 transition-all outline-none shadow-sm placeholder:text-slate-200" placeholder="e.g. AURELIUS" defaultValue={editingVisit?.lastName || (isSelfVisit ? (profile?.lastName || user?.displayName?.split(' ').slice(1).join(' ') || '') : (profile?.role === 'host' ? '' : (profile?.lastName || '')))} />
                    </div>

                    <div className="flex flex-col gap-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">Gender Identification *</label>
                      <select name="gender" required className="w-full bg-white border-2 border-slate-100 rounded-2xl p-5 text-sm font-bold text-slate-900 focus:border-blue-500 outline-none shadow-sm appearance-none" defaultValue={editingVisit?.gender || (isSelfVisit ? (profile?.gender || 'Male') : (profile?.role === 'host' ? 'Male' : (profile?.gender || 'Male')))}>
                        <option value="Male">MALE</option>
                        <option value="Female">FEMALE</option>
                        <option value="Other">NON-BINARY / OTHER</option>
                      </select>
                    </div>
                    <div className="flex flex-col gap-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">Primary Contact *</label>
                      <input name="phone" required className="w-full bg-white border-2 border-slate-100 rounded-2xl p-5 text-sm font-bold text-slate-900 focus:border-blue-500 transition-all outline-none shadow-sm placeholder:text-slate-200" placeholder="+91 0000000000" defaultValue={editingVisit?.visitorPhone || (isSelfVisit ? (profile?.phone || '') : (profile?.role === 'host' ? '' : (profile?.phone || '')))} />
                    </div>

                    <div className="sm:col-span-2 flex flex-col gap-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">Electronic Mail Identity *</label>
                      <input name="email" type="email" required className="w-full bg-white border-2 border-slate-100 rounded-2xl p-5 text-sm font-bold text-slate-900 focus:border-blue-500 transition-all outline-none shadow-sm" defaultValue={editingVisit?.visitorEmail || (isSelfVisit ? (user?.email || '') : (profile?.role === 'host' ? '' : (user?.email || '')))} />
                    </div>

                    <div className="flex flex-col gap-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">Corporate Entity *</label>
                      <input name="orgName" required className="w-full bg-white border-2 border-slate-100 rounded-2xl p-5 text-sm font-bold text-slate-900 focus:border-blue-500 transition-all outline-none shadow-sm placeholder:text-slate-200" placeholder="e.g. CDAC TECH" defaultValue={editingVisit?.organizationName || (isSelfVisit ? (profile?.organizationName || 'OmniPass') : (profile?.role === 'host' ? '' : (profile?.organizationName || '')))} />
                    </div>
                    <div className="flex flex-col gap-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">Regional Code (PIN) *</label>
                      <input name="orgPincode" required className="w-full bg-white border-2 border-slate-100 rounded-2xl p-5 text-sm font-bold text-slate-900 focus:border-blue-500 transition-all outline-none shadow-sm" placeholder="XXXXXX" defaultValue={editingVisit?.organizationPincode || (isSelfVisit ? (profile?.organizationPincode || '') : (profile?.role === 'host' ? '' : (profile?.organizationPincode || '')))} />
                    </div>

                    <div className="flex flex-col gap-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">Operational State *</label>
                      <input name="orgState" required className="w-full bg-white border-2 border-slate-100 rounded-2xl p-5 text-sm font-bold text-slate-900 focus:border-blue-500 transition-all outline-none shadow-sm" placeholder="STATE" defaultValue={editingVisit?.organizationState || (isSelfVisit ? (profile?.organizationState || '') : (profile?.role === 'host' ? '' : (profile?.organizationState || '')))} />
                    </div>
                    <div className="flex flex-col gap-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">District / Jurisdiction *</label>
                      <input name="orgDistrict" required className="w-full bg-white border-2 border-slate-100 rounded-2xl p-5 text-sm font-bold text-slate-900 focus:border-blue-500 transition-all outline-none shadow-sm" placeholder="CITY" defaultValue={editingVisit?.organizationDistrict || (isSelfVisit ? (profile?.organizationDistrict || '') : (profile?.role === 'host' ? '' : (profile?.organizationDistrict || '')))} />
                    </div>

                    <div className="sm:col-span-2 flex flex-col gap-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">Physical Headquarters Address *</label>
                      <textarea name="orgAddress" rows={2} required className="w-full bg-white border-2 border-slate-100 rounded-2xl p-5 text-sm font-bold text-slate-900 focus:border-blue-500 outline-none shadow-sm resize-none" placeholder="FULL STREET ADDRESS" defaultValue={editingVisit?.organizationAddress || (isSelfVisit ? (profile?.organizationAddress || '') : (profile?.role === 'host' ? '' : (profile?.organizationAddress || '')))} />
                    </div>

                    <div className="flex flex-col gap-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">Credential Type *</label>
                      <select name="idType" required className="w-full bg-white border-2 border-slate-100 rounded-2xl p-5 text-sm font-bold text-slate-900 focus:border-blue-500 outline-none shadow-sm appearance-none" defaultValue={editingVisit?.idType || (isSelfVisit ? (profile?.idType || 'Aadhaar') : (profile?.role === 'host' ? 'Aadhaar' : (profile?.idType || 'Aadhaar')))}>
                        <option value="Aadhaar">AADHAAR CARD</option>
                        <option value="PAN">PAN CARD</option>
                        <option value="Passport">PASSPORT</option>
                        <option value="Voter ID">VOTER IDENTIFICATION</option>
                      </select>
                    </div>
                    <div className="flex flex-col gap-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">Credential Serial Number *</label>
                      <input name="idNumber" required className="w-full bg-white border-2 border-slate-100 rounded-2xl p-5 text-sm font-bold text-slate-900 focus:border-blue-500 transition-all outline-none shadow-sm" placeholder="ID STRING" defaultValue={editingVisit?.idNumber || (isSelfVisit ? (profile?.idNumber || '') : (profile?.role === 'host' ? '' : (profile?.idNumber || '')))} />
                    </div>

                    <div className="sm:col-span-2 flex flex-col gap-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">Visitor Classification *</label>
                      <select name="visitorType" required className="w-full bg-white border-2 border-slate-100 rounded-2xl p-5 text-sm font-bold text-slate-900 focus:border-blue-500 outline-none shadow-sm appearance-none" defaultValue={editingVisit?.visitorType || (profile?.role === 'host' && isSelfVisit ? 'Other' : 'Client')}>
                        <option value="Client">CLIENT</option>
                        <option value="Vendor">VENDOR / PROVIDER</option>
                        <option value="Interviewee">INTERVIEW CANDIDATE</option>
                        <option value="Consultant">CONSULTANT / ADVISOR</option>
                        <option value="Government Official">GOVERNMENT REPRESENTATIVE</option>
                        <option value="Intern/Student">INTERN / ACADEMIC</option>
                        <option value="Other">OTHER CLASSIFICATION</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Engagement Protocol Section */}
                <div className="pt-16 border-t border-slate-200">
                  <div className="flex items-center gap-6 justify-center mb-12">
                    <div className="h-px flex-1 bg-slate-100" />
                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-[0.3em] whitespace-nowrap px-8 py-3 bg-white rounded-2xl border border-slate-100 shadow-sm">Engagement Protocol</span>
                    <div className="h-px flex-1 bg-slate-100" />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                    <div className="flex flex-col gap-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">Executive Liaison *</label>
                      <input name="employeeToMeet" required className="w-full bg-white border-2 border-slate-100 rounded-2xl p-5 text-sm font-bold text-slate-900 focus:border-blue-500 transition-all outline-none shadow-sm" placeholder="PERSON TO MEET" defaultValue={editingVisit?.employeeToMeet || (profile?.role === 'host' ? (profile?.displayName || user?.displayName || '') : '')} />
                    </div>
                    <div className="flex flex-col gap-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">Division / Group *</label>
                      <input name="department" required className="w-full bg-white border-2 border-slate-100 rounded-2xl p-5 text-sm font-bold text-slate-900 focus:border-blue-500 transition-all outline-none shadow-sm" placeholder="DEPARTMENT" defaultValue={editingVisit?.department || (profile?.role === 'host' ? (profile?.department || '') : '')} />
                    </div>
                    <div className="flex flex-col gap-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">Liaison Email *</label>
                      <input name="officialEmail" type="email" required className="w-full bg-white border-2 border-slate-100 rounded-2xl p-5 text-sm font-bold text-slate-900 focus:border-blue-500 transition-all outline-none shadow-sm" placeholder="official@company.com" defaultValue={editingVisit?.officialEmail || (profile?.role === 'host' ? (user?.email || '') : '')} />
                    </div>
                    <div className="flex flex-col gap-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">Liaison Secure Line *</label>
                      <input name="officialPhone" required className="w-full bg-white border-2 border-slate-100 rounded-2xl p-5 text-sm font-bold text-slate-900 focus:border-blue-500 transition-all outline-none shadow-sm" placeholder="CONTACT NUMBER" defaultValue={editingVisit?.officialPhone || (profile?.role === 'host' ? (profile?.phone || '') : '')} />
                    </div>
                    <div className="md:col-span-2 flex flex-col gap-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">Engagement Objective *</label>
                      <input name="purpose" required className="w-full bg-white border-2 border-slate-100 rounded-2xl p-5 text-sm font-bold text-slate-900 focus:border-blue-500 transition-all outline-none shadow-sm" placeholder="PURPOSE OF VISIT" defaultValue={editingVisit?.purpose || ''} />
                    </div>

                    <div className="flex flex-col gap-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">Inbound Timestamp *</label>
                      <input name="arrivalDateTime" type="datetime-local" required className="w-full bg-white border-2 border-slate-100 rounded-2xl p-5 text-sm font-bold text-slate-900 focus:border-blue-500 outline-none shadow-sm" defaultValue={editingVisit?.arrivalDateTime || ''} />
                    </div>
                    <div className="flex flex-col gap-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">Outbound Timestamp *</label>
                      <input name="departureDateTime" type="datetime-local" required className="w-full bg-white border-2 border-slate-100 rounded-2xl p-5 text-sm font-bold text-slate-900 focus:border-blue-500 outline-none shadow-sm" defaultValue={editingVisit?.departureDateTime || ''} />
                    </div>
                    
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 lg:col-span-3">
                      <label className="group flex items-center gap-5 p-6 bg-white border-2 border-slate-100 rounded-[1.5rem] shadow-sm cursor-pointer hover:bg-slate-50 transition-all active:scale-95">
                        <div className="relative">
                          <input name="accRequired" type="checkbox" className="peer sr-only" defaultChecked={editingVisit?.accommodationRequired || false} />
                          <div className="w-12 h-6 bg-slate-100 rounded-full peer-checked:bg-blue-600 transition-colors" />
                          <div className="absolute left-1 top-1 w-4 h-4 bg-white rounded-full transition-transform peer-checked:translate-x-6 shadow-sm" />
                        </div>
                        <div className="flex flex-col">
                          <span className="text-[10px] font-black text-slate-900 uppercase tracking-widest">Accommodation</span>
                          <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">Required?</span>
                        </div>
                      </label>
                      
                      <label className="group flex items-center gap-5 p-6 bg-white border-2 border-slate-100 rounded-[1.5rem] shadow-sm cursor-pointer hover:bg-slate-50 transition-all active:scale-95">
                        <div className="relative">
                          <input name="convRequired" type="checkbox" className="peer sr-only" defaultChecked={editingVisit?.conveyanceRequired || false} />
                          <div className="w-12 h-6 bg-slate-100 rounded-full peer-checked:bg-blue-600 transition-colors" />
                          <div className="absolute left-1 top-1 w-4 h-4 bg-white rounded-full transition-transform peer-checked:translate-x-6 shadow-sm" />
                        </div>
                        <div className="flex flex-col">
                          <span className="text-[10px] font-black text-slate-900 uppercase tracking-widest">Conveyance</span>
                          <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">Required?</span>
                        </div>
                      </label>
                    </div>

                    <div className="lg:col-span-3 pt-8 mt-4 border-t border-slate-50">
                       <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.3em] mb-8 text-center">Logistics Projection (Manifest)</p>
                       <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                         <div className="flex flex-col gap-2">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">Initial Pickup Sequence</label>
                            <input name="initialPickupDate" type="datetime-local" className="w-full bg-white border-2 border-slate-100 rounded-2xl p-5 text-sm font-bold text-slate-900 focus:border-blue-500 outline-none shadow-sm" defaultValue={editingVisit?.initialPickupDate || ''} />
                         </div>
                         <div className="flex flex-col gap-2">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">Pickup GPS Target</label>
                            <input name="initialPickupLocation" className="w-full bg-white border-2 border-slate-100 rounded-2xl p-5 text-sm font-bold text-slate-900 focus:border-blue-500 outline-none shadow-sm placeholder:text-slate-200 uppercase tracking-widest" placeholder="e.g. PORT-A, HUB-X" defaultValue={editingVisit?.initialPickupLocation || ''} />
                         </div>
                         <div className="flex flex-col gap-2">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">Final Dropoff Sequence</label>
                            <input name="finalDropoffDate" type="datetime-local" className="w-full bg-white border-2 border-slate-100 rounded-2xl p-5 text-sm font-bold text-slate-900 focus:border-blue-500 outline-none shadow-sm" defaultValue={editingVisit?.finalDropoffDate || ''} />
                         </div>
                         <div className="flex flex-col gap-2">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">Dropoff GPS Target</label>
                            <input name="finalDropoffLocation" className="w-full bg-white border-2 border-slate-100 rounded-2xl p-5 text-sm font-bold text-slate-900 focus:border-blue-500 outline-none shadow-sm placeholder:text-slate-200 uppercase tracking-widest" placeholder="e.g. HQ-1, HUB-Z" defaultValue={editingVisit?.finalDropoffLocation || ''} />
                         </div>
                       </div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-5 pt-12 border-t border-slate-200">
                  <button 
                    type="button" 
                    onClick={(e) => handleSubmit(e as any, true)}
                    className="flex-1 bg-white text-slate-900 border-4 border-slate-100 py-6 rounded-[2rem] font-black text-xs uppercase tracking-[0.25em] flex items-center justify-center gap-4 hover:shadow-xl transition-all active:scale-95"
                  >
                    <Plus className="w-6 h-6 text-blue-500" /> Save as Draft
                  </button>
                  <button 
                    type="submit"
                    className="flex-1 bg-slate-900 text-white py-6 rounded-[2rem] font-black text-xs uppercase tracking-[0.25em] flex items-center justify-center gap-4 hover:bg-blue-600 transition-all shadow-2xl shadow-slate-200 active:scale-95"
                  >
                    <CheckCircle className="w-6 h-6 text-blue-400" /> Commit Protocol
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}


        {selectedVisit && (
          <div 
            onClick={() => setSelectedVisit(null)}
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-md z-[90] flex items-center justify-center p-0 md:p-8 cursor-pointer"
          >
             <motion.div 
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white md:rounded-[3rem] shadow-2xl w-full max-w-5xl h-full md:h-auto md:max-h-[85vh] overflow-hidden flex flex-col md:flex-row ring-1 ring-slate-200 cursor-default"
             >
                {/* ID PASS COLUMN */}
                <div className="w-full md:w-96 bg-slate-900 p-8 md:p-12 text-white flex flex-col justify-between overflow-y-auto shrink-0 relative">
                   <div className="absolute top-0 right-0 p-8 md:hidden">
                      <button onClick={() => setSelectedVisit(null)} className="p-3 bg-white/10 rounded-full hover:bg-white/20 transition-colors">
                        <XCircle className="w-6 h-6 text-white" />
                      </button>
                   </div>

                   <div className="space-y-10">
                      <div>
                        <div className="w-14 h-14 bg-blue-500 rounded-[1.25rem] flex items-center justify-center mb-8 shadow-2xl shadow-blue-500/40 transform -rotate-12 group-hover:rotate-0 transition-transform">
                           <QrCode className="w-7 h-7" />
                        </div>
                        <h2 className="text-3xl font-black uppercase tracking-tight mb-2">Access Token</h2>
                        <div className="flex items-center gap-3">
                          <div className="h-px w-6 bg-blue-500" />
                          <p className="text-slate-400 text-[10px] font-black uppercase tracking-[0.2em]">PNR: <span className="text-white ml-2">{selectedVisit.pnr}</span></p>
                        </div>
                      </div>
                      
                      <div className="bg-white rounded-[2.5rem] p-8 flex items-center justify-center shadow-2xl shadow-black/20 group relative overflow-hidden">
                         <div className="absolute inset-0 bg-blue-500/5 opacity-0 group-hover:opacity-100 transition-opacity" />
                         <QRCodeCanvas 
                            value={selectedVisit.pnr}
                            size={180}
                            level="H"
                            includeMargin={false}
                            className="relative z-10"
                         />
                      </div>

                      <div className="bg-slate-800/50 rounded-[2rem] p-8 border border-white/5 shadow-inner">
                         <div className="flex items-center justify-between mb-4">
                            <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest leading-none">Security Clearance</p>
                            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shadow-lg shadow-emerald-500/50" />
                         </div>
                         <p className="text-xl font-black uppercase tracking-tight text-white mb-2">{selectedVisit.status === 'pending' ? 'Verification' : selectedVisit.status}</p>
                         <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest leading-relaxed">System-Verified via Organization Protocol</p>
                      </div>
                   </div>

                   <div className="space-y-3 mt-12">
                      <button 
                        onClick={() => {
                          const url = `${window.location.origin}/track/${selectedVisit.pnr}`;
                          navigator.clipboard.writeText(url);
                          // We'll trust the user sees common UI feedback
                        }}
                        className="w-full bg-white/5 text-white py-4 rounded-2xl font-black text-[10px] uppercase tracking-[0.2em] border border-white/10 hover:bg-white hover:text-slate-900 transition-all flex items-center justify-center gap-3 active:scale-95"
                      >
                         <Copy className="w-4 h-4" /> Export Token
                      </button>
                      <button 
                        onClick={() => setSelectedVisit(null)} 
                        className="hidden md:flex w-full text-slate-500 hover:text-white py-4 rounded-2xl font-black text-[10px] uppercase tracking-[0.2em] transition-all items-center justify-center gap-3 active:scale-95"
                      >
                         <XCircle className="w-4 h-4" /> Close Access
                      </button>
                   </div>
                </div>

                {/* DETAILS CONTENT COLUMN */}
                <div className="flex-1 p-8 md:p-16 overflow-y-auto bg-slate-50">
                   <div className="max-w-2xl mx-auto space-y-16 pb-12">
                      <div className="flex flex-col sm:flex-row items-center sm:items-start gap-8 bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-sm">
                         {selectedVisit.photoURL ? (
                           <img src={selectedVisit.photoURL} className="w-28 h-36 object-cover rounded-[1.5rem] shadow-2xl border-4 border-white rotate-1" alt="Visitor" referrerPolicy="no-referrer" />
                         ) : (
                           <div className="w-28 h-36 bg-slate-100 rounded-[1.5rem] flex items-center justify-center border border-slate-200">
                              <User className="w-10 h-10 text-slate-300" />
                           </div>
                         )}
                         <div className="text-center sm:text-left flex-1 py-2">
                            <h3 className="text-3xl font-black text-slate-900 uppercase tracking-tight leading-tight mb-2">{selectedVisit.firstName} {selectedVisit.lastName}</h3>
                            <p className="text-xs font-black text-blue-600 uppercase tracking-[0.2em] mb-6">{selectedVisit.organizationName}</p>
                            
                            <div className="flex flex-wrap justify-center sm:justify-start gap-2">
                               <span className="text-[9px] font-black uppercase tracking-widest px-4 py-1.5 bg-slate-900 text-white rounded-lg">{selectedVisit.visitorType}</span>
                               <span className="text-[9px] font-black uppercase tracking-widest px-4 py-1.5 bg-white border border-slate-200 text-slate-400 rounded-lg">{selectedVisit.gender}</span>
                               <a href={`tel:${selectedVisit.visitorPhone}`} className="text-[9px] font-black uppercase tracking-widest px-4 py-1.5 bg-white border border-slate-200 text-slate-900 rounded-lg hover:bg-slate-50 transition-colors">Call Line</a>
                            </div>
                         </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-12 gap-y-10 px-4">
                         <div className="group">
                            <label className="text-[10px] font-black text-slate-300 uppercase tracking-[0.25em] mb-3 block group-hover:text-blue-500 transition-colors">Engagement Objective</label>
                            <p className="text-base font-bold text-slate-900 leading-relaxed uppercase tracking-tight italic">{selectedVisit.purpose}</p>
                         </div>
                         <div className="group">
                            <label className="text-[10px] font-black text-slate-300 uppercase tracking-[0.25em] mb-3 block group-hover:text-blue-500 transition-colors">Executive Protocol</label>
                            <div className="flex flex-col gap-1">
                               <p className="text-base font-bold text-slate-900 leading-none uppercase tracking-tight">{selectedVisit.employeeToMeet}</p>
                               <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{selectedVisit.department}</p>
                            </div>
                         </div>
                         <div className="group">
                            <label className="text-[10px] font-black text-slate-300 uppercase tracking-[0.25em] mb-3 block group-hover:text-blue-500 transition-colors">Inbound Window</label>
                            <div className="flex items-center gap-3">
                              <Calendar className="w-4 h-4 text-blue-500" />
                              <p className="text-sm font-black text-slate-900 uppercase tracking-tight">{formatDate(selectedVisit.arrivalDateTime)}</p>
                            </div>
                         </div>
                         <div className="group">
                            <label className="text-[10px] font-black text-slate-300 uppercase tracking-[0.25em] mb-3 block group-hover:text-blue-500 transition-colors">Outbound Window</label>
                            <div className="flex items-center gap-3">
                              <Clock className="w-4 h-4 text-slate-400" />
                              <p className="text-sm font-black text-slate-900 uppercase tracking-tight">{formatDate(selectedVisit.departureDateTime)}</p>
                            </div>
                         </div>
                      </div>

                      <div className="space-y-12">
                         <div className="flex items-center gap-6">
                            <h3 className="text-xs font-black text-slate-400 uppercase tracking-[0.3em] whitespace-nowrap">Logistics Blueprint</h3>
                            <div className="h-px flex-1 bg-slate-200" />
                         </div>
                         
                         {loadingDetails ? (
                            <div className="space-y-6 animate-pulse">
                               <div className="h-32 bg-white rounded-[2rem] border border-slate-100" />
                               <div className="h-32 bg-white rounded-[2rem] border border-slate-100" />
                            </div>
                         ) : (
                            <div className="space-y-10">
                               {/* TRANSIT SECTION */}
                               <div className="space-y-6">
                                  {(selectedVisit.initialPickupDate || selectedVisit.finalDropoffDate) && (
                                     <div className="bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-sm relative overflow-hidden group">
                                        <div className="absolute top-0 right-0 w-32 h-32 bg-blue-50/50 rounded-full -translate-y-1/2 translate-x-1/2 blur-3xl group-hover:bg-blue-100/50 transition-colors" />
                                        <p className="text-[10px] font-black text-blue-600 uppercase tracking-[0.3em] mb-8 relative z-10">Primary Manifest</p>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-10 relative z-10">
                                           {selectedVisit.initialPickupDate && (
                                              <div className="space-y-4">
                                                 <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100">
                                                    <Plane className="w-5 h-5" />
                                                 </div>
                                                 <div>
                                                    <p className="text-[9px] font-black text-slate-300 uppercase tracking-widest mb-1">Target Pickup</p>
                                                    <p className="text-xs font-black text-slate-900 uppercase tracking-widest leading-relaxed mb-0.5">{formatDate(selectedVisit.initialPickupDate)}</p>
                                                    <p className="text-[9px] text-slate-500 font-bold uppercase tracking-widest">{selectedVisit.initialPickupLocation || 'HQ-MAIN'}</p>
                                                 </div>
                                              </div>
                                           )}
                                           {selectedVisit.finalDropoffDate && (
                                              <div className="space-y-4">
                                                 <div className="w-10 h-10 rounded-2xl bg-slate-50 text-slate-400 flex items-center justify-center border border-slate-200">
                                                    <MapPin className="w-5 h-5" />
                                                 </div>
                                                 <div>
                                                    <p className="text-[9px] font-black text-slate-300 uppercase tracking-widest mb-1">Target Dropoff</p>
                                                    <p className="text-xs font-black text-slate-900 uppercase tracking-widest leading-relaxed mb-0.5">{formatDate(selectedVisit.finalDropoffDate)}</p>
                                                    <p className="text-[9px] text-slate-500 font-bold uppercase tracking-widest">{selectedVisit.finalDropoffLocation || 'HQ-MAIN'}</p>
                                                 </div>
                                              </div>
                                           )}
                                        </div>
                                     </div>
                                  )}
                                  
                                  {travel.map(t => (
                                     <div key={t.id} className="bg-slate-900 p-8 rounded-[2.5rem] text-white shadow-2xl space-y-10 group">
                                        <div className="flex justify-between items-center">
                                           <div className="flex items-center gap-4">
                                              <div className="w-12 h-12 bg-white/10 rounded-2xl flex items-center justify-center group-hover:bg-blue-500 transition-colors">
                                                 <Plane className="w-6 h-6" />
                                              </div>
                                              <div>
                                                <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-0.5">Asset Deployment</p>
                                                <p className="text-sm font-black uppercase tracking-widest">{t.type || 'Standard Transit'}</p>
                                              </div>
                                           </div>
                                           <span className={cn(
                                             "text-[9px] font-black uppercase tracking-[0.2em] px-4 py-2 rounded-xl border border-white/10",
                                             t.status === 'completed' ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20" : 
                                             "bg-blue-500/10 text-blue-400 border-blue-500/20"
                                           )}>{t.status || 'Active'}</span>
                                        </div>
                                        
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                                           <div className="space-y-4">
                                              <div>
                                                 <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-1">Inbound Release</p>
                                                 <p className="text-sm font-black uppercase tracking-widest leading-relaxed text-blue-400">{formatDate(t.pickupDate || '')}</p>
                                                 <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">{t.pickupLocation || 'Station-Alpha'}</p>
                                              </div>
                                           </div>
                                           <div className="space-y-4">
                                              <div>
                                                 <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-1">Inbound Arrival</p>
                                                 <p className="text-sm font-black uppercase tracking-widest leading-relaxed text-blue-400">{formatDate(t.dropDate || '')}</p>
                                                 <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">{t.dropLocation || 'HQ-Gamma'}</p>
                                              </div>
                                           </div>
                                        </div>

                                        {(t.driverName || t.vehicleNo) && (
                                           <div className="pt-8 border-t border-white/5 flex flex-col sm:flex-row items-center gap-6 justify-between">
                                              <div className="flex items-center gap-4">
                                                 <div className="w-12 h-12 rounded-2xl bg-white/5 flex items-center justify-center">
                                                    <User className="w-6 h-6 text-slate-500" />
                                                 </div>
                                                 <div>
                                                    <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-0.5">Assigned Pilot</p>
                                                    <p className="text-sm font-black uppercase tracking-widest">{t.driverName || 'Verified Crew'}</p>
                                                    {t.driverContact && <p className="text-[9px] text-blue-400 font-black mt-1">{t.driverContact}</p>}
                                                 </div>
                                              </div>
                                              <div className="text-right">
                                                 <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-0.5">Asset Registry</p>
                                                 <p className="text-sm font-black uppercase tracking-widest">{t.vehicleNo || 'ALPHA-01'}</p>
                                              </div>
                                           </div>
                                        )}

                                        {t.trackingURL && (
                                           <a href={t.trackingURL} target="_blank" rel="noreferrer" className="w-full bg-white text-slate-900 py-5 rounded-2xl font-black text-[10px] uppercase tracking-[0.2em] flex items-center justify-center gap-3 hover:bg-blue-500 hover:text-white transition-all shadow-xl active:scale-95">
                                              Intersect Signal Feed <ExternalLink className="w-4 h-4" />
                                           </a>
                                        )}
                                     </div>
                                  ))}
                               </div>

                               {/* ACCOMMODATION SECTION */}
                               <div className="space-y-6">
                                  {hotel.map(h => (
                                     <div key={h.id} className="bg-white p-8 md:p-12 rounded-[2.5rem] border-2 border-slate-100 shadow-xl space-y-12">
                                        <div className="flex justify-between items-start">
                                           <div className="space-y-2">
                                              <div className="flex items-center gap-4 mb-4">
                                                 <div className="w-12 h-12 bg-slate-900 text-white rounded-2xl flex items-center justify-center">
                                                    <Hotel className="w-6 h-6" />
                                                 </div>
                                                 <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.3em]">Lodging Protocol</p>
                                              </div>
                                              <h3 className="text-2xl font-black text-slate-900 uppercase tracking-tight leading-tight">{h.hotelName}</h3>
                                              <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest">{h.hotelAddress || 'Address Securely Transmitted'}</p>
                                           </div>
                                           <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 font-black text-slate-900 text-sm uppercase tracking-widest flex flex-col items-center">
                                              <span className="text-[9px] text-slate-400 mb-1">Room</span>
                                              {h.roomNumber || 'PEND'}
                                           </div>
                                        </div>
                                        
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-10 pt-10 border-t border-slate-50">
                                           <div className="space-y-1">
                                              <p className="text-[9px] font-black text-slate-300 uppercase tracking-widest mb-1.5">Check-In Marker</p>
                                              <p className="text-base font-black text-slate-900 uppercase tracking-widest">{formatDate(h.checkInDate)}</p>
                                           </div>
                                           <div className="space-y-1">
                                              <p className="text-[9px] font-black text-slate-300 uppercase tracking-widest mb-1.5">Check-Out Marker</p>
                                              <p className="text-base font-black text-slate-900 uppercase tracking-widest">{formatDate(h.checkOutDate)}</p>
                                           </div>
                                        </div>
                                        
                                        {h.hotelContact && (
                                           <a href={`tel:${h.hotelContact}`} className="block w-full text-center py-4 rounded-2xl bg-slate-50 border border-slate-100 text-[10px] font-black text-slate-400 uppercase tracking-widest hover:border-blue-500 hover:text-blue-500 transition-all">
                                              Contact Concierge Signal: {h.hotelContact}
                                           </a>
                                        )}
                                     </div>
                                  ))}
                               </div>

                               {/* ASSETS SECTION */}
                               {assets.length > 0 && (
                                 <div className="space-y-6">
                                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.3em] px-2">Registered Hardware Assets</p>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                       {assets.map(a => (
                                          <div key={a.id} className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm flex items-center gap-5 group hover:border-blue-200 transition-colors">
                                             <div className="w-12 h-12 rounded-[1rem] bg-slate-50 text-slate-400 flex items-center justify-center border border-slate-100 group-hover:bg-blue-50 group-hover:text-blue-400 transition-colors shadow-inner">
                                                <Package className="w-5 h-5" />
                                             </div>
                                             <div>
                                                <p className="text-[9px] font-black text-blue-500 uppercase tracking-widest mb-1">{a.type}</p>
                                                <p className="text-xs font-black text-slate-900 uppercase tracking-tight">{a.description}</p>
                                             </div>
                                          </div>
                                       ))}
                                    </div>
                                 </div>
                               )}
                            </div>
                         )}
                      </div>
                   </div>
                </div>
             </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}


