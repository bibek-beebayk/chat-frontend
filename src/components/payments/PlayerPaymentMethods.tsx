import React from 'react';
import styles from '@/app/payments/page.module.css';

const PAYMENT_METHODS = [
    {
        id: 'btc',
        name: 'Bitcoin',
        icon: '₿',
        color: '#F7931A',
        description: 'Instant crypto deposits',
    },
    {
        id: 'eth',
        name: 'Ethereum',
        icon: 'Ξ',
        color: '#627EEA',
        description: 'ERC-20 network supported',
    },
    {
        id: 'cashapp',
        name: 'Cash App',
        icon: '$',
        color: '#00D632',
        description: 'Fast and secure mobile payments',
    }
];

export const PlayerPaymentMethods: React.FC = () => {
    return (
        <div className={styles.container}>
            <h1 className={styles.title}>Deposit Methods</h1>
            <p className={styles.subtitle}>Choose from a wide range of payment methods to fund and withdraw from your account.</p>

            <div className={styles.grid}>
                {PAYMENT_METHODS.map((method) => (
                    <div key={method.id} className={`${styles.card} ${styles.methodCard} glass`}>
                        <div className={`${styles.cardHeader} ${styles.methodHeader}`}>
                            <div
                                className={styles.methodIcon}
                                style={{ background: method.color }}
                            >
                                {method.icon}
                            </div>
                            <h2>{method.name}</h2>
                        </div>
                        <div className={styles.cardBody}>
                            <p className={styles.methodDescription}>{method.description}</p>
                        </div>
                    </div>
                ))}
            </div>

            <div className={styles.helpBanner}>
                <h3>Need Help?</h3>
                <p>If you have any issues with deposits, please contact our support team via the chat bubble in the bottom right corner.</p>
            </div>
        </div>
    );
};
