import { useEffect, useState, useRef } from 'react'
import { supabase } from './utils/supabaseClient'
import confetti from 'canvas-confetti'
import { motion } from "framer-motion"; // Import ini di atas

// Interface buat data fragmen lo
interface Fragment {
  id: string;
  content: string;
  is_completed: boolean;
  categories: {
    name: string;
  };
}

function App() {
  const [session, setSession] = useState<any>(null)
  const [frag, setFrag] = useState('')
  const [list, setList] = useState<Fragment[]>([])
  const [categories, setCategories] = useState<any[]>([]);
  const [selectedCatId, setSelectedCatId] = useState<string>('');
  const [newCatName, setNewCatName] = useState(''); // State buat kategori baru
  const [isOther, setIsOther] = useState(false); // Flag buat deteksi "Lainnya"
  const [editingId, setEditingId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');
  const [isDesktop, setIsDesktop] = useState(false);

  useEffect(() => {
    const handleResize = () => setIsDesktop(window.innerWidth >= 768);
    handleResize(); // Init
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // 1. Cek Sesi Login pas aplikasi dibuka
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
    })

    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!session) return;

    // 1. Tarik data awal pas login
    fetchFragments();

    // 2. Setup Realtime Channel
    const channel = supabase
      .channel('schema-db-changes') // Nama bebas
      .on(
        'postgres_changes',
        {
          event: '*', // Dengerin INSERT, UPDATE, dan DELETE
          schema: 'public',
          table: 'fragments',
          filter: `user_id=eq.${session.user.id}`, // Cuma dengerin punya lo
        },
        (payload) => {
          console.log('Ada perubahan data!', payload);
          fetchFragments(); // Langsung tarik data terbaru tiap ada perubahan
        }
      )
      .subscribe();

    // Cleanup: matiin listener pas komponen nggak dipake
    return () => {
      supabase.removeChannel(channel);
    };
  }, [session]);


  const fetchFragments = async () => {
    // Pastiin user udah login biar gak error
    if (!session?.user) return;

    const { data, error } = await supabase
      .from('fragments')
      .select(`
      *,
      categories (
        name
      )
    `)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Gagal narik data:', error.message);
    } else {
      if (import.meta.env.DEV) {
        console.log("ISI DATA : ", data);
      }
      setList(data);
    }
  };

  const updateFragment = async (id: string, updates: any) => {
    const { error } = await supabase
      .from('fragments')
      .update(updates)
      .eq('id', id);

    if (error) {
      console.error('Gagal update data:', error.message);
    } else {
      // Refresh list biar UI lo langsung update
      fetchFragments();

      // Opsional: Trigger Haptic/Confetti kalo is_completed jadi true
      if (updates.is_completed === true) {
        triggerCelebration(); // Fungsi haptic & confetti lo tadi
      }
    }
  };

  // Fungsi buat hapus kepingan pikiran
  const deleteFragment = async (id: string) => {
    console.log('Hapus data dengan ID:', id);
    const { data, error } = await supabase
      .from('fragments')
      .delete()
      .eq('id', id)
      .select(); // 🔴 PENTING: Chain .select() buat mastiin row beneran kehapus

    if (error) {
      console.error('Gagal hapus:', error.message);
      alert('Error saat menghapus: ' + error.message);
    } else if (data && data.length === 0) {
      // Kalau sukses tapi gak ada data yang balik, berarti row gak ketemu atau kena filter RLS
      console.warn('Operasi sukses tapi data gak kehapus. RLS Policy mungkin belum diset.');
      alert('Gagal menghapus! Kemungkinan kebijakan keamanan (RLS) di Supabase memblokir akses DELETE kamu.');
    } else {
      console.log('Data berhasil dihapus:', data);
      fetchFragments(); // Refresh list
    }
  };

  // Fungsi buat simpen hasil edit
  const saveEdit = async (id: string) => {
    if (!editContent) return;

    await updateFragment(id, { content: editContent });
    setEditingId(null); // Keluar dari mode edit
  };

  // Panggil di useEffect pas session berubah
  useEffect(() => {
    if (session) {
      fetchFragments();
      fetchCategories(); // Jangan lupa tarik daftar kategori buat dropdown lo
    }
  }, [session]);

  // Fetch kategori pas user login
  const fetchCategories = async () => {
    const { data, error } = await supabase
      .from('categories')
      .select('*')
      .order('name', { ascending: true });

    if (!error && data.length > 0) {
      setCategories(data);
      setSelectedCatId(data[0].id); // Default ke kategori pertama
    }
  };



  // 3. Fungsi Simpan (Insert)
  const handleDump = async () => {
    if (!frag || !session) return;

    let finalCatId = selectedCatId;

    // LOGIC KALAU KATEGORI BARU
    if (isOther && newCatName) {
      const { data: newCat, error: catErr } = await supabase
        .from('categories')
        .insert([{ name: newCatName, user_id: session.user.id }])
        .select()
        .single();

      if (catErr) return console.error(catErr);
      finalCatId = newCat.id; // Pake ID kategori yang baru dibuat
    }

    // SIMPEN FRAGMEN
    const { error } = await supabase
      .from('fragments')
      .insert([{
        content: frag,
        user_id: session.user.id,
        category_id: finalCatId
      }]);

    if (!error) {
      setFrag('');
      setNewCatName('');
      setIsOther(false);
      fetchFragments();   // Refresh list fragmen
      fetchCategories();  // Refresh list kategori biar yang baru muncul di dropdown
    }
  };

  // Preload Audio biar nggak delay
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    audioRef.current = new Audio('/pop.m4a');
    audioRef.current.preload = 'auto'; // Paksa load di awal
  }, []);

  // const playPop = () => {
  //   if (audioRef.current) {
  //     audioRef.current.currentTime = 0; // Reset biar bisa di-spam
  //     audioRef.current.play().catch(e => console.error("Audio playback error:", e));
  //   }
  // };

  const triggerCelebration = () => {
    // Jalankan semua feedback secara PARALEL (simultaneous)
    // playPop();

    if (typeof window !== 'undefined' && window.navigator?.vibrate) {
      window.navigator.vibrate(50);
    }

    confetti({
      particleCount: 1000,
      spread: 1000,
      origin: { y: 0.6 },
      colors: ['#3b82f6', '#8b5cf6', '#0ea5e9'],
      disableForReducedMotion: true
    });
  };

  // 4. Fungsi Login Google
  const loginGoogle = () => supabase.auth.signInWithOAuth({ provider: 'google' })

  if (!session) {
    return (
      <div className="h-screen bg-[#0f172a] flex flex-col items-center justify-center text-white p-6 text-center">
        <h1 className="text-4xl font-bold mb-4">MindFrag.</h1>
        <p className="text-slate-400 mb-8 italic">Your brain is too crowded. Let's dump it.</p>
        <button onClick={loginGoogle} className="bg-white text-black px-6 py-3 rounded-2xl font-bold hover:scale-105 transition-all">
          Login with Google
        </button>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#0f172a] text-slate-200 p-6 flex flex-col items-center font-sans">
      <div className="w-full max-w-lg">
        <header className="flex justify-between items-center mb-10">
          <h1 className="text-2xl font-bold">MindFrag.</h1>
          <button onClick={() => supabase.auth.signOut()} className="text-xs text-slate-500 underline">Logout</button>
        </header>

        <div className="flex flex-col gap-4 mb-10 w-full max-w-lg">
          {isDesktop
            ? <div className="flex gap-2">
              {/* Input Utama */}
              <input
                value={frag}
                onChange={(e) => setFrag(e.target.value)}
                placeholder="Tumpahin isi kepala lo..."
                className="flex-1 bg-slate-800 border-none outline-none focus:ring-2 focus:ring-blue-500 rounded-xl px-4 py-3 text-lg shadow-xl"
              />

              {/* Dropdown Kategori */}
              <select
                value={selectedCatId}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedCatId(val);
                  setIsOther(val === 'other'); // Munculin input teks kalau pilih 'other'
                }}
                className="bg-slate-800 text-slate-300 rounded-xl px-3 py-3 outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
              >
                <option value="">-- Pilih Kategori --</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>{cat.name}</option>
                ))}
                <option value="other">+ Lainnya</option>
              </select>
            </div>
            : <div className="flex flex-col gap-2">
              {/* Input Utama */}
              <input
                value={frag}
                onChange={(e) => setFrag(e.target.value)}
                placeholder="Tumpahin isi kepala lo..."
                className="flex-1 bg-slate-800 border-none outline-none focus:ring-2 focus:ring-blue-500 rounded-xl px-4 py-3 text-lg shadow-xl"
              />

              {/* Dropdown Kategori */}
              <select
                value={selectedCatId}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedCatId(val);
                  setIsOther(val === 'other'); // Munculin input teks kalau pilih 'other'
                }}
                className="bg-slate-800 text-slate-300 rounded-xl px-3 py-3 outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
              >
                <option value="">-- Pilih Kategori --</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>{cat.name}</option>
                ))}
                <option value="other">+ Lainnya</option>
              </select>
            </div>}


          {/* Input Kategori Baru (Muncul cuma kalau pilih "Lainnya") */}
          {isOther && (
            <input
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="Nama kategori baru..."
              className="w-full bg-slate-700/50 border border-blue-500/50 outline-none rounded-xl px-4 py-2 text-sm text-blue-300 animate-pulse"
              autoFocus
            />
          )}

          <button
            onClick={handleDump}
            className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-3 rounded-xl transition-all active:scale-95"
          >
            Simpen Fragmen
          </button>
        </div>

        <div className="space-y-3">
          {list.map((item) => (
            (!item.is_completed ? (
              <div
                key={item.id}
                className="group relative overflow-hidden rounded-xl bg-slate-900 mb-3"
                onMouseEnter={() => isDesktop && setHoveredId(item.id)}
                onMouseLeave={() => isDesktop && setHoveredId(null)}
              >

                {/* BACKGROUND: Tombol Aksi (Edit & Delete) */}
                <div className="absolute inset-y-0 right-0 flex w-[200px]">
                  {/* {isDesktop ? ( */}
                  <button
                    onClick={() => updateFragment(item.id, { is_completed: !item.is_completed })}
                    className="flex-1 bg-green-600 flex cursor-pointer items-center justify-center text-[10px] font-bold uppercase text-white"
                  >
                    Done
                  </button>
                  {/* ) : null} */}
                  <button
                    onClick={() => { setEditingId(item.id); setEditContent(item.content); }}
                    className="flex-1 bg-blue-600 flex cursor-pointer items-center justify-center text-[10px] font-bold uppercase text-white"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => deleteFragment(item.id)}
                    className="flex-1 bg-red-600 flex cursor-pointer items-center justify-center text-[10px] font-bold uppercase text-white"
                  >
                    Del
                  </button>
                </div>

                {/* FOREGROUND: Item yang bisa di-swipe */}
                <motion.div
                  drag={isDesktop ? false : "x"} // Cuma bisa geser horizontal (Mobile Only)
                  animate={{ x: isDesktop ? (hoveredId === item.id ? -200 : 0) : undefined }} // Translate kiri pas hover di desktop
                  dragConstraints={{ left: -200, right: 0 }} // -128px itu lebar total 2 tombol (w-32)
                  dragElastic={0.1} // Kasih efek membal dikit biar kerasa "iOS"
                  whileTap={{ cursor: "grabbing" }}
                  className="relative z-10 flex items-center justify-between p-4 bg-slate-800 border border-slate-700/50 rounded-xl"
                >
                  <div className="flex items-center gap-4 flex-1">
                    {!isDesktop ? (
                      <input
                        type="checkbox"
                        checked={item.is_completed}
                        onChange={() => updateFragment(item.id, { is_completed: !item.is_completed })}
                        className="w-5 h-5 rounded-full accent-blue-500 cursor-pointer"
                      />
                    ) : null}

                    {editingId === item.id ? (
                      <input
                        value={editContent}
                        onChange={(e) => setEditContent(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && saveEdit(item.id)}
                        className="flex-1 bg-slate-700 border-none outline-none rounded-lg px-2 py-1 text-white focus:ring-1 focus:ring-blue-500"
                        autoFocus
                      />
                    ) : (
                      <span className={`text-lg transition-all ${item.is_completed ? 'line-through text-slate-500' : 'text-slate-200'}`}>
                        {item.content}
                      </span>
                    )}
                  </div>

                  {/* Kategori Label dari tabel categories lo */}
                  {item.categories && (
                    <span className="ml-2 text-[8px] font-black uppercase tracking-widest bg-slate-700 text-slate-400 px-2 py-1 rounded">
                      {item.categories.name}
                    </span>
                  )}
                </motion.div>
              </div>
            ) : null)
          ))}
          {list.map((item) => (
            (item.is_completed ? (
              <div
                key={item.id}
                className="group relative overflow-hidden rounded-xl bg-slate-900 mb-3"
                onMouseEnter={() => isDesktop && setHoveredId(item.id)}
                onMouseLeave={() => isDesktop && setHoveredId(null)}
              >

                {/* BACKGROUND: Tombol Aksi (Edit & Delete) */}
                <div className="absolute inset-y-0 right-0 flex w-[200px]">
                  {/* {isDesktop ? ( */}
                  <button
                    onClick={() => updateFragment(item.id, { is_completed: !item.is_completed })}
                    className="flex-1 bg-gray-600 flex cursor-pointer items-center justify-center text-[10px] font-bold uppercase text-white"
                  >
                    Undone
                  </button>
                  {/* ) : null} */}
                  <button
                    onClick={() => { setEditingId(item.id); setEditContent(item.content); }}
                    className="flex-1 bg-blue-600 flex cursor-pointer items-center justify-center text-[10px] font-bold uppercase text-white"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => deleteFragment(item.id)}
                    className="flex-1 bg-red-600 flex cursor-pointer items-center justify-center text-[10px] font-bold uppercase text-white"
                  >
                    Del
                  </button>
                </div>

                {/* FOREGROUND: Item yang bisa di-swipe */}
                <motion.div
                  drag={isDesktop ? false : "x"} // Cuma bisa geser horizontal (Mobile Only)
                  animate={{ x: isDesktop ? (hoveredId === item.id ? -200 : 0) : undefined }} // Translate kiri pas hover di desktop
                  dragConstraints={{ left: -200, right: 0 }} // -128px itu lebar total 2 tombol (w-32)
                  dragElastic={0.1} // Kasih efek membal dikit biar kerasa "iOS"
                  whileTap={{ cursor: "grabbing" }}
                  className="relative z-10 flex items-center justify-between p-4 bg-slate-800 border border-slate-700/50 rounded-xl"
                >
                  <div className="flex items-center gap-4 flex-1">
                    {!isDesktop ? (
                      // <input
                      //   type="checkbox"
                      //   checked={item.is_completed}
                      //   onChange={() => updateFragment(item.id, { is_completed: !item.is_completed })}
                      //   className="w-5 h-5 rounded-full accent-blue-500 cursor-pointer"
                      // />
                      null
                    ) : null}

                    {editingId === item.id ? (
                      <input
                        value={editContent}
                        onChange={(e) => setEditContent(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && saveEdit(item.id)}
                        className="flex-1 bg-slate-700 border-none outline-none rounded-lg px-2 py-1 text-white focus:ring-1 focus:ring-blue-500"
                        autoFocus
                      />
                    ) : (
                      <span className={`text-lg transition-all ${item.is_completed ? 'line-through text-slate-500' : 'text-slate-200'}`}>
                        {item.content}
                      </span>
                    )}
                  </div>

                  {/* Kategori Label dari tabel categories lo */}
                  {item.categories && (
                    <span className="ml-2 text-[8px] font-black uppercase tracking-widest bg-slate-700 text-slate-400 px-2 py-1 rounded">
                      {item.categories.name}
                    </span>
                  )}
                </motion.div>
              </div>
            ) : null)
          ))}
        </div>
      </div>
    </div>
  )
}

export default App