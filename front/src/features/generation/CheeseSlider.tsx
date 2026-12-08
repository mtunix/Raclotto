import { useState, useRef, useEffect } from 'react';
import { Slider, Typography, Card } from 'antd';
import { useTranslation } from 'react-i18next';
import { BrandDie } from '../../shared/BrandLogo/BrandLogo';
import styles from './GenerateView/GenerateView.module.css';

const { Text } = Typography;

interface CheeseSliderProps {
    cheeseLevel: number;
}

// The cheese emoji above the slider is its handle.
const SLIDER_STYLES = {
    track: { background: "var(--rc-color-gold)", height: 8 },
    rail: { background: "var(--ant-color-fill-secondary)", height: 8 },
    handle: { opacity: 0, pointerEvents: "none" },
} as const;

export function CheeseSlider({ cheeseLevel }: CheeseSliderProps) {
    const { t } = useTranslation();
    const [animatedValue, setAnimatedValue] = useState(0);
    const [animatedLevel, setAnimatedLevel] = useState(cheeseLevel);
    if (animatedLevel !== cheeseLevel) {
        setAnimatedLevel(cheeseLevel);
        setAnimatedValue(0);
    }
    const animationRef = useRef<number | null>(null);
    const startTimeRef = useRef<number | null>(null);

    useEffect(() => {
        startTimeRef.current = Date.now();

        let lastUpdate = startTimeRef.current;
        const updateInterval = 16; // ~60fps, but we can throttle more on mobile
        
        const animate = () => {
            if (!startTimeRef.current) return;

            const now = Date.now();
            const elapsed = now - startTimeRef.current;
            const duration = 3000; // 3 seconds total
            const progress = Math.min(elapsed / duration, 1);

            // Throttle updates to reduce re-renders (only update every ~16ms)
            if (now - lastUpdate >= updateInterval || progress >= 1) {
                // Smooth oscillation from 0 to 9 and back, slowing down over time
                // Start with fast oscillations, gradually slow down and settle on target
                
                // Frequency decreases over time (starts fast, ends slow)
                const frequency = 0.08 * (1 - progress * 0.95); // Start at 0.08, end near 0
                
                // Amplitude decreases over time (starts at full range, ends at 0)
                const amplitude = 4.5 * (1 - progress) * (1 - progress); // Quadratic decay
                
                // Smooth sine wave oscillation
                const oscillation = Math.sin(elapsed * frequency) * amplitude;
                
                // Base value that eases towards target (ease-out cubic)
                const targetProgress = 1 - Math.pow(1 - progress, 3);
                const baseValue = targetProgress * cheeseLevel;
                
                // Combine: smooth oscillation around the base value
                const currentValue = Math.max(0, Math.min(9, baseValue + oscillation));
                
                setAnimatedValue(currentValue);
                lastUpdate = now;
            }

            if (progress < 1) {
                animationRef.current = requestAnimationFrame(animate);
            } else {
                // Ensure we end at the exact target value
                setAnimatedValue(cheeseLevel);
            }
        };

        animationRef.current = requestAnimationFrame(animate);

        return () => {
            if (animationRef.current !== null) {
                cancelAnimationFrame(animationRef.current);
            }
        };
    }, [cheeseLevel]);

    // Calculate handle position for emoji overlay
    const percentage = (animatedValue / 9) * 100;

    return (
        <Card className={styles.card} classNames={{ body: styles.cardBody }}>
            <div className={styles.flexColumn}>
                <Text strong className={styles.subtitle}>
                    {t("generate.cheeseLevel")}
                </Text>
                <div className={styles.cheeseSliderContainer}>
                    <Slider
                        min={0}
                        max={9}
                        value={animatedValue}
                        onChange={() => {}}
                        tooltip={{ formatter: (value) => `${value}` }}
                        styles={SLIDER_STYLES}
                    />
                    <div className={styles.cheeseHandle} style={{ left: `${percentage}%` }}>
                        <BrandDie width={30} />
                    </div>
                </div>
            </div>
        </Card>
    );
}
