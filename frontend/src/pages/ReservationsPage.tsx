import { useState, useEffect } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { 
  ArrowLeft, Clock, Users, Check, 
  ChevronRight, PhoneCall, Copy, Share2, 
  AlertTriangle, ShieldCheck 
} from 'lucide-react';
import { reservationAPI } from '../lib/api';
import { useAuthStore } from '../store/authStore';
import { useNavigate } from 'react-router-dom';

export default function ReservationsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();

  // Reservations page stages:
  // 0: Reserve Form (Slide 14, Pane 38)
  // 1: OTP Verification (Slide 14, Pane 39)
  // 2: Booking Confirmed (Slide 15, Pane 40)
  // 3: Slot Unavailable Alternatives (Slide 15, Pane 41)
  // 4: Grace Time Expired / Waitlist Queue (Slide 15, Pane 42)
  const [bookingStage, setBookingStage] = useState<0 | 1 | 2 | 3 | 4>(0);

  // Form states
  const [guestName, setGuestName] = useState(user?.full_name || 'Rahul Sharma');
  const [phoneNumber, setPhoneNumber] = useState(user?.mobile || '+91 98765 43210');
  const [partySize, setPartySize] = useState(2);
  const [date, setDate] = useState('2026-05-30');
  const [timeSlot, setTimeSlot] = useState('7:30 PM');
  const [specialRequests, setSpecialRequests] = useState('');
  
  // OTP states
  const [otpDigits, setOtpDigits] = useState(['1', '2', '3', '4', '5', '6']);
  const [otpTimer, setOtpTimer] = useState(45);

  useEffect(() => {
    if (bookingStage === 1 && otpTimer > 0) {
      const timer = setInterval(() => {
        setOtpTimer((t) => t - 1);
      }, 1000);
      return () => clearInterval(timer);
    }
  }, [bookingStage, otpTimer]);

  const createMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await reservationAPI.createReservation(data);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['reservations'] });
      setBookingStage(2); // Success Confirmed!
    },
    onError: () => {
      // If fully booked, show slot unavailable alternatives
      setBookingStage(3);
    }
  });

  const handleSubmitBooking = (e: React.FormEvent) => {
    e.preventDefault();
    // Simulate moving to OTP verification stage
    setOtpTimer(45);
    setBookingStage(1);
  };

  const handleVerifyOtp = () => {
    // Perform actual booking mutation after emulated OTP validation
    const bookedFor = new Date(`${date}T19:30:00`).toISOString();
    createMutation.mutate({
      customer_id: user?.id || '00000000-0000-0000-0000-000000000001',
      table_id: '00000000-0000-0000-0000-000000000001', // placeholder table
      booked_for: bookedFor,
      party_size: partySize,
      special_requests: specialRequests || undefined,
    });
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1C1C1C] font-lora pb-12">
      
      {/* Sticky Header */}
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-gray-100 px-4 py-4.5 shadow-premium flex items-center justify-between">
        <button
          onClick={() => {
            if (bookingStage > 0 && bookingStage < 2) {
              setBookingStage(0);
            } else {
              navigate('/lobby');
            }
          }}
          className="flex items-center gap-1.5 text-[#004D36] font-outfit font-bold text-xs bg-[#004D36]/5 hover:bg-[#004D36]/10 px-3 py-2 rounded-xl transition-all btn-bouncy"
        >
          <ArrowLeft className="w-4 h-4" />
          Home
        </button>
        <div className="text-center">
          <h1 className="font-outfit font-black text-base text-[#004D36] tracking-tight">Reserve Table</h1>
          <p className="text-[10px] text-gray-400 font-lora uppercase tracking-wider">Online Pre-Booking</p>
        </div>
        
        {/* Toggle mockup states directly for testing */}
        <div className="flex gap-1 bg-[#FAF8F5] p-1 border border-gray-200 rounded-xl scale-95">
          <button 
            onClick={() => setBookingStage(0)}
            className={`px-1.5 py-0.5 text-[8px] font-outfit font-bold rounded ${bookingStage === 0 ? 'bg-[#004D36] text-white' : 'text-gray-400'}`}
          >
            Form
          </button>
          <button 
            onClick={() => setBookingStage(1)}
            className={`px-1.5 py-0.5 text-[8px] font-outfit font-bold rounded ${bookingStage === 1 ? 'bg-[#004D36] text-white' : 'text-gray-400'}`}
          >
            OTP
          </button>
          <button 
            onClick={() => setBookingStage(2)}
            className={`px-1.5 py-0.5 text-[8px] font-outfit font-bold rounded ${bookingStage === 2 ? 'bg-[#004D36] text-white' : 'text-gray-400'}`}
          >
            Confirm
          </button>
          <button 
            onClick={() => setBookingStage(3)}
            className={`px-1.5 py-0.5 text-[8px] font-outfit font-bold rounded ${bookingStage === 3 ? 'bg-[#004D36] text-white' : 'text-gray-400'}`}
          >
            Full
          </button>
          <button 
            onClick={() => setBookingStage(4)}
            className={`px-1.5 py-0.5 text-[8px] font-outfit font-bold rounded ${bookingStage === 4 ? 'bg-[#004D36] text-white' : 'text-gray-400'}`}
          >
            Expire
          </button>
        </div>
      </header>

      {/* Main card viewport */}
      <main className="w-full max-w-md mx-auto px-4 mt-5 space-y-6">

        {/* STAGE 0: Reserve Form (Slide 14, Pane 38) */}
        {bookingStage === 0 && (
          <form onSubmit={handleSubmitBooking} className="bg-white border border-gray-200 rounded-[32px] p-6 space-y-5 shadow-sm">
            <div>
              <h2 className="text-xl font-outfit font-bold text-[#004D36]">Reserve Your Table</h2>
              <p className="text-[10px] text-gray-400 font-lora">Book your perfect dining experience in a few easy steps.</p>
            </div>

            <div className="space-y-4 text-left">
              <div>
                <label className="block text-xs font-outfit font-bold text-gray-500 mb-1.5 uppercase tracking-wider">Your Name</label>
                <input
                  type="text"
                  required
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  className="w-full px-4 py-3 bg-[#FAF8F5] border border-gray-150 rounded-xl text-xs focus:outline-none"
                  placeholder="Rahul Sharma"
                />
              </div>

              <div>
                <label className="block text-xs font-outfit font-bold text-gray-500 mb-1.5 uppercase tracking-wider">Phone Number</label>
                <input
                  type="tel"
                  required
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  className="w-full px-4 py-3 bg-[#FAF8F5] border border-gray-150 rounded-xl text-xs focus:outline-none"
                  placeholder="+91 98765 43210"
                />
              </div>

              <div>
                <label className="block text-xs font-outfit font-bold text-gray-500 mb-2 uppercase tracking-wider flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-[#C5A880]" />
                  Number of Guests
                </label>
                <div className="grid grid-cols-5 gap-2">
                  {[2, 4, 6, 8, 10].map((size) => (
                    <button
                      key={size}
                      type="button"
                      onClick={() => setPartySize(size)}
                      className={`py-3 rounded-xl border text-xs font-outfit font-bold transition-all shadow-sm ${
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

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-outfit font-bold text-gray-500 mb-1.5 uppercase tracking-wider">Date</label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-4 py-3 bg-[#FAF8F5] border border-gray-150 rounded-xl text-xs focus:outline-none font-outfit"
                  />
                </div>
                <div>
                  <label className="block text-xs font-outfit font-bold text-gray-500 mb-1.5 uppercase tracking-wider">Time Slot</label>
                  <select
                    value={timeSlot}
                    onChange={(e) => setTimeSlot(e.target.value)}
                    className="w-full px-4 py-3 bg-[#FAF8F5] border border-gray-150 rounded-xl text-xs focus:outline-none font-outfit"
                  >
                    <option>7:00 PM</option>
                    <option>7:30 PM</option>
                    <option>8:00 PM</option>
                    <option>8:30 PM</option>
                    <option>9:00 PM</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-outfit font-bold text-gray-500 mb-1.5 uppercase tracking-wider">Special Request (Optional)</label>
                <div className="relative">
                  <textarea
                    rows={2}
                    maxLength={200}
                    value={specialRequests}
                    onChange={(e) => setSpecialRequests(e.target.value)}
                    placeholder="Any special requests or seating preferences..."
                    className="w-full px-4 py-3 bg-[#FAF8F5] border border-gray-150 rounded-xl text-xs focus:outline-none font-lora"
                  />
                  <span className="absolute bottom-2 right-3 text-[8px] text-gray-400 font-outfit">{specialRequests.length}/200</span>
                </div>
              </div>

              {/* Reservation summary card outline */}
              <div className="p-4 bg-[#FAF8F5] border border-gray-200 rounded-2xl space-y-2.5 shadow-inner text-xs">
                <span className="text-[10px] font-outfit font-bold text-[#004D36] uppercase tracking-wider">Reservation Summary</span>
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex justify-between border-b border-gray-200/50 pb-1">
                    <span className="text-gray-400">Date</span>
                    <span className="font-outfit font-bold text-gray-700">{date}</span>
                  </div>
                  <div className="flex justify-between border-b border-gray-200/50 pb-1">
                    <span className="text-gray-400">Time</span>
                    <span className="font-outfit font-bold text-gray-700">{timeSlot}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">Guests</span>
                    <span className="font-outfit font-bold text-gray-700">{partySize} People</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">Table Type</span>
                    <span className="font-outfit font-bold text-gray-700">Any Available</span>
                  </div>
                </div>
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-4.5 bg-[#004D36] text-white font-outfit font-bold rounded-2xl shadow-premium hover:bg-[#0A6B4E] transition-all flex items-center justify-center gap-1.5 btn-bouncy text-xs uppercase"
            >
              Continue
              <ChevronRight className="w-4 h-4" />
            </button>
            <p className="text-[8px] text-center text-gray-400">By continuing, you agree to our Terms & Conditions and Privacy Policy</p>
          </form>
        )}

        {/* STAGE 1: OTP Verification Form (Slide 14, Pane 39) */}
        {bookingStage === 1 && (
          <div className="bg-white border border-gray-200 rounded-[32px] p-6 space-y-6 shadow-sm text-center flex flex-col items-center">
            
            {/* Shield and Lock illustrative ring */}
            <div className="w-16 h-16 bg-[#FAF8F5] rounded-full border border-gray-250 flex items-center justify-center text-[#004D36] shadow-inner animate-pulse">
              <PhoneCall className="w-7 h-7 text-[#004D36]" />
            </div>

            <div className="space-y-1">
              <h2 className="text-xl font-outfit font-bold text-[#004D36]">Verify Your Number</h2>
              <p className="text-[10px] text-gray-400 font-lora">Enter the 6-digit OTP code sent to your phone.</p>
              <div className="flex items-center justify-center gap-1.5 text-[#C5A880] text-xs font-outfit font-semibold mt-1">
                <span>{phoneNumber}</span>
                <span className="text-gray-300">|</span>
                <button onClick={() => setBookingStage(0)} className="underline hover:text-[#004D36]">Change</button>
              </div>
            </div>

            {/* OTP numeric boxes */}
            <div className="grid grid-cols-6 gap-2 w-full pt-2">
              {otpDigits.map((digit, idx) => (
                <input
                  key={idx}
                  type="text"
                  maxLength={1}
                  value={digit}
                  onChange={(e) => {
                    const newDigits = [...otpDigits];
                    newDigits[idx] = e.target.value;
                    setOtpDigits(newDigits);
                  }}
                  className="w-12 h-12 text-center bg-[#FAF8F5] border border-gray-200 rounded-xl font-outfit font-black text-lg focus:outline-none focus:ring-2 focus:ring-[#004D36]/20"
                />
              ))}
            </div>

            {/* Safety tag */}
            <div className="text-[9px] text-gray-400 flex items-center gap-1.5 bg-[#FAF8F5] px-3.5 py-1.5 rounded-xl">
              <Check className="w-3.5 h-3.5 text-green-500" />
              <span>For your security, do not share this OTP with anyone.</span>
            </div>

            {/* Hold Timer */}
            <div className="flex items-center gap-1.5 text-xs text-gray-500 font-outfit">
              <Clock className="w-4 h-4 text-orange-500 animate-spin-slow" />
              <span>OTP expires in: </span>
              <span className="font-mono font-bold text-orange-600">00:{otpTimer.toString().padStart(2, '0')}</span>
            </div>

            {/* Action Verify */}
            <div className="w-full space-y-3">
              <button
                type="button"
                onClick={handleVerifyOtp}
                className="w-full py-4.5 bg-[#004D36] text-white font-outfit font-bold rounded-2xl shadow-premium hover:bg-[#0A6B4E] transition-all text-xs flex items-center justify-center gap-1.5 btn-bouncy uppercase"
              >
                <ShieldCheck className="w-4.5 h-4.5" />
                Verify & Continue
              </button>

              <button
                type="button"
                disabled={otpTimer > 0}
                onClick={() => setOtpTimer(45)}
                className="text-[10px] font-outfit font-bold text-gray-400 disabled:text-gray-300 hover:text-[#C5A880] transition"
              >
                Resend OTP {otpTimer > 0 ? `(${otpTimer}s)` : ''}
              </button>
            </div>
          </div>
        )}

        {/* STAGE 2: Booking Confirmed (Slide 15, Pane 40) */}
        {bookingStage === 2 && (
          <div className="bg-white border border-gray-200 rounded-[32px] p-6 text-center space-y-6 shadow-sm flex flex-col items-center">
            
            {/* Green Check Badge */}
            <div className="w-16 h-16 bg-green-50 rounded-full flex items-center justify-center border border-green-200 shadow-sm animate-bounce">
              <Check className="w-8 h-8 text-green-600" strokeWidth={3.5} />
            </div>

            <div className="space-y-1">
              <h2 className="text-2xl font-outfit font-extrabold text-[#004D36]">Booking Confirmed!</h2>
              <p className="text-gray-400 text-xs font-lora">Your pre-booking was secured. See you soon!</p>
            </div>

            {/* Reference ID card */}
            <div className="w-full bg-[#FAF8F5] border border-gray-150 rounded-2xl p-4.5 space-y-3.5 shadow-inner">
              <div className="flex justify-between items-center text-xs">
                <span className="text-gray-400 uppercase tracking-wider font-semibold text-[10px]">Booking Reference ID</span>
                <span className="font-mono font-bold text-[#004D36] bg-white border border-gray-200 px-3 py-1 rounded shadow-sm flex items-center gap-1">
                  BBR-230526-7421
                  <Copy className="w-3 h-3 text-[#C5A880] active:scale-75 transition cursor-pointer" onClick={() => {
                    navigator.clipboard.writeText('BBR-230526-7421');
                    alert('Booking ID Copied! 🔗');
                  }} />
                </span>
              </div>
              
              <div className="pt-2 border-t border-gray-200 text-left grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-gray-400 text-[10px] block">Date & Time</span>
                  <span className="font-outfit font-bold text-[#004D36]">23 May 2026, 7:30 PM</span>
                </div>
                <div>
                  <span className="text-gray-400 text-[10px] block">Party Size</span>
                  <span className="font-outfit font-bold text-[#004D36]">{partySize} People</span>
                </div>
                <div className="pt-1.5 border-t border-gray-100">
                  <span className="text-gray-400 text-[10px] block">Outlet Location</span>
                  <span className="font-outfit font-bold text-[#004D36] text-[10px]">Main Outlet</span>
                </div>
                <div className="pt-1.5 border-t border-gray-100">
                  <span className="text-gray-400 text-[10px] block">Special Request</span>
                  <span className="font-outfit font-bold text-gray-500 text-[10px] truncate">{specialRequests || 'None'}</span>
                </div>
              </div>
            </div>

            {/* Arrive on time hold notes */}
            <div className="p-3 bg-orange-50 border border-orange-200/50 rounded-xl flex items-start gap-2 text-left">
              <Clock className="w-4 h-4 text-orange-500 mt-0.5 flex-shrink-0" />
              <p className="text-[10px] text-orange-800 leading-relaxed font-lora">
                Arrive on time to secure your table. We will hold your table for exactly 15 minutes past your booking window before automatic release.
              </p>
            </div>

            {/* Sharing / Actions triggers */}
            <div className="w-full space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  alert('Added to Calendar! 📅');
                }}
                className="w-full py-4.5 bg-[#004D36] text-white font-outfit font-bold rounded-2xl shadow-premium hover:bg-[#0A6B4E] transition"
              >
                Add to Calendar
              </button>
              
              <button
                type="button"
                className="w-full py-3.5 border border-[#C5A880] text-[#C5A880] font-outfit font-bold rounded-2xl hover:bg-gray-100 transition text-xs flex items-center justify-center gap-1.5"
              >
                <Share2 className="w-4 h-4" />
                Share on WhatsApp
              </button>

              <button
                type="button"
                onClick={() => {
                  if (confirm('Are you sure you want to cancel this booking?')) {
                    alert('Booking cancelled successfully.');
                    setBookingStage(0);
                  }
                }}
                className="text-xs text-red-500 font-outfit font-bold hover:underline"
              >
                Cancel Booking
              </button>
            </div>
          </div>
        )}

        {/* STAGE 3: Slot Unavailable Alternatives (Slide 15, Pane 41) */}
        {bookingStage === 3 && (
          <div className="bg-white border border-gray-200 rounded-[32px] p-6 space-y-6 shadow-sm">
            <div className="text-center flex flex-col items-center space-y-1.5">
              <div className="w-14 h-14 bg-red-50 rounded-full flex items-center justify-center border border-red-200 shadow-sm animate-pulse">
                <AlertTriangle className="w-8 h-8 text-red-600" />
              </div>
              <h2 className="text-xl font-outfit font-extrabold text-[#004D36] mt-2">Slot Unavailable</h2>
              <p className="text-xs text-gray-500 font-lora max-w-xs leading-relaxed">
                We apologize, the selected slot is fully booked. Let's find alternatives!
              </p>
            </div>

            {/* Alternate slots selection */}
            <div className="space-y-3">
              <h3 className="font-outfit font-bold text-xs text-gray-500 uppercase tracking-wider text-left">Next Available Slots Today</h3>
              <div className="grid grid-cols-3 gap-2 text-center">
                {[
                  { time: '8:00 PM', left: '2 Tables Left' },
                  { time: '8:30 PM', left: '4 Tables Left', active: true },
                  { time: '9:00 PM', left: '3 Tables Left' }
                ].map((slot, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setTimeSlot(slot.time);
                      setBookingStage(0);
                    }}
                    className={`p-3 rounded-xl border flex flex-col items-center justify-center gap-0.5 transition-all ${
                      slot.active 
                        ? 'border-[#004D36] bg-[#004D36]/5 ring-1.5 ring-[#004D36]'
                        : 'border-gray-200 bg-white hover:border-gray-300'
                    }`}
                  >
                    <span className="font-outfit font-bold text-xs text-gray-700">{slot.time}</span>
                    <span className="text-[8px] text-[#C5A880] font-outfit font-bold tracking-tight">{slot.left}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Alternate Seating options layout */}
            <div className="space-y-3 pt-2">
              <h3 className="font-outfit font-bold text-xs text-gray-500 uppercase tracking-wider text-left">Alternative Table Suggestions</h3>
              <div className="space-y-2.5">
                {[
                  { name: 'Indoor - Window Seat', desc: 'Cozy • Quiet • Great Ambiance', time: '10 mins' },
                  { name: 'Outdoor - Terrace', desc: 'Open Air • Pleasant • Relaxing', time: '15 mins' }
                ].map((alt, idx) => (
                  <div 
                    key={idx} 
                    className="p-3 bg-white border border-gray-200 rounded-2xl flex justify-between items-center shadow-sm hover:border-[#004D36]/20 cursor-pointer active:scale-98 transition"
                    onClick={() => {
                      setSpecialRequests(alt.name);
                      setBookingStage(0);
                    }}
                  >
                    <div className="space-y-0.5 text-left">
                      <h4 className="font-outfit font-bold text-xs text-gray-700">{alt.name}</h4>
                      <p className="text-[8px] text-gray-400 font-lora">{alt.desc}</p>
                    </div>
                    <div className="text-right">
                      <span className="text-[8px] text-gray-400 block font-lora">Est. Wait</span>
                      <span className="font-outfit font-black text-xs text-[#004D36]">{alt.time}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Waitlist call to action */}
            <div className="w-full bg-[#FAF8F5] border border-gray-200 rounded-2xl p-4.5 text-xs text-left flex justify-between items-center shadow-inner">
              <div className="space-y-0.5">
                <h4 className="font-outfit font-bold text-xs text-[#004D36]">Estimated Wait Time</h4>
                <p className="text-[10px] text-gray-400 font-lora">If you join the queue now.</p>
              </div>
              <span className="font-outfit font-black text-sm text-[#004D36]">20-25 mins</span>
            </div>

            {/* CTAs */}
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setBookingStage(0)}
                className="flex-1 py-3.5 border border-gray-200 text-gray-600 font-outfit font-bold rounded-xl text-xs hover:bg-gray-50 transition"
              >
                Choose Slot
              </button>
              <button
                type="button"
                onClick={() => setBookingStage(4)}
                className="flex-grow py-3.5 bg-[#004D36] text-white font-outfit font-bold rounded-xl text-xs hover:bg-[#0A6B4E] transition shadow-premium"
              >
                Join Waitlist Queue
              </button>
            </div>

          </div>
        )}

        {/* STAGE 4: Grace Time Expired / Waitlist Queue (Slide 15, Pane 42) */}
        {bookingStage === 4 && (
          <div className="bg-white border border-gray-200 rounded-[32px] p-6 space-y-6 shadow-sm">
            <div className="text-center flex flex-col items-center space-y-1.5">
              <div className="w-14 h-14 bg-red-50 rounded-full flex items-center justify-center border border-red-200 shadow-sm animate-bounce">
                <Clock className="w-8 h-8 text-red-500 animate-pulse" />
              </div>
              <h2 className="text-xl font-outfit font-extrabold text-[#004D36] mt-2">Grace Time Expired</h2>
              <p className="text-xs text-gray-500 font-lora max-w-xs leading-relaxed text-center">
                We're sorry, you arrived past the grace period of 15 minutes. Your table has been released and you've been added to the waitlist queue.
              </p>
            </div>

            {/* Original Details */}
            <div className="w-full bg-[#FAF8F5] border border-gray-150 rounded-2xl p-4 text-xs text-left space-y-2 shadow-inner">
              <div className="flex justify-between items-center text-[10px]">
                <span className="text-gray-400 font-bold uppercase">Booking Reference</span>
                <span className="font-mono font-bold text-gray-700">BBR-230526-7421</span>
              </div>
              <div className="pt-2 border-t border-gray-200/50 flex justify-between font-outfit text-xs text-gray-500">
                <span>Original Time</span>
                <span className="font-bold text-red-500 line-through">7:30 PM (Expired)</span>
              </div>
              <div className="flex justify-between text-xs text-gray-500">
                <span>Original Guests</span>
                <span className="font-bold text-gray-700">{partySize} People</span>
              </div>
            </div>

            {/* Waitlist Status */}
            <div className="p-4 bg-orange-50 border border-orange-200/50 rounded-2xl flex justify-between items-center shadow-sm">
              <div className="space-y-0.5 text-left">
                <h4 className="font-outfit font-bold text-xs text-orange-800">Your Waitlist Status</h4>
                <span className="font-outfit font-black text-2xl text-orange-700">#04</span>
                <p className="text-[9px] text-orange-600 font-lora">4 groups ahead of you</p>
              </div>
              <div className="text-right space-y-1">
                <span className="text-[8px] text-gray-400 block font-lora">Estimated Wait</span>
                <span className="font-outfit font-black text-[#004D36] text-sm bg-white border border-gray-200 px-3 py-1 rounded shadow-sm">20-25 mins</span>
              </div>
            </div>

            {/* Suggest alternate options */}
            <div className="space-y-2 pt-1">
              <h4 className="font-outfit font-bold text-xs text-gray-500 uppercase tracking-wider text-left">New Table Suggestion</h4>
              <div className="p-3 bg-white border border-gray-200 rounded-2xl flex justify-between items-center shadow-sm">
                <div className="space-y-0.5 text-left">
                  <h5 className="font-outfit font-bold text-xs text-gray-700">Indoor - Window Seat</h5>
                  <p className="text-[8px] text-gray-400 font-lora">2 People • Cozy • Great Ambiance</p>
                </div>
                <span className="font-outfit font-black text-xs text-green-600">Immediate</span>
              </div>
            </div>

            {/* Actions */}
            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  alert('You have rejoined the queue successfully! 📋');
                  setBookingStage(2);
                }}
                className="w-full py-4.5 bg-[#004D36] text-white font-outfit font-bold rounded-xl text-xs shadow hover:bg-[#0A6B4E] transition flex items-center justify-center gap-1.5 btn-bouncy"
              >
                Rejoin Queue
              </button>
              <button
                type="button"
                onClick={() => alert('Contacting restaurant at +91 98765 43210... 📞')}
                className="w-full py-3.5 border border-gray-200 text-gray-600 font-outfit font-bold rounded-xl text-xs hover:bg-gray-50 transition"
              >
                Contact Restaurant
              </button>
            </div>
          </div>
        )}

      </main>

    </div>
  );
}
