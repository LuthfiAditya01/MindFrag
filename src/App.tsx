import { useEffect, useState } from 'react'
import { supabase } from './utils/supabaseClient'

// Interface buat data fragmen lo
interface Fragment {
  id: string;
  content: string;
  is_completed: boolean;
}

function App() {
  const [session, setSession] = useState<any>(null)
  const [frag, setFrag] = useState('')
  const [list, setList] = useState<Fragment[]>([])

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

  // 2. Tarik data kalau user udah login
  useEffect(() => {
    if (session) fetchFragments()
  }, [session])

  const fetchFragments = async () => {
    const { data, error } = await supabase
      .from('fragments')
      .select('*')
      .order('created_at', { ascending: false })

    if (!error) setList(data)
  }

  // 3. Fungsi Simpan (Insert)
  const handleDump = async () => {
    if (!frag || !session) return
    const { error } = await supabase
      .from('fragments')
      .insert([{ content: frag, user_id: session.user.id }])

    if (!error) {
      setFrag('')
      fetchFragments() // Refresh list
    }
  }

  // 4. Fungsi Checklist (Update)
  const toggleComplete = async (id: string, currentStatus: boolean) => {
    const { error } = await supabase
      .from('fragments')
      .update({ is_completed: !currentStatus })
      .eq('id', id)

    if (!error) fetchFragments()
  }

  // 5. Fungsi Login Google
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

        <input
          value={frag}
          onChange={(e) => setFrag(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleDump()}
          placeholder="Tumpahin isi kepala lo..."
          className="w-full bg-slate-800 border-none outline-none focus:ring-2 focus:ring-blue-500 rounded-2xl px-6 py-4 text-lg shadow-xl mb-10 transition-all"
        />

        <div className="space-y-4">
          {list.map((item) => (
            <div key={item.id} className="flex items-center gap-4 bg-slate-800/50 p-4 rounded-xl border border-slate-700">
              <input
                type="checkbox"
                checked={item.is_completed}
                onChange={() => toggleComplete(item.id, item.is_completed)}
                className="w-5 h-5 rounded accent-blue-500"
              />
              <span className={`text-lg ${item.is_completed ? 'line-through text-slate-500' : 'text-slate-200'}`}>
                {item.content}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export default App