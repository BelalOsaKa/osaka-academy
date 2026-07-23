"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabase";
import Link from "next/link";

export default function CourseDetails() {
  const { id } = useParams();
  const router = useRouter();
  const [course, setCourse] = useState(null);
  const [lessons, setLessons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState(null);
  const [isEnrolled, setIsEnrolled] = useState(false);
  
  // حالات نموذج الدفع اليدوي
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState("vodafone_cash");
  const [transactionNumber, setTransactionNumber] = useState("");
  const [submittingPayment, setSubmittingPayment] = useState(false);
  const [paymentMessage, setPaymentMessage] = useState("");

  useEffect(() => {
    async function getCourseData() {
      // 1. التحقق من المستخدم الحالي
      const { data: { user } } = await supabase.auth.getUser();
      setUser(user);

      // 2. جلب بيانات الكورس
      const { data: courseData, error: courseError } = await supabase
        .from("courses")
        .select("*")
        .eq("id", id)
        .single();

      if (courseError) {
        console.error("Error fetching course:", courseError);
      } else {
        setCourse(courseData);
      }

      // 3. جلب دروس الكورس
      const { data: lessonsData } = await supabase
        .from("lessons")
        .select("*")
        .eq("course_id", id)
        .order("order_number", { ascending: true });

      setLessons(lessonsData || []);

      // 4. التحقق مما إذا كان الطالب مشتركاً مسبقاً في الكورس
      if (user) {
        const { data: enrollData } = await supabase
          .from("enrollments")
          .select("*")
          .eq("user_id", user.id)
          .eq("course_id", id)
          .single();

        if (enrollData) {
          setIsEnrolled(true);
        }
      }

      setLoading(false);
    }

    if (id) {
      getCourseData();
    }
  }, [id]);

  // إرسال طلب الدفع اليدوي
  const handlePaymentSubmit = async (e) => {
    e.preventDefault();
    if (!user) {
      router.push("/auth");
      return;
    }

    setSubmittingPayment(true);
    setPaymentMessage("");

    const { error } = await supabase.from("payment_verifications").insert([
      {
        user_id: user.id,
        course_id: id,
        payment_method: paymentMethod,
        transaction_number: transactionNumber,
        amount_paid: course.price,
        status: "pending",
      },
    ]);

    if (error) {
      setPaymentMessage("حدث خطأ أثناء إرسال البيانات، حاول مرة أخرى.");
    } else {
      setPaymentMessage("تم إرسال طلب الدفع بنجاح! سيتم مراجعته وتفعيل الكورس قريبًا.");
      setTransactionNumber("");
    }
    setSubmittingPayment(false);
  };

  if (loading) {
    return <div className="text-center py-20 text-xl font-medium">جاري تحميل تفاصيل الكورس...</div>;
  }

  if (!course) {
    return <div className="text-center py-20 text-xl text-red-600">الكورس غير موجود.</div>;
  }

  return (
    <div className="min-h-screen bg-gray-50 pb-16" dir="rtl">
      {/* شريط علوي */}
      <div className="bg-blue-600 text-white py-12 px-6">
        <div className="max-w-5xl mx-auto">
          <Link href="/" className="text-blue-200 hover:text-white text-sm mb-4 inline-block">
            ← العودة للرئيسية
          </Link>
          <h1 className="text-3xl md:text-4xl font-bold mb-4">{course.title}</h1>
          <p className="text-lg opacity-90 max-w-2xl">{course.description}</p>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 mt-8 grid grid-cols-1 md:grid-cols-3 gap-8">
        {/* قائمة الدروس */}
        <div className="md:col-span-2 bg-white rounded-xl shadow-md p-6">
          <h2 className="text-2xl font-bold text-gray-800 mb-6 border-b pb-2">محتوى الكورس</h2>
          
          {lessons.length === 0 ? (
            <p className="text-gray-500">لم يتم إضافة دروس لهذا الكورس حتى الآن.</p>
          ) : (
            <div className="space-y-4">
              {lessons.map((lesson, index) => (
                <div key={lesson.id} className="flex items-center justify-between p-4 bg-gray-50 rounded-lg border">
                  <div className="flex items-center gap-3">
                    <span className="w-8 h-8 flex items-center justify-center bg-blue-100 text-blue-600 rounded-full font-bold text-sm">
                      {index + 1}
                    </span>
                    <span className="font-medium text-gray-800">{lesson.title}</span>
                  </div>
                  <div>
                    {lesson.is_free || isEnrolled ? (
                      <Link 
                        href={`/watch/${lesson.id}`}
                        className="bg-green-600 hover:bg-green-700 text-white px-4 py-1.5 rounded-lg text-sm font-medium transition"
                      >
                        مشاهدة الدرس
                      </Link>
                    ) : (
                      <span className="text-gray-400 text-sm bg-gray-200 px-3 py-1 rounded">مغلق (يتطلب اشتراك)</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* صندوق السعر والاشتراك */}
        <div className="bg-white rounded-xl shadow-md p-6 h-fit">
          <div className="text-center mb-6">
            <span className="text-gray-500 text-sm">سعر الكورس</span>
            <div className="text-3xl font-bold text-green-600 mt-1">
              {course.price > 0 ? `${course.price} ج.م` : "مجاني تماماً"}
            </div>
          </div>

          {isEnrolled ? (
            <div className="bg-green-50 text-green-700 p-4 rounded-lg text-center font-medium">
              أنت مشترك بالفعل في هذا الكورس! 🎉
            </div>
          ) : course.price === 0 ? (
            <button className="w-full bg-blue-600 text-white py-3 rounded-lg font-bold hover:bg-blue-700 transition">
              اشترك مجاناً
            </button>
          ) : (
            <button 
              onClick={() => {
                if (!user) {
                  router.push("/auth");
                } else {
                  setShowPaymentModal(true);
                }
              }}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white py-3 rounded-lg font-bold transition shadow-md"
            >
              شراء الكورس الآن
            </button>
          )}
        </div>
      </div>

      {/* نافذة الدفع اليدوي منبثقة (Modal) */}
      {showPaymentModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-md w-full p-6 relative">
            <button 
              onClick={() => setShowPaymentModal(false)}
              className="absolute top-4 left-4 text-gray-400 hover:text-gray-600 font-bold"
            >
              ✕
            </button>

            <h3 className="text-xl font-bold text-gray-800 mb-4">تأكيد عملية الدفع</h3>
            
            <div className="bg-blue-50 p-4 rounded-lg text-sm text-blue-900 mb-4">
              <p className="font-semibold mb-1">حسابات الدفع المتاحة:</p>
              <p>Vodafone Cash: <span className="font-mono font-bold">010XXXXXXXX</span></p>
              <p>InstaPay: <span className="font-mono font-bold">username@instapay</span></p>
              <p className="mt-2 text-xs text-gray-600">قم بتحويل المبلغ المطلوب ثم أدخل بيانات التحويل أدناه.</p>
            </div>

            <form onSubmit={handlePaymentSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">طريقة الدفع</label>
                <select 
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                >
                  <option value="vodafone_cash">فودافون كاش</option>
                  <option value="instapay">إنستاباي</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">رقم العملية أو رقم الهاتف المحول منه</label>
                <input 
                  type="text" 
                  required
                  value={transactionNumber}
                  onChange={(e) => setTransactionNumber(e.target.value)}
                  placeholder="أدخل رقم العملية..."
                  className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              {paymentMessage && (
                <p className="text-sm font-medium text-center text-green-600 bg-green-50 p-2 rounded">
                  {paymentMessage}
                </p>
              )}

              <button 
                type="submit" 
                disabled={submittingPayment}
                className="w-full bg-green-600 hover:bg-green-700 text-white py-2.5 rounded-lg font-bold transition disabled:opacity-50"
              >
                {submittingPayment ? "جاري الإرسال..." : "تأكيد وإرسال للإدارة"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}