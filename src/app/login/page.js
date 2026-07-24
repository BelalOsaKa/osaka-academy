"use client";
import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function LoginPage() {
  const router = useRouter();
  const [isLogin, setIsLogin] = useState(true);
  
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleAuth = async (e) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg("");

    try {
      if (isLogin) {
        // تسجيل الدخول
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });

        if (error) throw error;
        router.push("/");
      } else {
        // إنشاء حساب جديد
        if (!fullName || !phone) {
          setErrorMsg("يرجى إدخال الاسم ورقم الهاتف لإكمال التسجيل.");
          setLoading(false);
          return;
        }

        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              full_name: fullName,
              phone_number: phone,
            }
          }
        });

        if (error) throw error;

        alert("تم إنشاء الحساب بنجاح!");
        router.push("/"); 
      }
    } catch (err) {
      console.error("Auth Error:", err);
      setErrorMsg(err?.message || "حدث خطأ غير متوقع، حاول مرة أخرى.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFEFE3] flex flex-col justify-center items-center p-4 font-sans relative overflow-hidden" dir="rtl">
      
      {/* عناصر تزيينية في الخلفية */}
      <div className="absolute top-10 right-10 w-48 h-48 bg-[#FFDF82] rounded-full blur-3xl opacity-20 -z-10"></div>
      <div className="absolute bottom-10 left-10 w-48 h-48 bg-[#FF84BA] rounded-full blur-3xl opacity-20 -z-10"></div>

      {/* زر العودة للرئيسية */}
      <div className="absolute top-6 right-6 sm:right-10">
        <Link href="/" className="text-[#FF84BA] hover:scale-105 font-bold flex items-center gap-2 transition bg-white px-4 py-2 rounded-xl border border-[#F3D8C6] shadow-sm text-sm">
          <span className="text-lg">→</span> العودة للرئيسية
        </Link>
      </div>

      <div className="w-full max-w-md bg-white border border-[#F3D8C6] rounded-3xl p-6 sm:p-8 shadow-sm mt-12 relative">
        
        {/* رأس الصفحة */}
        <div className="text-center mb-8">
          <h1 className="text-3xl font-extrabold text-slate-800 mb-2">OsaKa Academy</h1>
          <p className="text-slate-500 text-sm font-medium">
            {isLogin ? "سجل دخولك لمتابعة كورساتك" : "أنشئ حسابك وابدأ رحلة التعلم"}
          </p>
        </div>

        {/* رسالة الخطأ إن وجدت */}
        {errorMsg && (
          <div className="bg-rose-50 border border-rose-200 text-rose-600 p-3.5 rounded-xl mb-6 text-xs text-center font-bold shadow-sm">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleAuth} className="space-y-4">
          {!isLogin && (
            <>
              <div>
                <label className="block text-xs font-extrabold text-slate-700 mb-1.5">الاسم بالكامل</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="اكتب اسمك الثلاثي"
                  className="w-full bg-[#FFEFE3]/30 border border-[#F3D8C6] rounded-xl p-3.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#FF84BA] focus:ring-2 focus:ring-[#FF84BA]/20 transition font-medium shadow-sm"
                  required={!isLogin}
                />
              </div>
              <div>
                <label className="block text-xs font-extrabold text-slate-700 mb-1.5">رقم الهاتف (واتساب)</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="01xxxxxxxxx"
                  className="w-full bg-[#FFEFE3]/30 border border-[#F3D8C6] rounded-xl p-3.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#FF84BA] focus:ring-2 focus:ring-[#FF84BA]/20 transition font-medium shadow-sm"
                  required={!isLogin}
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-extrabold text-slate-700 mb-1.5">البريد الإلكتروني</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="example@gmail.com"
              className="w-full bg-[#FFEFE3]/30 border border-[#F3D8C6] rounded-xl p-3.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#FF84BA] focus:ring-2 focus:ring-[#FF84BA]/20 transition font-medium shadow-sm"
              required
            />
          </div>
          
          <div>
            <label className="block text-xs font-extrabold text-slate-700 mb-1.5">كلمة المرور</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              minLength={6}
              className="w-full bg-[#FFEFE3]/30 border border-[#F3D8C6] rounded-xl p-3.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#FF84BA] focus:ring-2 focus:ring-[#FF84BA]/20 transition font-medium shadow-sm"
              required
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-[#FF84BA] hover:bg-[#ff6fa8] text-white font-bold py-3.5 rounded-xl transition disabled:opacity-50 mt-4 text-sm shadow-md hover:-translate-y-0.5"
          >
            {loading ? "جاري التحميل..." : (isLogin ? "تسجيل الدخول" : "إنشاء حساب")}
          </button>
        </form>

        <div className="mt-8 text-center text-xs text-slate-500 font-medium">
          {isLogin ? "ليس لديك حساب؟ " : "لديك حساب بالفعل؟ "}
          <button
            type="button"
            onClick={() => {
              setIsLogin(!isLogin);
              setErrorMsg("");
            }}
            className="text-[#FF84BA] hover:scale-105 font-extrabold transition mr-1 underline"
          >
            {isLogin ? "سجل الآن" : "سجل دخولك"}
          </button>
        </div>
      </div>
    </div>
  );
}