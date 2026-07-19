import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { sessionAPI } from '../lib/api';
import { useSessionStore } from '../store/sessionStore';
import { 
  Users, User, Sparkles, ArrowRight 
} from 'lucide-react';

export default function JoinSessionPage() {
  const { sessionCode } = useParams();
  const navigate = useNavigate();
  const setSession = useSessionStore((state) => state.setSession);

  const [memberName, setMemberName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const response = await sessionAPI.joinSession(sessionCode || '', memberName);
      const { member, session } = response.data;

      setSession(session.session_code, session.id, member.member_id, false);
      navigate(`/session/${session.session_code}`);
    } catch (err: any) {
      console.error(err);
      const errorMessage = err.response?.data?.error?.message || err.response?.data?.error || 'Failed to join session. Please check the session code and try again.';
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1C1C1C] font-lora pb-12 flex flex-col items-center justify-center p-4">
      {/* Background decorations */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-0 left-0 w-96 h-96 bg-[#004D36]/5 rounded-full blur-[100px]" />
        <div className="absolute bottom-0 right-0 w-96 h-96 bg-[#C5A880]/5 rounded-full blur-[100px]" />
      </div>

      <div className="relative w-full max-w-md bg-white border border-gray-200 rounded-[32px] shadow-premium p-6 md:p-8 space-y-6">
        
        {/* Header Section */}
        <div className="text-center space-y-3">
          <div className="relative inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-[#004D36]/10 text-[#004D36] shadow-inner mb-2 animate-bounce">
            <Users className="w-8 h-8" />
            <div className="absolute -top-1 -right-1 w-3 h-3 bg-[#C5A880] rounded-full animate-ping" />
          </div>
          <div className="space-y-1">
            <h1 className="text-3xl font-outfit font-black tracking-tight text-[#004D36] flex items-center justify-center gap-1.5">
              Join Table <Sparkles className="w-5 h-5 text-[#C5A880] fill-[#C5A880]" />
            </h1>
            <p className="text-[10px] text-gray-400 font-outfit uppercase tracking-wider">
              Dine-In Shared Ordering
            </p>
          </div>
          <div className="py-2.5 px-4 bg-[#FAF8F5] border border-gray-200 rounded-2xl inline-block">
            <span className="font-outfit font-bold text-xs text-gray-500">
              Active Code:{' '}
              <span className="font-mono text-[#004D36] bg-[#004D36]/5 border border-[#004D36]/10 px-2.5 py-0.5 rounded-lg font-black text-sm">
                {sessionCode}
              </span>
            </span>
          </div>
        </div>

        {error && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-2xl text-red-700 text-xs text-center font-outfit">
            ⚠️ {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          
          {/* Guest Name Input */}
          <div className="space-y-1.5">
            <label className="block text-[10px] font-outfit font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1">
              <User className="w-3.5 h-3.5 text-[#C5A880]" />
              Your Name *
            </label>
            <input
              type="text"
              required
              value={memberName}
              onChange={(e) => setMemberName(e.target.value)}
              className="w-full px-4 py-3.5 bg-[#FAF8F5] border border-gray-200 rounded-xl text-xs text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#004D36]/10 focus:border-[#004D36] transition-all font-lora"
              placeholder="e.g. Alice Smith"
            />
          </div>

          {/* Table QR Hold Policy Note */}
          <div className="p-3 bg-green-50 border border-green-200/50 rounded-xl text-[10px] text-[#004D36] leading-relaxed">
            🍲 Joining this session will allow you to see your group's orders and items in real-time.
          </div>

          {/* Join Session Button */}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-4 bg-[#004D36] text-white font-outfit font-bold rounded-2xl shadow-premium hover:bg-[#0A6B4E] transition-all flex items-center justify-center gap-1.5 btn-bouncy text-xs uppercase tracking-wider disabled:opacity-50"
          >
            {loading ? (
              <span className="flex items-center justify-center gap-2">
                <span className="animate-spin inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
                Joining Dine-In Group...
              </span>
            ) : (
              <>
                Join Group Session
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>
        
        <p className="text-[9px] text-center text-gray-400 font-lora">
          Dine-in securely together. Standard tableside guidelines apply.
        </p>
      </div>
    </div>
  );
}
