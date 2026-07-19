import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { queueAPI } from '../lib/api';
import { useSessionStore } from '../store/sessionStore';

export default function WaitlistPage() {
  const { queueId } = useParams();
  const navigate = useNavigate();
  const setSession = useSessionStore((state) => state.setSession);

  const [waitlistData, setWaitlistData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    if (!queueId) return;

    const fetchStatus = async () => {
      try {
        const response = await queueAPI.getStatus(queueId);
        const data = response.data;
        setWaitlistData(data);
        setError('');

        if (data.status === 'seated' && data.session && data.hostMember) {
          // Seated! Store session immediately
          setSession(
            data.session.session_code,
            data.session.id,
            data.hostMember.member_id,
            true
          );
        }
      } catch (err: any) {
        console.error('Error fetching waitlist status:', err);
        setError('Unable to update your queue status. Still trying...');
      } finally {
        setLoading(false);
      }
    };

    // Fetch immediately
    fetchStatus();

    // Poll every 3 seconds for fast real-time responsiveness
    const interval = setInterval(fetchStatus, 3000);

    return () => clearInterval(interval);
  }, [queueId, setSession]);

  const handleCancel = async () => {
    if (!queueId) return;
    setCancelling(true);
    try {
      await queueAPI.cancel(queueId);
      navigate('/lobby');
    } catch (err: any) {
      console.error(err);
      alert('Failed to cancel waitlist ticket. Please speak to lobby reception.');
    } finally {
      setCancelling(false);
    }
  };

  const handleGoToSession = () => {
    if (waitlistData?.sessionCode) {
      navigate(`/session/${waitlistData.sessionCode}`);
    }
  };

  if (loading && !waitlistData) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-orange-950 to-red-950 flex items-center justify-center p-4">
        <div className="text-center">
          <div className="animate-spin inline-block w-12 h-12 border-4 border-orange-500 border-t-transparent rounded-full mb-4" />
          <p className="text-gray-300 font-semibold">Retrieving your waitlist ticket...</p>
        </div>
      </div>
    );
  }

  const isSeated = waitlistData?.status === 'seated';
  const isCancelled = waitlistData?.status === 'cancelled';

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-orange-950 to-red-950 flex items-center justify-center p-4">
      {/* Background visual styling */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-[40%] -left-[20%] w-[80%] h-[80%] rounded-full bg-orange-600/10 blur-[120px]" />
        <div className="absolute -bottom-[40%] -right-[20%] w-[80%] h-[80%] rounded-full bg-red-600/10 blur-[120px]" />
      </div>

      <div className="relative w-full max-w-md bg-white/5 backdrop-blur-xl border border-white/10 rounded-3xl shadow-2xl p-8 transition-all hover:border-white/20">
        
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-3xl font-extrabold text-white tracking-tight bg-gradient-to-r from-orange-400 to-red-500 bg-clip-text text-transparent">
            BiteBuddy Dine-In
          </h1>
          <p className="text-gray-400 font-medium mt-1">Lobby Waitlist Ticket</p>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-orange-500/10 border border-orange-500/20 rounded-2xl text-orange-300 text-sm text-center">
            {error}
          </div>
        )}

        {/* Dynamic States */}
        {isSeated ? (
          <div className="text-center space-y-6 animate-fade-in">
            <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-green-500/20 text-green-400 text-5xl mb-2 border border-green-500/30 animate-bounce">
              🎉
            </div>
            
            <div className="space-y-2">
              <h2 className="text-2xl font-bold text-white">Your Table is Ready!</h2>
              <p className="text-gray-300">
                Welcome, <span className="font-semibold text-orange-400">{waitlistData.guestName}</span>! We have assigned you:
              </p>
              <div className="inline-block px-6 py-3 bg-white/10 border border-white/20 rounded-2xl text-2xl font-black text-white shadow-inner mt-2">
                Table {waitlistData.assignedTableNumber}
              </div>
            </div>

            <p className="text-sm text-gray-400">
              You can now sit down, access the menu, and order together in a shared table session!
            </p>

            <button
              onClick={handleGoToSession}
              className="w-full py-4 px-6 bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700 text-white font-bold rounded-2xl shadow-lg shadow-green-500/25 hover:shadow-green-500/35 transition-all transform hover:-translate-y-0.5 active:translate-y-0"
            >
              Go to Table 🍽️
            </button>
          </div>
        ) : isCancelled ? (
          <div className="text-center space-y-6">
            <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-red-500/20 text-red-400 text-5xl mb-2 border border-red-500/30">
              🛑
            </div>
            
            <div className="space-y-2">
              <h2 className="text-2xl font-bold text-white">Ticket Cancelled</h2>
              <p className="text-gray-300">This waitlist ticket has been cancelled.</p>
            </div>

            <button
              onClick={() => navigate('/lobby')}
              className="w-full py-4 px-6 bg-white/10 hover:bg-white/20 text-white font-bold rounded-2xl border border-white/10 transition-all"
            >
              Back to Lobby Check-in
            </button>
          </div>
        ) : (
          /* Waiting State */
          <div className="space-y-8">
            <div className="p-6 bg-white/5 border border-white/10 rounded-2xl text-center space-y-4 shadow-inner relative overflow-hidden">
              <div className="absolute top-0 right-0 w-24 h-24 bg-orange-500/5 rounded-full blur-2xl pointer-events-none" />
              
              <p className="text-xs text-gray-400 uppercase tracking-widest font-semibold">Queue Position</p>
              
              <div className="relative inline-flex items-center justify-center">
                {/* Circular pulsing loading ring */}
                <div className="absolute inset-0 rounded-full border-4 border-orange-500/20 animate-ping" />
                <div className="w-28 h-28 rounded-full border-4 border-gradient-to-tr from-orange-500 to-red-600 flex items-center justify-center text-5xl font-black text-white bg-slate-950/80 border-t-orange-500 shadow-xl shadow-orange-500/10">
                  {waitlistData?.position}
                </div>
              </div>

              <div className="space-y-1">
                <p className="text-white font-bold text-lg">{waitlistData?.guestName}</p>
                <p className="text-sm text-gray-400">Party of {waitlistData?.partySize} • Waiting for Table</p>
              </div>
            </div>

            <div className="bg-orange-500/10 border border-orange-500/25 rounded-2xl p-4 flex items-start gap-3">
              <span className="text-xl">⏱️</span>
              <div>
                <h4 className="text-sm font-bold text-orange-300">Auto-Seating Active</h4>
                <p className="text-xs text-orange-200/80 mt-0.5">
                  The system will automatically seat you the moment a completed table frees up. Keep this page open; it will redirect you automatically!
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <button
                onClick={handleCancel}
                disabled={cancelling}
                className="w-full py-4 px-6 bg-red-600/20 hover:bg-red-600/30 text-red-200 border border-red-500/30 font-bold rounded-2xl transition-all transform hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {cancelling ? 'Leaving Queue...' : 'Leave Queue 🏃‍♂️'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
