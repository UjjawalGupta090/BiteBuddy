import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  ArrowLeft, Star, Check, ChevronRight, Award as CoinIcon, Home
} from 'lucide-react';
import { useSessionStore } from '../store/sessionStore';

export default function ReviewPage() {
  const navigate = useNavigate();
  const { clearSession } = useSessionStore();

  // Review Steps:
  // 0: General Experience Rating (Pane 43)
  // 1: Detailed Order Item Review (Pane 44)
  // 2: Success Submission Loyalty Points (Pane 45)
  const [step, setStep] = useState<0 | 1 | 2>(0);

  // General Star Ratings
  const [overallRating, setOverallRating] = useState(5);
  const [foodRating, setFoodRating] = useState(5);
  const [serviceRating, setServiceRating] = useState(4);
  const [ambienceRating, setAmbienceRating] = useState(5);
  const [cleanlinessRating, setCleanlinessRating] = useState(5);

  // Quick feedback tags selection
  const [quickTags, setQuickTags] = useState<string[]>(['Great Food', 'Friendly Staff', 'Cozy Ambience']);
  const [comments, setComments] = useState('');

  // Item Reviews (Pane 44)
  const [itemsReviewed, setItemsReviewed] = useState([
    { name: 'Paneer Butter Masala', rating: 5, taste: 5, portion: 4, quality: 5, tags: ['Great Taste', 'Well Cooked', 'Fresh Ingredients'] },
    { name: 'Garlic Naan', rating: 4, taste: 4, portion: 4, quality: 4, tags: ['Good Portion'] },
    { name: 'Veg Biryani', rating: 5, taste: 5, portion: 5, quality: 5, tags: ['Great Taste', 'Fresh Ingredients'] }
  ]);

  const toggleTag = (tag: string) => {
    setQuickTags(prev => 
      prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag]
    );
  };

  const handleUpdateItemRating = (index: number, star: number) => {
    setItemsReviewed(prev => 
      prev.map((item, idx) => idx === index ? { ...item, rating: star } : item)
    );
  };

  const handleSubmitAllReviews = () => {
    // Lock in review, clear active guest session in local state
    setStep(2);
    clearSession();
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1C1C1C] font-lora pb-12">
      
      {/* Header */}
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-gray-100 px-4 py-4.5 shadow-premium flex items-center justify-between">
        {step < 2 ? (
          <button
            onClick={() => step === 1 ? setStep(0) : navigate(-1)}
            className="flex items-center gap-1.5 text-[#004D36] font-outfit font-bold text-xs bg-[#004D36]/5 hover:bg-[#004D36]/10 px-3 py-2 rounded-xl transition-all btn-bouncy"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>
        ) : (
          <div className="w-16" />
        )}
        <div className="text-center">
          <h1 className="font-outfit font-black text-base text-[#004D36] tracking-tight">
            {step === 0 ? 'Rate Your Experience' : step === 1 ? 'Rate Your Order' : 'Review Submitted'}
          </h1>
          <p className="text-[10px] text-gray-400 font-lora uppercase tracking-wider">
            {step < 2 ? 'Green Olive Bistro' : 'Thank You!'}
          </p>
        </div>
        <div className="w-16" />
      </header>

      <main className="w-full max-w-md mx-auto px-4 mt-5 space-y-6">

        {/* STEP 0: Experience Rating Form (Pane 43) */}
        {step === 0 && (
          <div className="space-y-6 animate-fade-in">
            <div className="bg-white border border-gray-200 rounded-[32px] p-6 space-y-6 shadow-sm">
              
              {/* Restaurant info card */}
              <div className="p-4 bg-[#FAF8F5] border border-gray-200 rounded-2xl flex items-center gap-3.5 shadow-inner">
                <div className="w-12 h-12 bg-[#004D36] rounded-xl overflow-hidden flex items-center justify-center text-white text-3xl font-bold flex-shrink-0">
                  🥗
                </div>
                <div className="text-left space-y-0.5">
                  <h3 className="font-outfit font-bold text-sm text-[#004D36]">The Green Olive Bistro</h3>
                  <p className="text-[9px] text-gray-500 font-lora">Main Outlet • Fine Dining • 23 May 2026</p>
                </div>
              </div>

              {/* Multi-criteria star sliders list */}
              <div className="space-y-4 pt-1">
                {[
                  { label: 'Overall Experience', state: overallRating, setter: setOverallRating },
                  { label: 'Food Quality', state: foodRating, setter: setFoodRating },
                  { label: 'Service', state: serviceRating, setter: setServiceRating },
                  { label: 'Ambience', state: ambienceRating, setter: setAmbienceRating },
                  { label: 'Cleanliness', state: cleanlinessRating, setter: setCleanlinessRating }
                ].map((crit, idx) => (
                  <div key={idx} className="flex justify-between items-center text-xs">
                    <span className="font-outfit font-bold text-gray-700">{crit.label}</span>
                    <div className="flex items-center gap-1">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => crit.setter(i + 1)}
                          className="text-lg"
                        >
                          <Star className={`w-5 h-5 ${i < crit.state ? 'fill-[#C5A880] text-[#C5A880]' : 'text-gray-200'}`} />
                        </button>
                      ))}
                      <span className="font-outfit font-bold text-[#C5A880] text-[9px] min-w-[50px] text-right uppercase tracking-wider">
                        {crit.state === 5 ? 'Excellent' : crit.state === 4 ? 'Very Good' : crit.state === 3 ? 'Good' : crit.state === 2 ? 'Fair' : 'Poor'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Quick feedback tags */}
              <div className="space-y-2.5 pt-2">
                <label className="block text-xs font-outfit font-bold text-gray-500 uppercase tracking-wider">Quick Feedback</label>
                <div className="flex flex-wrap gap-2">
                  {[
                    'Great Food', 'Friendly Staff', 'Cozy Ambience', 
                    'Value for Money', 'Quick Service', 'Will Visit Again'
                  ].map((tag, idx) => {
                    const isSelected = quickTags.includes(tag);
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => toggleTag(tag)}
                        className={`px-3 py-1.5 rounded-xl border text-[10px] font-outfit font-bold transition-all ${
                          isSelected 
                            ? 'bg-[#004D36]/10 border-[#004D36] text-[#004D36] font-extrabold shadow-sm'
                            : 'bg-white border-gray-200 text-gray-500 hover:border-gray-300'
                        }`}
                      >
                        {tag} {isSelected && '✓'}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Free-form textcomments area */}
              <div className="space-y-2">
                <label className="block text-xs font-outfit font-bold text-gray-500 uppercase tracking-wider">Additional Comments</label>
                <div className="relative">
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={comments}
                    onChange={(e) => setComments(e.target.value)}
                    placeholder="Share more about your fine dining experience..."
                    className="w-full px-4 py-3 bg-[#FAF8F5] border border-gray-150 rounded-2xl text-xs placeholder-gray-400 font-lora focus:outline-none"
                  />
                  <span className="absolute bottom-2.5 right-3 text-[8px] text-gray-400 font-outfit">{comments.length}/500</span>
                </div>
              </div>

              {/* CTA */}
              <button
                onClick={() => setStep(1)}
                className="w-full py-4.5 bg-[#004D36] text-white font-outfit font-bold rounded-2xl shadow-premium hover:bg-[#0A6B4E] transition-all flex items-center justify-center gap-1.5 btn-bouncy"
              >
                Next
                <ChevronRight className="w-4 h-4" />
              </button>

            </div>
          </div>
        )}

        {/* STEP 1: Detailed Order Item Review (Pane 44) */}
        {step === 1 && (
          <div className="space-y-6 animate-fade-in">
            <div className="bg-white border border-gray-200 rounded-[32px] p-6 space-y-6 shadow-sm">
              <p className="text-[10px] text-gray-400 font-lora text-center leading-relaxed">
                Dish reviews are private and directly used by chefs to maintain standard culinary guidelines.
              </p>

              {/* Loop dishes consumed */}
              <div className="space-y-5">
                {itemsReviewed.map((item, idx) => (
                  <div key={idx} className="space-y-3 pb-4.5 border-b border-gray-100 last:border-b-0 last:pb-0">
                    <div className="flex justify-between items-center text-xs font-outfit font-extrabold text-[#004D36]">
                      <span>{item.name}</span>
                      <div className="flex items-center gap-0.5">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => handleUpdateItemRating(idx, i + 1)}
                            className="text-lg"
                          >
                            <Star className={`w-4.5 h-4.5 ${i < item.rating ? 'fill-[#C5A880] text-[#C5A880]' : 'text-gray-200'}`} />
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Detailed sub-criteria panels visible for high rating items */}
                    {item.rating >= 4 && (
                      <div className="bg-[#FAF8F5] border border-gray-150 rounded-xl p-3.5 space-y-2.5 animate-fade-in text-[10px] text-gray-500">
                        <div className="flex justify-between items-center">
                          <span>Taste Quality</span>
                          <div className="flex gap-0.5">
                            {Array.from({ length: 5 }).map((_, i) => (
                              <Star key={i} className={`w-3 h-3 ${i < item.taste ? 'fill-[#C5A880] text-[#C5A880]' : 'text-gray-200'}`} />
                            ))}
                          </div>
                        </div>
                        <div className="flex justify-between items-center">
                          <span>Portion Adequacy</span>
                          <div className="flex gap-0.5">
                            {Array.from({ length: 5 }).map((_, i) => (
                              <Star key={i} className={`w-3 h-3 ${i < item.portion ? 'fill-[#C5A880] text-[#C5A880]' : 'text-gray-200'}`} />
                            ))}
                          </div>
                        </div>
                        <div className="flex justify-between items-center">
                          <span>Gourmet Quality</span>
                          <div className="flex gap-0.5">
                            {Array.from({ length: 5 }).map((_, i) => (
                              <Star key={i} className={`w-3 h-3 ${i < item.quality ? 'fill-[#C5A880] text-[#C5A880]' : 'text-gray-200'}`} />
                            ))}
                          </div>
                        </div>
                        
                        <div className="flex gap-1.5 flex-wrap pt-1.5 border-t border-gray-200/50">
                          {item.tags.map((tag, tIdx) => (
                            <span key={tIdx} className="bg-white border border-gray-200 px-2 py-0.5 rounded text-[8px] font-outfit font-bold text-gray-500">
                              {tag} ✓
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Submit CTA */}
              <button
                onClick={handleSubmitAllReviews}
                className="w-full py-4.5 bg-[#004D36] text-white font-outfit font-bold rounded-2xl shadow-premium hover:bg-[#0A6B4E] transition-all flex items-center justify-center gap-1.5 btn-bouncy"
              >
                Submit Review
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: Submission Success & Points earned (Pane 45) */}
        {step === 2 && (
          <div className="space-y-6 animate-fade-in">
            <div className="bg-white border border-gray-200 rounded-[32px] p-6 text-center space-y-6 shadow-sm flex flex-col items-center">
              
              {/* Checkmark bubble */}
              <div className="relative">
                <div className="w-18 h-18 bg-green-50 rounded-full border border-green-200 flex items-center justify-center shadow">
                  <Check className="w-9 h-9 text-green-600 animate-bounce" strokeWidth={3} />
                </div>
                <div className="absolute -top-1 -right-1 w-5 h-5 bg-[#C5A880] rounded-full flex items-center justify-center text-xs animate-ping" />
              </div>

              <div className="space-y-1.5">
                <h2 className="text-2xl font-outfit font-extrabold text-[#004D36]">Thank You!</h2>
                <p className="text-gray-400 text-xs font-lora">Your feedback has been submitted successfully.</p>
              </div>

              {/* Loyalty Reward box */}
              <div className="w-full bg-[#FAF8F5] border border-[#C5A880]/30 rounded-2xl p-4.5 flex justify-between items-center shadow-sm">
                <div className="flex items-center gap-3 text-left">
                  <div className="w-10 h-10 bg-[#C5A880]/15 rounded-xl flex items-center justify-center text-[#C5A880]">
                    <CoinIcon className="w-5.5 h-5.5 fill-[#C5A880]/10" />
                  </div>
                  <div>
                    <span className="text-[10px] text-gray-400 uppercase tracking-wider block">Loyalty Reward</span>
                    <span className="font-outfit font-black text-sm text-[#004D36]">+50 Reward Points</span>
                  </div>
                </div>
                <span className="bg-green-150 text-green-700 px-3 py-1 rounded-full text-[9px] font-outfit font-bold uppercase tracking-wider shadow-sm">
                  Active
                </span>
              </div>

              {/* Session Closed Alert */}
              <div className="w-full p-4.5 bg-[#004D36]/5 border border-[#004D36]/15 rounded-2xl flex items-center justify-between text-xs text-left shadow-sm">
                <div className="space-y-0.5">
                  <h4 className="font-outfit font-bold text-[#004D36]">Session Closed</h4>
                  <p className="text-[10px] text-gray-500 font-lora">We hope to see you again soon!</p>
                </div>
                <span className="bg-[#004D36] text-white px-2.5 py-1 rounded-lg text-[8px] font-outfit font-bold uppercase tracking-wider">
                  Success
                </span>
              </div>

              {/* What's Next options list */}
              <div className="w-full text-left space-y-3 pt-1 border-t border-gray-100">
                <h4 className="font-outfit font-bold text-[10px] text-gray-400 uppercase tracking-wider">What's Next?</h4>
                
                {[
                  { title: 'Revisit Us', desc: 'Book your next table in advance', action: () => navigate('/lobby') },
                  { title: 'Reorder Favorites', desc: 'Secure order lines for top dishes', action: () => navigate('/menu') },
                  { title: 'Share Experience', desc: 'Invite family and friends to dine', action: () => {} }
                ].map((act, idx) => (
                  <button
                    key={idx}
                    onClick={act.action}
                    className="w-full p-3.5 bg-white border border-gray-150 rounded-xl text-left flex justify-between items-center shadow-sm hover:border-[#004D36]/20 transition-all active:scale-98"
                  >
                    <div className="space-y-0.5">
                      <h5 className="font-outfit font-bold text-xs text-[#004D36]">{act.title}</h5>
                      <p className="text-[9px] text-gray-400 font-lora">{act.desc}</p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#C5A880]" />
                  </button>
                ))}
              </div>

              {/* Home Back trigger */}
              <button
                onClick={() => navigate('/lobby')}
                className="w-full py-4.5 bg-[#004D36] text-white font-outfit font-bold rounded-2xl shadow-premium hover:bg-[#0A6B4E] transition-all flex items-center justify-center gap-1.5 btn-bouncy"
              >
                <Home className="w-4.5 h-4.5" />
                Back to Home
              </button>

            </div>
          </div>
        )}

      </main>

    </div>
  );
}
