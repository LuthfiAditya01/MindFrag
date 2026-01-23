import { useState } from 'react';
import { motion, useMotionValue, useTransform } from 'framer-motion';

interface PullToRefreshProps {
    onRefresh: () => Promise<void>;
    children: React.ReactNode;
}

export default function PullToRefresh({ onRefresh, children }: PullToRefreshProps) {
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [dragCount, setDragCount] = useState(0);
    const y = useMotionValue(0);

    // Ngerubah tarikan tangan jadi rotasi ikon (biar estetik)
    const rotate = useTransform(y, [0, 80], [0, 180]);
    const opacity = useTransform(y, [0, 40, 80], [0, 0.5, 1]);

    const handleDragEnd = async () => {
        // Kalau ditarik lebih dari 80px, jalanin refresh
        if (y.get() >= 80) {
            setIsRefreshing(true);
            if (dragCount < 2) {
                await onRefresh();
                setDragCount(dragCount + 1);
            } else {
                window.location.reload();
            }
            setIsRefreshing(false);
        }
    };

    return (
        <div className="relative overflow-hidden">
            {/* Indikator Loading yang sembunyi di atas */}
            <motion.div
                style={{ y, opacity, rotate }}
                className="absolute top-0 left-0 right-0 flex justify-center py-4 text-blue-500"
            >
                <svg className={`w-6 h-6 ${isRefreshing ? 'animate-spin' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
            </motion.div>

            {/* Konten Utama (List MindFrag lo) */}
            <motion.div
                drag="y"
                dragConstraints={{ top: 0, bottom: 0 }}
                dragElastic={0.4} // Biar tarikannya berasa "ngaret" ala iOS
                onDragEnd={handleDragEnd}
                style={{ y }}
                className="relative z-10"
            >
                {children}
            </motion.div>
        </div>
    );
};