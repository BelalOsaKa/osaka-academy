"use client";
import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import Link from "next/link";

export default function WatchPage() {
  const params = useParams();
  const courseId = params.id;

  const [course, setCourse] = useState(null);
  const [lessons, setLessons] = useState([]);
  const [currentLesson, setCurrentLesson] = useState(null);
  const [loading, setLoading] = useState(true);

  // حالة حساب المستخدم واشتراكه
  const [user, setUser] = useState(null);
  const [isEnrolled, setIsEnrolled] = useState(false);

  // حالة الدروس المكتملة
  const [completedLessons, setCompletedLessons] = useState(new Set());

  // حالة قسم التعليقات والأسئلة
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState("");
  const [replyingToId, setReplyingToId] = useState(null);
  const [replyText, setReplyText] = useState("");
  const [submittingComment, setSubmittingComment] = useState(false);

  useEffect(() => {
    if (courseId) {
      initWatchPage();
    }
  }, [courseId]);

  // عند تغيير الدرس الحالي يتم جلب التعليقات الخاصة به
  useEffect(() => {
    if (currentLesson) {
      fetchComments(currentLesson.id);
    }
  }, [currentLesson]);

  const initWatchPage = async () => {
    setLoading(true);

    // 1. جلب بيانات المستخدم الحالية
    const { data: { session } } = await supabase.auth.getSession();
    const currentUser = session?.user || null;
    setUser(currentUser);

    // 2. جلب بيانات الكورس
    const { data: courseData, error: courseError } = await supabase
      .from("courses")
      .select("*")
      .eq("id", courseId)
      .single();

    if (courseError) {
      console.error("خطأ في جلب الكورس:", courseError.message);
    } else {
      setCourse(courseData);
    }

    // 3. التحقق مما إذا كان الطالب مشتركاً في الكورس
    let enrolledStatus = false;
    if (currentUser && courseId) {
      const { data: enrollmentData } = await supabase
        .from("enrollments")
        .select("*")
        .eq("user_id", currentUser.id)
        .eq("course_id", courseId)
        .maybeSingle();

      if (enrollmentData) {
        enrolledStatus = true;
      }
    }
    setIsEnrolled(enrolledStatus);

    // 4. جلب دروس الكورس
    const { data: lessonsData, error: lessonsError } = await supabase
      .from("lessons")
      .select("*")
      .eq("course_id", courseId)
      .order("order_number", { ascending: true });

    if (lessonsError) {
      console.error("خطأ في جلب الدروس:", lessonsError.message);
    } else {
      setLessons(lessonsData || []);
      if (lessonsData && lessonsData.length > 0) {
        setCurrentLesson(lessonsData[0]);
      }
    }

    // 5. جلب تقدم الطالب في الدروس المكتملة
    if (currentUser) {
      const { data: progressData } = await supabase
        .from("lesson_progress")
        .select("lesson_id")
        .eq("user_id", currentUser.id);

      if (progressData) {
        setCompletedLessons(new Set(progressData.map((p) => p.lesson_id)));
      }
    }

    setLoading(false);
  };

  // جلب التعليقات لدرس معين
  const fetchComments = async (lessonId) => {
    const { data, error } = await supabase
      .from("lesson_comments")
      .select("*")
      .eq("lesson_id", lessonId)
      .order("created_at", { ascending: true });

    if (error) {
      console.error("خطأ في جلب التعليقات:", error.message);
    } else {
      setComments(data || []);
    }
  };

  // إضافة تعليق جديد أو رد
  const handleAddComment = async (parentId = null) => {
    const textToSend = parentId ? replyText : newComment;
    if (!textToSend.trim() || !user || !currentLesson) return;

    setSubmittingComment(true);

    const userName =
      user.user_metadata?.full_name ||
      user.email?.split("@")[0] ||
      "طالب مستجد";

    const { data, error } = await supabase.from("lesson_comments").insert([
      {
        lesson_id: currentLesson.id,
        user_id: user.id,
        user_name: userName,
        user_email: user.email,
        content: textToSend.trim(),
        parent_id: parentId,
        is_admin: user.user_metadata?.is_admin || false,
      },
    ]).select();

    if (error) {
      console.error("خطأ في إرسال التعليق:", error.message);
    } else if (data) {
      setComments((prev) => [...prev, ...data]);
      if (parentId) {
        setReplyText("");
        setReplyingToId(null);
      } else {
        setNewComment("");
      }
    }
    setSubmittingComment(false);
  };

  // دالة تحويل رابط يوتيوب لرابط Embed صريح
  const getEmbedUrl = (url) => {
    if (!url) return "";
    if (url.includes("/embed/")) return url;

    let videoId = "";
    if (url.includes("youtu.be/")) {
      videoId = url.split("youtu.be/")[1]?.split("?")[0];
    } else if (url.includes("watch?v=")) {
      videoId = url.split("watch?v=")[1]?.split("&")[0];
    }

    return videoId ? `https://www.youtube.com/embed/${videoId}` : url;
  };

  // دالة التحقق هل الدرس متاح للمشاهدة حالياً أم لا
  const canAccessLesson = (lesson) => {
    if (!lesson) return false;
    if (course?.price === 0) return true; // الكورس مجاني تماماً
    if (isEnrolled) return true;          // الطالب مشترك بالفعل
    if (lesson.is_free) return true;      // الدرس عينة مجانية
    return false;                         // الدرس مقفول
  };

  // دالة تبديل حالة إكمال الدرس
  const toggleLessonProgress = async (lessonId) => {
    if (!user) return;

    const isCompleted = completedLessons.has(lessonId);

    if (isCompleted) {
      await supabase
        .from("lesson_progress")
        .delete()
        .eq("user_id", user.id)
        .eq("lesson_id", lessonId);

      setCompletedLessons((prev) => {
        const next = new Set(prev);
        next.delete(lessonId);
        return next;
      });
    } else {
      await supabase
        .from("lesson_progress")
        .insert([{ user_id: user.id, lesson_id: lessonId, completed: true }]);

      setCompletedLessons((prev) => {
        const next = new Set(prev);
        next.add(lessonId);
        return next;
      });
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-950 text-white flex items-center justify-center font-medium">
        جاري تحميل المحتوى والصلاحيات...
      </div>
    );
  }

  // حساب نسبة الإنجاز في الكورس
  const totalLessons = lessons.length;
  const completedCount = completedLessons.size;
  const progressPercentage =
    totalLessons > 0 ? Math.round((completedCount / totalLessons) * 100) : 0;

  // تصفية التعليقات الرئيسية (التي ليس لها parent_id)
  const mainComments = comments.filter((c) => !c.parent_id);

  return (
    <div className="min-h-screen bg-gray-950 text-white flex flex-col">
      {/* شريط علوي */}
      <header className="bg-gray-900 border-b border-gray-800 p-4 px-6 flex justify-between items-center gap-4">
        <Link href="/" className="text-indigo-400 font-bold hover:underline flex items-center gap-1 shrink-0">
          <span>←</span> الرئيسية
        </Link>
        
        <h1 className="font-bold text-lg text-gray-200 truncate hidden md:block">
          {course ? course.title : "تفاصيل الكورس"}
        </h1>

        <div className="flex items-center gap-4">
          {/* شريط نسبة إنجاز الكورس */}
          {user && (
            <div className="hidden sm:flex items-center gap-2.5 w-40 lg:w-56">
              <div className="flex-1 bg-gray-800 h-2.5 rounded-full overflow-hidden border border-gray-700">
                <div
                  className="bg-indigo-500 h-full transition-all duration-300"
                  style={{ width: `${progressPercentage}%` }}
                ></div>
              </div>
              <span className="text-xs font-bold text-gray-300">{progressPercentage}%</span>
            </div>
          )}

          {/* حالة الاشتراك */}
          <div className="text-sm shrink-0">
            {isEnrolled ? (
              <span className="bg-green-500/10 text-green-400 border border-green-500/20 px-3 py-1 rounded-full font-semibold">
                ✓ مشترك في الكورس
              </span>
            ) : (
              <span className="bg-amber-500/10 text-amber-400 border border-amber-500/20 px-3 py-1 rounded-full text-xs">
                غير مشترك
              </span>
            )}
          </div>
        </div>
      </header>

      {/* المحتوى الرئيسي */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-3">
        
        {/* منطقة الفيديو وتفاصيله وقسم الأسئلة */}
        <div className="lg:col-span-2 p-6 flex flex-col space-y-6">
          {currentLesson ? (
            <>
              {/* شاشة المشغل أو شاشة القفل */}
              <div className="relative w-full aspect-video bg-black rounded-2xl overflow-hidden shadow-2xl border border-gray-800">
                {canAccessLesson(currentLesson) ? (
                  <iframe
                    src={getEmbedUrl(currentLesson.youtube_url)}
                    title={currentLesson.title}
                    className="w-full h-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  ></iframe>
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gray-900/95 backdrop-blur">
                    <div className="w-16 h-16 bg-indigo-600/10 text-indigo-400 border border-indigo-500/20 rounded-full flex items-center justify-center text-3xl mb-4">
                      🔒
                    </div>
                    <h3 className="text-2xl font-bold mb-2">هذا الدرس خاص بطلاب الكورس</h3>
                    <p className="text-gray-400 text-sm max-w-md mb-6 leading-relaxed">
                      للوصول لكافة دروس هذا الكورس والمحتوى الكامل، يرجى الاشتراك وإرسال إثبات الدفع للتفعيل.
                    </p>
                    {user ? (
                      <Link 
                        href={`/checkout/${courseId}`}
                        className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-8 py-3.5 rounded-xl transition shadow-lg shadow-indigo-600/20 inline-block"
                      >
                        اشترك في الكورس الآن ({course?.price} ج.م)
                      </Link>
                    ) : (
                      <Link 
                        href="/login" 
                        className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-8 py-3.5 rounded-xl transition inline-block"
                      >
                        سجل دخولك للاشتراك
                      </Link>
                    )}
                  </div>
                )}
              </div>

              {/* عنوان وتفاصيل الدرس + زر الإكمال */}
              <div className="bg-gray-900 border border-gray-800 p-5 rounded-2xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                  <h2 className="text-2xl font-bold mb-1">{currentLesson.title}</h2>
                  <p className="text-gray-400 text-sm leading-relaxed">
                    {currentLesson.description || "لا يوجد وصف إضافي لهذا الدرس."}
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  {currentLesson.is_free && !isEnrolled && (
                    <span className="bg-green-500/10 text-green-400 border border-green-500/20 text-xs px-3 py-1.5 rounded-full font-bold">
                      معاينة مجانية
                    </span>
                  )}

                  {canAccessLesson(currentLesson) && user && (
                    <button
                      onClick={() => toggleLessonProgress(currentLesson.id)}
                      className={`px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-2 border ${
                        completedLessons.has(currentLesson.id)
                          ? "bg-green-500/10 text-green-400 border-green-500/30 hover:bg-green-500/20"
                          : "bg-indigo-600 hover:bg-indigo-700 text-white border-transparent shadow-lg shadow-indigo-600/20"
                      }`}
                    >
                      {completedLessons.has(currentLesson.id) ? (
                        <>
                          <span>تم إكمال الدرس</span>
                          <span className="text-sm font-bold">✓</span>
                        </>
                      ) : (
                        "تحديد كمكتمل"
                      )}
                    </button>
                  )}
                </div>
              </div>

              {/* ============================================== */}
              {/* قسم الأسئلة والتعليقات المباشرة */}
              {/* ============================================== */}
              <div className="bg-gray-900 border border-gray-800 p-6 rounded-2xl space-y-6">
                <div className="flex justify-between items-center border-b border-gray-800 pb-4">
                  <h3 className="text-xl font-bold flex items-center gap-2">
                    <span>💬</span> الأسئلة والمناقشات
                  </h3>
                  <span className="text-xs text-gray-400">
                    {comments.length} تعليق
                  </span>
                </div>

                {/* صندوق إضافة تعليق جديد */}
                {user ? (
                  <div className="space-y-3">
                    <textarea
                      rows={3}
                      value={newComment}
                      onChange={(e) => setNewComment(e.target.value)}
                      placeholder="لديك سؤال حول هذا الدرس؟ اكتب استفسارك هنا..."
                      className="w-full bg-gray-950 border border-gray-800 rounded-xl p-4 text-sm text-gray-200 placeholder-gray-500 focus:outline-none focus:border-indigo-500 transition resize-none"
                    />
                    <div className="flex justify-end">
                      <button
                        onClick={() => handleAddComment(null)}
                        disabled={submittingComment || !newComment.trim()}
                        className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold px-6 py-2.5 rounded-xl text-sm transition shadow-lg shadow-indigo-600/20"
                      >
                        {submittingComment ? "جاري الإرسال..." : "إرسال السؤال"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="bg-gray-950/60 border border-gray-800 p-4 rounded-xl text-center text-sm text-gray-400">
                    يرجى <Link href="/login" className="text-indigo-400 underline font-bold">تسجيل الدخول</Link> للتمكن من كتابة الأسئلة والتعليقات.
                  </div>
                )}

                {/* قائمة الأسئلة والردود */}
                <div className="space-y-4 pt-2">
                  {mainComments.length > 0 ? (
                    mainComments.map((comment) => {
                      const replies = comments.filter((c) => c.parent_id === comment.id);

                      return (
                        <div key={comment.id} className="bg-gray-950 border border-gray-800/80 p-4 rounded-xl space-y-3">
                          {/* رأس التعليق */}
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-full bg-indigo-600/20 text-indigo-400 border border-indigo-500/30 flex items-center justify-center text-xs font-bold">
                                {comment.user_name ? comment.user_name[0].toUpperCase() : "U"}
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="font-bold text-sm text-gray-200">
                                    {comment.user_name}
                                  </span>
                                  {comment.is_admin && (
                                    <span className="bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 text-[10px] px-2 py-0.5 rounded font-bold">
                                      المحاضر/المشرف
                                    </span>
                                  )}
                                </div>
                                <span className="text-[10px] text-gray-500 block">
                                  {new Date(comment.created_at).toLocaleDateString("ar-EG", {
                                    year: "numeric",
                                    month: "short",
                                    day: "numeric",
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })}
                                </span>
                              </div>
                            </div>

                            {/* زر فتح الرد */}
                            {user && (
                              <button
                                onClick={() =>
                                  setReplyingToId(replyingToId === comment.id ? null : comment.id)
                                }
                                className="text-xs text-indigo-400 hover:underline font-medium"
                              >
                                {replyingToId === comment.id ? "إلغاء" : "رد"}
                              </button>
                            )}
                          </div>

                          {/* نص التعليق */}
                          <p className="text-sm text-gray-300 leading-relaxed pr-10">
                            {comment.content}
                          </p>

                          {/* صندوق إدخال الرد عند الضغط على زر "رد" */}
                          {replyingToId === comment.id && (
                            <div className="mr-6 mt-3 space-y-2 border-r-2 border-indigo-500/40 pr-3">
                              <textarea
                                rows={2}
                                value={replyText}
                                onChange={(e) => setReplyText(e.target.value)}
                                placeholder={`اكتب ردك على ${comment.user_name}...`}
                                className="w-full bg-gray-900 border border-gray-800 rounded-lg p-3 text-xs text-gray-200 placeholder-gray-500 focus:outline-none focus:border-indigo-500 transition resize-none"
                              />
                              <div className="flex justify-end gap-2">
                                <button
                                  onClick={() => handleAddComment(comment.id)}
                                  disabled={submittingComment || !replyText.trim()}
                                  className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold px-4 py-1.5 rounded-lg transition"
                                >
                                  إرسال الرد
                                </button>
                              </div>
                            </div>
                          )}

                          {/* قائمة الردود الفرعية */}
                          {replies.length > 0 && (
                            <div className="mr-6 mt-3 space-y-2.5 border-r-2 border-gray-800 pr-3 pt-1">
                              {replies.map((reply) => (
                                <div key={reply.id} className="bg-gray-900/80 border border-gray-800/60 p-3 rounded-lg space-y-1.5">
                                  <div className="flex items-center gap-2">
                                    <span className="font-bold text-xs text-gray-200">
                                      {reply.user_name}
                                    </span>
                                    {reply.is_admin && (
                                      <span className="bg-green-500/20 text-green-300 border border-green-500/30 text-[9px] px-1.5 py-0.2 rounded font-bold">
                                        رد المشرف ✓
                                      </span>
                                    )}
                                    <span className="text-[9px] text-gray-500 mr-auto">
                                      {new Date(reply.created_at).toLocaleDateString("ar-EG")}
                                    </span>
                                  </div>
                                  <p className="text-xs text-gray-300 leading-relaxed">
                                    {reply.content}
                                  </p>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })
                  ) : (
                    <div className="text-center py-8 text-gray-500 text-sm bg-gray-950/40 rounded-xl border border-gray-800/50">
                      لا توجد أسئلة أو تعليقات على هذا الدرس بعد. كن أول من يسأل!
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center bg-gray-900 border border-gray-800 rounded-2xl text-gray-500 min-h-[300px]">
              لا توجد دروس مضافة لهذا الكورس حتى الآن.
            </div>
          )}
        </div>

        {/* قائمة الدروس الجانبية */}
        <aside className="bg-gray-900 border-r border-gray-800 p-6 flex flex-col">
          <h3 className="text-lg font-bold mb-4 border-b border-gray-800 pb-3 flex justify-between items-center">
            <span>محتوى الكورس</span>
            <span className="text-xs text-gray-400 font-normal">{lessons.length} دروس</span>
          </h3>

          <div className="space-y-2.5 overflow-y-auto max-h-[750px]">
            {lessons.map((lesson, index) => {
              const accessible = canAccessLesson(lesson);
              const isSelected = currentLesson?.id === lesson.id;
              const isDone = completedLessons.has(lesson.id);

              return (
                <button
                  key={lesson.id}
                  onClick={() => setCurrentLesson(lesson)}
                  className={`w-full text-right p-3.5 rounded-xl transition flex items-center justify-between border ${
                    isSelected
                      ? "bg-indigo-600 text-white font-bold border-indigo-500 shadow-lg"
                      : "bg-gray-950 text-gray-300 border-gray-800 hover:bg-gray-800/60"
                  }`}
                >
                  <div className="flex items-center gap-3 truncate">
                    <span
                      className={`text-xs w-6 h-6 rounded-full flex items-center justify-center font-bold shrink-0 ${
                        isDone
                          ? "bg-green-500 text-black"
                          : "bg-gray-800 text-gray-400"
                      }`}
                    >
                      {isDone ? "✓" : index + 1}
                    </span>
                    <span className="truncate text-sm">{lesson.title}</span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {accessible ? (
                      lesson.is_free && !isEnrolled && (
                        <span className="text-[10px] bg-green-500/20 text-green-300 px-2 py-0.5 rounded font-bold">
                          مجاني
                        </span>
                      )
                    ) : (
                      <span className="text-xs opacity-70">🔒</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

      </div>
    </div>
  );
}