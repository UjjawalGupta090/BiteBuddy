import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import QRCode from 'qrcode';
import { 
  QrCode, Users, Utensils, ShoppingBag, Check, ChevronRight, 
  Info, Maximize2, Minimize2, Clock, 
  ArrowLeft, AlertTriangle, Hourglass, Compass, Share2, Sparkles
} from 'lucide-react';
import { queueAPI, sessionAPI } from '../lib/api';
import { useSessionStore } from '../store/sessionStore';

type DiningMode = 'dine_in' | 'take_away';
const PARTY_SIZES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

interface Table {
  id: string;
  table_number: string;
  capacity: number;
  status: 'available' | 'reserved' | 'in_use' | 'unavailable';
  section: string;
}

export default function LobbyPage() {
  const navigate = useNavigate();
  const setSession = useSessionStore((state) => state.setSession);

  // Steps: 
  // 0: Welcome Screen & Scanning Animation
  // 1: Guest Info (Name, Phone, Party Size, Dine-in/Take-away)
  // 2: SVG Interactive Table Map Selection (Dine-in only)
  // 3: 10-Minute Hold Reservation Confirmation
  // 4: Booking Success & Session Table QR Code
  // 5: Alternative Tables / Waitlist Screen
  const [step, setStep] = useState(0); 
  const [guestName, setGuestName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [diningMode, setDiningMode] = useState<DiningMode>('dine_in');
  const [partySize, setPartySize] = useState(4);
  const [language, setLanguage] = useState<'EN' | 'HI'>('EN');

  const [tables, setTables] = useState<Table[]>([]);
  const [selectedTable, setSelectedTable] = useState<Table | null>(null);
  
  const [loading, setLoading] = useState(false);
  const [tableLoading, setTableLoading] = useState(false);
  const [error, setError] = useState('');
  const [successSessionCode, setSuccessSessionCode] = useState('');
  
  // Waitlist data
  const [queueId, setQueueId] = useState('');
  
  // Map zoom / pan emulation
  const [zoom, setZoom] = useState(1);
  const [panX, setPanX] = useState(0);
  const [panY, setPanY] = useState(0);
  const mapContainerRef = useRef<HTMLDivElement>(null);

  // Hold Timer (10 Minutes)
  const [timerSeconds, setTimerSeconds] = useState(600);
  const timerIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Dynamic QR Code for sharing
  const [shareQrCode, setShareQrCode] = useState('');

  useEffect(() => {
    if (step === 4 && successSessionCode) {
      const generateQR = async () => {
        try {
          let baseOrigin = window.location.origin;
          if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
            try {
              const ipRes = await sessionAPI.getNetworkIp();
              if (ipRes.data && ipRes.data.ip && ipRes.data.ip !== 'localhost') {
                baseOrigin = `http://${ipRes.data.ip}:5173`;
              }
            } catch (ipErr) {
              console.error('Failed to get network IP:', ipErr);
            }
          }
          const joinUrl = `${baseOrigin}/session/${successSessionCode}/join`;
          const qr = await QRCode.toDataURL(joinUrl, {
            margin: 2,
            color: {
              dark: '#004d36', // Forest Green QR
              light: '#faf8f5', // Cream BG
            },
          });
          setShareQrCode(qr);
        } catch (qrErr) {
          console.error('Error generating QR code:', qrErr);
        }
      };
      generateQR();
    }
  }, [step, successSessionCode]);

    const isTableSuitable = (t: Table) => {
      const wastage = t.capacity - partySize;
      const allowedWastage = partySize >= 6 ? 2 : 1;
      return wastage >= 0 && wastage <= allowedWastage;
    };

    const hasAvailableTableForParty = tables.some(
      (t) => t.status === 'available' && isTableSuitable(t)
    );

  // Load tables from backend
  const loadTables = async () => {
    setTableLoading(true);
    try {
      const res = await sessionAPI.getRestaurantTables();
      // Ensure we extract tables array correctly
      const tableData = res.data?.data || res.data || [];
      
      // Clean mapping to ensure status is consistent
      const formattedTables = tableData.map((t: any) => ({
        id: t.id,
        table_number: t.table_number || `T-${t.id}`,
        capacity: Number(t.capacity) || 4,
        status: t.status || 'available', // available, reserved, in_use, unavailable
        section: t.section || 'Indoor Area'
      }));
      setTables(formattedTables);
    } catch (err) {
      console.error('Failed to load tables', err);
    } finally {
      setTableLoading(false);
    }
  };

  useEffect(() => {
    if (step === 2 && diningMode === 'dine_in') {
      loadTables();
      const interval = setInterval(loadTables, 8000);
      return () => clearInterval(interval);
    }
  }, [step, diningMode]);

  // Start Hold countdown timer when confirmation step is active
  useEffect(() => {
    if (step === 3) {
      setTimerSeconds(600); // 10 minutes
      timerIntervalRef.current = setInterval(() => {
        setTimerSeconds((prev) => {
          if (prev <= 1) {
            clearInterval(timerIntervalRef.current!);
            handleReleaseHoldOnExpiry();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } else {
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
      }
    }
    return () => {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    };
  }, [step]);

  const handleNextFromWelcome = () => {
    setStep(1);
  };

  const handleNextFromInfo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestName.trim() || !phoneNumber.trim()) return;
    
    if (diningMode === 'take_away') {
      setPartySize(1); // Default to 1 guest for takeaway since it is not seating-allocated
      // Take-away skips map selection and hold step, goes straight to checkout session creation
      handleConfirmCheckInDirectly();
    } else {
      setStep(2);
    }
  };

  // Seated direct check-in (or Waitlist join)
  const handleSubmitCheckIn = async () => {
    setLoading(true);
    setError('');

    try {
      const response = await queueAPI.join({
        phoneNumber,
        guestName,
        partySize,
        preferredTableNumber: selectedTable?.table_number
      });

      const { status, session, hostMember, queueId } = response.data;

      if (status === 'seated') {
        setSession(session.session_code, session.id, hostMember.member_id, true, 'dine_in');
        setSuccessSessionCode(session.session_code);
        setStep(4); // Reservation confirmed success!
      } else {
        // Waitlist placement
        setQueueId(queueId);
        setStep(5); // Table unavailable, show waitlist options
      }
    } catch (err: any) {
      console.error(err);
      setError(err.response?.data?.error || 'Double-booking conflict detected. Someone just booked this table.');
      setStep(5); // Show conflict/alternatives step
    } finally {
      setLoading(false);
    }
  };

  // Hold active tableside session temporarily for 10 minutes in the database
  const handleSelectTableWithHold = async () => {
    if (!selectedTable) return;
    setLoading(true);
    setError('');
    try {
      const response = await sessionAPI.createSession({
        tableNumber: parseInt(String(selectedTable.table_number), 10),
        phoneNumber,
        guestName,
        partySize,
        isHold: true
      });
      const { session, hostMember } = response.data;
      setSession(session.session_code, session.id, hostMember.member_id, true, 'dine_in');
      setSuccessSessionCode(session.session_code);
      setStep(3); // Go to Step 3 countdown
    } catch (err: any) {
      console.error(err);
      setError(err.response?.data?.error || 'Double-booking conflict detected. Someone just booked this table.');
      // Refresh available list
      loadTables();
    } finally {
      setLoading(false);
    }
  };

  // Confirm booking (extend hold from 10 minutes to 4 hours in the database)
  const handleConfirmHold = async () => {
    if (!successSessionCode) return;
    setLoading(true);
    setError('');
    try {
      await sessionAPI.confirmSession(successSessionCode);
      setStep(4); // Seating success confetti page
    } catch (err: any) {
      console.error(err);
      setError(err.response?.data?.error || 'Failed to confirm table booking. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // Cancel hold and return to selection (e.g. click "Change Table")
  const handleCancelHold = async () => {
    if (successSessionCode) {
      try {
        await sessionAPI.cancelSessionHold(successSessionCode);
      } catch (err) {
        console.error('Failed to cancel hold in backend', err);
      }
    }
    const clearSession = useSessionStore.getState().clearSession;
    clearSession();
    setSuccessSessionCode('');
    setStep(2); // Back to floor map selection
  };

  // Automatically release hold and return to map selection on timer expiry
  const handleReleaseHoldOnExpiry = async () => {
    if (successSessionCode) {
      try {
        await sessionAPI.cancelSessionHold(successSessionCode);
      } catch (err) {
        console.error('Failed to cancel hold in backend', err);
      }
    }
    const clearSession = useSessionStore.getState().clearSession;
    clearSession();
    setSuccessSessionCode('');
    setError('Your table reservation hold expired. Please select a table again.');
    setStep(2); // Back to floor map selection
  };

  // Direct checkout session creation for Takeaway
  const handleConfirmCheckInDirectly = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await queueAPI.join({
        phoneNumber,
        guestName,
        partySize,
        diningMode: 'take_away'
      });
      const { session, hostMember } = response.data;
      setSession(session.session_code, session.id, hostMember.member_id, true, 'take_away');
      setSuccessSessionCode(session.session_code);
      setStep(4);
    } catch (err: any) {
      console.error(err);
      setError(err.response?.data?.error || 'Failed to initialize takeaway session.');
    } finally {
      setLoading(false);
    }
  };

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')} : ${secs.toString().padStart(2, '0')}`;
  };

  const handleZoom = (factor: number) => {
    setZoom((z) => Math.max(0.7, Math.min(2.5, z * factor)));
  };

  const handleRecenter = () => {
    setZoom(1);
    setPanX(0);
    setPanY(0);
  };

  const getTableByUI = (uiId: string): Table | undefined => {
    const mapping: Record<string, string> = {
      'T-01': '1',
      'T-02': '2',
      'T-03': '3',
      'T-04': '4',
      'T-05': '5',
      'T-06': '6',
      'T-07': '7',
      'T-08': '8',
      'T-09': '9',
      'T-10': '10',
      'VIP-1': '13',
      'T-11': '11',
    };
    const targetNum = mapping[uiId];
    if (!targetNum) return undefined;
    return tables.find((t) => String(t.table_number) === targetNum);
  };

  const handleTableClick = (uiId: string) => {
    const tbl = getTableByUI(uiId);
    if (!tbl) return;

    if (tbl.status !== 'available') {
      setError(`Table ${tbl.table_number} is currently occupied or unavailable.`);
      return;
    }

    const wastage = tbl.capacity - partySize;
    if (wastage < 0) {
      setError(`Table capacity (${tbl.capacity}) is too small for your party of ${partySize}.`);
      return;
    }

    const allowedWastage = partySize >= 6 ? 2 : 1;
    if (wastage > allowedWastage) {
      setError(`To prevent seat wastage, Table ${tbl.table_number} (capacity ${tbl.capacity}) cannot be booked for a party of ${partySize} (wastage of ${wastage} seat${wastage > 1 ? 's' : ''} is > ${allowedWastage}). Please choose a table with maximum ${allowedWastage} wasted seat${allowedWastage > 1 ? 's' : ''}.`);
      return;
    }

    setSelectedTable(tbl);
    setError('');
  };

  // Dynamic layout colors for table nodes inside SVG
  const getTableFill = (status: Table['status'], isSelected: boolean, capacity?: number) => {
    if (isSelected) return '#C5A880'; // Accent Gold
    
    // Check suitability
    if (capacity !== undefined) {
      const wastage = capacity - partySize;
      const allowedWastage = partySize >= 6 ? 2 : 1;
      const isSuitable = wastage >= 0 && wastage <= allowedWastage;
      if (!isSuitable || status !== 'available') {
        return '#E5E7EB'; // Muted grey for unsuitable or unavailable tables
      }
    }
    
    // Available & Suitable
    return '#134D37'; // Brand Forest Green
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1C1C1C] flex flex-col items-center justify-between pb-8 font-lora">
      {/* Background elegant circles */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
        <div className="absolute -top-[10%] -left-[10%] w-[50%] h-[50%] rounded-full bg-[#004D36]/3 blur-[120px]" />
        <div className="absolute -bottom-[10%] -right-[10%] w-[50%] h-[50%] rounded-full bg-[#C5A880]/10 blur-[120px]" />
      </div>

      {/* Header Container */}
      <header className="relative z-10 w-full max-w-md px-6 pt-6 flex justify-between items-center">
        {step > 0 && step < 4 && (
          <button 
            onClick={() => setStep((s) => s === 3 ? 2 : s - 1)}
            className="w-10 h-10 rounded-full bg-white shadow-premium flex items-center justify-center text-[#004D36] hover:bg-[#F2ECE4] transition-all btn-bouncy"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
        )}
        <div className="mx-auto flex items-center gap-2">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#004D36] to-[#0A6B4E] text-white flex items-center justify-center font-bold text-lg shadow-premium">
            B
          </div>
          <span className="font-outfit font-bold text-xl tracking-tight text-[#004D36]">
            Bite<span className="text-[#C5A880]">Buddy</span>
          </span>
        </div>
        {step > 0 && step < 4 && <div className="w-10 h-10" />} {/* Spacer */}
      </header>

      {/* Main Body Card */}
      <main className="relative z-10 w-full max-w-md px-4 mt-6 flex-grow flex items-center justify-center">
        <div className="w-full bg-white/70 backdrop-blur-md border border-white/50 rounded-[32px] shadow-premium overflow-hidden transition-all duration-300">
          
          {/* STEP 0: Welcome / Landing QR Screen */}
          {step === 0 && (
            <div className="p-8 flex flex-col items-center text-center space-y-8">
              <div className="space-y-3">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#004D36]/10 text-[#004D36] font-outfit font-semibold rounded-full text-xs tracking-wider uppercase">
                  <Sparkles className="w-3.5 h-3.5 text-[#C5A880]" />
                  Smart Dining Experience
                </span>
                <h1 className="text-3xl font-outfit font-extrabold text-[#004D36] tracking-tight">
                  Bite<span className="text-[#C5A880]">Buddy</span>
                </h1>
                <p className="text-gray-500 text-sm max-w-xs font-lora">
                  Transforming dining experiences through smart reservations, digital ordering, and table discovery.
                </p>
              </div>

              {/* QR Scanning Animation Block */}
              <div className="relative w-56 h-56 rounded-3xl border border-dashed border-[#C5A880] p-4 flex items-center justify-center bg-[#FAF8F5] animate-scan shadow-inner">
                <div className="w-44 h-44 rounded-2xl bg-white p-3 shadow-premium flex items-center justify-center">
                  <QrCode className="w-full h-full text-[#004D36]" strokeWidth={1.5} />
                </div>
                <div className="absolute bottom-2 bg-[#004D36] text-white font-outfit font-semibold text-[10px] px-3 py-1 rounded-full shadow tracking-wider uppercase flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-ping" />
                  Table QR Entrance
                </div>
              </div>

              <div className="w-full space-y-4">
                <button
                  onClick={handleNextFromWelcome}
                  className="w-full py-4.5 bg-gradient-to-r from-[#004D36] to-[#0A6B4E] hover:from-[#003B2A] hover:to-[#096045] text-white font-outfit font-bold rounded-2xl shadow-premium hover:shadow-premium-hover transition-all transform active:scale-95 btn-bouncy flex items-center justify-center gap-2"
                >
                  Get Started
                  <ChevronRight className="w-5 h-5" />
                </button>

                {/* English/Hindi language Toggle */}
                <div className="flex items-center justify-center gap-1.5 bg-[#FAF8F5] p-1 border border-gray-200/50 rounded-xl w-32 mx-auto">
                  <button
                    onClick={() => setLanguage('EN')}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-outfit font-bold transition-all ${language === 'EN' ? 'bg-[#004D36] text-white shadow' : 'text-gray-400'}`}
                  >
                    EN
                  </button>
                  <button
                    onClick={() => setLanguage('HI')}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-outfit font-bold transition-all ${language === 'HI' ? 'bg-[#004D36] text-white shadow' : 'text-gray-400'}`}
                  >
                    हिंदी
                  </button>
                </div>
              </div>

              <div className="pt-2 flex items-center gap-1.5 text-gray-400 text-xs">
                <span className="w-2 h-2 rounded-full bg-green-500" />
                Works offline inside restaurant WiFi
              </div>
            </div>
          )}

          {/* STEP 1: Guest Info Form & Preference */}
          {step === 1 && (
            <form onSubmit={handleNextFromInfo} className="p-6 md:p-8 space-y-6">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <span className="w-6 h-6 rounded-full bg-[#004D36] text-white flex items-center justify-center font-outfit text-xs font-bold shadow">1</span>
                  <h2 className="text-xl font-outfit font-bold text-[#004D36]">Book Your Table</h2>
                </div>
                <p className="text-gray-500 text-xs pl-8 font-lora">Choose your dining settings to begin the journey</p>
              </div>

              {/* Guest Details */}
              <div className="space-y-5">
                {/* Dining Preference Option cards (Now displayed first!) */}
                <div>
                  <label className="block text-xs font-outfit font-bold text-gray-500 mb-2.5 uppercase tracking-wider">
                    Dining preference
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setDiningMode('dine_in')}
                      className={`p-4 rounded-2xl border transition-all text-left flex flex-col justify-between h-28 relative ${
                        diningMode === 'dine_in'
                          ? 'border-[#004D36] bg-[#004D36]/5 ring-2 ring-[#004D36]'
                          : 'border-gray-200 bg-white hover:border-gray-300'
                      }`}
                    >
                      <Utensils className={`w-6 h-6 ${diningMode === 'dine_in' ? 'text-[#004D36]' : 'text-gray-400'}`} />
                      <div>
                        <div className="font-outfit font-bold text-sm text-[#004D36]">Dine-in</div>
                        <div className="text-[10px] text-gray-500 leading-tight mt-0.5">Enjoy your meal at our table</div>
                      </div>
                      {diningMode === 'dine_in' && (
                        <div className="absolute top-2 right-2 w-5 h-5 bg-[#004D36] rounded-full flex items-center justify-center shadow">
                          <Check className="w-3.5 h-3.5 text-white" />
                        </div>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDiningMode('take_away')}
                      className={`p-4 rounded-2xl border transition-all text-left flex flex-col justify-between h-28 relative ${
                        diningMode === 'take_away'
                          ? 'border-[#004D36] bg-[#004D36]/5 ring-2 ring-[#004D36]'
                          : 'border-gray-200 bg-white hover:border-gray-300'
                      }`}
                    >
                      <ShoppingBag className={`w-6 h-6 ${diningMode === 'take_away' ? 'text-[#004D36]' : 'text-gray-400'}`} />
                      <div>
                        <div className="font-outfit font-bold text-sm text-[#004D36]">Take-away</div>
                        <div className="text-[10px] text-gray-500 leading-tight mt-0.5">Grab your order & go anywhere</div>
                      </div>
                      {diningMode === 'take_away' && (
                        <div className="absolute top-2 right-2 w-5 h-5 bg-[#004D36] rounded-full flex items-center justify-center shadow">
                          <Check className="w-3.5 h-3.5 text-white" />
                        </div>
                      )}
                    </button>
                  </div>
                </div>

                {/* Guest Details */}
                <div className="glass-panel-dark p-4 rounded-2xl space-y-3">
                  <div>
                    <label className="block text-xs font-outfit font-bold text-[#004D36] mb-1.5 uppercase tracking-wider">Your Name *</label>
                    <input
                      type="text"
                      required
                      autoFocus
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      className="w-full px-4 py-3 bg-white border border-[#004D36]/10 rounded-xl text-[#1C1C1C] placeholder-gray-400 font-outfit focus:outline-none focus:ring-2 focus:ring-[#004D36]/20 focus:border-[#004D36] transition-all text-sm"
                      placeholder="e.g. Rahul Sharma"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-outfit font-bold text-[#004D36] mb-1.5 uppercase tracking-wider">Phone Number *</label>
                    <input
                      type="tel"
                      required
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      className="w-full px-4 py-3 bg-white border border-[#004D36]/10 rounded-xl text-[#1C1C1C] placeholder-gray-400 font-outfit focus:outline-none focus:ring-2 focus:ring-[#004D36]/20 focus:border-[#004D36] transition-all text-sm"
                      placeholder="+91 98765 43210"
                    />
                  </div>
                </div>

                {/* Party Size Selector (Conditionally rendered for Dine-In only!) */}
                {diningMode === 'dine_in' && (
                  <div className="animate-fade-in space-y-2">
                    <label className="block text-xs font-outfit font-bold text-gray-500 mb-2 uppercase tracking-wider flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-[#C5A880]" />
                      How many guests?
                    </label>
                    <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                      {PARTY_SIZES.map((size) => (
                        <button
                          key={size}
                          type="button"
                          onClick={() => setPartySize(size)}
                          className={`py-3 rounded-xl border text-sm font-outfit font-bold transition-all shadow-sm flex items-center justify-center ${
                            partySize === size
                              ? 'border-[#004D36] bg-[#004D36] text-white shadow-premium'
                              : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300'
                          }`}
                        >
                          {size}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Action */}
              <button
                type="submit"
                className="w-full py-4 bg-[#004D36] text-white font-outfit font-bold rounded-2xl shadow-premium hover:shadow-premium-hover transition-all btn-bouncy flex items-center justify-center gap-2"
              >
                {diningMode === 'dine_in' ? 'Select Table' : 'Continue'}
                <ChevronRight className="w-5 h-5" />
              </button>
            </form>
          )}

          {/* STEP 2: Interactive SVG Table Map */}
          {step === 2 && (
            <div className="p-5 flex flex-col space-y-4 animate-fade-in">
              {!hasAvailableTableForParty && !tableLoading && tables.length > 0 ? (
                /* REGRET MESSAGE VIEW */
                <div className="p-4 flex flex-col items-center text-center space-y-6">
                  <div className="relative inline-flex items-center justify-center w-20 h-20 rounded-3xl bg-amber-500/10 text-amber-600 border border-amber-500/20 shadow-inner mb-2 animate-pulse">
                    <AlertTriangle className="w-10 h-10" />
                  </div>
                  
                  <div className="space-y-2">
                    <h2 className="text-2xl font-outfit font-extrabold text-[#004D36]">No Suitable Tables</h2>
                    <p className="text-gray-500 text-sm font-lora leading-relaxed max-w-sm">
                      We regret to inform you that all tables matching your party of <strong>{partySize}</strong> are currently occupied, or do not meet our seating optimization policy (max {partySize >= 6 ? '2' : '1'} wasted seat{partySize >= 6 ? 's' : ''}).
                    </p>
                  </div>

                  <div className="w-full bg-[#FAF8F5] border border-gray-200/50 p-4 rounded-2xl space-y-3 shadow-inner text-left">
                    <h4 className="font-outfit font-bold text-xs text-[#004D36] flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#C5A880]" />
                      Estimated Wait Time: 10 - 15 mins
                    </h4>
                    <p className="text-[10px] text-gray-500 font-lora leading-relaxed">
                      Join our waiting queue! We will notify you and secure a suitable table (Table {partySize <= 2 ? '1, 2, 7, 9 or 12' : partySize <= 4 ? '4, 5, 6, 8, 11 or 15' : '3 or 10'}) the moment it opens.
                    </p>
                  </div>

                  <div className="w-full space-y-2.5 pt-2">
                    <button
                      onClick={handleSubmitCheckIn}
                      disabled={loading}
                      className="w-full py-4 bg-gradient-to-r from-[#004D36] to-[#0A6B4E] text-white font-outfit font-bold rounded-2xl shadow-premium hover:shadow-premium-hover transition-all flex items-center justify-center gap-2 btn-bouncy"
                    >
                      {loading ? (
                        <>
                          <span className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
                          Joining Waitlist...
                        </>
                      ) : (
                        <>
                          Join Waiting List
                          <ChevronRight className="w-5 h-5" />
                        </>
                      )}
                    </button>
                    
                    <button
                      onClick={() => setStep(1)}
                      className="w-full py-3.5 border border-[#004D36]/10 text-[#004D36] font-outfit font-bold rounded-2xl hover:bg-gray-100 transition-all text-xs"
                    >
                      ← Change Party Size / Settings
                    </button>
                  </div>
                </div>
              ) : (
                /* REGULAR MAP AND SELECTION VIEW */
                <>
                  <div>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-[#004D36] text-white flex items-center justify-center font-outfit text-xs font-bold shadow">2</span>
                        <h2 className="text-xl font-outfit font-bold text-[#004D36]">Choose Your Table</h2>
                      </div>
                      <button 
                        onClick={loadTables}
                        className="p-1.5 rounded-full hover:bg-gray-100 transition-all active:scale-90"
                        title="Refresh Table Availability"
                      >
                        <Clock className="w-4 h-4 text-[#C5A880]" />
                      </button>
                    </div>
                    <p className="text-gray-500 text-xs pl-8 font-lora">Tap on an available table matching your party size.</p>
                  </div>

                  {error && (
                    <div className="p-3.5 bg-red-50 border border-red-200/50 rounded-2xl text-xs text-red-700 font-outfit animate-shake">
                      ⚠️ {error}
                    </div>
                  )}

                  {/* Status color legends grid */}
                  <div className="grid grid-cols-4 gap-2 bg-[#FAF8F5] p-2.5 rounded-2xl border border-gray-100/50">
                    <div className="flex items-center gap-1.5 justify-center">
                      <span className="w-3 h-3 rounded-full bg-[#134D37]" />
                      <span className="text-[10px] font-outfit font-semibold text-[#134D37]">Available</span>
                    </div>
                    <div className="flex items-center gap-1.5 justify-center">
                      <span className="w-3 h-3 rounded-full bg-[#D97706]" />
                      <span className="text-[10px] font-outfit font-semibold text-[#D97706]">Reserved</span>
                    </div>
                    <div className="flex items-center gap-1.5 justify-center">
                      <span className="w-3 h-3 rounded-full bg-[#DC2626]" />
                      <span className="text-[10px] font-outfit font-semibold text-[#DC2626]">Occupied</span>
                    </div>
                    <div className="flex items-center gap-1.5 justify-center">
                      <span className="w-3 h-3 rounded-full bg-[#E5E7EB]" />
                      <span className="text-[10px] font-outfit font-semibold text-gray-400">Restricted</span>
                    </div>
                  </div>

                  {/* SVG Map Container viewport */}
                  <div className="relative border border-gray-200 rounded-[24px] overflow-hidden bg-[#FAF8F5] shadow-inner h-80">
                    
                    {/* SVG Zoom / Recenter tools */}
                    <div className="absolute right-3 top-3 z-20 flex flex-col gap-1.5">
                      <button 
                        onClick={() => handleZoom(1.2)}
                        className="w-8 h-8 rounded-lg bg-white border border-gray-200 shadow flex items-center justify-center text-gray-600 active:scale-95 transition-all"
                      >
                        <Maximize2 className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => handleZoom(0.8)}
                        className="w-8 h-8 rounded-lg bg-white border border-gray-200 shadow flex items-center justify-center text-gray-600 active:scale-95 transition-all"
                      >
                        <Minimize2 className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={handleRecenter}
                        className="w-8 h-8 rounded-lg bg-white border border-gray-200 shadow flex items-center justify-center text-gray-600 active:scale-95 transition-all"
                        title="Recenter Map"
                      >
                        <Compass className="w-4 h-4 text-[#C5A880]" />
                      </button>
                    </div>

                    {tableLoading ? (
                      <div className="absolute inset-0 z-10 bg-white/60 backdrop-blur-xs flex flex-col items-center justify-center">
                        <span className="animate-spin w-8 h-8 border-2 border-[#004D36] border-t-transparent rounded-full mb-2" />
                        <span className="text-xs font-outfit text-gray-500">Updating floorplan...</span>
                      </div>
                    ) : null}

                    {/* SVG Interactive Floor Plan Canvas */}
                    <div 
                      ref={mapContainerRef}
                      className="w-full h-full cursor-grab active:cursor-grabbing flex items-center justify-center transition-all duration-300"
                      style={{
                        transform: `scale(${zoom}) translate(${panX}px, ${panY}px)`
                      }}
                    >
                      <svg 
                        viewBox="0 0 450 350" 
                        className="w-full h-full max-h-[300px]"
                        xmlns="http://www.w3.org/2000/svg"
                      >
                        {/* Areas Outline and Walls */}
                        <rect x="10" y="10" width="430" height="330" rx="15" fill="none" stroke="#E5E7EB" strokeWidth="2" strokeDasharray="6 4" />
                        
                        {/* Label sections */}
                        <text x="70" y="30" fill="#9CA3AF" fontSize="10" fontWeight="bold" fontFamily="Outfit">OUTDOOR AREA</text>
                        <text x="70" y="150" fill="#9CA3AF" fontSize="10" fontWeight="bold" fontFamily="Outfit">INDOOR DINING</text>
                        <text x="30" y="270" fill="#9CA3AF" fontSize="10" fontWeight="bold" fontFamily="Outfit">PRIVATE ROOM</text>
                        <text x="350" y="270" fill="#9CA3AF" fontSize="10" fontWeight="bold" fontFamily="Outfit">COUNTER / POS</text>

                        {/* Section Boundary Lines */}
                        <line x1="10" y1="120" x2="440" y2="120" stroke="#F3F4F6" strokeWidth="2" />
                        <line x1="220" y1="240" x2="220" y2="340" stroke="#F3F4F6" strokeWidth="2" />

                        {/* Table Renderings mapped to real IDs */}
                        {/* Outdoor Area tables */}
                        {/* T-01 */}
                        <g 
                          onClick={() => handleTableClick('T-01')}
                          className="cursor-pointer group"
                        >
                          <circle cx="50" cy="70" r="18" fill={getTableFill(getTableByUI('T-01')?.status || 'available', String(selectedTable?.table_number) === '1', getTableByUI('T-01')?.capacity)} className="transition-all duration-300" />
                          <text x="50" y="73" fill="white" fontSize="9" fontWeight="bold" textAnchor="middle" fontFamily="Outfit">T-01</text>
                          <text x="50" y="98" fill="#6B7280" fontSize="8" textAnchor="middle" fontFamily="Outfit">2 Seats</text>
                        </g>

                        {/* T-02 */}
                        <g 
                          onClick={() => handleTableClick('T-02')}
                          className="cursor-pointer group"
                        >
                          <circle cx="120" cy="70" r="18" fill={getTableFill(getTableByUI('T-02')?.status || 'available', String(selectedTable?.table_number) === '2', getTableByUI('T-02')?.capacity)} className="transition-all duration-300" />
                          <text x="120" y="73" fill="white" fontSize="9" fontWeight="bold" textAnchor="middle" fontFamily="Outfit">T-02</text>
                          <text x="120" y="98" fill="#6B7280" fontSize="8" textAnchor="middle" fontFamily="Outfit">2 Seats</text>
                        </g>

                        {/* T-03 */}
                        <g 
                          onClick={() => handleTableClick('T-03')}
                          className="cursor-pointer group"
                        >
                          <rect x="180" y="52" width="48" height="36" rx="6" fill={getTableFill(getTableByUI('T-03')?.status || 'available', String(selectedTable?.table_number) === '3', getTableByUI('T-03')?.capacity)} className="transition-all duration-300" />
                          <text x="204" y="73" fill="white" fontSize="9" fontWeight="bold" textAnchor="middle" fontFamily="Outfit">T-03</text>
                          <text x="204" y="98" fill="#6B7280" fontSize="8" textAnchor="middle" fontFamily="Outfit">6 Seats</text>
                        </g>

                        {/* T-04 */}
                        <g 
                          onClick={() => handleTableClick('T-04')}
                          className="cursor-pointer group"
                        >
                          <rect x="260" y="52" width="36" height="36" rx="6" fill={getTableFill(getTableByUI('T-04')?.status || 'available', String(selectedTable?.table_number) === '4', getTableByUI('T-04')?.capacity)} className="transition-all duration-300" />
                          <text x="278" y="73" fill="white" fontSize="9" fontWeight="bold" textAnchor="middle" fontFamily="Outfit">T-04</text>
                          <text x="278" y="98" fill="#6B7280" fontSize="8" textAnchor="middle" fontFamily="Outfit">4 Seats</text>
                        </g>

                        {/* T-05 */}
                        <g 
                          onClick={() => handleTableClick('T-05')}
                          className="cursor-pointer group"
                        >
                          <rect x="330" y="52" width="36" height="36" rx="6" fill={getTableFill(getTableByUI('T-05')?.status || 'available', String(selectedTable?.table_number) === '5', getTableByUI('T-05')?.capacity)} className="transition-all duration-300" />
                          <text x="348" y="73" fill="white" fontSize="9" fontWeight="bold" textAnchor="middle" fontFamily="Outfit">T-05</text>
                          <text x="348" y="98" fill="#6B7280" fontSize="8" textAnchor="middle" fontFamily="Outfit">4 Seats</text>
                        </g>

                        {/* Indoor dining area tables */}
                        {/* T-06 */}
                        <g 
                          onClick={() => handleTableClick('T-06')}
                          className="cursor-pointer group"
                        >
                          <rect x="50" y="160" width="36" height="36" rx="6" fill={getTableFill(getTableByUI('T-06')?.status || 'available', String(selectedTable?.table_number) === '6', getTableByUI('T-06')?.capacity)} className="transition-all duration-300" />
                          <text x="68" y="181" fill="white" fontSize="9" fontWeight="bold" textAnchor="middle" fontFamily="Outfit">T-06</text>
                          <text x="68" y="206" fill="#6B7280" fontSize="8" textAnchor="middle" fontFamily="Outfit">4 Seats</text>
                        </g>

                        {/* T-07 */}
                        <g 
                          onClick={() => handleTableClick('T-07')}
                          className="cursor-pointer group"
                        >
                          <circle cx="140" cy="178" r="18" fill={getTableFill(getTableByUI('T-07')?.status || 'available', String(selectedTable?.table_number) === '7', getTableByUI('T-07')?.capacity)} className="transition-all duration-300" />
                          <text x="140" y="181" fill="white" fontSize="9" fontWeight="bold" textAnchor="middle" fontFamily="Outfit">T-07</text>
                          <text x="140" y="206" fill="#6B7280" fontSize="8" textAnchor="middle" fontFamily="Outfit">2 Seats</text>
                        </g>

                        {/* T-08 */}
                        <g 
                          onClick={() => handleTableClick('T-08')}
                          className="cursor-pointer group"
                        >
                          <rect x="200" y="160" width="36" height="36" rx="6" fill={getTableFill(getTableByUI('T-08')?.status || 'available', String(selectedTable?.table_number) === '8', getTableByUI('T-08')?.capacity)} className="transition-all duration-300" />
                          <text x="218" y="181" fill="white" fontSize="9" fontWeight="bold" textAnchor="middle" fontFamily="Outfit">T-08</text>
                          <text x="218" y="206" fill="#6B7280" fontSize="8" textAnchor="middle" fontFamily="Outfit">4 Seats</text>
                        </g>

                        {/* T-09 */}
                        <g 
                          onClick={() => handleTableClick('T-09')}
                          className="cursor-pointer group"
                        >
                          <circle cx="280" cy="178" r="18" fill={getTableFill(getTableByUI('T-09')?.status || 'available', String(selectedTable?.table_number) === '9', getTableByUI('T-09')?.capacity)} className="transition-all duration-300" />
                          <text x="280" y="181" fill="white" fontSize="9" fontWeight="bold" textAnchor="middle" fontFamily="Outfit">T-09</text>
                          <text x="280" y="206" fill="#6B7280" fontSize="8" textAnchor="middle" fontFamily="Outfit">2 Seats</text>
                        </g>

                        {/* T-10 */}
                        <g 
                          onClick={() => handleTableClick('T-10')}
                          className="cursor-pointer group"
                        >
                          <rect x="330" y="160" width="70" height="36" rx="6" fill={getTableFill(getTableByUI('T-10')?.status || 'available', String(selectedTable?.table_number) === '10', getTableByUI('T-10')?.capacity)} className="transition-all duration-300" />
                          <text x="365" y="181" fill="white" fontSize="9" fontWeight="bold" textAnchor="middle" fontFamily="Outfit">T-10</text>
                          <text x="365" y="206" fill="#6B7280" fontSize="8" textAnchor="middle" fontFamily="Outfit">8 Seats</text>
                        </g>

                        {/* Private room section (VIP tables) */}
                        {/* VIP-1 */}
                        <g 
                          onClick={() => handleTableClick('VIP-1')}
                          className="cursor-pointer group"
                        >
                          <circle cx="90" cy="285" r="24" fill={getTableFill(getTableByUI('VIP-1')?.status || 'available', String(selectedTable?.table_number) === '13', getTableByUI('VIP-1')?.capacity)} className="transition-all duration-300" />
                          <text x="90" y="288" fill="white" fontSize="8" fontWeight="bold" textAnchor="middle" fontFamily="Outfit">VIP-1</text>
                          <text x="90" y="322" fill="#6B7280" fontSize="8" textAnchor="middle" fontFamily="Outfit">10 Seats</text>
                        </g>

                        {/* T-11 */}
                        <g 
                          onClick={() => handleTableClick('T-11')}
                          className="cursor-pointer group"
                        >
                          <rect x="180" y="267" width="36" height="36" rx="6" fill={getTableFill(getTableByUI('T-11')?.status || 'available', String(selectedTable?.table_number) === '11', getTableByUI('T-11')?.capacity)} className="transition-all duration-300" />
                          <text x="198" y="288" fill="white" fontSize="9" fontWeight="bold" textAnchor="middle" fontFamily="Outfit">T-11</text>
                          <text x="198" y="313" fill="#6B7280" fontSize="8" textAnchor="middle" fontFamily="Outfit">4 Seats</text>
                        </g>
                        
                        {/* Entrance door marker */}
                        <path d="M 220,335 L 260,335" stroke="#C5A880" strokeWidth="4" />
                        <text x="240" y="327" fill="#C5A880" fontSize="7" fontWeight="bold" textAnchor="middle" fontFamily="Outfit">ENTRY</text>

                        {/* Kitchen boundary marker */}
                        <rect x="350" y="295" width="80" height="35" fill="#E5E7EB" rx="4" />
                        <text x="390" y="316" fill="#6B7280" fontSize="8" fontWeight="bold" textAnchor="middle" fontFamily="Outfit">KITCHEN</text>
                      </svg>
                    </div>
                  </div>

                  {/* Map interaction feedback footer */}
                  {selectedTable ? (
                    <div className="p-4 bg-[#004D36]/5 border border-[#004D36]/10 rounded-2xl flex items-center justify-between shadow-sm animate-fade-in">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 bg-[#004D36] rounded-xl flex flex-col justify-center items-center text-white shadow-premium">
                          <span className="font-outfit text-xs font-semibold uppercase opacity-75">Table</span>
                          <span className="font-outfit text-base font-bold leading-tight">{selectedTable.table_number}</span>
                        </div>
                        <div>
                          <h4 className="font-outfit font-bold text-sm text-[#004D36]">Seating Capacity: {selectedTable.capacity}</h4>
                          <p className="text-[10px] text-gray-500 leading-tight mt-0.5">{selectedTable.section || 'Indoor Area'} • Est. wait 0-5 min</p>
                        </div>
                      </div>
                      <button
                        onClick={handleSelectTableWithHold}
                        disabled={loading}
                        className="px-5 py-3 bg-[#004D36] text-white font-outfit font-bold rounded-xl text-xs shadow hover:bg-[#0A6B4E] transition-all btn-bouncy"
                      >
                        Select Table
                      </button>
                    </div>
                  ) : (
                    <div className="p-4 bg-white border border-gray-200 rounded-2xl flex items-center justify-between shadow-sm text-center">
                      <div className="mx-auto flex flex-col items-center gap-1">
                        <Info className="w-5 h-5 text-[#C5A880] mb-0.5" />
                        <h4 className="font-outfit font-bold text-sm text-[#004D36]">No Table Selected</h4>
                        <p className="text-[10px] text-gray-500 font-lora">Tapping a table matching your size will activate selection.</p>
                      </div>
                    </div>
                  )}

                  {/* Alternate actions */}
                  <div className="flex gap-2.5 pt-2">
                    <button
                      onClick={() => setStep(1)}
                      className="flex-1 py-3 border border-[#004D36]/10 text-[#004D36] font-outfit font-bold rounded-xl hover:bg-gray-100 transition-all active:scale-95 text-xs text-center shadow-sm"
                    >
                      ← Back Settings
                    </button>
                    <button
                      onClick={handleSubmitCheckIn}
                      className="flex-1 py-3 bg-[#C5A880] text-white hover:bg-[#B79A72] font-outfit font-bold rounded-xl transition-all active:scale-95 text-xs text-center shadow-premium-gold"
                    >
                      Join Waitlist
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* STEP 3: Hold Hold countdown timer reservation confirmation */}
          {step === 3 && (
            <div className="p-6 md:p-8 space-y-6">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <span className="w-6 h-6 rounded-full bg-[#004D36] text-white flex items-center justify-center font-outfit text-xs font-bold shadow">3</span>
                  <h2 className="text-xl font-outfit font-bold text-[#004D36]">Confirm Reservation</h2>
                </div>
                <p className="text-gray-500 text-xs pl-8 font-lora">Review your temporary holding details</p>
              </div>

              {/* 10-Minute holding timer display */}
              <div className="p-4 rounded-2xl bg-orange-50 border border-orange-200/50 flex items-center justify-between">
                <div className="space-y-0.5">
                  <h3 className="font-outfit font-bold text-xs text-orange-800 uppercase tracking-wider">Holding Secured</h3>
                  <p className="text-[10px] text-orange-600 leading-tight">Your booking will expire in the shown time.</p>
                </div>
                <div className="flex items-center gap-2 bg-white px-4 py-2.5 rounded-xl border border-orange-200 shadow-sm">
                  <Hourglass className={`w-4 h-4 text-orange-500 ${timerSeconds < 120 ? 'animate-bounce' : 'animate-spin-slow'}`} />
                  <span className={`font-mono font-bold text-base ${timerSeconds < 120 ? 'text-red-600 animate-pulse' : 'text-orange-700'}`}>
                    {formatTimer(timerSeconds)}
                  </span>
                </div>
              </div>

              {/* Holding Details Overview Card */}
              {selectedTable && (
                <div className="border border-gray-200 rounded-[24px] overflow-hidden bg-white shadow-sm">
                  {/* Styled Image mock block representing slide detail card */}
                  <div className="h-28 bg-[#004D36] relative flex items-center justify-center overflow-hidden">
                    <div className="absolute inset-0 bg-cover bg-center opacity-30" style={{ backgroundImage: "url('https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=500&q=80')" }} />
                    <div className="absolute top-3 left-3 bg-[#FAF8F5]/90 border border-gray-100 text-[#004D36] px-2.5 py-1 rounded-lg text-xs font-outfit font-bold shadow">
                      {selectedTable.section}
                    </div>
                    <div className="relative text-white text-center">
                      <span className="font-outfit text-[10px] uppercase opacity-75">Table Selected</span>
                      <h3 className="text-2xl font-outfit font-black tracking-wide leading-tight">{selectedTable.table_number}</h3>
                    </div>
                  </div>
                  
                  {/* Detailed specs */}
                  <div className="p-4 space-y-2.5">
                    <div className="flex justify-between items-center text-xs py-1 border-b border-gray-100">
                      <span className="text-gray-400">Capacity</span>
                      <span className="font-outfit font-bold text-[#004D36]">{selectedTable.capacity} guests</span>
                    </div>
                    <div className="flex justify-between items-center text-xs py-1 border-b border-gray-100">
                      <span className="text-gray-400">Section</span>
                      <span className="font-outfit font-semibold text-[#004D36]">{selectedTable.section}</span>
                    </div>
                    <div className="flex justify-between items-center text-xs py-1 border-b border-gray-100">
                      <span className="text-gray-400">Dining preference</span>
                      <span className="font-outfit font-semibold text-[#004D36] capitalize">{diningMode.replace('_', ' ')}</span>
                    </div>
                    <div className="flex justify-between items-center text-xs py-1">
                      <span className="text-gray-400">Est. Wait Time</span>
                      <span className="font-outfit font-semibold text-green-600">0 - 5 minutes</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Holding Warning details stub */}
              <div className="p-3 bg-[#FAF8F5] border border-gray-200/50 rounded-xl flex items-start gap-2.5">
                <Check className="w-4 h-4 text-green-500 mt-0.5" />
                <p className="text-[10px] text-gray-500 font-lora leading-relaxed">
                  Your table allocation guarantees immediate kitchen access without double-booking.
                </p>
              </div>

              {/* Action layout */}
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={handleCancelHold}
                  disabled={loading}
                  className="flex-1 py-3.5 border border-[#004D36]/10 text-[#004D36] font-outfit font-bold rounded-xl hover:bg-gray-100 transition-all text-xs disabled:opacity-50"
                >
                  Change Table
                </button>
                <button
                  type="button"
                  onClick={handleConfirmHold}
                  disabled={loading}
                  className="flex-[2] py-3.5 bg-[#004D36] text-white font-outfit font-bold rounded-xl shadow-premium hover:bg-[#0A6B4E] transition-all text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {loading ? (
                    <>
                      <span className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
                      Securing...
                    </>
                  ) : (
                    <>
                      Confirm Booking
                      <ChevronRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* STEP 4: Success Confirmed Screen */}
          {step === 4 && (
            <div className="p-6 md:p-8 text-center space-y-6 flex flex-col items-center">
              
              {/* Confetti success checkmark ring */}
              <div className="relative">
                <div className="w-20 h-20 bg-green-50 rounded-full flex items-center justify-center border-2 border-green-200 shadow-sm">
                  <Check className="w-10 h-10 text-green-600 animate-bounce" strokeWidth={3} />
                </div>
                <div className="absolute -top-1 -right-1 w-5 h-5 bg-[#C5A880] rounded-full flex items-center justify-center text-[10px] animate-pulse">
                  🎉
                </div>
              </div>

              <div className="space-y-1">
                <h2 className="text-2xl font-outfit font-extrabold text-[#004D36]">
                  {diningMode === 'dine_in' ? 'Reservation Confirmed!' : 'Takeaway Ready!'}
                </h2>
                <p className="text-gray-400 text-xs font-lora">
                  {diningMode === 'dine_in' 
                    ? "Your table is successfully seated. Let's feast!" 
                    : "Your digital order session is ready. Let's feast!"}
                </p>
              </div>

              {/* Reservation card detail block for Dine-in */}
              {diningMode === 'dine_in' && selectedTable && (
                <div className="w-full bg-[#FAF8F5] border border-gray-200/50 rounded-2xl p-4 space-y-3 shadow-sm">
                  <div className="grid grid-cols-2 gap-2 text-left">
                    <div>
                      <span className="text-[10px] text-gray-400 uppercase tracking-wider block">Table Number</span>
                      <span className="font-outfit font-bold text-sm text-[#004D36]">{selectedTable.table_number}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-gray-400 uppercase tracking-wider block">Capacity</span>
                      <span className="font-outfit font-bold text-sm text-[#004D36]">{selectedTable.capacity} Seats</span>
                    </div>
                    <div className="pt-1.5 border-t border-gray-200/50">
                      <span className="text-[10px] text-gray-400 uppercase tracking-wider block">Section</span>
                      <span className="font-outfit font-bold text-xs text-[#004D36]">{selectedTable.section}</span>
                    </div>
                    <div className="pt-1.5 border-t border-gray-200/50">
                      <span className="text-[10px] text-gray-400 uppercase tracking-wider block">Dining mode</span>
                      <span className="font-outfit font-bold text-xs text-[#004D36] capitalize">{diningMode.replace('_', ' ')}</span>
                    </div>
                  </div>
                  
                  <div className="pt-2 border-t border-gray-200 text-left space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-gray-400">Session Token:</span>
                      <span className="font-mono font-bold text-gray-700">{successSessionCode}</span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-gray-400">Booking Time:</span>
                      <span className="font-outfit font-semibold text-gray-700">Just Now</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Takeaway Details Overview Card */}
              {diningMode === 'take_away' && (
                <div className="w-full bg-[#FAF8F5] border border-gray-200/50 rounded-2xl p-4 space-y-3 shadow-sm text-left">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-[10px] text-gray-400 uppercase tracking-wider block">Customer Name</span>
                      <span className="font-outfit font-bold text-sm text-[#004D36]">{guestName}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-gray-400 uppercase tracking-wider block">Dining Preference</span>
                      <span className="font-outfit font-bold text-sm text-[#C5A880] flex items-center gap-1">
                        <ShoppingBag className="w-3.5 h-3.5" /> Takeaway
                      </span>
                    </div>
                    <div className="pt-1.5 border-t border-gray-200/50">
                      <span className="text-[10px] text-gray-400 uppercase tracking-wider block">Session Code</span>
                      <span className="font-mono font-bold text-xs text-[#004D36]">{successSessionCode}</span>
                    </div>
                    <div className="pt-1.5 border-t border-gray-200/50">
                      <span className="text-[10px] text-gray-400 uppercase tracking-wider block">Status</span>
                      <span className="font-outfit font-bold text-xs text-green-600 flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-ping" /> Active
                      </span>
                    </div>
                  </div>
                  
                  <div className="pt-2 border-t border-gray-200 space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-gray-400">Guest Contact:</span>
                      <span className="font-outfit font-semibold text-gray-700">{phoneNumber}</span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-gray-400">Initialised Time:</span>
                      <span className="font-outfit font-semibold text-gray-700">Just Now</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Scannable Session sharing QR Code OR Minimal beautiful logo visual */}
              {diningMode === 'dine_in' ? (
                <div className="space-y-2 p-4 bg-white border border-gray-200 rounded-2xl w-full flex flex-col items-center">
                  <span className="text-[10px] font-outfit font-bold text-[#004D36] uppercase tracking-wider">Group Join Menu QR</span>
                  <div className="w-36 h-36 bg-[#FAF8F5] border border-dashed border-[#C5A880] p-2 rounded-xl flex items-center justify-center shadow-inner">
                    {shareQrCode ? (
                      <img src={shareQrCode} alt="Join QR Code" className="w-full h-full mix-blend-multiply" />
                    ) : (
                      <div className="w-full h-full animate-pulse bg-gray-100 rounded-lg" />
                    )}
                  </div>
                  <p className="text-[9px] text-gray-500 font-lora max-w-xs text-center leading-relaxed">
                    Share this screen with your dining friends. Co-diners can scan to join your live ordering session!
                  </p>
                </div>
              ) : (
                /* Minimal beautiful logo visual of BiteBuddy for Takeaway */
                <div className="w-full p-6 bg-gradient-to-tr from-[#FAF8F5] to-white border border-gray-200/60 rounded-3xl flex flex-col items-center space-y-4 shadow-sm relative overflow-hidden">
                  {/* Subtle decorative background blur glow */}
                  <div className="absolute -top-12 -right-12 w-24 h-24 rounded-full bg-[#C5A880]/10 blur-xl pointer-events-none" />
                  <div className="absolute -bottom-12 -left-12 w-24 h-24 rounded-full bg-[#004D36]/5 blur-xl pointer-events-none" />

                  {/* Pulsing container with outer dashed ring */}
                  <div className="relative w-36 h-36 flex items-center justify-center">
                    {/* Golden dashed rotating ring */}
                    <div className="absolute inset-0 rounded-full border-2 border-dashed border-[#C5A880]/50 animate-spin-slow" />
                    
                    {/* Outer glowing border */}
                    <div className="absolute w-28 h-28 rounded-full bg-[#004D36]/5 border border-[#004D36]/10 animate-ping-slow animate-pulse-slow" />
                    
                    {/* Inner elegant glassmorphic sphere with brand gold/green elements */}
                    <div className="w-24 h-24 rounded-full bg-gradient-to-tr from-[#004D36] to-[#0A6B4E] shadow-premium flex flex-col items-center justify-center text-white relative border border-white/10 select-none animate-pulse-slow">
                      <div className="w-9 h-9 rounded-2xl bg-white/10 backdrop-blur-md flex items-center justify-center border border-white/20 shadow-inner mb-0.5">
                        <ShoppingBag className="w-4.5 h-4.5 text-[#C5A880]" />
                      </div>
                      <span className="font-outfit font-black text-xl tracking-tight leading-none text-white">B<span className="text-[#C5A880]">Buddy</span></span>
                      <span className="text-[6.5px] font-outfit font-extrabold tracking-widest uppercase text-[#C5A880]/90 mt-0.5">FEAST MODE</span>
                    </div>
                  </div>

                  <div className="space-y-1 max-w-xs text-center">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-[#004D36]/10 text-[#004D36] font-outfit font-bold rounded-full text-[9px] uppercase tracking-wider">
                      <Sparkles className="w-2.5 h-2.5 text-[#C5A880]" /> Instant ordering active
                    </span>
                    <p className="text-[10px] text-gray-500 font-lora leading-relaxed px-2">
                      Your digital takeaway session has been generated. You can now browse our premium menu, customize your dishes, and place your order directly.
                    </p>
                  </div>
                </div>
              )}

              {/* Success CTAs */}
              <div className="w-full space-y-2.5">
                <button
                  type="button"
                  onClick={() => navigate(`/session/${successSessionCode}`)}
                  className="w-full py-4 bg-[#004D36] text-white font-outfit font-bold rounded-2xl shadow-premium hover:bg-[#0A6B4E] transition-all flex items-center justify-center gap-2 btn-bouncy"
                >
                  Proceed to Menu
                  <ChevronRight className="w-5 h-5" />
                </button>
                
                {diningMode === 'dine_in' && (
                  <button
                    type="button"
                    className="w-full py-3 border border-[#C5A880] text-[#C5A880] font-outfit font-bold rounded-2xl hover:bg-gray-100 transition-all flex items-center justify-center gap-2 text-xs"
                  >
                    <Share2 className="w-4 h-4" />
                    Share Reservation Details
                  </button>
                )}
              </div>
            </div>
          )}

          {/* STEP 5: Alternative Tables / Waitlist Error UI */}
          {step === 5 && (
            <div className="p-6 md:p-8 space-y-6">
              <div className="text-center flex flex-col items-center space-y-2">
                <div className="w-14 h-14 bg-orange-50 rounded-full flex items-center justify-center border border-orange-200">
                  <AlertTriangle className="w-8 h-8 text-orange-500 animate-pulse" />
                </div>
                <h2 className="text-xl font-outfit font-extrabold text-[#004D36] mt-2">Table Unavailable</h2>
                <p className="text-xs text-gray-500 font-lora max-w-xs leading-relaxed">
                  {error || 'This table was just booked by another diner. Our priority system ensures conflict-free orders.'}
                </p>
              </div>

              {/* Alternatives List */}
              <div className="space-y-3.5">
                <div className="flex items-center gap-1.5 text-xs text-[#004D36] font-outfit font-bold">
                  <Compass className="w-4 h-4 text-[#C5A880]" />
                  Recommended Alternative Tables
                </div>
                
                <div className="grid grid-cols-3 gap-2.5">
                  {/* Alternative Card 1 */}
                  <div className="border border-[#004D36]/20 bg-[#004D36]/5 p-3 rounded-2xl flex flex-col justify-between items-center text-center space-y-1 shadow-sm">
                    <span className="bg-[#004D36] text-white px-2 py-0.5 rounded text-[8px] font-outfit font-bold uppercase tracking-wider scale-90">Best Match</span>
                    <span className="font-outfit font-black text-[#004D36] text-sm">T-06</span>
                    <span className="text-[8px] text-gray-500 font-lora">Garden Area</span>
                    <div className="pt-1.5 border-t border-gray-100 w-full flex items-center justify-center gap-1 text-[8px] text-green-600 font-semibold uppercase">
                      <Clock className="w-2.5 h-2.5" />
                      0 - 5 min
                    </div>
                  </div>

                  {/* Alternative Card 2 */}
                  <div className="border border-gray-200 bg-white p-3 rounded-2xl flex flex-col justify-between items-center text-center space-y-1 shadow-sm">
                    <span className="w-2 h-2" />
                    <span className="font-outfit font-black text-[#004D36] text-sm">T-03</span>
                    <span className="text-[8px] text-gray-500 font-lora">Garden Area</span>
                    <div className="pt-1.5 border-t border-gray-100 w-full flex items-center justify-center gap-1 text-[8px] text-[#C5A880] font-semibold uppercase">
                      <Clock className="w-2.5 h-2.5" />
                      5 - 10 min
                    </div>
                  </div>

                  {/* Alternative Card 3 */}
                  <div className="border border-gray-200 bg-white p-3 rounded-2xl flex flex-col justify-between items-center text-center space-y-1 shadow-sm">
                    <span className="w-2 h-2" />
                    <span className="font-outfit font-black text-[#004D36] text-sm">T-08</span>
                    <span className="text-[8px] text-gray-500 font-lora">Indoor Area</span>
                    <div className="pt-1.5 border-t border-gray-100 w-full flex items-center justify-center gap-1 text-[8px] text-[#C5A880] font-semibold uppercase">
                      <Clock className="w-2.5 h-2.5" />
                      5 - 10 min
                    </div>
                  </div>
                </div>
              </div>

              {/* Join Waitlist Block */}
              <div className="bg-[#FAF8F5] border border-gray-200 rounded-2xl p-4 flex justify-between items-center shadow-inner">
                <div className="space-y-0.5">
                  <h4 className="font-outfit font-bold text-xs text-[#004D36]">Prefer to wait?</h4>
                  <p className="text-[10px] text-gray-400 font-lora">We'll alert you as soon as a preferred table clears.</p>
                </div>
                <div className="text-right space-y-0.5">
                  <span className="bg-[#C5A880]/15 text-[#C5A880] px-2.5 py-0.5 rounded-full text-[10px] font-outfit font-bold shadow-sm inline-block">3 Groups Ahead</span>
                  <p className="text-[9px] text-[#C5A880] font-outfit font-semibold uppercase tracking-wider">Est: 10 - 15 mins</p>
                </div>
              </div>

              {/* Action layout */}
              <div className="flex gap-2.5 pt-1.5">
                <button
                  onClick={() => setStep(2)}
                  className="flex-1 py-3.5 border border-gray-200 text-gray-600 font-outfit font-bold rounded-xl hover:bg-gray-100 transition-all text-xs text-center"
                >
                  Choose Another Table
                </button>
                <button
                  onClick={() => queueId ? navigate(`/lobby/waitlist/${queueId}`) : navigate('/lobby')}
                  className="flex-1 py-3.5 bg-[#004D36] text-white font-outfit font-bold rounded-xl hover:bg-[#0A6B4E] transition-all text-xs text-center shadow-premium flex items-center justify-center gap-1"
                >
                  Join Waitlist
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

        </div>
      </main>

      {/* Floating Footer link */}
      <footer className="relative z-10 w-full max-w-md px-6 text-center mt-6 text-xs text-gray-400">
        Restaurant staff?{' '}
        <a href="/login" className="text-[#C5A880] hover:text-[#B79A72] font-outfit font-bold transition-all underline">
          Staff Portal Login →
        </a>
      </footer>
    </div>
  );
}
