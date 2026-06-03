import { useState, useEffect } from 'react';
import { collection, query, where, getDocs, updateDoc, doc, serverTimestamp, orderBy, addDoc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../components/AuthProvider';
import { Visit } from '../types';
import { useSocket } from '../hooks/useSocket';
import { Check, X, Clock, User, Phone, Mail, Activity, MessageSquare, Send, Plus, Calendar, Upload, Edit } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn, generatePNR } from '../lib/utils';

export default function HostModule() {
  const { user, profile } = useAuth();
  const { socket, emitStatusUpdate, emitNewInternalNote, joinVisitRoom } = useSocket();
  const [visits, setVisits] = useState<Visit[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewHistory, setViewHistory] = useState(false);

  // Pre-registration & Invitations
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [editingVisit, setEditingVisit] = useState<Visit | null>(null);
  const [sendingInvite, setSendingInvite] = useState(false);
  const [inviteResult, setInviteResult] = useState<any | null>(null);
  const [preRegisterPhoto, setPreRegisterPhoto] = useState<string | null>(null);
  const [inviteForm, setInviteForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    org: '',
    purpose: '',
    arrivalTime: '',
  });

  // Kiosk Chat states
  const [activeChatVisit, setActiveChatVisit] = useState<Visit | null>(null);
  const [chatNotes, setChatNotes] = useState<any[]>([]);
  const [chatReply, setChatReply] = useState('');

  // Register real-time scanned presence alerts
  useEffect(() => {
    if (!socket) return;

    socket.on('visitor-scanned', (data: any) => {
      const earlyText = data.earlyByMinutes ? ` (${data.earlyByMinutes} mins earlier than scheduled)` : '';
      alert(`🔔 KIOSK ALERT: Your guest ${data.visitorName} has scanned their QR ticket at the security gate right now${earlyText}! Scheduled expected arrival: ${new Date(data.arrivalTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`);
    });

    return () => {
      socket.off('visitor-scanned');
    };
  }, [socket]);

  // Sync visitor logs in real-time
  useEffect(() => {
    if (!user) return;
    setLoading(true);

    const q = query(
      collection(db, 'visits'), 
      where('officialEmail', '==', (user.email || '').toLowerCase().trim())
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const allVisits = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Visit));
      
      // Keep approved and checked-in in Live Queue so hosts can interact; move rejected / checked-out to historical logbook
      const statusesToInclude = viewHistory 
        ? ['rejected', 'checked-out'] 
        : ['pending', 'approved', 'checked-in'];

      const filtered = allVisits.filter(v => statusesToInclude.includes(v.status));

      const parseTime = (val: any): number => {
        if (!val) return 0;
        if (typeof val === 'string') return new Date(val).getTime();
        if (typeof val.seconds === 'number') return val.seconds * 1000;
        if (val instanceof Date) return val.getTime();
        return 0;
      };

      filtered.sort((a, b) => {
        const timeA = parseTime(b.createdAt || b.arrivalDateTime);
        const timeB = parseTime(a.createdAt || a.arrivalDateTime);
        return timeA - timeB;
      });

      setVisits(filtered);
      setLoading(false);
    }, (error) => {
      console.error("Snapshot error on host visits:", error);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [user, viewHistory]);

  // Setup real-time internal notes observer
  useEffect(() => {
    if (!activeChatVisit) {
      setChatNotes([]);
      return;
    }

    joinVisitRoom(activeChatVisit.id);

    const notesRef = collection(db, `visits/${activeChatVisit.id}/internalNotes`);
    const q = query(notesRef, orderBy('createdAt', 'asc'));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      setChatNotes(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    }, (error) => {
      console.error("Error listening to internal notes:", error);
    });

    return () => unsubscribe();
  }, [activeChatVisit?.id, socket]);

  const handleAction = async (visit: Visit, newStatus: 'approved' | 'rejected') => {
    try {
      const visitRef = doc(db, 'visits', visit.id);
      await updateDoc(visitRef, {
        status: newStatus,
        updatedAt: serverTimestamp()
      });
      emitStatusUpdate(visit.id, visit.visitorId, visit.hostId, newStatus);
      setVisits(prev => prev.filter(v => v.id !== visit.id));
    } catch (err) {
      console.error("Action failed:", err);
    }
  };

  const fetchRequests = () => {
    setLoading(true);
    setTimeout(() => setLoading(false), 300);
  };

  const handleSendHostNote = async () => {
    if (!activeChatVisit || !chatReply.trim() || !user) return;
    try {
      const noteData = {
        text: chatReply.trim(),
        senderUid: user.uid,
        senderName: profile?.displayName || user.displayName || user.email || 'Host',
        senderRole: 'host',
        createdAt: new Date().toISOString()
      };

      const notesRef = collection(db, `visits/${activeChatVisit.id}/internalNotes`);
      await addDoc(notesRef, noteData);

      emitNewInternalNote({
        visitId: activeChatVisit.id,
        note: noteData
      });

      setChatReply('');
    } catch (err) {
      console.error("Host failed sending note:", err);
      alert("Error transmitting note back to Kiosk.");
    }
  };

  const isAuthorizedToEdit = (visit: Visit) => {
    if (!user) return false;
    const isHost = visit.hostId === user.uid || visit.officialEmail?.toLowerCase() === user.email?.toLowerCase();
    const isAdmin = profile?.role === 'admin' || profile?.role === 'planner' || user.email?.toLowerCase() === 'eashwar950@gmail.com';
    return isHost || isAdmin;
  };

  const handleEditInvite = (visit: Visit) => {
    setInviteResult(null);
    setPreRegisterPhoto(visit.photoURL || null);
    
    const formatDateTimeLocal = (dateStr: string) => {
      if (!dateStr) return '';
      const date = new Date(dateStr);
      const pad = (num: number) => String(num).padStart(2, '0');
      const year = date.getFullYear();
      const month = pad(date.getMonth() + 1);
      const day = pad(date.getDate());
      const hours = pad(date.getHours());
      const minutes = pad(date.getMinutes());
      return `${year}-${month}-${day}T${hours}:${minutes}`;
    };

    setInviteForm({
      firstName: visit.firstName || '',
      lastName: visit.lastName || '',
      email: visit.visitorEmail || '',
      phone: visit.visitorPhone || '',
      org: visit.organizationName || '',
      purpose: visit.purpose || '',
      arrivalTime: formatDateTimeLocal(visit.arrivalDateTime),
    });
    setEditingVisit(visit);
    setShowInviteModal(true);
  };

  const handlePreRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || sendingInvite) return;
    
    const { firstName, lastName, email, phone, org, purpose, arrivalTime } = inviteForm;
    if (!firstName || !lastName || !email || !arrivalTime) {
      alert("Please fill in all required fields (First/Last Name, Email, Arrival Time).");
      return;
    }

    setSendingInvite(true);
    setInviteResult(null);

    try {
      const hostName = profile?.displayName || user.displayName || user.email || 'Host';
      const hostEmail = (user.email || '').toLowerCase().trim();
      const lowercaseEmail = email.toLowerCase().trim();

      if (editingVisit) {
        // Look up if user already exists in the database by email
        let matchedVisitorId = editingVisit.visitorId;
        if (editingVisit.visitorEmail !== lowercaseEmail) {
          try {
            const userQuery = query(collection(db, 'users'), where('email', '==', lowercaseEmail));
            const userSnap = await getDocs(userQuery);
            if (!userSnap.empty) {
              matchedVisitorId = userSnap.docs[0].id;
            } else {
              matchedVisitorId = `pre-${editingVisit.pnr}-${Date.now()}`;
            }
          } catch (err) {
            console.warn("Failed to check if guest is registered in users database:", err);
          }
        }

        const updatedVisit = {
          visitorId: matchedVisitorId,
          visitorName: `${firstName} ${lastName}`,
          firstName,
          lastName,
          visitorPhone: phone,
          visitorEmail: lowercaseEmail,
          organizationName: org || 'Independent',
          purpose: purpose || 'Pre-authorized Meeting',
          arrivalDateTime: arrivalTime,
          departureDateTime: new Date(new Date(arrivalTime).getTime() + 60 * 60 * 1000).toISOString(),
          photoURL: preRegisterPhoto || '',
          updatedAt: new Date().toISOString()
        };

        // Update existing document
        const visitRef = doc(db, 'visits', editingVisit.id);
        await updateDoc(visitRef, updatedVisit);

        // Re-dispatch updated email with existing PNR
        const res = await fetch('/api/send-invite', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            visitorName: `${firstName} ${lastName}`,
            visitorEmail: email,
            hostName,
            hostEmail,
            pnr: editingVisit.pnr,
            arrivalDateTime: arrivalTime,
            purpose: purpose || 'Pre-authorized Meeting',
            isUpdate: true
          })
        });

        const data = await res.json();
        if (data.success) {
          setInviteResult({
            ...data,
            pnr: editingVisit.pnr
          });
          setPreRegisterPhoto(null);
        } else {
          throw new Error(data.error || 'Failed updated email dispatch');
        }

      } else {
        const pnr = generatePNR();
        // Look up if user already exists in the database by email
        let matchedVisitorId = `pre-${pnr}-${Date.now()}`;
        try {
          const userQuery = query(collection(db, 'users'), where('email', '==', lowercaseEmail));
          const userSnap = await getDocs(userQuery);
          if (!userSnap.empty) {
            matchedVisitorId = userSnap.docs[0].id;
          }
        } catch (err) {
          console.warn("Failed to check if guest is registered in users database:", err);
        }

        const newVisit = {
          visitorId: matchedVisitorId,
          visitorName: `${firstName} ${lastName}`,
          firstName,
          lastName,
          visitorPhone: phone,
          visitorEmail: lowercaseEmail,
          organizationName: org || 'Independent',
          visitorType: 'Client',
          pnr: pnr,
          
          employeeToMeet: hostName,
          department: profile?.department || 'Operations',
          officialEmail: hostEmail,
          officialPhone: profile?.phone || '',
          purpose: purpose || 'Pre-authorized Meeting',
          arrivalDateTime: arrivalTime,
          departureDateTime: new Date(new Date(arrivalTime).getTime() + 60 * 60 * 1000).toISOString(),
          accommodationRequired: false,
          conveyanceRequired: false,
          
          hostId: user.uid,
          hostEmail: hostEmail,
          status: 'approved', // Pre-registration means immediate approval!
          photoURL: preRegisterPhoto || '', 
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };

        // 1. Write the pre-registration visitor document to firestore
        await addDoc(collection(db, 'visits'), newVisit);

        // 2. Dispatch via backing SMTP API
        const res = await fetch('/api/send-invite', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            visitorName: `${firstName} ${lastName}`,
            visitorEmail: email,
            hostName,
            hostEmail,
            pnr,
            arrivalDateTime: arrivalTime,
            purpose: purpose || 'Pre-authorized Meeting'
          })
        });

        const data = await res.json();
        if (data.success) {
          setInviteResult(data);
          setPreRegisterPhoto(null);
        } else {
          throw new Error(data.error || 'Failed email dispatch');
        }
      }
    } catch (err: any) {
      console.error(err);
      alert(`Database updated but SMTP gateway reported error: ${err.message}`);
    } finally {
      setSendingInvite(false);
    }
  };

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto min-h-screen">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-8 mb-12">
        <div>
          <h1 className="text-3xl md:text-4xl font-black tracking-tight text-slate-900 uppercase">Host Protocol</h1>
          <div className="flex items-center gap-2 mt-1">
            <span className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse" />
            <p className="text-xs md:text-sm text-slate-500 font-bold uppercase tracking-widest">Access Authorization Interface</p>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row items-center gap-4 w-full md:w-auto">
          <button 
             onClick={() => { 
               setInviteResult(null); 
               setPreRegisterPhoto(null); 
               setInviteForm({
                 firstName: '',
                 lastName: '',
                 email: '',
                 phone: '',
                 org: '',
                 purpose: '',
                 arrivalTime: '',
               });
               setShowInviteModal(true); 
             }}
             className="px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl text-[10px] font-black uppercase tracking-[0.15em] transition-all shadow-lg shadow-blue-500/15 flex items-center gap-2 w-full sm:w-auto justify-center cursor-pointer hover:scale-[1.02] active:scale-[0.98]"
          >
             <Plus className="w-4 h-4" /> Pre-Register Guest
          </button>

          <div className="flex bg-slate-50 border border-slate-100 p-1.5 rounded-2xl items-center gap-1.5 w-full sm:w-auto overflow-x-auto whitespace-nowrap scrollbar-hide shadow-sm">
             <button 
               onClick={fetchRequests} 
               className="p-3 hover:bg-white rounded-xl text-slate-400 hover:text-blue-500 transition-all border border-transparent hover:border-slate-100"
               title="Sync Requests"
             >
                <Activity className={cn("w-4 h-4", loading && "animate-spin")} />
             </button>
              <button 
               onClick={() => setViewHistory(false)}
              className={cn(
                "px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-[0.2em] transition-all cursor-pointer",
                !viewHistory ? "bg-white text-slate-900 shadow-sm border border-slate-200" : "text-slate-400"
              )}
             >
              Live Queue
             </button>
             <button 
              onClick={() => setViewHistory(true)}
              className={cn(
                "px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-[0.2em] transition-all cursor-pointer",
                viewHistory ? "bg-white text-slate-900 shadow-sm border border-slate-200" : "text-slate-400"
              )}
             >
              History
             </button>
          </div>
        </div>
      </div>

      {loading ? (
         <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map(i => <div key={i} className="h-96 bg-white border border-slate-100 rounded-[2.5rem] animate-pulse" />)}
         </div>
      ) : (
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
          {visits.length === 0 ? (
            <div className="col-span-full py-32 text-center bg-white rounded-[3rem] border border-slate-200 shadow-sm">
               <div className="w-20 h-20 bg-slate-50 rounded-3xl flex items-center justify-center mx-auto mb-8 border border-slate-100">
                  <Clock className="w-10 h-10 text-slate-200" />
               </div>
               <h3 className="text-slate-900 font-black text-xl uppercase tracking-widest">Queue Clear</h3>
               <p className="text-slate-400 text-sm mt-3">No active authorization requests detected</p>
            </div>
          ) : (
            <AnimatePresence mode="popLayout">
              {visits.map(visit => (
                <motion.div 
                  key={visit.id}
                  layout
                  initial={{ opacity: 0, scale: 0.95, y: 20 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: -20 }}
                  className="bg-white p-8 rounded-[2.5rem] border border-slate-200 shadow-sm transition-all hover:shadow-xl hover:shadow-slate-100 flex flex-col h-full group"
                >
                  <div className="flex-1">
                    <div className="flex justify-between items-start mb-8">
                      {visit.photoURL ? (
                        <div className="relative">
                          <img src={visit.photoURL} className="w-20 h-24 bg-slate-50 border border-slate-100 rounded-2xl object-cover shadow-sm transition-transform group-hover:scale-105" alt="Visitor" referrerPolicy="no-referrer" />
                          <div className="absolute -bottom-2 -right-2 bg-blue-600 text-white p-1.5 rounded-lg shadow-lg border-2 border-white">
                            <User className="w-3 h-3" />
                          </div>
                        </div>
                      ) : (
                        <div className="w-20 h-24 bg-slate-50 border border-slate-100 rounded-2xl flex items-center justify-center text-slate-200">
                          <User className="w-12 h-12" />
                        </div>
                      )}
                      <span className={cn(
                        "text-[9px] font-black uppercase tracking-[0.2em] px-4 py-2 rounded-xl",
                        visit.status === 'approved' ? "bg-emerald-50 text-emerald-600" :
                        visit.status === 'rejected' ? "bg-rose-50 text-rose-600" :
                        "bg-amber-50 text-amber-600"
                      )}>
                        {visit.status}
                      </span>
                    </div>
                    
                    <h3 className="text-2xl font-black text-slate-900 mb-2 leading-tight tracking-tight">{visit.firstName} {visit.lastName}</h3>
                    <div className="flex flex-wrap items-center gap-2 mb-6">
                      <span className="text-[10px] font-black uppercase tracking-widest bg-slate-900 text-white px-3 py-1 rounded-lg">{visit.visitorType}</span>
                      <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{visit.organizationName}</span>
                    </div>
                    
                    <div className="relative mb-8">
                      <div className="absolute left-0 top-0 w-1 h-full bg-blue-100 rounded-full" />
                      <p className="text-sm text-slate-600 font-bold pl-5 italic leading-relaxed">"{visit.purpose}"</p>
                    </div>
                    
                    <div className="space-y-4 mb-8 pt-6 border-t border-slate-50">
                      <div className="flex items-center gap-4 text-xs font-black text-slate-400 uppercase tracking-wider">
                        <Mail className="w-4 h-4 text-slate-200" /> <span className="truncate">{visit.visitorEmail}</span>
                      </div>
                      <div className="flex items-center gap-4 text-xs font-black text-slate-400 uppercase tracking-wider">
                        <Phone className="w-4 h-4 text-slate-200" /> {visit.visitorPhone}
                      </div>
                      {visit.arrivalDateTime && (
                        <div className="flex items-center gap-4 text-xs font-black text-blue-600 uppercase tracking-wider bg-blue-50/50 p-3 rounded-2xl">
                          <Clock className="w-4 h-4 text-blue-400" /> {new Date(visit.arrivalDateTime).toLocaleString()}
                        </div>
                      )}
                    </div>
                  </div>

                  {!viewHistory && (
                    <div className="flex gap-4 pt-6 border-t border-slate-50 items-center w-full">
                      {visit.status === 'pending' ? (
                        <>
                          <button 
                            onClick={() => handleAction(visit, 'approved')}
                            className="flex-1 bg-slate-900 text-white py-4 rounded-2xl font-black text-xs uppercase tracking-[0.2em] hover:bg-blue-600 transition-all shadow-xl shadow-slate-100 flex items-center justify-center gap-3 active:scale-95 cursor-pointer"
                          >
                            <Check className="w-4 h-4" /> Approve
                          </button>
                          <button 
                            onClick={() => handleAction(visit, 'rejected')}
                            className="flex-1 bg-slate-50 text-slate-400 py-4 rounded-2xl font-black text-xs uppercase tracking-[0.2em] hover:bg-rose-50 hover:text-rose-500 transition-all border border-slate-100 flex items-center justify-center gap-3 active:scale-95 cursor-pointer"
                          >
                            <X className="w-4 h-4" /> Deny
                          </button>
                          {isAuthorizedToEdit(visit) && (
                            <button
                              onClick={() => handleEditInvite(visit)}
                              className="bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-600 p-4 rounded-2xl hover:text-blue-600 transition-colors active:scale-95 cursor-pointer"
                              title="Edit Invitation"
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                          )}
                        </>
                      ) : (
                        <div className="flex gap-2.5 w-full">
                          <button
                            onClick={() => setActiveChatVisit(visit)}
                            className="flex-1 bg-blue-600 hover:bg-blue-700 text-white py-4 rounded-2xl font-black text-xs uppercase tracking-[0.2em] shadow-lg shadow-blue-900/15 transition-all flex items-center justify-center gap-2 active:scale-95 cursor-pointer"
                          >
                            <MessageSquare className="w-4 h-4" /> Chat With Kiosk
                          </button>
                          {visit.status === 'approved' && isAuthorizedToEdit(visit) && (
                            <button
                              onClick={() => handleEditInvite(visit)}
                              className="bg-slate-900 hover:bg-blue-600 text-white p-4 rounded-2xl shadow-lg transition-all flex items-center justify-center active:scale-95 cursor-pointer"
                              title="Edit Invitation"
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </motion.div>
              ))}
            </AnimatePresence>
          )}
        </div>
      )}

      {/* Floating Kiosk Live Chat Sliding Drawer panel */}
      <AnimatePresence>
        {activeChatVisit && (
          <div className="fixed inset-0 z-50 overflow-hidden flex justify-end">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.5 }}
              exit={{ opacity: 0 }}
              onClick={() => setActiveChatVisit(null)}
              className="absolute inset-0 bg-slate-950"
            />

            {/* Slide-out Panel */}
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 220 }}
              className="relative w-full max-w-md bg-white h-full shadow-2xl flex flex-col z-10 p-6 md:p-8 animate-duration-300"
            >
              {/* Header */}
              <div className="flex items-center justify-between border-b border-slate-100 pb-5 mb-6">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-blue-50 flex items-center justify-center text-blue-600 border border-blue-100 shrink-0">
                    <MessageSquare className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-black text-slate-900 uppercase tracking-widest leading-none">Security Gate Chat</h3>
                    <p className="text-[10px] font-bold text-slate-400 mt-1 uppercase tracking-wider truncate">Visitor: {activeChatVisit.firstName} {activeChatVisit.lastName}</p>
                  </div>
                </div>
                <button
                  onClick={() => setActiveChatVisit(null)}
                  className="p-2 text-slate-400 hover:text-slate-900 rounded-xl hover:bg-slate-50 transition-colors border border-transparent hover:border-slate-100 shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Status info bar */}
              <div className="bg-slate-50 border border-slate-150 p-4 rounded-2xl mb-6 flex flex-col gap-1.5 text-[11px] font-semibold text-slate-600">
                <div className="flex justify-between">
                  <span className="uppercase font-black text-[9px] tracking-widest text-slate-400">Current Status</span>
                  <span className="uppercase font-extrabold text-[9px] px-2 py-0.5 rounded-lg bg-blue-100 text-blue-800">{activeChatVisit.status}</span>
                </div>
                <div className="flex justify-between">
                  <span className="uppercase font-black text-[9px] tracking-widest text-slate-400">Registration ID</span>
                  <span className="font-mono text-slate-700 font-extrabold uppercase">{activeChatVisit.pnr}</span>
                </div>
              </div>

              {/* Chat Thread Messages list */}
              <div className="flex-1 overflow-y-auto space-y-4 pr-1 mb-6 custom-scrollbar flex flex-col">
                {chatNotes.map((note) => {
                  const isMe = note.senderUid === user?.uid || note.senderRole === 'host';
                  return (
                    <div key={note.id} className={cn("flex flex-col max-w-[85%] rounded-2xl p-3.5 shadow-sm text-xs",
                      isMe ? "bg-slate-900 text-white rounded-br-none ml-auto animate-duration-200" : "bg-slate-100 text-slate-800 rounded-bl-none mr-auto animate-duration-200"
                    )}>
                      <div className="flex justify-between items-center gap-4 mb-1.5 border-b border-white/10 pb-1 text-[8px] font-extrabold uppercase tracking-widest pointer-events-none select-none leading-none">
                        <span>{note.senderName}</span>
                        <span className="opacity-65">
                          {note.createdAt ? new Date(note.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                        </span>
                      </div>
                      <p className="font-semibold break-words whitespace-pre-line leading-relaxed text-xs">{note.text}</p>
                    </div>
                  );
                })}
                {chatNotes.length === 0 && (
                  <div className="h-full min-h-[220px] flex flex-col items-center justify-center text-center p-6 my-auto">
                    <MessageSquare className="w-12 h-12 text-slate-200 mb-4 animate-bounce" />
                    <p className="text-slate-450 text-[10px] font-black uppercase tracking-widest header-font leading-relaxed">No Gate Note Exchanged</p>
                    <p className="text-slate-400 text-[9px] font-semibold tracking-wide mt-1.5 max-w-sm leading-relaxed mx-auto">Once guest scans their ticket, security personnel can communicate with you here regarding early arrival clearance or coordinates issues.</p>
                  </div>
                )}
              </div>

              {/* Message Composer Footer */}
              <div className="flex gap-2.5 border-t border-slate-100 pt-5">
                <textarea
                  className="flex-1 bg-slate-50 hover:bg-slate-100 focus:bg-white border border-slate-200 rounded-xl px-4 py-3 text-xs focus:ring-1 focus:ring-slate-900 focus:outline-none focus:border-slate-900 font-medium text-slate-700 resize-none h-12"
                  placeholder="Type message back to security gate..."
                  value={chatReply}
                  onChange={(e) => setChatReply(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendHostNote();
                    }
                  }}
                />
                <button
                  onClick={handleSendHostNote}
                  disabled={!chatReply.trim()}
                  className="bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white p-3.5 rounded-xl transition-all shadow-md active:scale-95 flex items-center justify-center self-end h-12 w-12 shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showInviteModal && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-md z-[100] flex items-center justify-center p-4 md:p-8 overflow-y-auto">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-[2.5rem] shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-y-auto ring-1 ring-slate-200 border border-slate-100 flex flex-col md:flex-row relative cursor-default"
            >
              {/* Left Column: Visual instructions */}
              <div className="w-full md:w-80 bg-slate-950 p-8 md:p-12 text-white flex flex-col justify-between shrink-0 relative overflow-hidden">
                <div className="absolute top-0 right-0 -mr-16 -mt-16 w-44 h-44 bg-blue-600/10 rounded-full blur-2xl" />
                <div className="space-y-6 relative z-10">
                  <div className="w-12 h-12 bg-blue-600 rounded-2xl flex items-center justify-center shadow-xl shadow-blue-500/10">
                    <Calendar className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="text-2xl font-black uppercase tracking-tight mb-2">
                      {editingVisit ? "Update Invite" : "Precheck Invite"}
                    </h2>
                    <p className="text-slate-450 text-xs leading-relaxed font-semibold">
                      {editingVisit 
                        ? "Modify your guest's credentials or scheduled details below. The system will automatically update their ticket."
                        : "Authorise your guests prior to their physical arrival. Pre-registrations are automatically pre-approved on the system."
                      }
                    </p>
                  </div>
                </div>
                
                <div className="space-y-4 pt-10 border-t border-white/5 text-[10px] font-black uppercase tracking-widest text-slate-500 relative z-10">
                  <p className="flex items-center gap-2.5"><span className="w-1.5 h-1.5 bg-blue-500 rounded-full" /> Auto Gate Entry</p>
                  <p className="flex items-center gap-2.5"><span className="w-1.5 h-1.5 bg-blue-500 rounded-full" /> Dynamic ICS Calendars</p>
                  <p className="flex items-center gap-2.5"><span className="w-1.5 h-1.5 bg-blue-500 rounded-full" /> Live Status Sync</p>
                </div>
              </div>

              {/* Right Column: Form or Result */}
              <div className="flex-1 p-8 md:p-12">
                {inviteResult ? (
                  <div className="space-y-8">
                    <div className="text-center">
                      <div className="w-16 h-16 bg-emerald-50 rounded-full flex items-center justify-center mx-auto mb-4 border border-emerald-100">
                        <Check className="w-8 h-8 text-emerald-600" />
                      </div>
                      <h3 className="text-2xl font-black uppercase text-slate-900 tracking-tight">
                        {editingVisit ? "Update Completed" : "Email Dispatch Complete"}
                      </h3>
                      <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">Simulated SMTP Sandbox Active</p>
                    </div>

                    <div className="bg-slate-50 border border-slate-150 p-6 rounded-2xl space-y-4">
                      <div className="flex justify-between items-center text-xs font-semibold">
                        <span className="text-slate-450 font-black uppercase tracking-wider">PNR Code</span>
                        <span className="text-blue-600 font-black tracking-widest font-mono text-sm">{inviteResult.pnr}</span>
                      </div>
                      <div className="flex justify-between items-center text-xs font-semibold border-t border-slate-200/60 pt-3">
                        <span className="text-slate-450 font-black uppercase tracking-wider">Recipient Guest</span>
                        <span className="text-slate-800 font-bold">{inviteForm.firstName} {inviteForm.lastName} ({inviteForm.email})</span>
                      </div>
                      <div className="flex justify-between items-center text-xs font-semibold border-t border-slate-200/60 pt-3">
                        <span className="text-slate-450 font-black uppercase tracking-wider">Scheduled Time</span>
                        <span className="text-slate-800 font-bold">{inviteForm.arrivalTime ? new Date(inviteForm.arrivalTime).toLocaleString() : 'TBA'}</span>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-4">
                      <button
                        onClick={() => {
                          if (!inviteResult?.icsString) return;
                          const blob = new Blob([inviteResult.icsString], { type: 'text/calendar;charset=utf-8' });
                          const link = document.createElement('a');
                          link.href = window.URL.createObjectURL(blob);
                          link.setAttribute('download', `visit-invite-${inviteResult.pnr}.ics`);
                          document.body.appendChild(link);
                          link.click();
                          document.body.removeChild(link);
                        }}
                        className="flex-1 px-6 py-4.5 bg-slate-900 hover:bg-slate-800 text-white rounded-2xl text-[10px] font-black uppercase tracking-[0.2em] transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg active:scale-95"
                      >
                        <Calendar className="w-4 h-4" /> Download ICS Calendar File
                      </button>
                      
                      <button
                        onClick={() => {
                          setShowInviteModal(false);
                          setInviteResult(null);
                          setEditingVisit(null);
                        }}
                        className="flex-1 px-6 py-4.5 bg-slate-105 hover:bg-slate-200 text-slate-900 rounded-2xl text-[10px] font-black uppercase tracking-[0.2em] transition-all flex items-center justify-center cursor-pointer active:scale-95 border border-slate-200 shadow-sm"
                      >
                        Close Window
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handlePreRegister} className="space-y-6">
                    <div className="flex justify-between items-center border-b border-slate-100 pb-4">
                      <h3 className="text-lg font-black uppercase text-slate-900 tracking-tight">
                        {editingVisit ? "Update Guest Credentials" : "Guest Credentials"}
                      </h3>
                      <button 
                         type="button" 
                         onClick={() => {
                           setShowInviteModal(false);
                           setEditingVisit(null);
                         }}
                         className="p-1.5 bg-slate-50 hover:bg-slate-100 text-slate-450 hover:text-slate-600 rounded-xl transition-colors cursor-pointer"
                      >
                         <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-6 items-start">
                      {/* Left Side: Photo selector */}
                      <div className="w-full sm:w-36 shrink-0 flex flex-col items-center gap-3">
                        <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block text-center">Guest Photo</label>
                        <div className="relative group w-28 h-36">
                          {preRegisterPhoto ? (
                            <img src={preRegisterPhoto} className="w-full h-full object-cover rounded-2xl border-2 border-slate-200 shadow-sm" alt="Guest" />
                          ) : (
                            <div className="w-full h-full bg-slate-50 border-2 border-dashed border-slate-200 rounded-2xl flex flex-col items-center justify-center text-slate-300 gap-1 select-none">
                              <User className="w-8 h-8 text-slate-300" />
                              <span className="text-[8px] font-bold text-slate-400 uppercase tracking-wider">No Photo</span>
                            </div>
                          )}
                          <div className="absolute inset-0 bg-slate-900/0 group-hover:bg-slate-950/40 rounded-2xl transition-all flex items-center justify-center opacity-0 group-hover:opacity-100 gap-1.5">
                             <label className="bg-blue-600 hover:bg-blue-500 text-white p-2 rounded-xl cursor-pointer hover:scale-105 transition-all">
                                <Upload className="w-3.5 h-3.5" />
                                <input type="file" accept="image/*" className="hidden" onChange={(e) => {
                                   const file = e.target.files?.[0];
                                   if (file) {
                                      const reader = new FileReader();
                                      reader.onloadend = () => setPreRegisterPhoto(reader.result as string);
                                      reader.readAsDataURL(file);
                                   }
                                }} />
                             </label>
                             {preRegisterPhoto && (
                               <button 
                                 type="button" 
                                 onClick={() => setPreRegisterPhoto(null)} 
                                 className="bg-rose-600 hover:bg-rose-500 text-white p-2 rounded-xl hover:scale-105 transition-all cursor-pointer"
                               >
                                 <X className="w-3.5 h-3.5" />
                               </button>
                             )}
                          </div>
                        </div>
                        <label className="bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-605 px-3 py-1.5 rounded-xl text-[9px] font-black uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-colors">
                          <Upload className="w-3 h-3" /> Select Image
                          <input type="file" accept="image/*" className="hidden" onChange={(e) => {
                             const file = e.target.files?.[0];
                             if (file) {
                                const reader = new FileReader();
                                reader.onloadend = () => setPreRegisterPhoto(reader.result as string);
                                reader.readAsDataURL(file);
                             }
                          }} />
                        </label>
                      </div>

                      {/* Right Side: Inputs */}
                      <div className="flex-1 space-y-4 w-full">
                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-2">
                            <label className="text-[10px] font-black text-slate-450 uppercase tracking-widest block font-bold">First Name *</label>
                            <input
                              type="text"
                              required
                              value={inviteForm.firstName}
                              onChange={(e) => setInviteForm({...inviteForm, firstName: e.target.value})}
                              className="w-full bg-slate-50 border border-slate-205 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 rounded-xl px-4 py-3 text-xs font-semibold text-slate-800 transition-all placeholder:text-slate-305"
                              placeholder="John"
                            />
                          </div>
                          <div className="space-y-2">
                            <label className="text-[10px] font-black text-slate-450 uppercase tracking-widest block font-bold">Last Name *</label>
                            <input
                              type="text"
                              required
                              value={inviteForm.lastName}
                              onChange={(e) => setInviteForm({...inviteForm, lastName: e.target.value})}
                              className="w-full bg-slate-50 border border-slate-205 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 rounded-xl px-4 py-3 text-xs font-semibold text-slate-800 transition-all placeholder:text-slate-305"
                              placeholder="Doe"
                            />
                          </div>
                        </div>

                        <div className="space-y-2">
                          <label className="text-[10px] font-black text-slate-450 uppercase tracking-widest block font-bold">Guest Email Address *</label>
                          <input
                            type="email"
                            required
                            value={inviteForm.email}
                            onChange={(e) => setInviteForm({...inviteForm, email: e.target.value})}
                            className="w-full bg-slate-50 border border-slate-205 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 rounded-xl px-4 py-3 text-xs font-semibold text-slate-800 transition-all placeholder:text-slate-305"
                            placeholder="guest@mail.com"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <label className="text-[10px] font-black text-slate-450 uppercase tracking-widest block font-bold">Organization / Company</label>
                        <input
                          type="text"
                          value={inviteForm.org}
                          onChange={(e) => setInviteForm({...inviteForm, org: e.target.value})}
                          className="w-full bg-slate-50 border border-slate-205 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 rounded-xl px-4 py-3 text-xs font-semibold text-slate-800 transition-all placeholder:text-slate-305"
                          placeholder="Alphabet Inc."
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-black text-slate-450 uppercase tracking-widest block font-bold">Phone Number</label>
                        <input
                          type="tel"
                          value={inviteForm.phone}
                          onChange={(e) => setInviteForm({...inviteForm, phone: e.target.value})}
                          className="w-full bg-slate-50 border border-slate-205 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 rounded-xl px-4 py-3 text-xs font-semibold text-slate-800 transition-all placeholder:text-slate-305"
                          placeholder="+1 (555) 0124"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <label className="text-[10px] font-black text-slate-455 uppercase tracking-widest block font-bold font-bold">Schedule Arrival *</label>
                        <input
                          type="datetime-local"
                          required
                          value={inviteForm.arrivalTime}
                          onChange={(e) => setInviteForm({...inviteForm, arrivalTime: e.target.value})}
                          className="w-full bg-slate-50 border border-slate-205 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 rounded-xl px-4 py-3 text-xs font-semibold text-slate-800 transition-all placeholder:text-slate-305"
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-black text-slate-455 uppercase tracking-widest block font-bold">Objective / Purpose</label>
                        <input
                          type="text"
                          value={inviteForm.purpose}
                          onChange={(e) => setInviteForm({...inviteForm, purpose: e.target.value})}
                          className="w-full bg-slate-50 border border-slate-205 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 rounded-xl px-4 py-3 text-xs font-semibold text-slate-800 transition-all placeholder:text-slate-305"
                          placeholder="Strategic Alignments"
                        />
                      </div>
                    </div>

                    <div className="pt-4 flex gap-4">
                      <button
                        type="button"
                        onClick={() => {
                          setShowInviteModal(false);
                          setEditingVisit(null);
                        }}
                        className="flex-1 px-6 py-3 bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer hover:bg-slate-200"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={sendingInvite}
                        className="flex-1 px-6 py-3 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer shadow-lg shadow-blue-500/10 flex items-center justify-center gap-2"
                      >
                        {sendingInvite 
                          ? (editingVisit ? "Updating..." : "Authorising...") 
                          : (editingVisit ? "Save & Update Invitation" : "Issue & Send Invitation")
                        }
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
