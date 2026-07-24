"use client";
import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function ProfilePage() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState({
    full_name: "",
    avatar_url: "",
    xp: 0,
    streak_count: 1,
    last_visit_date: null,
  });

  const [enrolledCourses, setEnrolledCourses] = useState([]);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    loadUserData();
  }, []);

  const loadUserData = async () => {
    setLoading(true);

    // 1. جلب بيانات الجلسة الحالية
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      router.push("/login");
      return;
    }

    const currentUser = session.user;
    setUser(currentUser);

    // 2. جلب أو تحديث بيانات البروفايل (Streak & XP)
    await handleProfileAndStreak(currentUser);

    // 3. جلب الكورسات المشترك فيها الطالب مع نسبة التقدم
    await fetchUserCoursesAndProgress(currentUser.id);

    setLoading(false);
  };

  // إدارة نظام الـ Streak والبروفايل
  const handleProfileAndStreak = async (currentUser) => {
    const todayStr = new Date().toISOString().split("T")[0];

    // جلب البروفايل الحسابي
    let { data: userProfile, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", currentUser.id)
      .maybeSingle();

    // جلب عدد الدروس المكتملة لحساب الـ XP (كل درس مكتمل = 50 XP)
    const { count: completedCount } = await supabase
      .from("lesson_progress")
      .select("*", { count: "exact", head: true })
      .eq("user_id", currentUser.id)
      .eq("completed", true);

    const calculatedXP = (completedCount || 0) * 50;

    if (!userProfile) {
      // إنشائه لأول مرة إن لم يكن موجوداً
      const newProfile = {
        id: currentUser.id,
        full_name: currentUser.user_metadata?.full_name || currentUser.email?.split("@")[0] || "طالب مجتهد",
        avatar_url: currentUser.user_metadata?.avatar_url || "",
        xp: calculatedXP,
        streak_count: 1,
        last_visit_date: todayStr,
      };

      await supabase.from("profiles").insert([newProfile]);
      setProfile(newProfile);
    } else {
      // حساب الزيارات المتتالية (Streak)
      let currentStreak = userProfile.streak_count || 1;
      const lastVisit = userProfile.last_visit_date;

      if (lastVisit) {
        const lastDate = new Date(lastVisit);
        const todayDate = new Date(todayStr);
        const diffTime = Math.abs(todayDate - lastDate);
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

        if (diffDays === 1) {
          // زار الموقع بالأمس، زيادة الـ Streak!
          currentStreak += 1;
        } else if (diffDays > 1) {
          // انقطع أكثر من يوم، إعادة ضبط الـ Streak
          currentStreak = 1;
        }
      }

      const updatedData = {
        xp: calculatedXP,
        streak_count: currentStreak,
        last_visit_date: todayStr,
        full_name: userProfile.full_name || currentUser.email?.split("@")[0],
      };

      await supabase.from("profiles").update(updatedData).eq("id", currentUser.id);

      setProfile({
        ...userProfile,
        ...updatedData,
      });
    }
  };

  // جلب الكورسات وحساب نسبة إنجاز كل كورس
  const fetchUserCoursesAndProgress = async (userId) => {
    // جلب الاشتراكات
    const { data: enrollments } = await supabase
      .from("enrollments")
      .select("course_id, courses (*)")
      .eq("user_id", userId);

    if (!enrollments || enrollments.length === 0) {
      setEnrolledCourses([]);
      return;
    }

    // جلب كافة الدروس والتقدم للربط بينهما
    const { data: allProgress } = await supabase
      .from("lesson_progress")
      .select("lesson_id")
      .eq("user_id", userId)
      .eq("completed", true);

    const completedLessonIds = new Set((allProgress || []).map((p) => p.lesson_id));

    const coursesWithProgress = await Promise.all(
      enrollments.map(async (item) => {
        const course = item.courses;
        if (!course) return null;

        // جلب دروس هذا الكورس
        const { data: lessons } = await supabase
          .from("lessons")
          .select("id")
          .eq("course_id", course.id);

        const totalLessons = lessons ? lessons.length : 0;
        const completedInThisCourse = lessons
          ? lessons.filter((l) => completedLessonIds.has(l.id)).length
          : 0;

        const percentage =
          totalLessons > 0
            ? Math.round((completedInThisCourse / totalLessons) * 100)
            : 0;

        return {
          ...course,
          totalLessons,
          completedInThisCourse,
          percentage,
        };
      })
    );

    setEnrolledCourses(coursesWithProgress.filter(Boolean));
  };

  // رفع صورة البروفايل وتحديث الجلسة
  const handleAvatarUpload = async (event) => {
    try {
      setUploading(true);
      const file = event.target.files[0];
      if (!file) return;

      const fileExt = file.name.split(".").pop();
      const filePath = `${user.id}/avatar.${fileExt}`;

      // 1. رفع الصورة إلى Supabase Storage مع الاستبدال تلقائياً
      const { error: uploadError } = await supabase.storage
        .from("avatars")
        .upload(filePath, file, { upsert: true });

      if (uploadError) throw uploadError;

      // 2. جلب رابط الصورة العام مع كسر كاش المتصفح (Timestamp)
      const { data: urlData } = supabase.storage
        .from("avatars")
        .getPublicUrl(filePath);

      const publicUrl = `${urlData.publicUrl}?t=${new Date().getTime()}`;

      // 3. تحديث رابط الصورة في جدول profiles
      await supabase
        .from("profiles")
        .update({ avatar_url: publicUrl })
        .eq("id", user.id);

      // 4. تحديث رابط الصورة في الجلسة الرئيسية لتبقى ثابته في الصفحة الرئيسية وكل الصفحات
      await supabase.auth.updateUser({
        data: { avatar_url: publicUrl },
      });

      // 5. تحديث الحالة المحلية
      setProfile((prev) => ({ ...prev, avatar_url: publicUrl }));
    } catch (error) {
      alert("حدث خطأ أثناء رفع الصورة: " + error.message);
    } finally {
      setUploading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FFEFE3] dark:bg-slate-950 text-slate-800 dark:text-slate-100 flex items-center justify-center font-bold text-xl" dir="rtl">
        جاري تحميل ملف المستخدم والإنجازات...
      </div>
    );
  }

  // حسابات نظام المستوى الـ Gamification Level
  const currentXP = profile.xp || 0;
  const userLevel = Math.floor(currentXP / 100) + 1; // كل 100 XP تساوي مستوى واحد
  const xpInCurrentLevel = currentXP % 100;
  const levelProgressPercentage = (xpInCurrentLevel / 100) * 100;

  return (
    <div className="min-h-screen bg-[#FFEFE3] dark:bg-slate-950 text-slate-800 dark:text-slate-100 p-4 md:p-10 font-sans" dir="rtl">
      <div className="max-w-5xl mx-auto space-y-8">
        
        {/* شريط التنقل العلوي */}
        <div className="flex justify-between items-center bg-white dark:bg-slate-900 border border-[#F3D8C6] dark:border-slate-800 p-4 rounded-2xl shadow-sm">
          <Link href="/" className="text-[#FF84BA] font-extrabold hover:scale-105 transition flex items-center gap-2 text-sm">
            <span className="text-xl">→</span> العودة للرئيسية
          </Link>
          <h1 className="text-lg font-extrabold text-slate-800 dark:text-slate-100">الحساب الشخصي والتطور</h1>
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400 hidden sm:inline-block">{user?.email}</span>
        </div>

        {/* كارت البروفايل وإحصائيات التلعيب (XP + Streak) */}
        <div className="bg-white dark:bg-slate-900 border border-[#F3D8C6] dark:border-slate-800 rounded-3xl p-6 md:p-8 shadow-sm space-y-8 relative overflow-hidden">
          
          {/* تأثير لوني جمالي في الخلفية */}
          <div className="absolute top-0 left-0 w-32 h-32 bg-[#FFDF82] rounded-full blur-3xl opacity-20 -z-10"></div>
          
          <div className="flex flex-col md:flex-row items-center gap-6 text-center md:text-right">
            {/* الصورة الشخصية وزر الرفع */}
            <div className="relative group shrink-0">
              <div className="w-28 h-28 rounded-full overflow-hidden border-4 border-[#FFEFE3] dark:border-slate-800 shadow-md bg-white dark:bg-slate-800 flex items-center justify-center text-4xl text-[#FF84BA] font-extrabold">
                {profile.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt="Profile Avatar"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span>{profile.full_name ? profile.full_name[0].toUpperCase() : "U"}</span>
                )}
              </div>

              {/* زر إخفاء/تغيير الصورة */}
              <label className="absolute inset-0 bg-black/50 backdrop-blur-sm rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition cursor-pointer text-xs font-bold text-white">
                {uploading ? "جاري الرفع..." : "تغيير الصورة 📷"}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                  disabled={uploading}
                  className="hidden"
                />
              </label>
            </div>

            {/* تفاصيل الاسم والمستوى */}
            <div className="flex-1 space-y-2">
              <div className="flex flex-wrap items-center justify-center md:justify-start gap-3">
                <h2 className="text-2xl font-extrabold text-slate-800 dark:text-slate-100">{profile.full_name}</h2>
                <span className="bg-[#FFDF82]/30 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-[#FFDF82] dark:border-amber-700 text-xs px-3 py-1 rounded-full font-bold shadow-sm">
                  المستوى {userLevel} 🎮
                </span>
              </div>
              <p className="text-sm text-slate-500 dark:text-slate-400 font-medium">
                طالب مستمر في تطوير مهاراته • <span className="font-bold text-[#FF84BA]">{currentXP} XP</span> إجمالي النقاط
              </p>
            </div>

            {/* شارة الـ Streak 🔥 */}
            <div className="bg-[#FFEFE3]/50 dark:bg-slate-800/50 border border-[#F3D8C6] dark:border-slate-700 p-4 rounded-2xl flex items-center gap-3 shadow-sm shrink-0">
              <div className="text-4xl animate-bounce">🔥</div>
              <div className="text-right">
                <div className="text-xl font-extrabold text-amber-600 dark:text-amber-400">
                  {profile.streak_count} أيام متتالية
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-1">
                  استمر في التعلم يومياً للحفاظ على الـ Streak!
                </div>
              </div>
            </div>
          </div>

          {/* شريط تقدم المستوى (Gaming XP Bar) */}
          <div className="bg-[#FFEFE3]/30 dark:bg-slate-800/40 p-5 rounded-2xl border border-[#F3D8C6] dark:border-slate-700 space-y-3 shadow-sm">
            <div className="flex justify-between items-center text-xs font-bold">
              <span className="text-blue-600 dark:text-blue-400 flex items-center gap-1">
                <span className="text-lg">⚡</span> شريط تقدم المستوى {userLevel}
              </span>
              <span className="text-slate-500 dark:text-slate-400">
                <span className="text-blue-600 dark:text-blue-400">{xpInCurrentLevel}</span> / 100 XP للمستوى التالي
              </span>
            </div>

            {/* الشريط */}
            <div className="w-full bg-[#FFEFE3] dark:bg-slate-800 h-4 rounded-full overflow-hidden border border-[#F3D8C6] dark:border-slate-700 p-0.5 shadow-inner">
              <div
                className="bg-[#99C2FF] h-full rounded-full transition-all duration-500"
                style={{ width: `${levelProgressPercentage}%` }}
              ></div>
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400 text-left font-medium">
              💡 تحصل على <strong className="text-[#FF84BA]">+50 XP</strong> لكل درس تعليمي تقوم بـ إكماله!
            </p>
          </div>

        </div>

        {/* قسم كورساتي وااشتراكاتي */}
        <div className="space-y-5">
          <h3 className="text-xl font-extrabold flex items-center gap-2 text-slate-800 dark:text-slate-100">
            <span className="text-2xl">📚</span> كورساتي واشتراكاتي ({enrolledCourses.length})
          </h3>

          {enrolledCourses.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {enrolledCourses.map((course) => (
                <div
                  key={course.id}
                  className="bg-white dark:bg-slate-900 border border-[#F3D8C6] dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between space-y-5 hover:border-[#FFDF82] dark:hover:border-amber-700 transition shadow-sm hover:shadow-md"
                >
                  <div className="space-y-3">
                    <div className="flex justify-between items-start gap-2">
                      <h4 className="font-extrabold text-lg text-slate-800 dark:text-slate-100">{course.title}</h4>
                      <span className="bg-[#99C2FF]/20 text-blue-700 dark:text-blue-300 border border-[#99C2FF] dark:border-blue-800 text-xs px-3 py-1 rounded-full font-bold shrink-0">
                        مشترك ✓
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed font-medium">
                      {course.description || "لا يوجد وصف مختصر لهذا الكورس."}
                    </p>
                  </div>

                  {/* نسبة الإنجاز والدروس المكتملة */}
                  <div className="space-y-2 bg-[#FFEFE3]/50 dark:bg-slate-800/50 p-4 rounded-xl border border-[#F3D8C6] dark:border-slate-700">
                    <div className="flex justify-between items-center text-xs font-bold">
                      <span className="text-slate-600 dark:text-slate-300">التقدم في الكورس</span>
                      <span className="text-blue-700 dark:text-blue-300">{course.percentage}%</span>
                    </div>

                    <div className="w-full bg-[#FFEFE3] dark:bg-slate-800 h-2.5 rounded-full overflow-hidden border border-[#F3D8C6] dark:border-slate-700">
                      <div
                        className="bg-[#99C2FF] h-full transition-all duration-300"
                        style={{ width: `${course.percentage}%` }}
                      ></div>
                    </div>

                    <div className="text-[11px] text-slate-500 dark:text-slate-400 text-left font-medium">
                      أكملت {course.completedInThisCourse} من أصل {course.totalLessons} دروس
                    </div>
                  </div>

                  {/* زر المتابعة */}
                  <Link
                    href={`/watch/${course.id}`}
                    className="w-full bg-[#FF84BA] hover:bg-[#ff6fa8] text-white font-bold py-3 rounded-xl text-xs text-center transition block shadow-sm hover:-translate-y-1"
                  >
                    متابعة التعلم ↗
                  </Link>
                </div>
              ))}
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-[#F3D8C6] dark:border-slate-800 rounded-2xl p-10 text-center space-y-4 shadow-sm">
              <div className="text-5xl">🎓</div>
              <p className="text-slate-500 dark:text-slate-400 font-medium">أنت غير مشترك في أي كورس حالياً.</p>
              <Link
                href="/"
                className="inline-block bg-[#FF84BA] hover:bg-[#ff6fa8] text-white font-bold px-8 py-3 rounded-xl text-sm transition shadow-sm hover:-translate-y-1"
              >
                تصفح الكورسات المتاحة
              </Link>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}