"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

export default function HomePage() {
  const [courses, setCourses] = useState([]);
  const [user, setUser] = useState(null);
  const [avatar, setAvatar] = useState(null); // حالة جديدة لتخزين صورة المستخدم
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchCourses();
    checkUser();
  }, []);

  const fetchCourses = async () => {
    const { data, error } = await supabase
      .from("courses")
      .select("*")
      .eq("is_active", true)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("خطأ في جلب الكورسات:", error.message);
    } else {
      setCourses(data || []);
    }
    setLoading(false);
  };

  const checkUser = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    const currentUser = session?.user || null;
    setUser(currentUser);
    
    // جلب الصورة إذا كان المستخدم مسجل الدخول
    if (currentUser) {
      fetchUserAvatar(currentUser.id, currentUser.user_metadata);
    }

    supabase.auth.onAuthStateChange((_event, session) => {
      const changedUser = session?.user || null;
      setUser(changedUser);
      if (changedUser) {
        fetchUserAvatar(changedUser.id, changedUser.user_metadata);
      } else {
        setAvatar(null);
      }
    });
  };

  // دالة لجلب صورة المستخدم من جدول profiles
  const fetchUserAvatar = async (userId, metadata) => {
    const { data, error } = await supabase
      .from("profiles")
      .select("avatar_url")
      .eq("id", userId)
      .single();

    if (data?.avatar_url) {
      setAvatar(data.avatar_url);
    } else if (metadata?.avatar_url) {
      // لو كان مسجل بجوجل مثلاً وعنده صورة افتراضية
      setAvatar(metadata.avatar_url); 
    }
  };

  const handleLogout = async () => {
    const { error } = await supabase.auth.signOut();
    if (!error) {
      alert("تم تسجيل الخروج بنجاح!");
    }
  };

  // استخراج اسم المستخدم من الميتاداتا، ولو مفيش يعرض الجزء الأول من الإيميل كحل بديل
  const displayName = user?.user_metadata?.full_name || user?.email?.split('@')[0];

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      
      {/* شريط التنقل (Navbar) */}
      <nav className="flex justify-between items-center p-6 border-b border-gray-800 bg-gray-900">
        <h1 className="text-2xl font-bold text-indigo-500">OsaKa Academy</h1>
        <div className="flex items-center gap-4 space-x-reverse">
          
          {user ? (
            <div className="flex items-center gap-4 space-x-reverse border-r border-gray-800 pr-4">
              <span className="text-sm text-gray-300 hidden md:inline-block">
                Hi, <span className="font-bold text-white">{displayName}</span>
              </span>
              
              {/* زر الحساب الشخصي (صورة دائرية) */}
              <Link 
                href="/profile" 
                title="حسابي الشخصي"
                className="w-10 h-10 rounded-full overflow-hidden border-2 border-indigo-500/50 hover:border-indigo-400 transition shadow-lg shrink-0 bg-gray-800 flex items-center justify-center text-white font-bold"
              >
                {avatar ? (
                  <img src={avatar} alt="Profile" className="w-full h-full object-cover" />
                ) : (
                  <span>{displayName ? displayName[0].toUpperCase() : "U"}</span>
                )}
              </Link>

              <button 
                onClick={handleLogout}
                className="bg-red-600/10 hover:bg-red-600 text-red-500 hover:text-white border border-red-600/20 px-4 py-2 rounded-lg font-medium transition text-sm"
              >
                تسجيل الخروج
              </button>
            </div>
          ) : (
            <div className="border-r border-gray-800 pr-4">
              <Link href="/login" className="bg-indigo-600 hover:bg-indigo-700 px-5 py-2 rounded-lg font-medium transition inline-block">
                تسجيل الدخول
              </Link>
            </div>
          )}
        </div>
      </nav>

      {/* قسم الترحيب (Hero Section) */}
      <header className="text-center py-20 px-4">
        <h2 className="text-4xl md:text-5xl font-extrabold mb-4">طور مهاراتك وانطلق نحو مستقبلك</h2>
        <p className="text-xl text-gray-400 mb-8 max-w-2xl mx-auto">
          منصة تعليمية شاملة تضم أفضل الكورسات لرفع مستواك في مختلف المجالات.
        </p>
      </header>

      {/* شبكة الكورسات */}
      <main className="max-w-6xl mx-auto px-6 pb-20">
        <h3 className="text-2xl font-bold mb-8 text-gray-200 border-b border-gray-800 pb-2 inline-block">أحدث الكورسات</h3>
        
        {loading ? (
          <div className="text-center text-gray-500 py-10">جاري تحميل الكورسات...</div>
        ) : courses.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {courses.map((course) => (
              <div key={course.id} className="bg-gray-900 border border-gray-800 rounded-2xl p-6 hover:border-indigo-500 transition-colors flex flex-col h-full shadow-lg">
                <div className="text-5xl mb-4 text-center">
                  {course.thumbnail_url ? (
                    <img src={course.thumbnail_url} alt={course.title} className="w-full h-36 object-cover rounded-xl" />
                  ) : (
                    <div className="w-full h-36 bg-gray-800 rounded-xl flex items-center justify-center text-4xl">💻</div>
                  )}
                </div>
                <h4 className="text-xl font-bold mb-2">{course.title}</h4>
                <p className="text-gray-400 mb-4 flex-grow text-sm leading-relaxed">{course.description}</p>
                
                <div className="flex justify-between items-center mt-4 pt-4 border-t border-gray-800">
                  <span className="font-bold text-indigo-400 text-lg">
                    {course.price == 0 ? "مجاني" : `${course.price} ج.م`}
                  </span>
                  <Link href={`/watch/${course.id}`} className="bg-white text-black font-bold px-5 py-2.5 rounded-lg hover:bg-gray-200 transition">
                    التفاصيل والمشاهدة
                  </Link>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center text-gray-500 py-10">لا توجد كورسات متاحة حالياً.</div>
        )}
      </main>

    </div>
  );
}