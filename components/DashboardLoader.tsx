import React from 'react';

interface DashboardLoaderProps {
  text?: string;
  size?: 'large' | 'small';
}

export default function DashboardLoader({ text = "กำลังโหลดข้อมูล...", size = 'large' }: DashboardLoaderProps) {
  const isLarge = size === 'large';

  return (
    <div className={`flex flex-col items-center justify-center w-full ${isLarge ? 'py-16' : 'py-4'}`}>
      <div
        className={`${
          isLarge ? 'w-8 h-8 border-2 mb-3' : 'w-5 h-5 border-2 mb-2'
        } rounded-full border-gray-200 border-t-[#311171] animate-spin`}
      />
      {text && (
        <p className="text-xs font-bold text-gray-500">
          {text}
        </p>
      )}
    </div>
  );
}
