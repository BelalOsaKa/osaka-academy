"use client";
import { useTheme } from "@/app/context/ThemeContext";

export default function ThemeToggleButton() {
  const { isDarkMode, toggleTheme } = useTheme();

  return (
    <button
      onClick={toggleTheme}
      className="p-2.5 rounded-2xl border transition flex items-center justify-center shadow-sm 
        bg-white border-[#F3D8C6] text-slate-800 hover:bg-[#FFEFE3]
        dark:bg-[#872341] dark:border-[#BE3144] dark:text-[#E17564] dark:hover:bg-[#BE3144]/40"
      title={isDarkMode ? "التحول للوضع الفاتح" : "التحول للوضع المظلم"}
    >
      {isDarkMode ? (
        <span className="text-xl">☀️</span> // شمس تظهر في الوضع المظلم
      ) : (
        <span className="text-xl">🌙</span> // هلال يظهر في الوضع الفاتح
      )}
    </button>
  );
}