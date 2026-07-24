"use client";
import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import Link from "next/link";

export default function CheckoutPage() {
  const params = useParams();
  const router = useRouter();
  const courseId = params.id;

  const [course, setCourse] = useState(null);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // بيانات التحويل
  const [fullName, setFullName] = useState("");
  const [senderPhone, setSenderPhone] = useState("");
  const [transactionRef, setTransactionRef] = useState("");

  useEffect(() => {
    initCheckout();
  }, [courseId]);

  const initCheckout = async () => {
    setLoading(true);

    // 1. التاكد من تسجيل دخول المستخدم
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) {
      router.push("/login");
      return;
    }
    setUser(session.user);

    // ملء الاسم الثلاثي ورقم الهاتف تلقائياً من الميتاداتا لو موجودين
    if (session.user.user_metadata?.full_name) {
      setFullName(session.user.user_metadata.full_name);
    }
    if (session.user.user_metadata?.phone_number) {
      setSenderPhone(session.user.user_metadata.phone_number);
    }

    // 2. جلب بيانات الكورس
    const { data: courseData, error } = await supabase
      .from("courses")
      .select("*")
      .eq("id", courseId)
      .single();

    if (error) {
      console.error("خطأ في جلب الكورس:", error.message);
    } else {
      setCourse(courseData);
    }

    setLoading(false);
  };

  const handleSubmitPayment = async (e) => {
    e.preventDefault();
    if (!fullName) return alert("يرجى إدخال الاسم الثلاثي");
    if (!senderPhone) return alert("يرجى إدخال رقم الهاتف المحول منه");

    setSubmitting(true);

    // تسجيل طلب الدفع في داتابيز Supabase
    const { error } = await supabase.from("payment_verifications").insert([
      {
        user_id: user.id,
        course_id: course.id,
        amount: course.price,
        sender_name: fullName,
        sender_number: senderPhone,
        transaction_ref: transactionRef || "تحويل محفظة",
        status: "pending",
      },
    ]);

    setSubmitting(false);

    if (error) {
      alert("حدث خطأ أثناء إرسال الطلب: " + error.message);
    } else {
      alert("تم إرسال إثبات الدفع بنجاح! سيتم مراجعة طلبك وتفعيل الكورس في أقرب وقت.");
      router.push(`/watch/${course.id}`);
    }
  };

  if (loading) {
    return <div className="min-h-screen bg-gray-950 text-white flex items-center justify-center">جاري التحميل...</div>;
  }

  return (
    <div className="min-h-screen bg-gray-950 text-white flex flex-col items-center justify-center p-4">
      
      <div className="w-full max-w-xl bg-gray-900 border border-gray-800 rounded-2xl p-8 shadow-2xl">
        
        <Link href={`/watch/${courseId}`} className="text-gray-400 hover:text-white text-sm mb-6 inline-block">
          ← العودة للكورس
        </Link>

        <h1 className="text-2xl font-black mb-2">إتمام الاشتراك في الكورس</h1>
        <p className="text-indigo-400 font-bold text-lg mb-6">{course?.title} - ({course?.price} ج.م)</p>

        {/* تعليمات التحويل */}
        <div className="bg-gray-950 border border-gray-800 rounded-xl p-5 mb-6 space-y-3">
          <h3 className="font-bold text-amber-400 flex items-center gap-2">
            <span>💳</span> طرق الدفع المتاحة:
          </h3>
          <ul className="text-sm text-gray-300 space-y-2 leading-relaxed">
            <li>• <strong>فودافون كاش / أورنج / اتصالات:</strong> حوّل المبلغ على الرقم <span className="text-indigo-400 font-bold dir-ltr inline-block">01022807149</span></li>
            <li>• <strong>إنستاباي (InstaPay):</strong> حوّل على الحساب <span className="text-indigo-400 font-bold dir-ltr inline-block">belal.osaka@instapay</span></li>
          </ul>
        </div>

        {/* فورم التأكيد */}
        <form onSubmit={handleSubmitPayment} className="space-y-4">
          
          {/* خانة الاسم الثلاثي الإجبارية */}
          <div>
            <label className="block text-sm text-gray-300 mb-1 font-medium">الاسم الثلاثي (إجباري)</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="أدخل اسمك الثلاثي تماماً"
              className="w-full bg-gray-950 border border-gray-800 rounded-xl p-3.5 text-white focus:outline-none focus:border-indigo-500"
              required
            />
          </div>

          <div>
            <label className="block text-sm text-gray-300 mb-1 font-medium">رقم الهاتف المحول منه</label>
            <input
              type="text"
              value={senderPhone}
              onChange={(e) => setSenderPhone(e.target.value)}
              placeholder="01xxxxxxxxx"
              className="w-full bg-gray-950 border border-gray-800 rounded-xl p-3.5 text-white focus:outline-none focus:border-indigo-500"
              required
            />
          </div>

          <div>
            <label className="block text-sm text-gray-300 mb-1 font-medium">الرقم المرجعي أو ملاحظات التحويل (اختياري)</label>
            <input
              type="text"
              value={transactionRef}
              onChange={(e) => setTransactionRef(e.target.value)}
              placeholder="مثال: تم التحويل الساعة 5 مساءً"
              className="w-full bg-gray-950 border border-gray-800 rounded-xl p-3.5 text-white focus:outline-none focus:border-indigo-500"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3.5 rounded-xl transition disabled:opacity-50 mt-4"
          >
            {submitting ? "جاري إرسال الطلب..." : "تأكيد وإرسال إثبات الدفع"}
          </button>
        </form>

      </div>
    </div>
  );
}