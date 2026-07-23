"use client";
import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import Link from "next/link";

export default function AdminQuestionsPage() {
  const [questions, setQuestions] = useState([]);
  const [repliesMap, setRepliesMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState(null);

  // حالات الردود والإرسال
  const [replyTexts, setReplyTexts] = useState({});
  const [submittingId, setSubmittingId] = useState(null);
  const [filter, setFilter] = useState("all"); // 'all' | 'unanswered' | 'answered'

  useEffect(() => {
    fetchAdminData();
  }, []);

  const fetchAdminData = async () => {
    setLoading(true);

    // 1. التحقق من حساب الأدمن
    const { data: { session } } = await supabase.auth.getSession();
    const currentUser = session?.user || null;
    setUser(currentUser);

    // 2. جلب جميع التعليقات والأسئلة
    const { data: allComments, error } = await supabase
      .from("lesson_comments")
      .select(`
        *,
        lessons (
          title,
          course_id,
          courses (
            title
          )
        )
      `)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("خطأ في جلب الأسئلة:", error.message);
    } else if (allComments) {
      // فصل الأسئلة الرئيسية عن الردود
      const mainQuestions = allComments.filter((c) => !c.parent_id);
      
      const repliesGrouped = {};
      allComments.filter((c) => c.parent_id).forEach((reply) => {
        if (!repliesGrouped[reply.parent_id]) {
          repliesGrouped[reply.parent_id] = [];
        }
        repliesGrouped[reply.parent_id].push(reply);
      });

      setQuestions(mainQuestions);
      setRepliesMap(repliesGrouped);
    }

    setLoading(false);
  };

  // إرسال رد من الأدمن
  const handleSendReply = async (questionId) => {
    const text = replyTexts[questionId];
    if (!text || !text.trim() || !user) return;

    setSubmittingId(questionId);

    const userName =
      user.user_metadata?.full_name ||
      user.email?.split("@")[0] ||
      "المشرف";

    const { data, error } = await supabase
      .from("lesson_comments")
      .insert([
        {
          lesson_id: questions.find((q) => q.id === questionId)?.lesson_id,
          user_id: user.id,
          user_name: userName,
          user_email: user.email,
          content: text.trim(),
          parent_id: questionId,
          is_admin: true,
        },
      ])
      .select();

    if (error) {
      alert("حدث خطأ أثناء إرسال الرد: " + error.message);
    } else if (data) {
      // تحديث القائمة فورياً
      setRepliesMap((prev) => ({
        ...prev,
        [questionId]: [...(prev[questionId] || []), data[0]],
      }));

      // تفريغ مربع النص للرد
      setReplyTexts((prev) => ({ ...prev, [questionId]: "" }));
    }

    setSubmittingId(null);
  };

  // تغيير نص الرد المكتوب
  const handleReplyChange = (questionId, value) => {
    setReplyTexts((prev) => ({ ...prev, [questionId]: value }));
  };

  // تصفية الأسئلة بحسب الحالة
  const filteredQuestions = questions.filter((q) => {
    const replies = repliesMap[q.id] || [];
    const hasAdminReply = replies.some((r) => r.is_admin);

    if (filter === "unanswered") return !hasAdminReply;
    if (filter === "answered") return hasAdminReply;
    return true;
  });

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-950 text-white flex items-center justify-center font-medium">
        جاري تحميل أسئلة الطلاب...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-950 text-white p-6 md:p-10">
      <div className="max-w-6xl mx-auto space-y-6">
        
        {/* شريط العنوان والتصفية */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-gray-900 p-6 rounded-2xl border border-gray-800">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <span>❓</span> إدارة أسئلة وإستفسارات الطلاب
            </h1>
            <p className="text-gray-400 text-sm mt-1">
              إجمالي الأسئلة: {questions.length} سؤال
            </p>
          </div>

          {/* أزرار التصفية */}
          <div className="flex items-center gap-2 bg-gray-950 p-1.5 rounded-xl border border-gray-800 text-xs">
            <button
              onClick={() => setFilter("all")}
              className={`px-3 py-1.5 rounded-lg font-bold transition ${
                filter === "all"
                  ? "bg-indigo-600 text-white"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              الكل ({questions.length})
            </button>
            <button
              onClick={() => setFilter("unanswered")}
              className={`px-3 py-1.5 rounded-lg font-bold transition ${
                filter === "unanswered"
                  ? "bg-amber-600 text-white"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              تحتاج رد (
              {
                questions.filter(
                  (q) => !(repliesMap[q.id] || []).some((r) => r.is_admin)
                ).length
              }
              )
            </button>
            <button
              onClick={() => setFilter("answered")}
              className={`px-3 py-1.5 rounded-lg font-bold transition ${
                filter === "answered"
                  ? "bg-green-600 text-white"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              تم الرد
            </button>
          </div>
        </div>

        {/* قائمة الأسئلة */}
        <div className="space-y-4">
          {filteredQuestions.length > 0 ? (
            filteredQuestions.map((q) => {
              const replies = repliesMap[q.id] || [];
              const hasAdminReply = replies.some((r) => r.is_admin);

              return (
                <div
                  key={q.id}
                  className="bg-gray-900 border border-gray-800 p-6 rounded-2xl space-y-4 shadow-xl"
                >
                  {/* معطيات الكورس والدرس */}
                  <div className="flex flex-wrap justify-between items-center gap-2 pb-3 border-b border-gray-800/80 text-xs text-gray-400">
                    <div className="flex items-center gap-2">
                      <span className="bg-indigo-600/20 text-indigo-400 px-2.5 py-1 rounded-md font-bold">
                        {q.lessons?.courses?.title || "كورس غير معروف"}
                      </span>
                      <span>←</span>
                      <span className="text-gray-300 font-medium">
                        {q.lessons?.title || "درس غير معروف"}
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <span>
                        {new Date(q.created_at).toLocaleDateString("ar-EG", {
                          year: "numeric",
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                      {hasAdminReply ? (
                        <span className="bg-green-500/10 text-green-400 border border-green-500/20 px-2 py-0.5 rounded font-bold">
                          تم الرد ✓
                        </span>
                      ) : (
                        <span className="bg-amber-500/10 text-amber-400 border border-amber-500/20 px-2 py-0.5 rounded font-bold">
                          ينتظر الرد ⏳
                        </span>
                      )}
                    </div>
                  </div>

                  {/* معلومات الطالب ونشاطه */}
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-indigo-600/20 text-indigo-400 border border-indigo-500/30 flex items-center justify-center font-bold text-sm">
                      {q.user_name ? q.user_name[0].toUpperCase() : "S"}
                    </div>
                    <div>
                      <h4 className="font-bold text-sm text-gray-200">
                        {q.user_name}
                      </h4>
                      <p className="text-xs text-gray-500">{q.user_email}</p>
                    </div>
                  </div>

                  {/* نص السؤال */}
                  <p className="text-sm text-gray-200 bg-gray-950 p-4 rounded-xl border border-gray-800/80 leading-relaxed">
                    {q.content}
                  </p>

                  {/* الردود السابقة */}
                  {replies.length > 0 && (
                    <div className="space-y-2 pr-4 border-r-2 border-indigo-500/30 pt-2">
                      <h5 className="text-xs font-bold text-gray-400">الردود السابقة:</h5>
                      {replies.map((r) => (
                        <div
                          key={r.id}
                          className={`p-3 rounded-lg text-xs space-y-1 border ${
                            r.is_admin
                              ? "bg-indigo-950/40 border-indigo-500/30 text-indigo-200"
                              : "bg-gray-950 border-gray-800 text-gray-300"
                          }`}
                        >
                          <div className="flex justify-between font-bold">
                            <span>
                              {r.user_name} {r.is_admin && " (المشرف) ✓"}
                            </span>
                            <span className="text-[10px] opacity-60">
                              {new Date(r.created_at).toLocaleDateString("ar-EG")}
                            </span>
                          </div>
                          <p>{r.content}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* صندوق إضافة رد جديد */}
                  <div className="pt-2 space-y-2">
                    <textarea
                      rows={2}
                      value={replyTexts[q.id] || ""}
                      onChange={(e) => handleReplyChange(q.id, e.target.value)}
                      placeholder="اكتب ردك التعليمي أو إجابة الاستفسار..."
                      className="w-full bg-gray-950 border border-gray-800 rounded-xl p-3 text-xs text-gray-200 placeholder-gray-500 focus:outline-none focus:border-indigo-500 transition resize-none"
                    />
                    <div className="flex justify-between items-center">
                      <Link
                        href={`/watch/${q.lessons?.course_id}`}
                        className="text-xs text-indigo-400 hover:underline"
                        target="_blank"
                      >
                        معاينة الدرس في نافذة جديدة ↗
                      </Link>

                      <button
                        onClick={() => handleSendReply(q.id)}
                        disabled={
                          submittingId === q.id || !replyTexts[q.id]?.trim()
                        }
                        className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold px-5 py-2 rounded-xl text-xs transition shadow-lg shadow-indigo-600/20"
                      >
                        {submittingId === q.id ? "جاري الإرسال..." : "إرسال الرد"}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="bg-gray-900 border border-gray-800 p-12 text-center text-gray-500 rounded-2xl">
              لا توجد أسئلة تطابق الفلتر المحدد حالياً.
            </div>
          )}
        </div>

      </div>
    </div>
  );
}