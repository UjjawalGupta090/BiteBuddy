import { useState, useEffect } from 'react';
import { adminAPI } from '../lib/api';
import { 
  CheckCircle, Clock, User, ShieldAlert, 
  UserCheck, RefreshCw, MessageSquare, Tag, FileText
} from 'lucide-react';

interface Complaint {
  id: string;
  complaint_number: string;
  complaint_type: string;
  priority: string;
  subject: string;
  description: string;
  status: string;
  assigned_to?: string;
  resolution_notes?: string;
  compensation_offered?: string;
  compensation_amount?: number;
  submitted_at: string;
  customers?: {
    full_name: string;
    mobile: string;
  };
  orders?: {
    order_number: string;
  };
  staff?: {
    full_name: string;
  };
}

interface Staff {
  id: string;
  full_name: string;
  role: string;
}

export default function ComplaintsPage() {
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [staffList, setStaffList] = useState<Staff[]>([]);
  const [selectedComplaint, setSelectedComplaint] = useState<Complaint | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  
  // Resolution Modal State
  const [showResolveModal, setShowResolveModal] = useState(false);
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [compensationOffered, setCompensationOffered] = useState('');
  const [compensationAmount, setCompensationAmount] = useState('0');
  const [submittingResolution, setSubmittingResolution] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [complaintsRes, staffRes] = await Promise.all([
        adminAPI.getPendingComplaints(),
        adminAPI.getAllStaff()
      ]);
      setComplaints(complaintsRes.data.data || []);
      setStaffList(staffRes.data.data || []);
    } catch (error) {
      console.error('Failed to load complaints data:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleAssignStaff = async (staffId: string) => {
    if (!selectedComplaint) return;
    try {
      await adminAPI.updateComplaintStatus(selectedComplaint.id, {
        assigned_to: staffId || undefined
      });
      alert('Ticket successfully assigned!');
      fetchData();
      // Update selected detail
      const staffName = staffList.find(s => s.id === staffId)?.full_name || 'Unassigned';
      setSelectedComplaint({
        ...selectedComplaint,
        assigned_to: staffId,
        staff: { full_name: staffName }
      });
    } catch (err) {
      alert('Failed to assign ticket.');
    }
  };

  const handleUpdateStatus = async (status: string) => {
    if (!selectedComplaint) return;
    try {
      await adminAPI.updateComplaintStatus(selectedComplaint.id, { status });
      alert(`Status updated to ${status} successfully!`);
      fetchData();
      setSelectedComplaint({
        ...selectedComplaint,
        status
      });
    } catch (err) {
      alert('Failed to update status.');
    }
  };

  const handleResolveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedComplaint) return;
    
    setSubmittingResolution(true);
    try {
      await adminAPI.updateComplaintStatus(selectedComplaint.id, {
        status: 'resolved',
        resolution_notes: resolutionNotes,
        compensation_offered: compensationOffered || undefined,
        compensation_amount: parseFloat(compensationAmount) || 0
      });
      alert('Ticket resolved successfully!');
      setShowResolveModal(false);
      setResolutionNotes('');
      setCompensationOffered('');
      setCompensationAmount('0');
      fetchData();
      setSelectedComplaint(null);
    } catch (err) {
      alert('Failed to resolve complaint.');
    } finally {
      setSubmittingResolution(false);
    }
  };

  const filteredComplaints = complaints.filter(c => {
    const matchesStatus = statusFilter === 'all' || c.status === statusFilter;
    const matchesPriority = priorityFilter === 'all' || c.priority === priorityFilter;
    return matchesStatus && matchesPriority;
  });

  const getPriorityBadgeColor = (priority: string) => {
    const colors: Record<string, string> = {
      critical: 'bg-red-100 text-red-800 border-red-200',
      high: 'bg-orange-100 text-orange-800 border-orange-200',
      medium: 'bg-yellow-100 text-yellow-800 border-yellow-250',
      low: 'bg-green-100 text-green-800 border-green-205',
    };
    return colors[priority.toLowerCase()] || 'bg-gray-100 text-gray-800 border-gray-200';
  };

  const getStatusBadgeColor = (status: string) => {
    const colors: Record<string, string> = {
      open: 'bg-purple-150 text-purple-750',
      acknowledged: 'bg-blue-100 text-blue-800',
      investigating: 'bg-amber-100 text-amber-800 animate-pulse',
      resolved: 'bg-green-100 text-green-800',
      closed: 'bg-gray-150 text-gray-700',
    };
    return colors[status.toLowerCase()] || 'bg-gray-100 text-gray-800';
  };

  const formatDateTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  return (
    <div className="space-y-6">
      {/* Header and Controls */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-gray-800 flex items-center gap-2">
            <ShieldAlert className="w-8 h-8 text-blue-600" />
            Customer Support Tickets
          </h1>
          <p className="text-gray-500 text-sm mt-0.5">
            View, assign, and resolve customer complaints and requests.
          </p>
        </div>
        <button
          onClick={fetchData}
          className="flex items-center gap-1.5 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-sm transition-all"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-150 flex flex-wrap gap-4 items-center">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-gray-400 uppercase">Status:</span>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-xs font-semibold focus:outline-none"
          >
            <option value="all">All Active</option>
            <option value="open">Open</option>
            <option value="acknowledged">Acknowledged</option>
            <option value="investigating">Investigating</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-gray-400 uppercase">Priority:</span>
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="px-3 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-xs font-semibold focus:outline-none"
          >
            <option value="all">All Priorities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </div>

        <span className="ml-auto text-xs font-bold text-gray-400 uppercase">
          {filteredComplaints.length} Tickets Found
        </span>
      </div>

      {/* Main Content Area */}
      {loading ? (
        <div className="flex justify-center items-center py-24 bg-white border border-gray-200 rounded-[32px]">
          <div className="animate-spin rounded-full h-12 w-12 border-4 border-blue-600 border-t-transparent" />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left panel: tickets list */}
          <div className="lg:col-span-5 space-y-4 max-h-[600px] overflow-y-auto pr-1">
            {filteredComplaints.length === 0 ? (
              <div className="bg-white border border-gray-200 rounded-[32px] p-12 text-center text-gray-400">
                <CheckCircle className="w-12 h-12 text-green-500 mx-auto mb-3" />
                <h3 className="font-bold text-gray-800">Support Inbox Clear!</h3>
                <p className="text-xs text-gray-500 mt-1">No pending guest complaints found.</p>
              </div>
            ) : (
              filteredComplaints.map((c) => (
                <div
                  key={c.id}
                  onClick={() => setSelectedComplaint(c)}
                  className={`bg-white rounded-2xl p-5 border text-left shadow-sm hover:shadow transition-all duration-200 cursor-pointer ${
                    selectedComplaint?.id === c.id 
                      ? 'border-blue-600 ring-2 ring-blue-500/10' 
                      : 'border-gray-200'
                  }`}
                >
                  <div className="flex justify-between items-start gap-3 mb-2">
                    <div>
                      <span className="text-[10px] text-gray-400 font-bold uppercase block tracking-wider">
                        Complaint #{c.complaint_number || c.id.slice(-6)}
                      </span>
                      <h3 className="font-bold text-gray-800 text-sm mt-0.5 line-clamp-1">
                        {c.subject}
                      </h3>
                    </div>
                    <span className={`px-2 py-0.5 rounded text-[8px] font-bold border ${getPriorityBadgeColor(c.priority)}`}>
                      {c.priority.toUpperCase()}
                    </span>
                  </div>

                  <p className="text-gray-500 text-xs line-clamp-2 leading-relaxed mb-3">
                    {c.description}
                  </p>

                  <div className="flex justify-between items-center text-[10px] text-gray-400 font-semibold pt-2.5 border-t border-gray-100">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-gray-400" />
                      {formatDateTime(c.submitted_at)}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full ${getStatusBadgeColor(c.status)}`}>
                      {c.status.toUpperCase()}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Right panel: detail card */}
          <div className="lg:col-span-7">
            {!selectedComplaint ? (
              <div className="bg-white border border-gray-200 rounded-[32px] p-24 text-center text-gray-400 shadow-sm flex flex-col items-center justify-center min-h-[400px]">
                <MessageSquare className="w-16 h-16 text-blue-100 mb-3" />
                <h3 className="text-lg font-bold text-gray-800">Select a Ticket</h3>
                <p className="text-xs text-gray-500 mt-1 max-w-xs">
                  Choose a ticket from the left column to view description details, assign staff, and lodge resolutions.
                </p>
              </div>
            ) : (
              <div className="bg-white border border-gray-200 rounded-[32px] p-6 shadow-premium space-y-6 text-left animate-fade-in">
                {/* Detail Header */}
                <div className="pb-4 border-b border-gray-100">
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <span className="text-[10px] text-gray-400 font-black block uppercase tracking-wider">
                        Complaint #{selectedComplaint.complaint_number || selectedComplaint.id.slice(-6)}
                      </span>
                      <h2 className="text-xl font-bold text-gray-800 mt-0.5">{selectedComplaint.subject}</h2>
                    </div>
                    <div className="flex gap-2">
                      <span className={`px-2.5 py-0.5 rounded text-[10px] font-bold border ${getPriorityBadgeColor(selectedComplaint.priority)}`}>
                        {selectedComplaint.priority.toUpperCase()}
                      </span>
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${getStatusBadgeColor(selectedComplaint.status)}`}>
                        {selectedComplaint.status}
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-gray-400 font-medium">
                    Submitted: {formatDateTime(selectedComplaint.submitted_at)}
                  </p>
                </div>

                {/* Guest & Contact Info Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-gray-50 p-4 rounded-2xl border border-gray-150">
                  <div>
                    <span className="text-[10px] text-gray-400 block uppercase">Guest Name</span>
                    <strong className="text-gray-800 text-sm flex items-center gap-1.5 mt-0.5">
                      <User className="w-4 h-4 text-blue-500" />
                      {selectedComplaint.customers?.full_name || 'Guest Diner'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-gray-400 block uppercase">Phone Number</span>
                    <strong className="text-gray-800 text-sm flex items-center gap-1.5 mt-0.5">
                      {selectedComplaint.customers?.mobile || 'N/A'}
                    </strong>
                  </div>
                  {selectedComplaint.orders && (
                    <div className="pt-2 border-t border-gray-200/60 sm:col-span-2">
                      <span className="text-[10px] text-gray-400 block uppercase">Linked Order</span>
                      <strong className="text-blue-600 text-sm flex items-center gap-1 mt-0.5">
                        <Tag className="w-4 h-4 text-blue-500" />
                        #{selectedComplaint.orders.order_number}
                      </strong>
                    </div>
                  )}
                </div>

                {/* Complaint Body */}
                <div className="space-y-2">
                  <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-gray-400" />
                    Description Detail
                  </h3>
                  <div className="p-4 bg-gray-50 border border-gray-200 rounded-2xl">
                    <p className="text-xs text-gray-700 leading-relaxed font-lora whitespace-pre-line">
                      {selectedComplaint.description}
                    </p>
                  </div>
                </div>

                {/* Ticket Assignment Section */}
                <div className="p-4 bg-blue-50/40 border border-blue-100 rounded-2xl flex flex-wrap gap-4 items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-blue-100 flex items-center justify-center text-blue-600">
                      <UserCheck className="w-5 h-5" />
                    </div>
                    <div className="text-left">
                      <span className="text-[10px] text-gray-400 block uppercase">Assigned Case Manager</span>
                      <strong className="text-gray-800 text-xs">
                        {selectedComplaint.staff?.full_name || 'Unassigned (Awaiting Action)'}
                      </strong>
                    </div>
                  </div>

                  <div>
                    <select
                      value={selectedComplaint.assigned_to || ''}
                      onChange={(e) => handleAssignStaff(e.target.value)}
                      className="px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-semibold focus:outline-none"
                    >
                      <option value="">-- Assign Manager --</option>
                      {staffList
                        .filter(s => ['manager', 'admin', 'Manager', 'Admin', 'supervisor', 'superAdmin', 'SuperAdmin', 'superadmin'].includes(s.role))
                        .map(s => (
                          <option key={s.id} value={s.id}>{s.full_name} ({s.role})</option>
                        ))
                      }
                    </select>
                  </div>
                </div>

                {/* Status Resolution Actions */}
                <div className="pt-4 border-t border-gray-100 space-y-3">
                  <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider">Ticket Actions</h3>
                  <div className="flex flex-wrap gap-2.5">
                    <button
                      onClick={() => handleUpdateStatus('acknowledged')}
                      disabled={['acknowledged', 'investigating', 'resolved', 'closed'].includes(selectedComplaint.status)}
                      className="py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold disabled:opacity-30 disabled:cursor-not-allowed transition-all shadow-sm"
                    >
                      Acknowledge
                    </button>
                    <button
                      onClick={() => handleUpdateStatus('investigating')}
                      disabled={['investigating', 'resolved', 'closed'].includes(selectedComplaint.status)}
                      className="py-2.5 px-4 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-bold disabled:opacity-30 disabled:cursor-not-allowed transition-all shadow-sm"
                    >
                      Investigate
                    </button>
                    <button
                      onClick={() => setShowResolveModal(true)}
                      disabled={['resolved', 'closed'].includes(selectedComplaint.status)}
                      className="py-2.5 px-4 bg-green-600 hover:bg-green-700 text-white rounded-xl text-xs font-bold disabled:opacity-30 disabled:cursor-not-allowed transition-all shadow-sm"
                    >
                      Resolve Issue
                    </button>
                    <button
                      onClick={() => handleUpdateStatus('closed')}
                      disabled={selectedComplaint.status === 'closed'}
                      className="py-2.5 px-4 bg-gray-500 hover:bg-gray-600 text-white rounded-xl text-xs font-bold disabled:opacity-30 disabled:cursor-not-allowed transition-all shadow-sm ml-auto"
                    >
                      Close Ticket
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* RESOLUTION DIALOG MODAL */}
      {showResolveModal && selectedComplaint && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-white border border-gray-200 rounded-[32px] p-6 max-w-md w-full text-left space-y-5 shadow-2xl relative">
            <h3 className="text-xl font-bold font-outfit text-gray-800 flex items-center gap-2">
              <CheckCircle className="w-6 h-6 text-green-600" />
              Resolve Support Complaint
            </h3>
            <p className="text-xs text-gray-400">
              Provide resolution notes to lodge under Complaint #{selectedComplaint.complaint_number || selectedComplaint.id.slice(-6)}.
            </p>

            <form onSubmit={handleResolveSubmit} className="space-y-4">
              <div className="space-y-1">
                <label className="block text-[10px] font-bold text-gray-400 uppercase">Resolution Notes *</label>
                <textarea
                  required
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                  placeholder="e.g. Discussed with guest, chef explained preparation. Customer is satisfied with compensation."
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800 focus:outline-none focus:border-blue-500 min-h-[100px]"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[10px] font-bold text-gray-400 uppercase">Compensation Offered</label>
                <input
                  type="text"
                  value={compensationOffered}
                  onChange={(e) => setCompensationOffered(e.target.value)}
                  placeholder="e.g. Free Dessert Coupon / Full Refund"
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800 focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[10px] font-bold text-gray-400 uppercase">Compensation Amount (INR)</label>
                <div className="relative">
                  <span className="absolute left-4 top-3 text-xs text-gray-400 font-bold">₹</span>
                  <input
                    type="number"
                    value={compensationAmount}
                    onChange={(e) => setCompensationAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full pl-8 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowResolveModal(false)}
                  className="flex-1 py-3 border border-gray-200 hover:bg-gray-50 text-gray-700 font-bold rounded-xl text-xs transition-all active:scale-95"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingResolution}
                  className="flex-1 py-3 bg-green-600 hover:bg-green-700 text-white font-bold rounded-xl text-xs transition-all flex items-center justify-center gap-1.5 shadow-sm active:scale-95"
                >
                  {submittingResolution ? (
                    <>
                      <span className="animate-spin inline-block w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full" />
                      Resolving...
                    </>
                  ) : (
                    <>
                      Confirm Resolution
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
