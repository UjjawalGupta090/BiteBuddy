import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { sessionAPI } from '../lib/api';
import { useSessionStore } from '../store/sessionStore';
import { 
  QrCode, Users, Phone, User, ArrowRight, Sparkles 
} from 'lucide-react';

export default function ScanTablePage() {
  const { tableNumber } = useParams();
  const navigate = useNavigate();
  const setSession = useSessionStore((state) => state.setSession);

  const [formData, setFormData] = useState({
    phoneNumber: '',
    guestName: '',
    partySize: 2,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [tableCapacity, setTableCapacity] = useState<number | null>(null);

  // Fetch table capacity dynamically on mount
  useEffect(() => {
    const fetchTableInfo = async () => {
      try {
        const res = await sessionAPI.getRestaurantTables();
        const tables = res.data?.data || res.data || [];
        const currentTable = tables.find((t: any) => String(t.table_number) === String(tableNumber));
        if (currentTable) {
          setTableCapacity(Number(currentTable.capacity));
        }
      } catch (err) {
        console.error('Failed to fetch table info:', err);
      }
    };
    fetchTableInfo();
  }, [tableNumber]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    // Pre-validate capacity constraints
    if (tableCapacity !== null && formData.partySize > tableCapacity) {
      const extraSeats = formData.partySize - tableCapacity;
      if (extraSeats > 4) {
        setError(`Table ${tableNumber} has a maximum capacity of ${tableCapacity} guests. It cannot accommodate your party of ${formData.partySize}. Please scan a larger table or book via the lobby.`);
        setLoading(false);
        return;
      }
    }

    try {
      const response = await sessionAPI.createSession({
        tableNumber: parseInt(tableNumber || '1', 10),
        phoneNumber: formData.phoneNumber,
        guestName: formData.guestName,
        partySize: formData.partySize,
      });

      const { session, hostMember } = response.data;
      setSession(session.session_code, session.id, hostMember.member_id, true);
      navigate(`/session/${session.session_code}`);
    } catch (err: any) {
      console.error(err);
      setError(err.response?.data?.error || 'Failed to start table session. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1C1C1C] font-lora pb-12 flex flex-col items-center justify-center p-4">
      {/* Background decorations */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-0 right-0 w-96 h-96 bg-[#004D36]/5 rounded-full blur-[100px]" />
        <div className="absolute bottom-0 left-0 w-96 h-96 bg-[#C5A880]/5 rounded-full blur-[100px]" />
      </div>

      <div className="relative w-full max-w-md bg-white border border-gray-200 rounded-[32px] shadow-premium p-6 md:p-8 space-y-6">
        
        {/* Header Section */}
        <div className="text-center space-y-3">
          <div className="relative inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-[#004D36]/10 text-[#004D36] shadow-inner mb-2 animate-fade-in">
            <QrCode className="w-8 h-8" />
            <div className="absolute -top-1 -right-1 w-3 h-3 bg-[#C5A880] rounded-full animate-pulse" />
          </div>
          <div className="space-y-1">
            <h1 className="text-3xl font-outfit font-black tracking-tight text-[#004D36] flex items-center justify-center gap-1.5">
              BiteBuddy <Sparkles className="w-5 h-5 text-[#C5A880] fill-[#C5A880]" />
            </h1>
            <p className="text-[10px] text-gray-400 font-outfit uppercase tracking-wider">
              Smart Table Seating Flow
            </p>
          </div>
          <div className="py-2.5 px-4 bg-[#FAF8F5] border border-gray-200 rounded-2xl inline-block">
            <span className="font-outfit font-bold text-xs text-[#004D36]">
              Secure Dine-In Table {tableNumber || '01'}
            </span>
          </div>
        </div>

        {error && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-2xl text-red-700 text-xs text-center font-outfit">
            ⚠️ {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          
          {/* Phone Number Input */}
          <div className="space-y-1.5">
            <label className="block text-[10px] font-outfit font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1">
              <Phone className="w-3.5 h-3.5 text-[#C5A880]" />
              Phone Number *
            </label>
            <input
              type="tel"
              required
              value={formData.phoneNumber}
              onChange={(e) => setFormData({ ...formData, phoneNumber: e.target.value })}
              className="w-full px-4 py-3.5 bg-[#FAF8F5] border border-gray-200 rounded-xl text-xs text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#004D36]/10 focus:border-[#004D36] transition-all font-outfit"
              placeholder="+91 98765 43210"
            />
          </div>

          {/* Guest Name Input */}
          <div className="space-y-1.5">
            <label className="block text-[10px] font-outfit font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1">
              <User className="w-3.5 h-3.5 text-[#C5A880]" />
              Your Name
            </label>
            <input
              type="text"
              value={formData.guestName}
              onChange={(e) => setFormData({ ...formData, guestName: e.target.value })}
              className="w-full px-4 py-3.5 bg-[#FAF8F5] border border-gray-200 rounded-xl text-xs text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#004D36]/10 focus:border-[#004D36] transition-all font-lora"
              placeholder="e.g. Rahul Sharma"
            />
          </div>

          {/* Party Size Selector */}
          <div className="space-y-2">
            <label className="block text-[10px] font-outfit font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1">
              <Users className="w-3.5 h-3.5 text-[#C5A880]" />
              Number of Guests
            </label>
            <div className="grid grid-cols-5 gap-2">
              {[2, 4, 6, 8, 10].map((size) => (
                <button
                  key={size}
                  type="button"
                  onClick={() => setFormData({ ...formData, partySize: size })}
                  className={`py-3 rounded-xl border text-xs font-outfit font-bold transition-all shadow-sm ${
                    formData.partySize === size
                      ? 'border-[#004D36] bg-[#004D36] text-white shadow-premium'
                      : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300 hover:bg-[#FAF8F5]'
                  }`}
                >
                  {size}
                </button>
              ))}
            </div>
          </div>

          {/* Table QR Hold Policy Note */}
          <div className="p-3 bg-orange-50 border border-orange-200/50 rounded-xl text-[10px] text-orange-800 leading-relaxed">
            🌿 <strong>Hold Policy:</strong> Securing this session connects you and your companions to table-sharing features instantly.
          </div>

          {/* Start Ordering Button */}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-4 bg-[#004D36] text-white font-outfit font-bold rounded-2xl shadow-premium hover:bg-[#0A6B4E] transition-all flex items-center justify-center gap-1.5 btn-bouncy text-xs uppercase tracking-wider disabled:opacity-50"
          >
            {loading ? (
              <span className="flex items-center justify-center gap-2">
                <span className="animate-spin inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
                Securing Table Session...
              </span>
            ) : (
              <>
                Start Ordering
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>
        
        <p className="text-[9px] text-center text-gray-400 font-lora">
          By joining, you agree to our Terms of Use and tableside safety rules.
        </p>
      </div>
    </div>
  );
}
