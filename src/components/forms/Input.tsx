import React, { forwardRef, useId } from 'react';
import styles from './Input.module.css';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
    label?: string;
    error?: string;
    invalid?: boolean;
    fullWidth?: boolean;
    rightElement?: React.ReactNode;
    leftElement?: React.ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(({
    label,
    error,
    invalid = false,
    fullWidth = true,
    rightElement,
    leftElement,
    className = '',
    id,
    'aria-describedby': ariaDescribedBy,
    'aria-invalid': ariaInvalid,
    ...props
}, ref) => {
    const generatedId = useId();
    const inputId = id || generatedId;
    const errorId = `${inputId}-error`;
    const isInvalid = Boolean(error) || invalid;
    const describedBy = [ariaDescribedBy, error ? errorId : null].filter(Boolean).join(' ') || undefined;

    return (
        <div className={`${styles.inputGroup} ${fullWidth ? styles.fullWidth : ''}`}>
            {label && (
                <label htmlFor={inputId} className={styles.label}>
                    {label}
                </label>
            )}
            <div className={styles.inputWrap}>
                {leftElement && (
                    <div className={styles.leftElement} aria-hidden="true">
                        {leftElement}
                    </div>
                )}
                <input
                    ref={ref}
                    id={inputId}
                    aria-invalid={ariaInvalid ?? (isInvalid ? true : undefined)}
                    aria-describedby={describedBy}
                    className={`${styles.input} ${leftElement ? styles.hasLeftElement : ''} ${rightElement ? styles.hasRightElement : ''} ${isInvalid ? styles.error : ''} ${className}`}
                    {...props}
                />
                {rightElement && <div className={styles.rightElement}>{rightElement}</div>}
            </div>
            {error && (
                <span id={errorId} role="alert" className={styles.errorText}>
                    {error}
                </span>
            )}
        </div>
    );
});

Input.displayName = 'Input';
