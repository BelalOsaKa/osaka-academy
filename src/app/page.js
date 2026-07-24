"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { useTheme } from "@/app/context/ThemeContext";

export default function HomePage() {
  const [courses, setCourses] = useState([]);
  const [user, setUser] = useState(null);
  const [avatar, setAvatar] = useState(null);
  const [loading, setLoading] = useState(true);

  // استخدام الـ Theme Context للتحكم بالوضع المظلم/الفاتح
  const { isDarkMode, toggleTheme } = useTheme();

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

  const fetchUserAvatar = async (userId, metadata) => {
    const { data, error } = await supabase
      .from("profiles")
      .select("avatar_url")
      .eq("id", userId)
      .single();

    if (data?.avatar_url) {
      setAvatar(data.avatar_url);
    } else if (metadata?.avatar_url) {
      setAvatar(metadata.avatar_url); 
    }
  };

  const handleLogout = async () => {
    const { error } = await supabase.auth.signOut();
    if (!error) {
      alert("تم تسجيل الخروج بنجاح!");
    }
  };

  const displayName = user?.user_metadata?.full_name || user?.email?.split('@')[0];

  return (
    <div className="min-h-screen bg-[#FFEFE3] dark:bg-[#09122C] text-slate-800 dark:text-white font-sans overflow-x-hidden transition-colors duration-300">
      
      {/* شريط التنقل (Navbar) */}
      <nav className="flex justify-between items-center p-6 border-b border-[#F3D8C6] dark:border-[#BE3144] bg-white dark:bg-[#872341] shadow-sm sticky top-0 z-50 transition-colors duration-300">
        <h1 className="text-2xl font-extrabold text-[#FF84BA] dark:text-[#E17564] tracking-wide">OsaKa Academy</h1>
        <div className="flex items-center gap-4 space-x-reverse">
          
          {/* زر تبديل الثيم (هلال / شمس) بجانب معلومات المستخدم */}
          <button
            onClick={toggleTheme}
            className="p-2.5 rounded-2xl border transition flex items-center justify-center shadow-sm 
              bg-[#FFEFE3] border-[#F3D8C6] text-slate-800 hover:bg-[#F3D8C6]/50
              dark:bg-[#09122C] dark:border-[#BE3144] dark:text-[#E17564] dark:hover:bg-[#09122C]/70"
            title={isDarkMode ? "التحول للوضع الفاتح" : "التحول للوضع المظلم"}
          >
            {isDarkMode ? (
              <span className="text-xl">☀️</span> // شمس تظهر في الوضع المظلم
            ) : (
              <span className="text-xl">🌙</span> // هلال يظهر في الوضع الفاتح
            )}
          </button>

          {user ? (
            <div className="flex items-center gap-4 space-x-reverse border-r border-[#F3D8C6] dark:border-[#BE3144] pr-4">
              <span className="text-sm text-slate-500 dark:text-[#E17564] hidden md:inline-block font-medium">
                مرحباً، <span className="font-bold text-slate-800 dark:text-white">{displayName}</span>
              </span>
              
              <Link 
                href="/profile" 
                title="حسابي الشخصي"
                className="w-10 h-10 rounded-full overflow-hidden border-2 border-[#FF84BA] dark:border-[#E17564] hover:scale-105 transition shadow-sm shrink-0 bg-[#FFEFE3] dark:bg-[#09122C] flex items-center justify-center text-[#FF84BA] dark:text-[#E17564] font-bold"
              >
                {avatar ? (
                  <img src={avatar} alt="Profile" className="w-full h-full object-cover" />
                ) : (
                  <span>{displayName ? displayName[0].toUpperCase() : "U"}</span>
                )}
              </Link>

              <button 
                onClick={handleLogout}
                className="bg-rose-50 hover:bg-rose-500 text-rose-500 hover:text-white border border-rose-100 dark:bg-[#BE3144]/20 dark:border-[#BE3144] dark:text-[#E17564] dark:hover:bg-[#BE3144] dark:hover:text-white px-4 py-2 rounded-lg font-bold transition text-sm shadow-sm"
              >
                تسجيل الخروج
              </button>
            </div>
          ) : (
            <div className="border-r border-[#F3D8C6] dark:border-[#BE3144] pr-4">
              <Link href="/login" className="bg-[#FF84BA] hover:bg-[#ff6fa8] dark:bg-[#BE3144] dark:hover:bg-[#a82537] text-white px-6 py-2.5 rounded-xl font-bold transition inline-block shadow-md">
                تسجيل الدخول
              </Link>
            </div>
          )}
        </div>
      </nav>

      {/* قسم الترحيب (Hero Section) مع الصور الطافية */}
      <header className="text-center py-24 px-4 relative flex flex-col items-center justify-center min-h-[50vh]">
        
        {/* أشكال تجميلية في الخلفية */}
        <div className="absolute top-10 right-10 w-20 h-20 bg-[#FFDF82] dark:bg-[#BE3144] rounded-full blur-3xl opacity-50"></div>
        <div className="absolute bottom-10 left-10 w-32 h-32 bg-[#99C2FF] dark:bg-[#872341] rounded-full blur-3xl opacity-50"></div>

        {/* --- الصور المفرغة الطافية (بداية) --- */}
        <div className="absolute top-8 left-8 md:left-24 w-28 h-28 md:w-50 md:h-50 animate-[bounce_4s_infinite] opacity-100 hover:scale-110 transition-transform duration-300 z-10 hidden md:block">
          <img src="/img3.png" alt="Decoration 2" className="w-full h-full object-contain drop-shadow-xl" />
        </div>
        
        <div className="absolute top-8 right-8 md:right-32 w-24 h-24 md:w-45 md:h-45 animate-[bounce_3s_infinite] opacity-100 hover:scale-110 transition-transform duration-300 z-10 hidden md:block">
          <img src="/img1.png" alt="Decoration 1" className="w-full h-full object-contain drop-shadow-xl" />
        </div>

        <div className="absolute bottom-8 left-8 md:left-24 w-28 h-28 md:w-40 md:h-40 animate-[bounce_4s_infinite] opacity-100 hover:scale-110 transition-transform duration-300 z-10 hidden md:block">
          <img src="/img2.png" alt="Decoration 2" className="w-full h-full object-contain drop-shadow-xl" />
        </div>

        <div className="absolute bottom-4 right-16 w-20 h-20 md:w-50 md:h-50 animate-[bounce_3.5s_infinite] opacity-100 hover:scale-110 transition-transform duration-300 z-10 hidden lg:block">
          <img src="/img4.png" alt="Decoration 3" className="w-full h-full object-contain drop-shadow-xl" />
        </div>
        {/* --- الصور المفرغة الطافية (نهاية) --- */}

        <h2 className="text-4xl md:text-6xl font-extrabold mb-6 text-slate-800 dark:text-white relative z-20 leading-tight">
          طور مهاراتك وانطلق <br className="hidden md:block" /> نحو <span className="text-[#FF84BA] dark:text-[#E17564] underline decoration-[#FFDF82] dark:decoration-[#BE3144] decoration-4 underline-offset-8">مستقبلك</span>
        </h2>
        <p className="text-lg md:text-xl text-slate-500 dark:text-slate-300 mb-8 max-w-2xl mx-auto relative z-20 font-medium leading-relaxed">
          منصة تعليمية شاملة تضم أفضل الكورسات لرفع مستواك في مختلف المجالات، بأسلوب عصري وتفاعلي.
        </p>
      </header>

      {/* شبكة الكورسات */}
      <main className="max-w-6xl mx-auto px-6 pb-20 relative z-20">
        <h3 className="text-2xl font-bold mb-8 text-slate-800 dark:text-white border-b-4 border-[#FFDF82] dark:border-[#BE3144] pb-2 inline-block">أحدث الكورسات</h3>
        
        {loading ? (
          <div className="text-center text-slate-500 dark:text-slate-300 font-medium py-10">جاري تحميل الكورسات...</div>
        ) : courses.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {courses.map((course) => (
              <div key={course.id} className="bg-white border border-[#F3D8C6] dark:bg-[#872341] dark:border-[#BE3144] rounded-2xl p-6 hover:border-[#FFDF82] dark:hover:border-[#E17564] hover:-translate-y-2 transition-all duration-300 flex flex-col h-full shadow-sm hover:shadow-xl group relative overflow-hidden">
                
                <div className="absolute top-0 right-0 w-32 h-32 bg-[#FFDF82] dark:bg-[#BE3144] rounded-full blur-3xl opacity-0 group-hover:opacity-20 transition-opacity duration-500 z-0"></div>

                {/* عرض صورة الكورس الحقيقية (image_url) أو البديل الافتراضي */}
                <div className="mb-4 text-center relative z-10 overflow-hidden rounded-xl">
                  {course.image_url || course.thumbnail_url ? (
                    <img src={course.image_url || course.thumbnail_url} alt={course.title} className="w-full h-40 object-cover shadow-sm group-hover:scale-[1.02] transition-transform duration-300" />
                  ) : (
                    <div className="w-full h-40 bg-[#FFEFE3] dark:bg-[#09122C] rounded-xl flex items-center justify-center text-5xl group-hover:scale-[1.02] transition-transform duration-300">
                      💻
                    </div>
                  )}
                </div>

                <h4 className="text-xl font-bold mb-2 text-slate-800 dark:text-white relative z-10">{course.title}</h4>
                <p className="text-slate-500 dark:text-slate-200 mb-4 flex-grow text-sm leading-relaxed relative z-10">{course.description}</p>
                
                {/* قسم السعر الحالي والسعر القديم المشطوب */}
                <div className="flex justify-between items-center mt-4 pt-4 border-t border-[#FFEFE3] dark:border-[#BE3144]/50 relative z-10">
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-[#FF84BA] dark:text-[#E17564] text-lg">
                      {course.price == 0 ? "مجاني" : `${course.price} ج.م`}
                    </span>
                    {course.old_price && course.old_price > course.price && (
                      <span className="text-xs text-slate-400 dark:text-slate-300 line-through">
                        {course.old_price} ج.م
                      </span>
                    )}
                  </div>

                  <Link href={`/watch/${course.id}`} className="bg-[#99C2FF] hover:bg-[#86b4f8] dark:bg-[#09122C] dark:hover:bg-[#152042] text-slate-800 dark:text-white font-bold px-5 py-2.5 rounded-xl transition shadow-sm">
                    التفاصيل والمشاهدة
                  </Link>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="bg-white border border-[#F3D8C6] dark:bg-[#872341] dark:border-[#BE3144] rounded-2xl p-10 text-center text-slate-500 dark:text-slate-200 shadow-sm">لا توجد كورسات متاحة حالياً.</div>
        )}
      </main>

    </div>
  );
}