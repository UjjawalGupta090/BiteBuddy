import React, { useState } from 'react';
import { X, HelpCircle, CheckCircle2, AlertCircle } from 'lucide-react';
import { complaintAPI } from '../lib/api';
import { useSessionStore } from '../store/sessionStore';

interface GetHelpModalProps {
  isOpen: boolean;
  onClose: () => void;
  orderId?: string;
  orderNumber?: string;
  reservationId?: string;
  sessionCode?: string;
  defaultCategory?: string;
}

export default function GetHelpModal({
  isOpen,
  onClose,
  orderId,
  orderNumber,
  reservationId,
  sessionCode,
  defaultCategory = 'wrong_items',
}: GetHelpModalProps) {
  const { members, memberId } = useSessionStore();
  const [complaintType, setComplaintType] = useState(defaultCategory);
  const [subject, setSubject] = useState(
    orderNumber ? `Issue with Order ${orderNumber}` : 'Dine-in Tableside Support'
  );
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !description.trim()) {
      setError('Please fill in both the subject and description.');
      return;
    }

    setSubmitting(true);
    setError(null);

    const currentMember = members.find((m) => m.member_id === memberId);
    const guestName = currentMember ? currentMember.member_name : undefined;

    try {
      await complaintAPI.createComplaint({
        order_id: orderId,
        reservation_id: reservationId,
        complaint_type: complaintType,
        subject: subject.trim(),
        description: description.trim(),
        guest_name: guestName,
        session_code: sessionCode,
      });
      setSuccess(true);
      setDescription('');
    } catch (err: any) {
      console.error('Failed to submit complaint:', err);
      setError(
        err.response?.data?.message || 'Failed to submit complaint. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-xl overflow-hidden border border-gray-100 transition-all">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-100 bg-orange-50">
          <div className="flex items-center space-x-3">
            <div className="p-2 bg-orange-100 text-orange-600 rounded-lg">
              <HelpCircle className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-gray-900">Get Help & Support</h3>
              <p className="text-xs text-gray-500">
                {orderNumber
                  ? `For Order: ${orderNumber}`
                  : sessionCode
                  ? `For Dine-in Session: ${sessionCode}`
                  : 'Let us know how we can assist you'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 p-1.5 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6">
          {success ? (
            <div className="flex flex-col items-center text-center py-6">
              <div className="p-3 bg-emerald-100 text-emerald-600 rounded-full mb-4">
                <CheckCircle2 className="h-12 w-12" />
              </div>
              <h4 className="text-xl font-bold text-gray-900 mb-2">Complaint Submitted</h4>
              <p className="text-gray-600 text-sm max-w-sm mb-6">
                Your support ticket has been lodged successfully. Our kitchen/management staff
                have been alerted and will address this immediately.
              </p>
              <button
                onClick={() => {
                  setSuccess(false);
                  onClose();
                }}
                className="w-full sm:w-auto bg-orange-600 hover:bg-orange-700 text-white font-medium px-6 py-2.5 rounded-xl shadow-sm transition-all"
              >
                Close Support
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="p-3 bg-rose-50 border border-rose-100 rounded-xl text-rose-600 text-sm flex items-start space-x-2">
                  <AlertCircle className="h-5 w-5 flex-shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">
                  Issue Category
                </label>
                <select
                  value={complaintType}
                  onChange={(e) => setComplaintType(e.target.value)}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-orange-500 focus:border-orange-500 outline-none text-sm text-gray-900 bg-white"
                >
                  <option value="wrong_items">Incorrect / Missing Items</option>
                  <option value="food_quality">Food Quality Issue (e.g. cold food)</option>
                  <option value="slow_service">Slow Service / Delayed Order</option>
                  <option value="billing_dispute">Billing / Payment Dispute</option>
                  <option value="other">Other Inquiry / Assistance</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">
                  Subject
                </label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g., Wrong dressing on salad"
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-orange-500 focus:border-orange-500 outline-none text-sm text-gray-900 bg-white"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">
                  How can we help you?
                </label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe the issue in detail so we can resolve it quickly..."
                  rows={4}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-orange-500 focus:border-orange-500 outline-none text-sm text-gray-900 bg-white resize-none"
                  required
                />
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full sm:flex-1 py-2.5 border border-gray-200 hover:bg-gray-50 text-gray-700 font-medium rounded-xl transition-all text-sm order-last sm:order-first"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full sm:flex-1 py-2.5 bg-orange-600 hover:bg-orange-700 text-white font-medium rounded-xl transition-all shadow-sm text-sm disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
                >
                  {submitting ? (
                    <div className="h-5 w-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                  ) : (
                    <span>Submit Help Request</span>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
