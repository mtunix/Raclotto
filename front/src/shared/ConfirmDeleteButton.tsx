import { useState, useEffect, useRef, type ReactNode } from "react";
import { Button } from "antd";
import { CloseOutlined } from "@ant-design/icons";
import "./ConfirmDeleteButton.css";

interface ConfirmDeleteButtonProps {
    onConfirm: () => void;
    danger?: boolean;
    className?: string;
    confirmationTimeout?: number; // in milliseconds, default 5000
    icon?: ReactNode; // defaults to a cross
    /** What a confirmed click does: the button's tooltip and accessible name, since it shows only an icon. */
    label: string;
}

export function ConfirmDeleteButton(props: ConfirmDeleteButtonProps) {
    const { onConfirm, danger = true, className = "", confirmationTimeout = 5000, icon = <CloseOutlined />, label } = props;
    const [isConfirming, setIsConfirming] = useState(false);
    const [progress, setProgress] = useState(0);
    const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const intervalRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const startTimeRef = useRef<number | null>(null);

    useEffect(() => {
        // Cleanup on unmount
        return () => {
            if (timeoutRef.current) {
                clearTimeout(timeoutRef.current);
            }
            if (intervalRef.current) {
                clearInterval(intervalRef.current);
            }
        };
    }, []);

    useEffect(() => {
        if (isConfirming) {
            startTimeRef.current = Date.now();
            
            // Update progress every 50ms for smooth animation
            intervalRef.current = setInterval(() => {
                if (startTimeRef.current) {
                    const elapsed = Date.now() - startTimeRef.current;
                    const newProgress = Math.min((elapsed / confirmationTimeout) * 100, 100);
                    setProgress(newProgress);
                }
            }, 50);

            timeoutRef.current = setTimeout(() => {
                setIsConfirming(false);
                setProgress(0);
                if (intervalRef.current) {
                    clearInterval(intervalRef.current);
                    intervalRef.current = null;
                }
                timeoutRef.current = null;
            }, confirmationTimeout);
        } else if (intervalRef.current) {
            clearInterval(intervalRef.current);
            intervalRef.current = null;
        }

        return () => {
            if (intervalRef.current) {
                clearInterval(intervalRef.current);
            }
        };
    }, [isConfirming, confirmationTimeout]);

    const handleClick = () => {
        if (!isConfirming) {
            // First click - start confirmation
            setProgress(0);
            setIsConfirming(true);
        } else {
            // Second click - confirm deletion
            if (timeoutRef.current) {
                clearTimeout(timeoutRef.current);
                timeoutRef.current = null;
            }
            if (intervalRef.current) {
                clearInterval(intervalRef.current);
                intervalRef.current = null;
            }
            setIsConfirming(false);
            setProgress(0);
            onConfirm();
        }
    };

    // Calculate stroke-dasharray and stroke-dashoffset for circular progress
    const radius = 10;
    const circumference = 2 * Math.PI * radius;
    const strokeDasharray = circumference;
    const strokeDashoffset = circumference - (progress / 100) * circumference;

    return (
        <Button
            color={danger ? "danger" : "primary"}
            // Quiet until clicked once; then it outlines itself while the circle counts down.
            variant={isConfirming ? "outlined" : "text"}
            className={`${className} confirm-delete-button`}
            onClick={handleClick}
            title={label}
            aria-label={label}
        >
            {icon}
            {isConfirming && (
                <svg className="confirm-delete-progress" viewBox="0 0 24 24">
                    <circle
                        className="progress-bg"
                        cx="12"
                        cy="12"
                        r={radius}
                    />
                    <circle
                        className="progress-fill"
                        cx="12"
                        cy="12"
                        r={radius}
                        strokeDasharray={strokeDasharray}
                        strokeDashoffset={strokeDashoffset}
                    />
                </svg>
            )}
        </Button>
    );
}
