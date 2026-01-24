import { useState, useRef, useEffect } from 'react';
import { motion, useMotionValue, useTransform, animate } from 'framer-motion';

interface PullToRefreshProps {
    onRefresh: () => Promise<void>;
    children: React.ReactNode;
}

export default function PullToRefresh({ onRefresh, children }: PullToRefreshProps) {
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [dragCount, setDragCount] = useState(0);
    const y = useMotionValue(0);
    const startY = useRef(0);
    const isDragging = useRef(false);

    // Ngerubah tarikan tangan jadi rotasi ikon (biar estetik)
    const rotate = useTransform(y, [0, 80], [0, 180]);
    const opacity = useTransform(y, [0, 40, 80], [0, 0.5, 1]);

    // Handle Touch Start
    const handleTouchStart = (e: React.TouchEvent) => {
        // Cuma aktifin kalau scroll ada di paling atas
        if (window.scrollY === 0) {
            startY.current = e.touches[0].clientY;
            isDragging.current = true;
        }
    };

    // Handle Touch Move
    const handleTouchMove = (e: React.TouchEvent) => {
        if (!isDragging.current) return;

        const currentY = e.touches[0].clientY;
        const diff = currentY - startY.current;

        // Kalau usernya narik ke bawah (diff > 0) dan kita emang lagi di atas
        if (diff > 0 && window.scrollY === 0) {
            // Prevent default behavior biar gak refresh bawaan browser (opsional, tapi di mobile chrome suka ada)
            // e.preventDefault(); // Note: React synthetic event gak selalu bisa preventDefault di passive listener. 
            // Kita pake damping logaritmik biar makin bawah makin berat nariknya
            const damped = Math.pow(diff, 0.8);
            y.set(damped > 150 ? 150 : damped); // Cap di 150px
        } else {
            // Kalau dia scroll ke atas (diff < 0), kita lepas drag nya biar native scroll jalan
            isDragging.current = false;
            y.set(0);
        }
    };

    // Handle Touch End
    const handleTouchEnd = async () => {
        if (!isDragging.current) return;
        isDragging.current = false;

        const currentY = y.get();

        // Kalau ditarik cukup jauh (misal 80px), trigger refresh
        if (currentY >= 80) {
            setIsRefreshing(true);
            if (dragCount < 1) {
                await onRefresh();
                setIsRefreshing(false);
                setDragCount(dragCount + 1);
            } else {
                setIsRefreshing(false);
                window.location.reload();
            }

            // Balikin posisi ke 0 dengan animasi smooth
            animate(y, 0, { type: "spring", stiffness: 300, damping: 30 });
        } else {
            // Kalau gak nyampe threshold, balikin aja
            animate(y, 0, { type: "spring", stiffness: 300, damping: 30 });
        }
    };

    return (
        <div
            className="relative" // Hapus overflow-hidden biar scrollbar window gak kepotong
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
        >
            {/* Indikator Loading yang sembunyi di atas */}
            <motion.div
                style={{ y, opacity, rotate }}
                className="absolute top-0 left-0 right-0 flex justify-center py-4 text-blue-500 z-0"
            >
                <svg className={`w-6 h-6 ${isRefreshing ? 'animate-spin' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
            </motion.div>

            {/* Konten Utama (List MindFrag lo) */}
            <motion.div
                dragElastic={0.4}
                style={{ y }}
                className="relative z-10 bg-[#0f172a]" // Kasih background biar numpuk loading di belakang
            >
                {children}
            </motion.div>
        </div>
    );
};