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
      <div className="min-h-screen bg-gray-950 text-white flex items-center justify-center font-medium">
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
    <div className="min-h-screen bg-gray-950 text-white p-4 md:p-10">
      <div className="max-w-5xl mx-auto space-y-8">
        
        {/* شريط التنقل العلوي */}
        <div className="flex justify-between items-center bg-gray-900 border border-gray-800 p-4 rounded-2xl">
          <Link href="/" className="text-indigo-400 font-bold hover:underline flex items-center gap-1 text-sm">
            <span>←</span> العودة للرئيسية
          </Link>
          <h1 className="text-lg font-bold">الحساب الشخصي والتطور</h1>
          <span className="text-xs text-gray-400">{user?.email}</span>
        </div>

        {/* كارت البروفايل وإحصائيات التلعيب (XP + Streak) */}
        <div className="bg-gray-900 border border-gray-800 rounded-3xl p-6 md:p-8 shadow-2xl space-y-8">
          
          <div className="flex flex-col md:flex-row items-center gap-6 text-center md:text-right">
            {/* الصورة الشخصية وزر الرفع */}
            <div className="relative group">
              <div className="w-28 h-28 rounded-full overflow-hidden border-4 border-indigo-600/40 bg-gray-950 flex items-center justify-center text-3xl font-bold shadow-xl">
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
              <label className="absolute inset-0 bg-black/60 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition cursor-pointer text-xs font-bold text-white">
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
                <h2 className="text-2xl font-bold">{profile.full_name}</h2>
                <span className="bg-indigo-600/20 text-indigo-400 border border-indigo-500/30 text-xs px-3 py-1 rounded-full font-bold">
                  المستوى {userLevel} 🎮
                </span>
              </div>
              <p className="text-xs text-gray-400">
                طالب مستمر في تطوير مهاراته • {currentXP} XP إجمالي النقاط
              </p>
            </div>

            {/* شارة الـ Streak 🔥 */}
            <div className="bg-gray-950 border border-amber-500/30 p-4 rounded-2xl flex items-center gap-3 shadow-lg">
              <div className="text-4xl animate-bounce">🔥</div>
              <div className="text-right">
                <div className="text-xl font-bold text-amber-400">
                  {profile.streak_count} أيام متتالية
                </div>
                <div className="text-[11px] text-gray-400">
                  استمر في التعلم يومياً للحفاظ على الـ Streak!
                </div>
              </div>
            </div>
          </div>

          {/* شريط تقدم المستوى (Gaming XP Bar) */}
          <div className="bg-gray-950 p-5 rounded-2xl border border-gray-800 space-y-2">
            <div className="flex justify-between items-center text-xs font-bold">
              <span className="text-indigo-400 flex items-center gap-1">
                <span>⚡</span> شريط تقدم المستوى {userLevel}
              </span>
              <span className="text-gray-400">
                {xpInCurrentLevel} / 100 XP للمستوى التالي
              </span>
            </div>

            {/* الشريط */}
            <div className="w-full bg-gray-800 h-4 rounded-full overflow-hidden border border-gray-700/80 p-0.5">
              <div
                className="bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 h-full rounded-full transition-all duration-500"
                style={{ width: `${levelProgressPercentage}%` }}
              ></div>
            </div>

            <p className="text-[11px] text-gray-500 text-left dir-ltr">
              💡 تحصل على <strong>+50 XP</strong> لكل فيديو تعليمي تقوم بـ إكماله!
            </p>
          </div>

        </div>

        {/* قسم كورساتي وااشتراكاتي */}
        <div className="space-y-4">
          <h3 className="text-xl font-bold flex items-center gap-2">
            <span>📚</span> كورساتي وااشتراكاتي ({enrolledCourses.length})
          </h3>

          {enrolledCourses.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {enrolledCourses.map((course) => (
                <div
                  key={course.id}
                  className="bg-gray-900 border border-gray-800 rounded-2xl p-5 flex flex-col justify-between space-y-4 hover:border-gray-700 transition shadow-xl"
                >
                  <div className="space-y-2">
                    <div className="flex justify-between items-start gap-2">
                      <h4 className="font-bold text-lg text-gray-200">{course.title}</h4>
                      <span className="bg-green-500/10 text-green-400 border border-green-500/20 text-xs px-2.5 py-1 rounded-full font-bold shrink-0">
                        مشترك ✓
                      </span>
                    </div>
                    <p className="text-xs text-gray-400 line-clamp-2 leading-relaxed">
                      {course.description || "لا يوجد وصف مختصر لهذا الكورس."}
                    </p>
                  </div>

                  {/* نسبة الإنجاز والدروس المكتملة */}
                  <div className="space-y-2 bg-gray-950 p-3 rounded-xl border border-gray-800/80">
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-gray-400">التقدم في الكورس</span>
                      <span className="font-bold text-indigo-400">{course.percentage}%</span>
                    </div>

                    <div className="w-full bg-gray-800 h-2 rounded-full overflow-hidden">
                      <div
                        className="bg-indigo-500 h-full transition-all duration-300"
                        style={{ width: `${course.percentage}%` }}
                      ></div>
                    </div>

                    <div className="text-[11px] text-gray-500 text-right">
                      أكملت {course.completedInThisCourse} من أصل {course.totalLessons} دروس
                    </div>
                  </div>

                  {/* زر المتابعة */}
                  <Link
                    href={`/watch/${course.id}`}
                    className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2.5 rounded-xl text-xs text-center transition block shadow-lg shadow-indigo-600/20"
                  >
                    متابعة التعلم ↗
                  </Link>
                </div>
              ))}
            </div>
          ) : (
            <div className="bg-gray-900 border border-gray-800 rounded-2xl p-10 text-center space-y-4">
              <div className="text-4xl">🎓</div>
              <p className="text-gray-400 text-sm">أنت غير مشترك في أي كورس حالياً.</p>
              <Link
                href="/"
                className="inline-block bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-6 py-2.5 rounded-xl text-xs transition"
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