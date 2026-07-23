"use client";
import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { useRouter } from "next/navigation";

export default function AdminDashboard() {
  const router = useRouter();
  
  const [courses, setCourses] = useState([]);
  const [newCourse, setNewCourse] = useState({ title: "", description: "", price: "", thumbnail_url: "" });
  
  const [selectedCourseId, setSelectedCourseId] = useState("");
  const [lessons, setLessons] = useState([]);
  const [newLesson, setNewLesson] = useState({ title: "", youtube_url: "", order_number: 1, is_free: false });

  // طلبات الدفع
  const [payments, setPayments] = useState([]);

  const [activeTab, setActiveTab] = useState("courses");
  const [loading, setLoading] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);

  // حماية الصفحة والتحقق من الصلاحيات
  useEffect(() => {
    checkAdminAuth();
  }, []);

  const checkAdminAuth = async () => {
    try {
      const { data: { user }, error } = await supabase.auth.getUser();
      
      if (error || !user) {
        router.push("/login");
        return;
      }

      // ضع بريدك الإلكتروني هنا ليكون هو المشرف المعتمد للمنصة
      const adminEmail = "bareenblal8492@gmail.com"; 

      if (user.email !== adminEmail) {
        alert("عذراً، هذه الصفحة خاصة بالمشرفين فقط.");
        router.push("/");
        return;
      }

      setIsAdmin(true);
      fetchCourses();
      fetchPayments();
    } catch (err) {
      console.error("Auth check error:", err);
      router.push("/");
    } finally {
      setCheckingAuth(false);
    }
  };

  useEffect(() => {
    if (selectedCourseId) {
      fetchLessons(selectedCourseId);
    } else {
      setLessons([]);
    }
  }, [selectedCourseId]);

  const fetchCourses = async () => {
    const { data } = await supabase.from("courses").select("*").order("created_at", { ascending: false });
    setCourses(data || []);
  };

  const fetchPayments = async () => {
    const { data, error } = await supabase
      .from("payment_verifications")
      .select(`
        *,
        courses (title)
      `)
      .order("created_at", { ascending: false });

    if (!error) {
      setPayments(data || []);
    }
  };

  const handleAddCourse = async (e) => {
    e.preventDefault();
    if (!newCourse.title) return;
    setLoading(true);

    const { error } = await supabase.from("courses").insert([
      {
        title: newCourse.title,
        description: newCourse.description,
        price: newCourse.price ? parseFloat(newCourse.price) : 0,
        thumbnail_url: newCourse.thumbnail_url || null,
        is_active: true,
      },
    ]);

    setLoading(false);
    if (!error) {
      alert("تم إضافة الكورس بنجاح!");
      setNewCourse({ title: "", description: "", price: "", thumbnail_url: "" });
      fetchCourses();
      setActiveTab("courses");
    }
  };

  const handleDeleteCourse = async (id) => {
    if (!confirm("هل أنت متأكد من حذف هذا الكورس؟")) return;
    await supabase.from("courses").delete().eq("id", id);
    fetchCourses();
  };

  const fetchLessons = async (courseId) => {
    const { data } = await supabase.from("lessons").select("*").eq("course_id", courseId).order("order_number", { ascending: true });
    setLessons(data || []);
    setNewLesson(prev => ({ ...prev, order_number: (data?.length || 0) + 1 }));
  };

  const handleAddLesson = async (e) => {
    e.preventDefault();
    if (!selectedCourseId || !newLesson.title || !newLesson.youtube_url) return;
    setLoading(true);

    const { error } = await supabase.from("lessons").insert([
      {
        course_id: selectedCourseId,
        title: newLesson.title,
        youtube_url: newLesson.youtube_url,
        order_number: newLesson.order_number,
        is_free: newLesson.is_free,
      },
    ]);

    setLoading(false);
    if (!error) {
      alert("تم إضافة الدرس بنجاح!");
      setNewLesson({ title: "", youtube_url: "", order_number: lessons.length + 2, is_free: false });
      fetchLessons(selectedCourseId);
    }
  };

  const handleDeleteLesson = async (id) => {
    if (!confirm("هل أنت متأكد من حذف هذا الدرس؟")) return;
    await supabase.from("lessons").delete().eq("id", id);
    fetchLessons(selectedCourseId);
  };

  const handleApprovePayment = async (payment) => {
    if (!confirm("هل تريد إعتماد هذا الطلب وتفعيل الكورس للطالب؟")) return;

    const { error: enrollError } = await supabase.from("enrollments").insert([
      {
        user_id: payment.user_id,
        course_id: payment.course_id,
      },
    ]);

    if (enrollError && !enrollError.message.includes("unique")) {
      alert("حدث خطأ أثناء تفعيل الكورس: " + enrollError.message);
      return;
    }

    await supabase.from("payment_verifications").update({ status: "approved" }).eq("id", payment.id);

    alert("تم اعتماد الدفع وتفعيل الكورس بنجاح! 🎉");
    fetchPayments();
  };

  const handleRejectPayment = async (id) => {
    if (!confirm("هل أنت متأكد من رفض هذا الطلب؟")) return;
    await supabase.from("payment_verifications").update({ status: "rejected" }).eq("id", id);
    fetchPayments();
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-gray-950 text-white flex justify-center items-center">
        <p className="text-xl font-bold">جاري التحقق من الصلاحيات...</p>
      </div>
    );
  }

  if (!isAdmin) {
    return null;
  }

  return (
    <div className="min-h-screen bg-gray-950 text-white flex">
      
      {/* القائمة الجانبية */}
      <aside className="w-64 bg-gray-900 border-r border-gray-800 p-6 hidden md:block">
        <h2 className="text-xl font-black text-indigo-400 mb-8 tracking-wider">لوحة التحكم</h2>
        <nav className="space-y-3">
          <button onClick={() => setActiveTab("courses")} className={`w-full text-right px-4 py-2.5 rounded-lg transition ${activeTab === "courses" ? "bg-indigo-600 font-bold" : "text-gray-400 hover:bg-gray-800"}`}>إدارة الكورسات</button>
          <button onClick={() => setActiveTab("add")} className={`w-full text-right px-4 py-2.5 rounded-lg transition ${activeTab === "add" ? "bg-indigo-600 font-bold" : "text-gray-400 hover:bg-gray-800"}`}>إضافة كورس جديد</button>
          <button onClick={() => setActiveTab("lessons")} className={`w-full text-right px-4 py-2.5 rounded-lg transition ${activeTab === "lessons" ? "bg-indigo-600 font-bold" : "text-gray-400 hover:bg-gray-800"}`}>إدارة الدروس</button>
          <button onClick={() => setActiveTab("payments")} className={`w-full text-right px-4 py-2.5 rounded-lg transition ${activeTab === "payments" ? "bg-indigo-600 font-bold" : "text-gray-400 hover:bg-gray-800"}`}>
            طلبات الدفع 💳
          </button>
        </nav>
      </aside>

      {/* المحتوى الرئيسي */}
      <main className="flex-1 p-8">
        <header className="flex justify-between items-center mb-8 border-b border-gray-800 pb-4">
          <h1 className="text-2xl font-bold">مرحباً بك يا مشرف المنصة 🚀</h1>
        </header>

        {/* عرض الكورسات */}
        {activeTab === "courses" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {courses.map((course) => (
              <div key={course.id} className="bg-gray-900 border border-gray-800 p-5 rounded-xl flex justify-between items-center">
                <div>
                  <h3 className="font-bold text-lg">{course.title}</h3>
                  <p className="text-sm text-gray-400">السعر: {course.price == 0 ? "مجاني" : `${course.price} ج.م`}</p>
                </div>
                <button onClick={() => handleDeleteCourse(course.id)} className="bg-red-600/20 text-red-400 px-3 py-1.5 rounded-lg text-sm hover:bg-red-600 hover:text-white transition">حذف</button>
              </div>
            ))}
          </div>
        )}

        {/* إضافة كورس */}
        {activeTab === "add" && (
          <div className="max-w-xl bg-gray-900 border border-gray-800 p-6 rounded-xl">
            <h2 className="text-xl font-semibold mb-6">إضافة كورس جديد</h2>
            <form onSubmit={handleAddCourse} className="space-y-4">
              <input type="text" placeholder="عنوان الكورس" value={newCourse.title} onChange={(e) => setNewCourse({...newCourse, title: e.target.value})} className="w-full bg-gray-950 border border-gray-800 rounded-lg p-3 text-white" required />
              <textarea placeholder="الوصف" value={newCourse.description} onChange={(e) => setNewCourse({...newCourse, description: e.target.value})} className="w-full bg-gray-950 border border-gray-800 rounded-lg p-3 text-white h-24" />
              <input type="number" step="0.01" placeholder="السعر" value={newCourse.price} onChange={(e) => setNewCourse({...newCourse, price: e.target.value})} className="w-full bg-gray-950 border border-gray-800 rounded-lg p-3 text-white" />
              <button type="submit" disabled={loading} className="w-full bg-indigo-600 font-bold py-3 rounded-lg">حفظ الكورس</button>
            </form>
          </div>
        )}

        {/* إدارة الدروس */}
        {activeTab === "lessons" && (
          <div className="space-y-6">
            <select value={selectedCourseId} onChange={(e) => setSelectedCourseId(e.target.value)} className="w-full max-w-md bg-gray-900 border border-gray-800 p-3 rounded-lg text-white">
              <option value="">-- اختر كورس --</option>
              {courses.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>

            {selectedCourseId && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <form onSubmit={handleAddLesson} className="bg-gray-900 border border-gray-800 p-6 rounded-xl space-y-4">
                  <h3 className="font-bold text-lg mb-2">إضافة درس</h3>
                  <input type="text" placeholder="عنوان الدرس" value={newLesson.title} onChange={(e) => setNewLesson({...newLesson, title: e.target.value})} className="w-full bg-gray-950 border border-gray-800 p-3 rounded-lg" required />
                  <input type="url" placeholder="رابط يوتيوب" value={newLesson.youtube_url} onChange={(e) => setNewLesson({...newLesson, youtube_url: e.target.value})} className="w-full bg-gray-950 border border-gray-800 p-3 rounded-lg" required />
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={newLesson.is_free} onChange={(e) => setNewLesson({...newLesson, is_free: e.target.checked})} className="w-5 h-5" />
                    <span>درس مجاني (عينة)</span>
                  </label>
                  <button type="submit" className="w-full bg-indigo-600 font-bold py-3 rounded-lg">إضافة الدرس</button>
                </form>

                <div className="bg-gray-900 border border-gray-800 p-6 rounded-xl space-y-3">
                  <h3 className="font-bold text-lg mb-2">الدروس الحالية</h3>
                  {lessons.map(l => (
                    <div key={l.id} className="bg-gray-950 border border-gray-800 p-3 rounded-lg flex justify-between items-center">
                      <span>{l.order_number}. {l.title}</span>
                      <button onClick={() => handleDeleteLesson(l.id)} className="text-red-400 text-sm">حذف</button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* طلبات الدفع */}
        {activeTab === "payments" && (
          <div>
            <h2 className="text-xl font-bold mb-6">طلبات الاشتراك والدفع المعلقة</h2>
            <div className="space-y-4">
              {payments.length > 0 ? (
                payments.map((p) => (
                  <div key={p.id} className="bg-gray-900 border border-gray-800 p-5 rounded-xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <div>
                      <span className="text-xs bg-indigo-500/20 text-indigo-300 px-2 py-0.5 rounded font-bold">{p.courses?.title || "كورس غير معروف"}</span>
                      <p className="font-bold text-lg mt-1">المبلغ: {p.amount} ج.م</p>
                      <p className="text-sm text-gray-400">رقم المحوّل منه: <span className="text-white font-mono">{p.sender_number}</span></p>
                      <p className="text-xs text-gray-500 mt-1">ملاحظات: {p.transaction_ref}</p>
                    </div>

                    <div className="flex items-center gap-3">
                      {p.status === "pending" ? (
                        <>
                          <button onClick={() => handleApprovePayment(p)} className="bg-green-600 hover:bg-green-700 px-4 py-2 rounded-lg text-sm font-bold transition">
                            موافقة وتفعيل
                          </button>
                          <button onClick={() => handleRejectPayment(p.id)} className="bg-red-600/20 text-red-400 hover:bg-red-600 hover:text-white px-4 py-2 rounded-lg text-sm font-bold transition">
                            رفض
                          </button>
                        </>
                      ) : (
                        <span className={`text-xs px-3 py-1 rounded-full font-bold ${p.status === "approved" ? "bg-green-500/20 text-green-400" : "bg-red-500/20 text-red-400"}`}>
                          {p.status === "approved" ? "تم الاعتماد ✓" : "مرفوض ✕"}
                        </span>
                      )}
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center text-gray-500 py-10">لا توجد طلبات دفع حتى الآن.</div>
              )}
            </div>
          </div>
        )}

      </main>
    </div>
  );
}