import { useState, useEffect } from 'react';
import { collection, query, getDocs, updateDoc, doc, deleteDoc, addDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { UserProfile, Visit } from '../types';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { Users, Trash2, ShieldCheck, Activity, Search, Upload, FileSpreadsheet, Download, FileText, CheckCircle2, Printer, AlertTriangle } from 'lucide-react';
import { cn, generatePNR } from '../lib/utils';

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8'];

export default function AdminModule() {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<'directory' | 'bulk' | 'compliance'>('directory');

  // CSV Mass Upload State
  const [parsedGuests, setParsedGuests] = useState<any[]>([]);
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState(0);
  const [importSuccess, setImportSuccess] = useState<number | null>(null);

  // Search filter
  const [searchText, setSearchText] = useState('');
  const [complianceSearch, setComplianceSearch] = useState('');

  // Checklist for roll-calls
  const [rollCallChecked, setRollCallChecked] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      // Fetch Users
      const userSnap = await getDocs(collection(db, 'users'));
      const userList = userSnap.docs.map(d => d.data() as UserProfile);
      setUsers(userList);
      
      // Fetch Visits (History)
      const visitSnap = await getDocs(collection(db, 'visits'));
      const visitList = visitSnap.docs.map(d => ({ id: d.id, ...d.data() } as Visit));
      setVisits(visitList);
      
      // Calculate role breakdown for chart
      const roles = userList.reduce((acc: any, curr) => {
        acc[curr.role] = (acc[curr.role] || 0) + 1;
        return acc;
      }, {});
      
      setStats(Object.keys(roles).map(role => ({ name: role.toUpperCase(), value: roles[role] })));
      setLoading(false);
    };
    fetchData();
  }, []);

  // CSV Template Downloader
  const downloadCSVTemplate = () => {
    const headers = "firstName,lastName,guestEmail,organization,purpose,arrivalTime\n";
    const row1 = "Alex,Smith,alex.smith@example.com,Global Ventures,Annual Conference,2026-10-12T09:00:00\n";
    const row2 = "Taylor,Vance,taylor.v@hightech.com,Vance Labs,Q4 Alignment,2026-10-12T13:30:00\n";
    const blob = new Blob([headers + row1 + row2], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "bulk_guest_template.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // CSV Drag-and-drop file processing
  const handleCSVUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      if (!text) return;

      const lines = text.split(/\r?\n/).map(l => l.trim());
      if (lines.length === 0 || !lines[0]) {
        alert("The parsed file is empty.");
        return;
      }

      // Try reading headers
      const headers = lines[0].split(',').map(h => h.trim().replace(/^["']|["']$/g, ''));
      const list: any[] = [];

      for (let i = 1; i < lines.length; i++) {
        if (!lines[i]) continue;
        const line = lines[i];
        
        // Match quoted strings or commas
        const regex = /(".*?"|[^",\s]+)(?=\s*,|\s*$)/g;
        let matches: string[] | null = line.match(regex);
        if (!matches) {
          matches = line.split(',');
        }
        
        const guest: any = {};
        headers.forEach((h, idx) => {
          let value = matches?.[idx] || '';
          value = value.trim().replace(/^["']|["']$/g, '');
          guest[h] = value;
        });

        if (guest.firstName && guest.guestEmail) {
          list.push({
            firstName: guest.firstName || '',
            lastName: guest.lastName || '',
            guestEmail: guest.guestEmail || '',
            organization: guest.organization || 'Independent',
            purpose: guest.purpose || 'Conference Event Attendee',
            arrivalTime: guest.arrivalTime || new Date().toISOString()
          });
        }
      }

      if (list.length === 0) {
        alert("No valid records found. Make sure headers contain 'firstName' and 'guestEmail'.");
      } else {
        setParsedGuests(list);
        setImportSuccess(null);
      }
    };
    reader.readAsText(file);
  };

  // Loops and inserts guests into backend firestore
  const handleImportGuests = async () => {
    if (parsedGuests.length === 0) return;
    setImporting(true);
    setImportProgress(0);
    setImportSuccess(null);

    let count = 0;
    for (let i = 0; i < parsedGuests.length; i++) {
      try {
        const guest = parsedGuests[i];
        const pnr = generatePNR();

        const newVisit = {
          visitorId: `bulk-${pnr}-${Date.now()}`,
          visitorName: `${guest.firstName} ${guest.lastName}`,
          firstName: guest.firstName,
          lastName: guest.lastName,
          visitorPhone: '',
          visitorEmail: guest.guestEmail.toLowerCase().trim(),
          organizationName: guest.organization,
          visitorType: 'Client',
          pnr: pnr,
          employeeToMeet: 'Executive Event Board',
          department: 'Administration',
          officialEmail: 'admin@gatekeeper.com',
          officialPhone: '',
          purpose: guest.purpose,
          arrivalDateTime: guest.arrivalTime,
          departureDateTime: new Date(new Date(guest.arrivalTime).getTime() + 8 * 60 * 60 * 1000).toISOString(),
          accommodationRequired: false,
          conveyanceRequired: false,
          hostId: 'system-bulk-upload',
          hostEmail: 'admin@gatekeeper.com',
          status: 'approved', // Pre-approved in mass upload!
          photoURL: '',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };

        await addDoc(collection(db, 'visits'), newVisit);
        count++;
        setImportProgress(Math.round(((i + 1) / parsedGuests.length) * 100));
      } catch (err) {
        console.error("Bulk upload line failure:", err);
      }
    }

    setImportSuccess(count);
    setParsedGuests([]);
    setImporting(false);
    
    // Refresh admin list so regulatory matches are up to date
    const visitSnap = await getDocs(collection(db, 'visits'));
    setVisits(visitSnap.docs.map(d => ({ id: d.id, ...d.data() } as Visit)));
  };

  // Regulatory Compliance: Evacuation Roster Downloader (.csv)
  const downloadEvacuationRoster = () => {
    const activeCheckedIn = visits.filter(v => v.status === 'checked-in');
    
    const headers = "PNR,Visitor Name,Guest Email,Organization,Host Board,Check In Timestamp,Emergency Checklist\n";
    const bodyRows = activeCheckedIn.map(v => {
      const checkInLog = v.updatedAt ? new Date(v.updatedAt).toLocaleString() : 'N/A';
      return `"${v.pnr}","${v.visitorName}","${v.visitorEmail}","${v.organizationName || 'N/A'}","${v.employeeToMeet}","${checkInLog}","[ ] UNVERIFIED / [ ] ASSEMBLED"`;
    }).join("\n");

    const blob = new Blob([headers + bodyRows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `evacuation_muster_roster_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Regulatory Compliance: Historical Audit Download
  const downloadHistoricalAuditCSV = () => {
    const headers = "Visit ID,PNR,Visitor Name,Guest Email,Organization,Objective / Purpose,Host Employee,Final Clearance Status,Logged Time\n";
    const bodyRows = visits.map(v => {
      const loggedTime = v.updatedAt || v.createdAt ? new Date(v.updatedAt || v.createdAt || '').toLocaleString() : 'N/A';
      return `"${v.id}","${v.pnr}","${v.visitorName}","${v.visitorEmail}","${v.organizationName || 'N/A'}","${v.purpose || 'N/A'}","${v.employeeToMeet}","${v.status.toUpperCase()}","${loggedTime}"`;
    }).join("\n");

    const blob = new Blob([headers + bodyRows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `security_gate_historical_ledger_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const changeRole = async (userId: string, newRole: string) => {
    try {
      await updateDoc(doc(db, 'users', userId), { role: newRole });
      setUsers(users.map(u => u.uid === userId ? { ...u, role: newRole as any } : u));
    } catch (err) {
      alert("Permission Denied: Only Admins can change roles.");
    }
  };

  const deleteUserProfile = async (userId: string) => {
    if (!confirm("Delete this user? This cannot be undone.")) return;
    try {
      await deleteDoc(doc(db, 'users', userId));
      setUsers(users.filter(u => u.uid !== userId));
    } catch (err) {
      alert("Action failed.");
    }
  };

  const getStatusColor = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'approved': return 'bg-emerald-50 text-emerald-600 border border-emerald-100';
      case 'rejected': return 'bg-rose-50 text-rose-600 border border-rose-100';
      case 'pending': return 'bg-amber-50 text-amber-600 border border-amber-100';
      default: return 'bg-slate-50 text-slate-600 border border-slate-100';
    }
  };

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-6 md:space-y-8 min-h-screen">
      <div className="mb-6 md:mb-10 flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <h1 className="text-3xl md:text-4xl font-black tracking-tight text-slate-900 uppercase">System Hub</h1>
          <div className="flex items-center gap-2 mt-1">
            <span className="w-2.5 h-2.5 bg-blue-600 rounded-full animate-pulse" />
            <p className="text-xs md:text-sm text-slate-500 font-bold uppercase tracking-widest font-sans">Corporate gatekeeper central hub</p>
          </div>
        </div>

        {/* Dynamic Tab Switchers */}
        <div className="flex bg-slate-50 border border-slate-100 p-1.5 rounded-2xl items-center gap-1 w-full md:w-auto overflow-x-auto whitespace-nowrap scrollbar-hide shadow-sm shadow-slate-100/50">
          <button
            onClick={() => setActiveTab('directory')}
            className={cn(
              "px-5 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-[0.12em] transition-all cursor-pointer",
              activeTab === 'directory' ? "bg-white text-slate-900 shadow-sm border border-slate-200" : "text-slate-400 hover:text-slate-650"
            )}
          >
            System Core
          </button>
          <button
            onClick={() => setActiveTab('bulk')}
            className={cn(
              "px-5 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-[0.12em] transition-all cursor-pointer flex items-center gap-2",
              activeTab === 'bulk' ? "bg-white text-blue-600 shadow-sm border border-slate-200" : "text-slate-400 hover:text-blue-600"
            )}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" /> Guest Bulk Upload (CSV)
          </button>
          <button
            onClick={() => setActiveTab('compliance')}
            className={cn(
              "px-5 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-[0.12em] transition-all cursor-pointer flex items-center gap-2",
              activeTab === 'compliance' ? "bg-white text-red-650 shadow-sm border border-slate-205" : "text-slate-400 hover:text-red-650"
            )}
          >
            <ShieldCheck className="w-3.5 h-3.5 text-red-500" /> Regulatory Compliance
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-32 text-center">
          <Activity className="w-10 h-10 text-blue-500 animate-spin mx-auto mb-4" />
          <p className="text-xs font-black uppercase tracking-widest text-slate-400">Loading system metrics...</p>
        </div>
      ) : (
        <>
          {/* Tab 1: System Directory Dashboard */}
          {activeTab === 'directory' && (
            <>
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 md:gap-8 animate-fade-in">
                 {/* Analytics */}
                 <div className="lg:col-span-1 bg-white p-6 md:p-8 rounded-[2rem] border border-slate-200 shadow-sm h-fit">
                    <div className="flex items-center gap-3 mb-8">
                      <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center text-blue-600 border border-blue-100">
                        <Activity className="w-5 h-5" />
                      </div>
                      <h2 className="text-lg font-black text-slate-900 uppercase tracking-tight">Distribution</h2>
                    </div>
                    <div className="h-64 md:h-80">
                       <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={stats} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
                             <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                             <XAxis dataKey="name" fontSize={10} axisLine={false} tickLine={false} tick={{ fill: '#94A3B8', fontWeight: '900' }} />
                             <YAxis axisLine={false} tickLine={false} fontSize={10} tick={{ fill: '#94A3B8', fontWeight: 'medium' }} />
                             <Tooltip 
                                cursor={{ fill: '#f8fafc' }}
                                contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 20px 25px -5px rgb(0 0 0 / 0.1)', padding: '12px' }}
                                itemStyle={{ fontSize: '11px', fontWeight: '900', textTransform: 'uppercase' }}
                             />
                             <Bar dataKey="value" radius={[8, 8, 0, 0]} barSize={40}>
                                {stats.map((entry, index) => (
                                   <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                ))}
                             </Bar>
                          </BarChart>
                       </ResponsiveContainer>
                    </div>
                 </div>

                 {/* User Management */}
                 <div className="lg:col-span-2 bg-white rounded-[2rem] border border-slate-200 shadow-sm overflow-hidden flex flex-col justify-between">
                    <div>
                      <div className="p-6 md:p-8 border-b border-slate-100 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6">
                         <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-indigo-50 rounded-xl flex items-center justify-center text-indigo-600 border border-indigo-100 font-bold">
                              <Users className="w-5 h-5" />
                            </div>
                            <h2 className="text-lg font-black text-slate-900 uppercase tracking-tight font-sans">Access Directory</h2>
                         </div>
                         <div className="relative w-full sm:w-auto overflow-hidden">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                            <input 
                              className="w-full sm:w-64 bg-slate-50 border border-slate-200 rounded-2xl pl-11 pr-4 py-3 text-[10px] font-black uppercase tracking-widest focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all placeholder:text-slate-300" 
                              placeholder="Find internal subject..." 
                              value={searchText}
                              onChange={(e) => setSearchText(e.target.value)}
                            />
                         </div>
                      </div>
                      
                      {/* Desktop Table View */}
                      <div className="hidden md:block overflow-x-auto">
                         <table className="w-full text-left font-sans">
                            <thead className="bg-slate-50 text-[10px] text-slate-400 uppercase tracking-widest font-black border-b border-slate-100">
                               <tr>
                                  <th className="py-5 px-8">Subject Identity</th>
                                  <th className="py-5 px-8">Security Group</th>
                                  <th className="py-5 px-8 text-right">Ops</th>
                               </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-105 text-sm">
                               {users.filter(u => !searchText || u.displayName?.toLowerCase().includes(searchText.toLowerCase()) || u.email?.toLowerCase().includes(searchText.toLowerCase())).map(u => (
                                  <tr key={u.uid} className="hover:bg-slate-50/50 transition-colors group">
                                     <td className="py-6 px-8">
                                        <div className="flex items-center gap-4">
                                           <img src={u.photoURL} alt="" className="w-12 h-12 rounded-2xl bg-slate-100 border border-slate-200 shadow-sm object-cover" referrerPolicy="no-referrer" />
                                           <div className="min-w-0">
                                              <p className="font-black text-slate-900 leading-tight truncate">{u.displayName}</p>
                                              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-tight mt-0.5 truncate">{u.email}</p>
                                           </div>
                                        </div>
                                     </td>
                                     <td className="py-6 px-8">
                                        <select 
                                          value={u.role} 
                                          onChange={(e) => changeRole(u.uid, e.target.value)}
                                          className="bg-white border border-slate-200 text-[10px] px-4 py-2 rounded-xl font-black uppercase tracking-widest text-slate-705 focus:outline-none focus:ring-4 focus:ring-blue-500/10 hover:border-blue-500 transition-all cursor-pointer shadow-sm font-bold"
                                        >
                                           <option value="visitor">Visitor</option>
                                           <option value="host">Host</option>
                                           <option value="planner">Planner</option>
                                           <option value="security">Security</option>
                                           <option value="admin">Admin</option>
                                        </select>
                                     </td>
                                     <td className="py-6 px-8 text-right">
                                        <button 
                                          onClick={() => deleteUserProfile(u.uid)}
                                          className="text-rose-505 hover:bg-rose-50 px-4 py-2 rounded-xl transition-all font-black text-[10px] uppercase tracking-[0.15em] border border-transparent hover:border-rose-100 active:scale-95 cursor-pointer font-bold"
                                        >
                                          Revoke
                                        </button>
                                     </td>
                                  </tr>
                               ))}
                               {users.length === 0 && (
                                  <tr>
                                    <td colSpan={3} className="py-20 text-center text-slate-300 font-black uppercase tracking-widest italic opacity-40">No user records detected</td>
                                  </tr>
                               )}
                            </tbody>
                         </table>
                      </div>

                      {/* Mobile User Cards */}
                      <div className="md:hidden divide-y divide-slate-100">
                        {users.filter(u => !searchText || u.displayName?.toLowerCase().includes(searchText.toLowerCase()) || u.email?.toLowerCase().includes(searchText.toLowerCase())).map(u => (
                          <div key={u.uid} className="p-6 space-y-5">
                            <div className="flex items-center gap-4">
                              <img src={u.photoURL} alt="" className="w-14 h-14 rounded-[1.25rem] border border-slate-200 shadow-sm object-cover" referrerPolicy="no-referrer" />
                              <div className="min-w-0 flex-1">
                                <p className="font-black text-slate-900 truncate leading-tight">{u.displayName}</p>
                                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-tight mt-1 truncate">{u.email}</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-3 pt-2">
                              <div className="flex-1">
                                <select 
                                  value={u.role} 
                                  onChange={(e) => changeRole(u.uid, e.target.value)}
                                  className="w-full bg-slate-55 border border-slate-200 text-[10px] px-4 py-3 rounded-xl font-black uppercase tracking-widest text-slate-900 focus:ring-2 focus:ring-blue-500/20 font-bold font-sans"
                                >
                                   <option value="visitor">Visitor</option>
                                   <option value="host">Host</option>
                                   <option value="planner">Planner</option>
                                   <option value="security">Security</option>
                                   <option value="admin">Admin</option>
                                </select>
                              </div>
                              <button 
                                onClick={() => deleteUserProfile(u.uid)}
                                className="w-12 h-12 flex items-center justify-center bg-rose-50 text-rose-500 rounded-xl border border-rose-100 overflow-hidden active:scale-90 transition-transform cursor-pointer"
                              >
                                <Trash2 className="w-5 h-5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                 </div>
              </div>

              {/* Global Visit History */}
              <div className="bg-white rounded-[2.5rem] border border-slate-200 shadow-sm overflow-hidden mt-8 animate-fade-in">
                 <div className="p-6 md:p-8 border-b border-slate-105 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center text-blue-600 border border-blue-100">
                         <Activity className="w-5 h-5" />
                      </div>
                      <h2 className="text-lg font-black text-slate-900 uppercase tracking-tight font-sans">System clearance transactions</h2>
                    </div>
                    <button 
                      onClick={downloadHistoricalAuditCSV}
                      className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center gap-2 transition-transform active:scale-95 cursor-pointer shadow-md font-sans"
                    >
                      <Download className="w-3.5 h-3.5 text-white" /> Export Ledgers
                    </button>
                 </div>
                 
                 {/* Desktop Table View */}
                 <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left font-sans">
                       <thead className="bg-slate-50 text-[10px] text-slate-400 font-black uppercase tracking-widest border-b border-slate-100">
                          <tr>
                             <th className="px-8 py-5">Subject Instance</th>
                             <th className="px-8 py-5">Access PNR</th>
                             <th className="px-8 py-5">Host Endpoint</th>
                             <th className="px-8 py-5">Transmission Status</th>
                          </tr>
                       </thead>
                       <tbody className="divide-y divide-slate-105 text-sm">
                          {visits.map(v => (
                             <tr key={v.id} className="hover:bg-slate-50/50 transition-colors">
                                <td className="px-8 py-6">
                                   <p className="font-black text-slate-900 leading-tight truncate max-w-[200px]">{v.visitorName}</p>
                                   <p className="text-[10px] text-slate-400 font-bold uppercase tracking-tight mt-0.5">{v.visitorEmail}</p>
                                </td>
                                <td className="px-8 py-6 uppercase">
                                   <code className="text-xs bg-slate-50 border border-slate-100 px-3 py-1.5 rounded-lg font-black text-blue-600 tracking-tighter shadow-sm">{v.pnr}</code>
                                </td>
                                <td className="px-8 py-6">
                                   <p className="text-[10px] font-black text-slate-500 uppercase tracking-tight truncate max-w-[150px]">{v.hostEmail}</p>
                                </td>
                                <td className="px-8 py-6">
                                   <span className={cn(
                                      "text-[9px] font-black uppercase tracking-[0.1em] px-3 py-1.5 rounded-full inline-block",
                                      getStatusColor(v.status)
                                   )}>
                                      {v.status}
                                   </span>
                                </td>
                             </tr>
                          ))}
                          {visits.length === 0 && (
                             <tr>
                                <td colSpan={4} className="py-32 text-center">
                                   <div className="w-16 h-16 bg-slate-50 rounded-2xl flex items-center justify-center mx-auto mb-6 text-slate-205 border border-slate-100">
                                      <Activity className="w-8 h-8 font-mono text-slate-300" />
                                   </div>
                                   <p className="text-slate-300 text-[10px] font-black uppercase tracking-[0.2em] italic">No active logs registered in the system</p>
                                </td>
                             </tr>
                          )}
                       </tbody>
                    </table>
                 </div>
              </div>
            </>
          )}

          {/* Tab 2: Bulk CSV Upload Generator */}
          {activeTab === 'bulk' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 md:gap-8 animate-fade-in">
              {/* Card 1: Upload Panel */}
              <div className="lg:col-span-12 xl:col-span-5 bg-white p-8 md:p-10 rounded-[2.5rem] border border-slate-200 shadow-sm flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-3.5 mb-6">
                    <div className="w-11 h-11 bg-blue-50 rounded-2xl flex items-center justify-center text-blue-600 border border-blue-105">
                      <Upload className="w-5 h-5 text-blue-605" />
                    </div>
                    <div>
                      <h2 className="text-lg font-black text-slate-900 uppercase tracking-tight leading-none leading-none font-sans">Importer Panel</h2>
                      <p className="text-[10px] text-slate-455 font-bold uppercase tracking-wider mt-1.5 font-sans">Load spreadsheets to compile tokens</p>
                    </div>
                  </div>

                  <p className="text-xs text-slate-500 leading-relaxed mb-6 font-medium font-sans">
                    Upload a comma-separated database containing client listings. Secure randomly generated credentials will be compiled, pre-approved, and distributed for conferences on submission.
                  </p>

                  {/* Drag and Drop Region */}
                  <div className="relative border-2 border-dashed border-slate-205 hover:border-blue-400 rounded-3xl p-8 text-center bg-slate-50/50 hover:bg-slate-50 transition-all cursor-pointer group">
                    <input 
                      type="file" 
                      accept=".csv" 
                      onChange={handleCSVUpload} 
                      className="absolute inset-0 opacity-0 cursor-pointer text-[0px] w-full h-full" 
                    />
                    <FileSpreadsheet className="w-14 h-14 text-slate-300 group-hover:text-blue-500 transition-colors mx-auto mb-4" />
                    <p className="text-xs font-black text-slate-850 uppercase tracking-widest mt-2 font-sans">Choose CSV database file</p>
                    <p className="text-[9px] text-slate-400 font-semibold tracking-wide mt-1 font-sans">supports standard columns (firstName, lastName, guestEmail...)</p>
                  </div>
                </div>

                {/* Exporter Helpers */}
                <div className="mt-8 pt-8 border-t border-slate-100 flex items-center justify-between gap-4 font-sans">
                  <div>
                    <h4 className="text-[9px] font-black text-slate-400 uppercase tracking-widest block leading-none">Download Sample Template</h4>
                    <p className="text-[10px] text-slate-450 font-semibold tracking-wide mt-1 leading-none">Review standard format</p>
                  </div>
                  <button 
                    onClick={downloadCSVTemplate}
                    className="p-3.5 bg-slate-100 hover:bg-slate-200 text-slate-850 rounded-2xl flex items-center gap-2 text-[10px] font-black uppercase tracking-widest border border-slate-200 cursor-pointer transition-transform active:scale-95 shadow-sm"
                  >
                    <Download className="w-4 h-4 text-slate-600" /> Template CSV
                  </button>
                </div>
              </div>

              {/* Card 2: Parser Summary Table */}
              <div className="lg:col-span-12 xl:col-span-7 bg-white rounded-[2.5rem] border border-slate-200 shadow-sm overflow-hidden flex flex-col justify-between min-h-[450px]">
                <div>
                  <div className="p-6 md:p-8 border-b border-slate-105 flex items-center justify-between font-sans">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-indigo-50 rounded-xl flex items-center justify-center text-indigo-600 border border-indigo-100 font-bold animate-pulse">
                        <Users className="w-5 h-5" />
                      </div>
                      <h2 className="text-lg font-black text-slate-905 uppercase tracking-tight">Parser Queue (Review)</h2>
                    </div>
                    {parsedGuests.length > 0 && (
                      <span className="bg-blue-50 text-blue-600 border border-blue-100 text-[10px] font-black uppercase px-3.5 py-1.5 rounded-full tracking-wider font-semibold font-sans">
                        {parsedGuests.length} subjects loaded
                      </span>
                    )}
                  </div>

                  {importing ? (
                    <div className="p-16 text-center space-y-4 font-sans">
                      <div className="w-14 h-14 bg-blue-50 rounded-full flex items-center justify-center border border-blue-105 mx-auto animate-spin">
                        <Activity className="w-6 h-6 text-blue-650" />
                      </div>
                      <h3 className="text-lg font-black uppercase tracking-wider text-slate-800">Processing Bulk Requests</h3>
                      <p className="text-xs text-slate-450 font-bold uppercase tracking-widest">Compiling dynamic prechecks and saving tokens: {importProgress}%</p>
                      
                      {/* Visual Progress Bar */}
                      <div className="w-full max-w-md bg-slate-100 h-2.5 rounded-full overflow-hidden mx-auto border border-slate-200/80">
                        <div className="bg-blue-600 h-full transition-all duration-300" style={{ width: `${importProgress}%` }} />
                      </div>
                    </div>
                  ) : importSuccess !== null ? (
                    <div className="p-16 text-center space-y-6 font-sans">
                      <div className="w-16 h-16 bg-emerald-50 rounded-full flex items-center justify-center mx-auto border border-emerald-105 shadow-xl shadow-emerald-500/5 mt-6 animate-pulse">
                        <CheckCircle2 className="w-8 h-8 text-emerald-650" />
                      </div>
                      <div>
                        <h3 className="text-2xl font-black uppercase tracking-tight text-slate-930 leading-none">Clearance Mass Complete</h3>
                        <p className="text-[10px] text-slate-455 font-black uppercase tracking-widest mt-2">Successfully inserted {importSuccess} prechecks into active gatekeeper registry</p>
                      </div>
                      <button
                        onClick={() => setImportSuccess(null)}
                        className="px-6 py-3.5 bg-slate-900 hover:bg-slate-800 text-white font-black text-[10px] uppercase tracking-widest rounded-xl transition-all shadow-sm cursor-pointer"
                      >
                        Load Another File
                      </button>
                    </div>
                  ) : parsedGuests.length > 0 ? (
                    <div className="overflow-y-auto max-h-[350px]">
                      <table className="w-full text-left font-sans">
                        <thead className="bg-slate-50 text-[10px] text-slate-400 font-black uppercase tracking-widest border-b border-slate-100">
                          <tr>
                            <th className="px-6 py-4">Guest Info</th>
                            <th className="px-6 py-4">Organization</th>
                            <th className="px-6 py-4">Objective Purpose</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-105 text-xs">
                          {parsedGuests.map((g, idx) => (
                            <tr key={idx} className="hover:bg-slate-50/50">
                              <td className="px-6 py-4.5">
                                <p className="font-black text-slate-850">{g.firstName} {g.lastName}</p>
                                <p className="text-[10px] text-slate-400 font-bold font-mono uppercase tracking-tight mt-0.5">{g.guestEmail}</p>
                              </td>
                              <td className="px-6 py-4.5 font-bold text-slate-655">{g.organization}</td>
                              <td className="px-6 py-4.5 font-bold text-slate-655 italic">"{g.purpose}"</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="p-24 text-center text-slate-300 font-black uppercase tracking-[0.2em] italic opacity-40 flex flex-col items-center font-sans">
                      <FileSpreadsheet className="w-12 h-12 mb-4 text-slate-205" />
                      No file imported yet
                    </div>
                  )}
                </div>

                {parsedGuests.length > 0 && !importing && importSuccess === null && (
                  <div className="p-6 md:p-8 border-t border-slate-100 bg-slate-50 flex flex-col sm:flex-row justify-between items-center gap-4">
                    <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest font-sans">Compiling approved visitation permits</p>
                    <button
                      onClick={handleImportGuests}
                      className="px-8 py-4 bg-blue-600 hover:bg-blue-700 text-white font-black text-[10px] uppercase tracking-widest rounded-2xl transition-all shadow-lg shadow-blue-500/10 cursor-pointer active:scale-95 flex items-center gap-2 w-full sm:w-auto justify-center font-sans font-bold"
                    >
                      <CheckCircle2 className="w-4 h-4 text-white animate-bounce" /> Issue and Approve {parsedGuests.length} Passes
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Tab 3: Regulatory Audits and Compliance */}
          {activeTab === 'compliance' && (
            <div className="space-y-6 md:space-y-8 animate-fade-in text-slate-800 font-sans">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                <div className="bg-red-50/70 border border-red-105 rounded-[2rem] p-6 shrink-0 shadow-sm relative overflow-hidden flex items-center gap-5">
                  <div className="absolute top-0 right-0 -mr-8 -mt-8 w-24 h-24 bg-red-100/20 rounded-full blur-xl" />
                  <div className="w-12 h-12 bg-red-650 text-white rounded-2xl flex items-center justify-center shadow-md animate-pulse shrink-0">
                     <AlertTriangle className="w-6 h-6 text-white" />
                  </div>
                  <div>
                    <h3 className="text-3xl font-black text-red-900 leading-none">{visits.filter(v => v.status === 'checked-in').length}</h3>
                    <p className="text-[9px] font-black text-red-500 uppercase tracking-widest mt-2 block leading-snug">Active Gate Presence (Current Inside)</p>
                  </div>
                </div>

                <div className="bg-white border border-slate-205 rounded-[2rem] p-6 shadow-sm relative overflow-hidden flex items-center gap-5">
                  <div className="w-12 h-12 bg-blue-50 text-blue-605 rounded-2xl flex items-center justify-center border border-blue-105 shrink-0">
                     <FileText className="w-5 h-5 text-blue-600 animate-pulse" />
                  </div>
                  <div>
                    <h3 className="text-3xl font-black text-slate-850 leading-none">{visits.length}</h3>
                    <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mt-2 block leading-snug">Total clearance logs registered</p>
                  </div>
                </div>

                <div className="bg-emerald-50/70 border border-emerald-100 rounded-[2rem] p-6 shadow-sm relative overflow-hidden flex items-center gap-5">
                  <div className="w-12 h-12 bg-emerald-600 text-white rounded-2xl flex items-center justify-center shadow-sm shrink-0">
                     <ShieldCheck className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <h3 className="text-3xl font-black text-emerald-950 leading-none">{visits.filter(v => v.status === 'checked-out').length}</h3>
                    <p className="text-[9px] font-black text-emerald-600 uppercase tracking-widest mt-2 block leading-snug">Checked-Out (Cleared Exit Flow)</p>
                  </div>
                </div>
              </div>

              {/* Compliance list view */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 md:gap-8">
                {/* Emergency Muster Table */}
                <div className="lg:col-span-12 xl:col-span-7 bg-white p-6 md:p-8 rounded-[2.5rem] border border-slate-202 shadow-sm overflow-hidden flex flex-col justify-between">
                  <div>
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center border-b border-slate-100 pb-6 gap-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-red-50 rounded-xl flex items-center justify-center text-red-600 border border-red-105 font-bold">
                          <AlertTriangle className="w-5 h-5 text-red-650" />
                        </div>
                        <div>
                          <h2 className="text-lg font-black text-slate-900 uppercase tracking-tight leading-none leading-none">Emergency Muster roll</h2>
                          <p className="text-[10px] text-red-500 font-bold uppercase tracking-wider mt-1.5 animate-pulse">Evacuation assembly roll-call registry</p>
                        </div>
                      </div>
                      <button
                        onClick={downloadEvacuationRoster}
                        disabled={visits.filter(v => v.status === 'checked-in').length === 0}
                        className="px-5 py-3 bg-red-605 hover:bg-red-700 text-white rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center gap-2 transition-transform active:scale-95 cursor-pointer shadow-md hover:scale-[1.01]"
                      >
                        <Printer className="w-3.5 h-3.5 text-white animate-pulse" /> Download Muster CSV
                      </button>
                    </div>

                    <div className="relative w-full overflow-hidden mt-6 mb-4">
                      <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input 
                        className="w-full bg-slate-50 border border-slate-200 rounded-2xl pl-11 pr-4 py-3 text-[10px] font-black uppercase tracking-widest focus:ring-2 focus:ring-red-500/10 focus:border-red-500 transition-all placeholder:text-slate-300" 
                        placeholder="Search active inside matches..." 
                        value={complianceSearch}
                        onChange={(e) => setComplianceSearch(e.target.value)}
                      />
                    </div>

                    <div className="overflow-x-auto max-h-[350px]">
                      <table className="w-full text-left font-sans">
                        <thead className="bg-slate-50 text-[10px] text-slate-400 font-black uppercase tracking-widest border-b border-slate-105">
                          <tr>
                            <th className="px-6 py-4">Evacuation checklist</th>
                            <th className="px-6 py-4">Internal Host Board</th>
                            <th className="px-6 py-4">Check In Log</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-105 text-xs">
                          {visits.filter(v => v.status === 'checked-in' && (!complianceSearch || v.visitorName.toLowerCase().includes(complianceSearch.toLowerCase()) || v.visitorEmail.toLowerCase().includes(complianceSearch.toLowerCase()))).map(v => (
                            <tr key={v.id} className="hover:bg-slate-50/50">
                              <td className="px-6 py-4.5 flex items-center gap-4">
                                <input
                                  type="checkbox"
                                  checked={!!rollCallChecked[v.id]}
                                  onChange={(e) => setRollCallChecked({...rollCallChecked, [v.id]: e.target.checked})}
                                  className="w-4.5 h-4.5 bg-slate-50 border border-slate-205 focus:ring-red-500 focus:outline-none rounded-md cursor-pointer transition-colors"
                                />
                                <div>
                                  <p className="font-black text-slate-850 leading-none">{v.visitorName}</p>
                                  <p className="text-[9px] text-slate-404 font-mono font-bold tracking-widest uppercase mt-1 leading-none">PNR: {v.pnr}</p>
                                </div>
                              </td>
                              <td className="px-6 py-4.5">
                                <p className="font-bold text-slate-705 leading-none">{v.employeeToMeet}</p>
                                <p className="text-[10px] text-slate-400 font-semibold tracking-wide mt-1 leading-none">{v.officialEmail}</p>
                              </td>
                              <td className="px-6 py-4.5 font-bold text-slate-600">
                                {v.updatedAt ? new Date(v.updatedAt).toLocaleTimeString() : 'N/A'}
                              </td>
                            </tr>
                          ))}
                          {visits.filter(v => v.status === 'checked-in').length === 0 && (
                            <tr>
                              <td colSpan={3} className="py-24 text-center">
                                <div className="w-14 h-14 bg-emerald-50 rounded-2xl flex items-center justify-center mx-auto mb-4 border border-emerald-100 animate-pulse">
                                  <ShieldCheck className="w-7 h-7 text-emerald-600" />
                                </div>
                                <h4 className="text-slate-860 font-black text-md uppercase tracking-tight">Main Campus Safe & Clear</h4>
                                <p className="text-slate-450 text-[10px] font-semibold mt-1.5 max-w-sm mx-auto leading-relaxed font-sans">All clients checked-out correctly. No occupants remaining inside secure coordinates.</p>
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

                {/* Audited Logs cards helper */}
                <div className="lg:col-span-12 xl:col-span-5 bg-white p-8 md:p-10 rounded-[2.5rem] border border-slate-200 shadow-sm flex flex-col justify-between">
                  <div>
                    <div className="flex justify-between items-center border-b border-slate-100 pb-6">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-indigo-50 rounded-xl flex items-center justify-center text-indigo-600 border border-indigo-100 font-bold animate-pulse">
                          <FileText className="w-5 h-5 text-indigo-550" />
                        </div>
                        <div>
                          <h2 className="text-lg font-black text-slate-900 uppercase tracking-tight leading-none leading-none">Audited Reports</h2>
                          <p className="text-[10px] text-slate-450 font-bold uppercase tracking-wider mt-1.5 font-semibold">Compliance certification exports</p>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-6 mt-6">
                      <div className="p-5 border border-slate-150 rounded-2xl space-y-3.5 relative overflow-hidden bg-slate-50/50">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 bg-blue-50 border border-blue-105 rounded-xl flex items-center justify-center text-blue-600 font-bold text-xs shrink-0">1</div>
                          <div>
                            <h4 className="text-xs font-black uppercase text-slate-900 tracking-tight leading-none text-slate-800">Complete historical ledger (ISO compliance)</h4>
                            <p className="text-[10px] text-slate-450 font-semibold tracking-wide mt-1.5 leading-normal max-w-[200px] leading-snug">Extract full check-in registries for auditing reviews</p>
                          </div>
                        </div>
                        <button
                          onClick={downloadHistoricalAuditCSV}
                          className="w-full py-3.5 bg-slate-900 hover:bg-slate-800 text-white font-black text-[10px] uppercase tracking-widest rounded-xl transition-all shadow-sm cursor-pointer flex items-center justify-center gap-1.5 active:scale-95"
                        >
                          <Download className="w-3.5 h-3.5 text-white" /> Download Complete History Ledger
                        </button>
                      </div>

                      <div className="p-5 border border-slate-150 rounded-2xl space-y-3.5 relative overflow-hidden bg-slate-50/50">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 bg-indigo-50 border border-indigo-110 rounded-xl flex items-center justify-center text-indigo-600 font-bold text-xs shrink-0">2</div>
                          <div>
                            <h4 className="text-xs font-black uppercase text-slate-900 tracking-tight leading-none text-red-750">Emergency Muster assembly list</h4>
                            <p className="text-[10px] text-slate-450 font-semibold tracking-wide mt-1.5 leading-normal max-w-[200px] leading-snug">Live roster checklist of individuals currently inside physical walls</p>
                          </div>
                        </div>
                        <button
                          onClick={downloadEvacuationRoster}
                          disabled={visits.filter(v => v.status === 'checked-in').length === 0}
                          className="w-full py-3.5 bg-red-650 hover:bg-red-755 disabled:opacity-40 text-white font-black text-[10px] uppercase tracking-widest rounded-xl transition-all shadow-md cursor-pointer flex items-center justify-center gap-1.5 active:scale-95 border border-red-200 font-bold"
                        >
                          <Download className="w-3.5 h-3.5 text-white" /> Convert Evacuationmuster to XLS
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="mt-8 pt-6 border-t border-slate-100 flex items-center gap-2 text-[9px] font-black text-slate-400 uppercase tracking-widest font-sans leading-none">
                     <ShieldCheck className="w-4 h-4 text-emerald-500" /> Authorized System Auditing Hub &bull; ISO-27001 compliant
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
