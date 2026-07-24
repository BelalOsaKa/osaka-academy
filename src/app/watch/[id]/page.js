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
      <div className="min-h-screen bg-[#FFEFE3] dark:bg-slate-950 text-slate-800 dark:text-slate-100 flex items-center justify-center font-bold text-xl">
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
    <div className="min-h-screen bg-[#FFEFE3] dark:bg-slate-950 text-slate-800 dark:text-slate-100 flex flex-col font-sans" dir="rtl">
      
      {/* شريط علوي */}
      <header className="bg-white dark:bg-slate-900 border-b border-[#F3D8C6] dark:border-slate-800 p-4 px-6 flex justify-between items-center gap-4 shadow-sm z-10 sticky top-0">
        <Link href="/" className="text-[#FF84BA] font-bold hover:scale-105 transition flex items-center gap-2 shrink-0">
          <span className="text-xl">→</span> <span className="hidden sm:inline">الرئيسية</span>
        </Link>
        
        <h1 className="font-extrabold text-lg md:text-xl text-slate-800 dark:text-slate-100 truncate">
          {course ? course.title : "تفاصيل الكورس"}
        </h1>

        <div className="flex items-center gap-4">
          {/* شريط نسبة إنجاز الكورس */}
          {user && (
            <div className="hidden sm:flex items-center gap-3 w-40 lg:w-56">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 w-8">{progressPercentage}%</span>
              <div className="flex-1 bg-[#FFEFE3] dark:bg-slate-800 h-3 rounded-full overflow-hidden border border-[#F3D8C6] dark:border-slate-700">
                <div
                  className="bg-[#99C2FF] h-full transition-all duration-500 ease-out"
                  style={{ width: `${progressPercentage}%` }}
                ></div>
              </div>
            </div>
          )}

          {/* حالة الاشتراك */}
          <div className="text-sm shrink-0 font-bold">
            {isEnrolled ? (
              <span className="bg-[#99C2FF]/20 text-blue-700 dark:text-blue-300 border border-[#99C2FF] dark:border-blue-800 px-4 py-1.5 rounded-full">
                ✓ مشترك
              </span>
            ) : (
              <span className="bg-[#FFDF82]/30 text-amber-700 dark:text-amber-300 border border-[#FFDF82] dark:border-amber-700 px-4 py-1.5 rounded-full text-xs">
                غير مشترك
              </span>
            )}
          </div>
        </div>
      </header>

      {/* المحتوى الرئيسي */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-3">
        
        {/* منطقة الفيديو وتفاصيله وقسم الأسئلة */}
        <div className="lg:col-span-2 p-4 md:p-6 flex flex-col space-y-6">
          {currentLesson ? (
            <>
              {/* شاشة المشغل أو شاشة القفل */}
              <div className="relative w-full aspect-video bg-black rounded-2xl overflow-hidden shadow-lg border-4 border-white dark:border-slate-800">
                {canAccessLesson(currentLesson) ? (
                  <iframe
                    src={getEmbedUrl(currentLesson.youtube_url)}
                    title={currentLesson.title}
                    className="w-full h-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  ></iframe>
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-white/95 dark:bg-slate-900/95 backdrop-blur">
                    <div className="w-16 h-16 bg-rose-50 dark:bg-rose-950/50 text-rose-500 border border-rose-200 dark:border-rose-900 rounded-full flex items-center justify-center text-3xl mb-4 shadow-sm">
                      🔒
                    </div>
                    <h3 className="text-2xl font-bold mb-2 text-slate-800 dark:text-slate-100">هذا الدرس خاص بطلاب الكورس</h3>
                    <p className="text-slate-500 dark:text-slate-400 text-sm max-w-md mb-6 leading-relaxed font-medium">
                      للوصول لكافة دروس هذا الكورس والمحتوى الكامل، يرجى الاشتراك وإرسال إثبات الدفع للتفعيل.
                    </p>
                    {user ? (
                      <Link 
                        href={`/checkout/${courseId}`}
                        className="bg-[#FF84BA] hover:bg-[#ff6fa8] text-white font-bold px-8 py-3.5 rounded-xl transition shadow-md hover:-translate-y-1 inline-block"
                      >
                        اشترك في الكورس الآن ({course?.price} ج.م)
                      </Link>
                    ) : (
                      <Link 
                        href="/login" 
                        className="bg-[#FF84BA] hover:bg-[#ff6fa8] text-white font-bold px-8 py-3.5 rounded-xl transition shadow-md inline-block"
                      >
                        سجل دخولك للاشتراك
                      </Link>
                    )}
                  </div>
                )}
              </div>

              {/* عنوان وتفاصيل الدرس + زر الإكمال */}
              <div className="bg-white dark:bg-slate-900 border border-[#F3D8C6] dark:border-slate-800 p-5 md:p-6 rounded-2xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 shadow-sm relative overflow-hidden">
                {/* شكل تجميلي */}
                <div className="absolute top-0 right-0 w-24 h-24 bg-[#FFDF82] rounded-full blur-3xl opacity-20 -z-10"></div>

                <div>
                  <h2 className="text-2xl font-extrabold mb-2 text-slate-800 dark:text-slate-100">{currentLesson.title}</h2>
                  <p className="text-slate-500 dark:text-slate-400 text-sm leading-relaxed font-medium">
                    {currentLesson.description || "لا يوجد وصف إضافي لهذا الدرس."}
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  {currentLesson.is_free && !isEnrolled && (
                    <span className="bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900 text-xs px-3 py-1.5 rounded-full font-bold shadow-sm">
                      معاينة مجانية
                    </span>
                  )}

                  {canAccessLesson(currentLesson) && user && (
                    <button
                      onClick={() => toggleLessonProgress(currentLesson.id)}
                      className={`px-5 py-2.5 rounded-xl text-sm font-bold transition flex items-center gap-2 border-2 shadow-sm ${
                        completedLessons.has(currentLesson.id)
                          ? "bg-[#99C2FF]/20 text-blue-700 dark:text-blue-300 border-[#99C2FF] dark:border-blue-800 hover:bg-[#99C2FF]/30"
                          : "bg-[#FFDF82] hover:bg-[#ffe399] text-slate-800 border-transparent hover:-translate-y-1"
                      }`}
                    >
                      {completedLessons.has(currentLesson.id) ? (
                        <>
                          <span>تم إكمال الدرس</span>
                          <span className="text-base">✓</span>
                        </>
                      ) : (
                        "تحديد كمكتمل"
                      )}
                    </button>
                  )}
                </div>
              </div>

              {/* قسم الأسئلة والتعليقات المباشرة */}
              <div className="bg-white dark:bg-slate-900 border border-[#F3D8C6] dark:border-slate-800 p-6 rounded-2xl space-y-6 shadow-sm">
                <div className="flex justify-between items-center border-b border-[#FFEFE3] dark:border-slate-800 pb-4">
                  <h3 className="text-xl font-extrabold flex items-center gap-2 text-slate-800 dark:text-slate-100">
                    <span className="text-2xl">💬</span> الأسئلة والمناقشات
                  </h3>
                  <span className="bg-[#FFEFE3] dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-3 py-1 rounded-full text-xs font-bold border border-[#F3D8C6] dark:border-slate-700">
                    {comments.length} تعليق
                  </span>
                </div>

                {/* صندوق إضافة تعليق جديد */}
                {user ? (
                  <div className="space-y-3 bg-[#FFEFE3]/30 dark:bg-slate-800/40 p-4 rounded-xl border border-[#F3D8C6]/50 dark:border-slate-700">
                    <textarea
                      rows={3}
                      value={newComment}
                      onChange={(e) => setNewComment(e.target.value)}
                      placeholder="لديك سؤال حول هذا الدرس؟ اكتب استفسارك هنا..."
                      className="w-full bg-white dark:bg-slate-800 border border-[#F3D8C6] dark:border-slate-700 rounded-xl p-4 text-sm text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-[#FF84BA] focus:ring-2 focus:ring-[#FF84BA]/20 transition resize-none shadow-sm"
                    />
                    <div className="flex justify-end">
                      <button
                        onClick={() => handleAddComment(null)}
                        disabled={submittingComment || !newComment.trim()}
                        className="bg-[#99C2FF] hover:bg-[#86b4f8] disabled:opacity-50 text-slate-800 font-extrabold px-6 py-2.5 rounded-xl text-sm transition shadow-sm hover:shadow-md"
                      >
                        {submittingComment ? "جاري الإرسال..." : "إرسال السؤال"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="bg-slate-50 dark:bg-slate-800/50 border border-[#F3D8C6] dark:border-slate-700 p-5 rounded-xl text-center text-sm text-slate-600 dark:text-slate-300 font-medium">
                    يرجى <Link href="/login" className="text-[#FF84BA] underline font-bold">تسجيل الدخول</Link> للتمكن من كتابة الأسئلة والتعليقات.
                  </div>
                )}

                {/* قائمة الأسئلة والردود */}
                <div className="space-y-4 pt-2">
                  {mainComments.length > 0 ? (
                    mainComments.map((comment) => {
                      const replies = comments.filter((c) => c.parent_id === comment.id);

                      return (
                        <div key={comment.id} className="bg-[#FFEFE3]/50 dark:bg-slate-800/50 border border-[#F3D8C6] dark:border-slate-700 p-5 rounded-xl space-y-3">
                          {/* رأس التعليق */}
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-full bg-white dark:bg-slate-700 text-[#FF84BA] border-2 border-[#FF84BA] flex items-center justify-center text-sm font-extrabold shadow-sm">
                                {comment.user_name ? comment.user_name[0].toUpperCase() : "U"}
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="font-extrabold text-sm text-slate-800 dark:text-slate-100">
                                    {comment.user_name}
                                  </span>
                                  {comment.is_admin && (
                                    <span className="bg-[#FFDF82]/50 dark:bg-amber-950/60 text-slate-800 dark:text-amber-200 border border-[#FFDF82] dark:border-amber-700 text-[10px] px-2 py-0.5 rounded font-bold">
                                      المحاضر/المشرف
                                    </span>
                                  )}
                                </div>
                                <span className="text-[11px] text-slate-500 dark:text-slate-400 block font-medium mt-0.5">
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
                                className="text-xs text-[#FF84BA] hover:scale-105 font-bold bg-white dark:bg-slate-700 border border-[#FF84BA]/30 px-3 py-1.5 rounded-lg transition"
                              >
                                {replyingToId === comment.id ? "إلغاء" : "رد"}
                              </button>
                            )}
                          </div>

                          {/* نص التعليق */}
                          <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed pr-14 font-medium">
                            {comment.content}
                          </p>

                          {/* صندوق إدخال الرد عند الضغط على زر "رد" */}
                          {replyingToId === comment.id && (
                            <div className="mr-8 mt-4 space-y-2 border-r-2 border-[#FF84BA] pr-4 py-1">
                              <textarea
                                rows={2}
                                value={replyText}
                                onChange={(e) => setReplyText(e.target.value)}
                                placeholder={`اكتب ردك على ${comment.user_name}...`}
                                className="w-full bg-white dark:bg-slate-800 border border-[#F3D8C6] dark:border-slate-700 rounded-lg p-3 text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-[#FF84BA] transition resize-none shadow-sm"
                              />
                              <div className="flex justify-end">
                                <button
                                  onClick={() => handleAddComment(comment.id)}
                                  disabled={submittingComment || !replyText.trim()}
                                  className="bg-[#99C2FF] hover:bg-[#86b4f8] disabled:opacity-50 text-slate-800 text-xs font-bold px-5 py-2 rounded-lg transition shadow-sm"
                                >
                                  إرسال الرد
                                </button>
                              </div>
                            </div>
                          )}

                          {/* قائمة الردود الفرعية */}
                          {replies.length > 0 && (
                            <div className="mr-8 mt-4 space-y-3 border-r-2 border-[#F3D8C6] dark:border-slate-700 pr-4 pt-1">
                              {replies.map((reply) => (
                                <div key={reply.id} className="bg-white dark:bg-slate-800 border border-[#F3D8C6] dark:border-slate-700 p-4 rounded-lg space-y-2 shadow-sm">
                                  <div className="flex items-center gap-2">
                                    <span className="font-extrabold text-xs text-slate-800 dark:text-slate-100">
                                      {reply.user_name}
                                    </span>
                                    {reply.is_admin && (
                                      <span className="bg-[#FFDF82]/50 dark:bg-amber-950/60 text-slate-800 dark:text-amber-200 border border-[#FFDF82] dark:border-amber-700 text-[9px] px-2 py-0.5 rounded font-bold">
                                        رد المشرف ✓
                                      </span>
                                    )}
                                    <span className="text-[10px] text-slate-400 dark:text-slate-500 mr-auto font-medium">
                                      {new Date(reply.created_at).toLocaleDateString("ar-EG")}
                                    </span>
                                  </div>
                                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed font-medium">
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
                    <div className="text-center py-10 text-slate-500 dark:text-slate-400 text-sm bg-white dark:bg-slate-900 rounded-xl border border-dashed border-[#F3D8C6] dark:border-slate-800 font-medium">
                      لا توجد أسئلة أو تعليقات على هذا الدرس بعد. كن أول من يسأل!
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center bg-white dark:bg-slate-900 border border-[#F3D8C6] dark:border-slate-800 rounded-2xl text-slate-500 dark:text-slate-400 min-h-[300px] font-bold text-lg shadow-sm">
              لا توجد دروس مضافة لهذا الكورس حتى الآن.
            </div>
          )}
        </div>

        {/* قائمة الدروس الجانبية */}
        <aside className="bg-white dark:bg-slate-900 border-l border-[#F3D8C6] dark:border-slate-800 p-4 md:p-6 flex flex-col shadow-sm relative z-0">
          <h3 className="text-xl font-extrabold mb-5 border-b-2 border-[#FFEFE3] dark:border-slate-800 pb-4 flex justify-between items-center text-slate-800 dark:text-slate-100">
            <span>محتوى الكورس</span>
            <span className="bg-[#FFEFE3] dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-3 py-1 rounded-full text-xs font-bold border border-[#F3D8C6] dark:border-slate-700">
              {lessons.length} دروس
            </span>
          </h3>

          <div className="space-y-3 overflow-y-auto max-h-[750px] pl-2 custom-scrollbar">
            {lessons.map((lesson, index) => {
              const accessible = canAccessLesson(lesson);
              const isSelected = currentLesson?.id === lesson.id;
              const isDone = completedLessons.has(lesson.id);

              return (
                <button
                  key={lesson.id}
                  onClick={() => setCurrentLesson(lesson)}
                  className={`w-full text-right p-3.5 rounded-xl transition flex items-center justify-between border-2 ${
                    isSelected
                      ? "bg-[#FFEFE3] dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-extrabold border-[#FF84BA] shadow-sm"
                      : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-[#F3D8C6] dark:border-slate-800 hover:bg-[#FFEFE3]/50 dark:hover:bg-slate-800/50 hover:border-[#FFDF82]"
                  }`}
                >
                  <div className="flex items-center gap-3 truncate">
                    <span
                      className={`text-xs w-7 h-7 rounded-full flex items-center justify-center font-bold shrink-0 shadow-sm ${
                        isDone
                          ? "bg-[#99C2FF] text-slate-800 border border-[#99C2FF]"
                          : "bg-[#FFEFE3] dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-[#F3D8C6] dark:border-slate-700"
                      }`}
                    >
                      {isDone ? "✓" : index + 1}
                    </span>
                    <span className={`truncate text-sm ${isSelected ? "font-bold" : "font-medium"}`}>
                      {lesson.title}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 mr-2">
                    {accessible ? (
                      lesson.is_free && !isEnrolled && (
                        <span className="text-[10px] bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 px-2 py-1 rounded border border-emerald-200 dark:border-emerald-900 font-bold">
                          مجاني
                        </span>
                      )
                    ) : (
                      <span className="text-sm bg-rose-50 dark:bg-rose-950/50 text-rose-500 w-6 h-6 flex items-center justify-center rounded-full border border-rose-100 dark:border-rose-900">
                        🔒
                      </span>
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